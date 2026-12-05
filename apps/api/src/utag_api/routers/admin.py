import json
from datetime import UTC, date, datetime, time
from email.headerregistry import Address
from email.message import EmailMessage
from email.utils import parseaddr
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import or_, select
from sqlalchemy.dialects.postgresql import insert

from utag_api.config import Settings, get_settings
from utag_api.database import new_id
from utag_api.dependencies import (
    DbSession,
    Principal,
    event_context,
    require_mutation_permissions,
    require_permissions,
)
from utag_api.errors import ApiError
from utag_api.models import (
    AuditEvent,
    BackgroundJob,
    EmailConfiguration,
    FeatureFlag,
    MediaAsset,
    SiteSetting,
    User,
)
from utag_api.rate_limit import enforce_rate_limit
from utag_api.schemas.common import IntegrationConfigurationStatus, MessageResponse, Page
from utag_api.schemas.delivery import EmailConfigurationUpdate, EmailConfigurationView
from utag_api.schemas.domain import (
    CarouselSlideCreate,
    CarouselSlideUpdate,
    CarouselSlideView,
    FeatureFlagUpdate,
    SiteSettingUpdate,
)
from utag_api.security import encrypt_text
from utag_api.services.content import sanitize_html
from utag_api.services.deletion import commit_permanent_delete
from utag_api.services.delivery import (
    EMAIL_CONFIGURATION_ID,
    email_delivery_enabled,
    load_email_settings,
    public_capabilities,
    require_email_delivery,
    send_smtp_message,
)
from utag_api.services.events import record_change
from utag_api.services.query import apply_sort, paginate

router = APIRouter(prefix="/admin", tags=["administration"])


def carousel_rows(setting: SiteSetting | None) -> list[dict[str, Any]]:
    if setting is None:
        return []
    slides = setting.value.get("slides", [])
    if not isinstance(slides, list):
        return []
    # Copy nested JSON rows so SQLAlchemy can detect each replacement reliably.
    return [dict(slide) for slide in slides if isinstance(slide, dict)]


async def validate_carousel_media(db: DbSession, asset_id: UUID) -> MediaAsset:
    asset = await db.get(MediaAsset, asset_id)
    if (
        asset is None
        or asset.status != "ready"
        or asset.is_private
        or not asset.content_type.startswith("image/")
    ):
        raise ApiError(
            422,
            "carousel_media_invalid",
            "Choose a ready public image from the media library",
        )
    return asset


@router.get("/carousel", response_model=list[CarouselSlideView])
async def carousel(
    db: DbSession,
    principal: Annotated[Principal, Depends(require_permissions("settings.manage"))],
) -> list[CarouselSlideView]:
    setting = await db.scalar(select(SiteSetting).where(SiteSetting.key == "site.carousel"))
    rows = sorted(carousel_rows(setting), key=lambda row: int(row.get("order", 0)))
    slides = [CarouselSlideView.model_validate(row) for row in rows]
    asset_ids = {slide.media_asset_id for slide in slides}
    media_names = {
        item.id: item.original_filename
        for item in (await db.scalars(select(MediaAsset).where(MediaAsset.id.in_(asset_ids)))).all()
    }
    return [
        slide.model_copy(update={"media_name": media_names.get(slide.media_asset_id)})
        for slide in slides
    ]


@router.get("/carousel/{slide_id}", response_model=CarouselSlideView)
async def get_carousel_slide(
    slide_id: UUID,
    db: DbSession,
    principal: Annotated[Principal, Depends(require_permissions("settings.manage"))],
) -> CarouselSlideView:
    del principal
    setting = await db.scalar(select(SiteSetting).where(SiteSetting.key == "site.carousel"))
    row = next(
        (item for item in carousel_rows(setting) if str(item.get("id")) == str(slide_id)),
        None,
    )
    if row is None:
        raise ApiError(404, "carousel_slide_not_found", "Carousel slide not found")
    slide = CarouselSlideView.model_validate(row)
    asset = await db.get(MediaAsset, slide.media_asset_id)
    return slide.model_copy(update={"media_name": asset.original_filename if asset else None})


@router.post("/carousel", response_model=CarouselSlideView, status_code=201)
async def create_carousel_slide(
    payload: CarouselSlideCreate,
    request: Request,
    db: DbSession,
    principal: Annotated[Principal, Depends(require_mutation_permissions("settings.manage"))],
) -> CarouselSlideView:
    asset = await validate_carousel_media(db, payload.media_asset_id)
    setting = await db.scalar(
        select(SiteSetting).where(SiteSetting.key == "site.carousel").with_for_update()
    )
    if setting is None:
        setting = SiteSetting(
            id=new_id(), key="site.carousel", value={"slides": []}, is_public=True
        )
        db.add(setting)
        await db.flush()
    rows = carousel_rows(setting)
    data = payload.model_dump(mode="json")
    data["description"] = sanitize_html(payload.description)
    slide = CarouselSlideView(id=new_id(), **data)
    rows.append(slide.model_dump(mode="json", exclude={"media_name"}))
    setting.value = {**setting.value, "slides": rows}
    setting.is_public = True
    record_change(
        db,
        context=event_context(request, principal),
        action="carousel.slide.created",
        resource_type="carousel_slide",
        resource_id=slide.id,
        topic="settings",
        payload={"slide_id": str(slide.id), "is_published": slide.is_published},
    )
    await db.commit()
    return slide.model_copy(update={"media_name": asset.original_filename})


@router.patch("/carousel/{slide_id}", response_model=CarouselSlideView)
async def update_carousel_slide(
    slide_id: UUID,
    payload: CarouselSlideUpdate,
    request: Request,
    db: DbSession,
    principal: Annotated[Principal, Depends(require_mutation_permissions("settings.manage"))],
) -> CarouselSlideView:
    changes = payload.model_dump(exclude_unset=True, mode="json")
    if changes.get("media_asset_id"):
        await validate_carousel_media(db, UUID(changes["media_asset_id"]))
    if changes.get("description") is not None:
        changes["description"] = sanitize_html(changes["description"])
    setting = await db.scalar(
        select(SiteSetting).where(SiteSetting.key == "site.carousel").with_for_update()
    )
    rows = carousel_rows(setting)
    for index, row in enumerate(rows):
        if str(row.get("id")) != str(slide_id):
            continue
        updated = CarouselSlideView.model_validate({**row, **changes})
        rows[index] = updated.model_dump(mode="json", exclude={"media_name"})
        assert setting is not None
        setting.value = {**setting.value, "slides": rows}
        record_change(
            db,
            context=event_context(request, principal),
            action="carousel.slide.updated",
            resource_type="carousel_slide",
            resource_id=updated.id,
            topic="settings",
            payload={"slide_id": str(updated.id), "is_published": updated.is_published},
            changes={key: {"to": str(value)} for key, value in changes.items()},
        )
        await db.commit()
        asset = await db.get(MediaAsset, updated.media_asset_id)
        return updated.model_copy(update={"media_name": asset.original_filename if asset else None})
    raise ApiError(404, "carousel_slide_not_found", "Carousel slide not found")


@router.delete("/carousel/{slide_id}", response_model=MessageResponse)
async def archive_carousel_slide(
    slide_id: UUID,
    request: Request,
    db: DbSession,
    principal: Annotated[Principal, Depends(require_mutation_permissions("settings.manage"))],
) -> MessageResponse:
    setting = await db.scalar(
        select(SiteSetting).where(SiteSetting.key == "site.carousel").with_for_update()
    )
    rows = carousel_rows(setting)
    for row in rows:
        if str(row.get("id")) != str(slide_id):
            continue
        row["archived"] = True
        row["is_published"] = False
        assert setting is not None
        setting.value = {**setting.value, "slides": rows}
        record_change(
            db,
            context=event_context(request, principal),
            action="carousel.slide.archived",
            resource_type="carousel_slide",
            resource_id=slide_id,
            topic="settings",
            payload={"slide_id": str(slide_id)},
        )
        await db.commit()
        return MessageResponse(message="Carousel slide archived")
    raise ApiError(404, "carousel_slide_not_found", "Carousel slide not found")


@router.delete("/carousel/{slide_id}/permanent", response_model=MessageResponse)
async def delete_carousel_slide_permanently(
    slide_id: UUID,
    request: Request,
    db: DbSession,
    principal: Annotated[
        Principal,
        Depends(require_mutation_permissions("records.delete", "settings.manage")),
    ],
) -> MessageResponse:
    setting = await db.scalar(
        select(SiteSetting).where(SiteSetting.key == "site.carousel").with_for_update()
    )
    rows = carousel_rows(setting)
    retained = [row for row in rows if str(row.get("id")) != str(slide_id)]
    if len(retained) == len(rows):
        raise ApiError(404, "carousel_slide_not_found", "Carousel slide not found")
    assert setting is not None
    setting.value = {**setting.value, "slides": retained}
    record_change(
        db,
        context=event_context(request, principal),
        action="carousel.slide.deleted",
        resource_type="carousel_slide",
        resource_id=slide_id,
        topic="settings",
        payload={"slide_id": str(slide_id)},
    )
    await commit_permanent_delete(db, "homepage carousel slide")
    return MessageResponse(message="Carousel slide deleted permanently")


@router.get("/settings")
async def settings(
    db: DbSession,
    principal: Annotated[Principal, Depends(require_permissions("settings.manage"))],
) -> list[dict[str, Any]]:
    rows = (await db.scalars(select(SiteSetting).order_by(SiteSetting.key))).all()
    return [
        {"key": row.key, "value": row.value, "is_public": row.is_public, "id": row.id}
        for row in rows
    ]


@router.put("/settings/{key}")
async def update_setting(
    key: str,
    payload: SiteSettingUpdate,
    request: Request,
    db: DbSession,
    principal: Annotated[Principal, Depends(require_mutation_permissions("settings.manage"))],
) -> dict[str, Any]:
    item = await db.scalar(select(SiteSetting).where(SiteSetting.key == key))
    if item is None:
        item = SiteSetting(id=new_id(), key=key, value=payload.value, is_public=payload.is_public)
        db.add(item)
    else:
        item.value = payload.value
        item.is_public = payload.is_public
    record_change(
        db,
        context=event_context(request, principal),
        action="setting.updated",
        resource_type="site_setting",
        resource_id=item.id,
        topic="settings",
        payload={"key": key, "is_public": item.is_public},
    )
    await db.commit()
    return {"key": item.key, "value": item.value, "is_public": item.is_public}


@router.get("/integrations/status", response_model=IntegrationConfigurationStatus)
async def integration_status(
    db: DbSession,
    principal: Annotated[Principal, Depends(require_permissions("settings.manage"))],
) -> IntegrationConfigurationStatus:
    config = get_settings()
    return IntegrationConfigurationStatus(
        **public_capabilities(await load_email_settings(db, config)),
        google_drive=config.google_drive_configured,
    )


def require_email_administrator(principal: Principal) -> None:
    if "administrator" not in principal.roles:
        raise ApiError(403, "email_admin_required", "An administrator must manage email delivery.")


def require_secure_smtp_relay(settings: Settings) -> None:
    if not settings.smtp_host or not settings.smtp_use_tls:
        raise ApiError(
            409,
            "smtp_relay_unavailable",
            "Configure an SMTP relay with STARTTLS in the deployment first.",
        )


def email_configuration_view(
    settings: Settings, principal: Principal
) -> EmailConfigurationView:
    sender_name, sender_email = parseaddr(settings.smtp_from_email)
    return EmailConfigurationView(
        sender_email=sender_email,
        sender_name=sender_name,
        relay_host=settings.smtp_host,
        relay_port=settings.smtp_port,
        relay_ready=bool(settings.smtp_host and settings.smtp_use_tls),
        configured=email_delivery_enabled(settings),
        test_recipient=principal.user.email if principal.user.email_verified else None,
    )


@router.get("/integrations/email", response_model=EmailConfigurationView)
async def get_email_configuration(
    db: DbSession,
    principal: Annotated[Principal, Depends(require_permissions("settings.manage"))],
) -> EmailConfigurationView:
    require_email_administrator(principal)
    return email_configuration_view(await load_email_settings(db, get_settings()), principal)


@router.put("/integrations/email", response_model=EmailConfigurationView)
async def update_email_configuration(
    payload: EmailConfigurationUpdate,
    request: Request,
    db: DbSession,
    principal: Annotated[Principal, Depends(require_mutation_permissions("settings.manage"))],
) -> EmailConfigurationView:
    require_email_administrator(principal)
    deployment = get_settings()
    require_secure_smtp_relay(deployment)
    try:
        Address(payload.sender_name, addr_spec=str(payload.sender_email))
    except ValueError:
        raise ApiError(
            422, "invalid_email_sender", "Enter a valid sender name and email."
        ) from None

    changes: dict[str, object] = {
        "sender_email": str(payload.sender_email),
        "sender_name": payload.sender_name,
    }
    if payload.username is not None and payload.password is not None:
        username = payload.username.get_secret_value().strip()
        password = payload.password.get_secret_value()
        if not username or not password.strip():
            raise ApiError(
                422, "invalid_smtp_credentials", "Enter both an SMTP username and password."
            )
        changes["credentials_encrypted"] = encrypt_text(json.dumps([username, password]))
    elif (
        payload.username is not None
        or payload.password is not None
        or not email_delivery_enabled(await load_email_settings(db, deployment))
    ):
        raise ApiError(
            422, "smtp_credentials_required", "Enter both an SMTP username and password."
        )

    await db.execute(
        insert(EmailConfiguration)
        .values(id=EMAIL_CONFIGURATION_ID, **changes)
        .on_conflict_do_update(index_elements=[EmailConfiguration.id], set_=changes)
    )
    record_change(
        db,
        context=event_context(request, principal),
        action="integration.email.updated",
        resource_type="email_configuration",
        resource_id=EMAIL_CONFIGURATION_ID,
        topic="settings",
        payload={},
    )
    await db.commit()
    return email_configuration_view(await load_email_settings(db, deployment), principal)


@router.post("/integrations/email/test", response_model=MessageResponse)
async def test_email_delivery(
    request: Request,
    db: DbSession,
    principal: Annotated[Principal, Depends(require_mutation_permissions("settings.manage"))],
) -> MessageResponse:
    require_email_administrator(principal)
    if not principal.user.email_verified:
        raise ApiError(
            409, "test_email_unverified", "Verify your account email before sending a test."
        )
    settings = await load_email_settings(db, get_settings())
    require_secure_smtp_relay(settings)
    require_email_delivery(settings)
    await enforce_rate_limit(
        "integration-email-test", str(principal.user.id), limit=5, period_seconds=300
    )
    message = EmailMessage()
    message["To"] = principal.user.email
    message["Subject"] = "UG UTAG Portal test email"
    message.set_content("Your SMTP relay accepted a test email from the UG UTAG Portal.")
    try:
        await run_in_threadpool(send_smtp_message, message, settings, timeout=8)
    except (OSError, ValueError):
        raise ApiError(
            502,
            "test_email_failed",
            "The SMTP relay could not send the test email. Check your settings.",
        ) from None
    record_change(
        db,
        context=event_context(request, principal),
        action="integration.email.test_sent",
        resource_type="email_configuration",
        resource_id=EMAIL_CONFIGURATION_ID,
        topic="settings",
        payload={},
    )
    await db.commit()
    return MessageResponse(message="The SMTP relay accepted the test email.")


@router.get("/feature-flags")
async def feature_flags(
    db: DbSession,
    principal: Annotated[Principal, Depends(require_permissions("settings.manage"))],
) -> list[dict[str, Any]]:
    rows = (
        await db.scalars(
            select(FeatureFlag)
            .where(FeatureFlag.key != "association-pulse")
            .order_by(FeatureFlag.key)
        )
    ).all()
    return [
        {
            "id": row.id,
            "key": row.key,
            "description": row.description,
            "enabled": row.enabled,
            "rules": row.rules,
        }
        for row in rows
    ]


@router.put("/feature-flags/{key}")
async def update_feature_flag(
    key: str,
    payload: FeatureFlagUpdate,
    request: Request,
    db: DbSession,
    principal: Annotated[Principal, Depends(require_mutation_permissions("settings.manage"))],
) -> dict[str, Any]:
    item = await db.scalar(select(FeatureFlag).where(FeatureFlag.key == key))
    if item is None:
        item = FeatureFlag(id=new_id(), key=key)
        db.add(item)
    item.description = payload.description
    item.enabled = payload.enabled
    item.rules = payload.rules
    record_change(
        db,
        context=event_context(request, principal),
        action="feature_flag.updated",
        resource_type="feature_flag",
        resource_id=item.id,
        topic="settings",
        payload={"key": key, "enabled": item.enabled},
    )
    await db.commit()
    return {"key": item.key, "enabled": item.enabled, "rules": item.rules}


@router.get("/audit", response_model=Page[dict[str, Any]])
async def audit_log(
    db: DbSession,
    principal: Annotated[Principal, Depends(require_permissions("audit.view"))],
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 50,
    action: str | None = None,
    outcome: Annotated[
        list[Annotated[str, Query(max_length=30)]] | None, Query(max_length=10)
    ] = None,
    occurred_from: date | None = None,
    occurred_through: date | None = None,
    q: str | None = None,
    sort_by: str | None = None,
    sort_dir: Annotated[str, Query(pattern="^(asc|desc)$")] = "desc",
) -> Page[dict[str, Any]]:
    statement = select(AuditEvent)
    if action:
        statement = statement.where(AuditEvent.action == action)
    outcomes = [value for value in outcome or [] if value]
    if outcomes:
        statement = statement.where(AuditEvent.outcome.in_(outcomes))
    if occurred_from is not None:
        statement = statement.where(
            AuditEvent.created_at >= datetime.combine(occurred_from, time.min, tzinfo=UTC)
        )
    if occurred_through is not None:
        statement = statement.where(
            AuditEvent.created_at <= datetime.combine(occurred_through, time.max, tzinfo=UTC)
        )
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        statement = statement.where(
            or_(
                AuditEvent.action.ilike(pattern),
                AuditEvent.resource_type.ilike(pattern),
                AuditEvent.request_id.ilike(pattern),
                AuditEvent.reason.ilike(pattern),
            )
        )
    statement = apply_sort(
        statement,
        sort_by=sort_by,
        sort_dir=sort_dir,
        allowed={
            "action": AuditEvent.action,
            "resource_type": AuditEvent.resource_type,
            "outcome": AuditEvent.outcome,
            "created_at": AuditEvent.created_at,
        },
        default=(AuditEvent.created_at.desc(),),
    )
    result = await paginate(db, statement, page=page, page_size=page_size)
    actor_ids = {row.actor_id for row in result.items if row.actor_id}
    users = {
        user.id: user.full_name
        for user in (await db.scalars(select(User).where(User.id.in_(actor_ids)))).all()
    }
    return Page[dict[str, Any]](
        items=[
            {
                "id": row.id,
                "actor_id": row.actor_id,
                "actor_name": users.get(row.actor_id, "System"),
                "action": row.action,
                "resource_type": row.resource_type,
                "resource_id": row.resource_id,
                "outcome": row.outcome,
                "request_id": row.request_id,
                "reason": row.reason,
                "changes": row.changes,
                "metadata": row.metadata_json,
                "created_at": row.created_at,
            }
            for row in result.items
        ],
        page=result.page,
        page_size=result.page_size,
        total=result.total,
        pages=result.pages,
    )


@router.get("/jobs", response_model=Page[dict[str, Any]])
async def jobs(
    db: DbSession,
    principal: Annotated[Principal, Depends(require_permissions("jobs.manage"))],
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 25,
    status: str | None = None,
    q: str | None = None,
    sort_by: str | None = None,
    sort_dir: Annotated[str, Query(pattern="^(asc|desc)$")] = "desc",
) -> Page[dict[str, Any]]:
    statement = select(BackgroundJob)
    if status:
        statement = statement.where(BackgroundJob.status == status)
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        statement = statement.where(
            or_(
                BackgroundJob.kind.ilike(pattern),
                BackgroundJob.error_message.ilike(pattern),
            )
        )
    statement = apply_sort(
        statement,
        sort_by=sort_by,
        sort_dir=sort_dir,
        allowed={
            "kind": BackgroundJob.kind,
            "status": BackgroundJob.status,
            "progress": BackgroundJob.progress,
            "created_at": BackgroundJob.created_at,
            "updated_at": BackgroundJob.updated_at,
            "error_message": BackgroundJob.error_message,
        },
        default=(BackgroundJob.created_at.desc(),),
    )
    result = await paginate(db, statement, page=page, page_size=page_size)
    return Page[dict[str, Any]](
        items=[
            {key: value for key, value in row.__dict__.items() if not key.startswith("_")}
            for row in result.items
        ],
        page=result.page,
        page_size=result.page_size,
        total=result.total,
        pages=result.pages,
    )
