from datetime import UTC, datetime
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Request
from sqlalchemy import delete, select

from utag_api.database import new_id
from utag_api.dependencies import (
    DbSession,
    Principal,
    event_context,
    require_mutation_permissions,
    require_permissions,
)
from utag_api.errors import ApiError
from utag_api.models import BackgroundJob, Gallery, GalleryItem, GoogleDriveConnection, MediaAsset
from utag_api.schemas.common import MessageResponse
from utag_api.schemas.domain import (
    GalleryCreate,
    GoogleDriveImportRequest,
    GoogleDriveImportResponse,
)
from utag_api.services import google_drive as drive
from utag_api.services.content import sanitize_html
from utag_api.services.deletion import (
    DeleteBlocker,
    block_delete_if_referenced,
    commit_permanent_delete,
)
from utag_api.services.events import enqueue_task, record_change
from utag_api.services.moderation import ensure_publish_permission
from utag_api.services.query import unique_slug

router = APIRouter(prefix="/galleries", tags=["galleries"])


async def gallery_data(
    db: DbSession,
    gallery: Gallery,
    items: list[GalleryItem],
    media_names: dict[UUID, str] | None = None,
) -> dict[str, Any]:
    assets: dict[UUID, MediaAsset] = {}
    if media_names is None:
        asset_ids = {item.media_asset_id for item in items}
        assets = {
            asset.id: asset
            for asset in (
                await db.scalars(select(MediaAsset).where(MediaAsset.id.in_(asset_ids)))
            ).all()
        }
        media_names = {asset.id: asset.original_filename for asset in assets.values()}
    return {
        "id": gallery.id,
        "slug": gallery.slug,
        "title": gallery.title,
        "description": sanitize_html(gallery.description),
        "external_album_url": gallery.external_album_url,
        "status": gallery.status,
        "published_at": gallery.published_at,
        "created_at": gallery.created_at,
        "updated_at": gallery.updated_at,
        "version": gallery.version,
        "items": [
            {
                "id": item.id,
                "media_asset_id": item.media_asset_id,
                "media_name": media_names.get(item.media_asset_id),
                "position": item.position,
                "caption": item.caption,
                "allow_download": item.allow_download,
                **(
                    {
                        "alt_text": asset.alt_text,
                        "credit": asset.credit,
                        "publishing_visible": asset.status == "ready" and not asset.is_private,
                    }
                    if (asset := assets.get(item.media_asset_id)) is not None
                    else {}
                ),
            }
            for item in items
        ],
    }


@router.get("")
async def list_galleries(
    db: DbSession,
    principal: Annotated[Principal, Depends(require_permissions("content.view"))],
) -> list[dict[str, Any]]:
    galleries = (await db.scalars(select(Gallery).order_by(Gallery.created_at.desc()))).all()
    gallery_ids = {gallery.id for gallery in galleries}
    all_items = list(
        (
            await db.scalars(
                select(GalleryItem)
                .where(GalleryItem.gallery_id.in_(gallery_ids))
                .order_by(GalleryItem.position)
            )
        ).all()
    )
    asset_ids = {item.media_asset_id for item in all_items}
    media_names = {
        asset.id: asset.original_filename
        for asset in (
            await db.scalars(select(MediaAsset).where(MediaAsset.id.in_(asset_ids)))
        ).all()
    }
    items_by_gallery: dict[UUID, list[GalleryItem]] = {}
    for item in all_items:
        items_by_gallery.setdefault(item.gallery_id, []).append(item)
    return [
        await gallery_data(
            db,
            gallery,
            items_by_gallery.get(gallery.id, []),
            media_names,
        )
        for gallery in galleries
    ]


@router.get("/{gallery_id}")
async def get_gallery(
    gallery_id: UUID,
    db: DbSession,
    principal: Annotated[Principal, Depends(require_permissions("content.view"))],
) -> dict[str, Any]:
    gallery = await db.get(Gallery, gallery_id)
    if gallery is None:
        raise ApiError(404, "gallery_not_found", "Gallery not found")
    items = list(
        (
            await db.scalars(
                select(GalleryItem)
                .where(GalleryItem.gallery_id == gallery.id)
                .order_by(GalleryItem.position)
            )
        ).all()
    )
    return await gallery_data(db, gallery, items)


@router.post("", status_code=201)
async def create_gallery(
    payload: GalleryCreate,
    request: Request,
    db: DbSession,
    principal: Annotated[Principal, Depends(require_mutation_permissions("content.edit"))],
) -> dict[str, Any]:
    ensure_publish_permission(principal.permissions, payload.status)
    unique_ids = list(dict.fromkeys(payload.media_asset_ids))
    assets = (
        (await db.scalars(select(MediaAsset).where(MediaAsset.id.in_(unique_ids)))).all()
        if unique_ids
        else []
    )
    if len(assets) != len(unique_ids) or any(
        asset.status != "ready" or asset.is_private or not asset.content_type.startswith("image/")
        for asset in assets
    ):
        raise ApiError(
            422,
            "gallery_media_invalid",
            "Choose only ready public images for the gallery",
        )
    gallery = Gallery(
        id=new_id(),
        slug=await unique_slug(db, Gallery, payload.title),
        title=payload.title,
        description=sanitize_html(payload.description),
        external_album_url=(
            str(payload.external_album_url) if payload.external_album_url else None
        ),
        status=payload.status,
        published_at=datetime.now(UTC) if payload.status == "published" else None,
    )
    db.add(gallery)
    await db.flush()
    blocked = set(payload.blocked_download_media_ids)
    items = [
        GalleryItem(
            id=new_id(),
            gallery_id=gallery.id,
            media_asset_id=asset_id,
            position=index,
            allow_download=asset_id not in blocked,
        )
        for index, asset_id in enumerate(unique_ids)
    ]
    db.add_all(items)
    record_change(
        db,
        context=event_context(request, principal),
        action="gallery.created",
        resource_type="gallery",
        resource_id=gallery.id,
        topic="galleries",
        payload={"gallery_id": str(gallery.id), "status": gallery.status},
    )
    await db.commit()
    return await gallery_data(db, gallery, items)


@router.put("/{gallery_id}")
async def update_gallery(
    gallery_id: UUID,
    payload: GalleryCreate,
    request: Request,
    db: DbSession,
    principal: Annotated[Principal, Depends(require_mutation_permissions("content.edit"))],
    if_match: Annotated[str | None, Header(alias="If-Match")] = None,
) -> dict[str, Any]:
    gallery = await db.get(Gallery, gallery_id)
    if gallery is None:
        raise ApiError(404, "gallery_not_found", "Gallery not found")
    if if_match != f'"{gallery.version}"':
        raise ApiError(412, "version_conflict", "Refresh this gallery before saving")
    ensure_publish_permission(principal.permissions, payload.status)
    unique_ids = list(dict.fromkeys(payload.media_asset_ids))
    assets = (
        (await db.scalars(select(MediaAsset).where(MediaAsset.id.in_(unique_ids)))).all()
        if unique_ids
        else []
    )
    if len(assets) != len(unique_ids) or any(
        asset.status != "ready" or asset.is_private or not asset.content_type.startswith("image/")
        for asset in assets
    ):
        raise ApiError(
            422,
            "gallery_media_invalid",
            "Choose only ready public images for the gallery",
        )
    gallery.title = payload.title
    gallery.description = sanitize_html(payload.description)
    gallery.external_album_url = (
        str(payload.external_album_url) if payload.external_album_url else None
    )
    if gallery.status != "published" and payload.status == "published":
        gallery.published_at = datetime.now(UTC)
    gallery.status = payload.status
    gallery.version += 1
    await db.execute(delete(GalleryItem).where(GalleryItem.gallery_id == gallery.id))
    blocked = set(payload.blocked_download_media_ids)
    items = [
        GalleryItem(
            id=new_id(),
            gallery_id=gallery.id,
            media_asset_id=asset_id,
            position=index,
            allow_download=asset_id not in blocked,
        )
        for index, asset_id in enumerate(unique_ids)
    ]
    db.add_all(items)
    record_change(
        db,
        context=event_context(request, principal),
        action="gallery.updated",
        resource_type="gallery",
        resource_id=gallery.id,
        topic="galleries",
        payload={"gallery_id": str(gallery.id), "status": gallery.status},
    )
    await db.commit()
    return await gallery_data(db, gallery, items)


@router.delete("/{gallery_id}", response_model=MessageResponse)
async def archive_gallery(
    gallery_id: UUID,
    request: Request,
    db: DbSession,
    principal: Annotated[Principal, Depends(require_mutation_permissions("content.publish"))],
) -> MessageResponse:
    gallery = await db.get(Gallery, gallery_id)
    if gallery is None:
        raise ApiError(404, "gallery_not_found", "Gallery not found")
    gallery.status = "archived"
    gallery.version += 1
    record_change(
        db,
        context=event_context(request, principal),
        action="gallery.archived",
        resource_type="gallery",
        resource_id=gallery.id,
        topic="galleries",
        payload={"gallery_id": str(gallery.id)},
    )
    await db.commit()
    return MessageResponse(message="Gallery archived")


@router.delete("/{gallery_id}/permanent", response_model=MessageResponse)
async def delete_gallery_permanently(
    gallery_id: UUID,
    request: Request,
    db: DbSession,
    principal: Annotated[
        Principal,
        Depends(require_mutation_permissions("records.delete", "content.publish")),
    ],
) -> MessageResponse:
    gallery = await db.get(Gallery, gallery_id, with_for_update=True)
    if gallery is None:
        raise ApiError(404, "gallery_not_found", "Gallery not found")
    imports = list(
        (
            await db.scalars(
                select(BackgroundJob).where(
                    BackgroundJob.kind == "gallery.google_drive_import",
                    BackgroundJob.status.in_({"queued", "running"}),
                )
            )
        ).all()
    )
    pending_imports = sum(
        1 for job in imports if str(job.input_json.get("gallery_id")) == str(gallery.id)
    )
    block_delete_if_referenced(
        "gallery",
        [DeleteBlocker("active Google Drive import", pending_imports)],
        guidance="Wait for the import to finish before deleting this gallery",
    )
    # Gallery items are links owned by the gallery; shared media assets are retained.
    await db.execute(delete(GalleryItem).where(GalleryItem.gallery_id == gallery.id))
    record_change(
        db,
        context=event_context(request, principal),
        action="gallery.deleted",
        resource_type="gallery",
        resource_id=gallery.id,
        topic="galleries",
        payload={"gallery_id": str(gallery.id), "slug": gallery.slug},
    )
    await db.delete(gallery)
    await commit_permanent_delete(db, "gallery")
    return MessageResponse(message="Gallery deleted permanently")


@router.post("/{gallery_id}/import/google-drive", response_model=GoogleDriveImportResponse)
async def import_gallery_from_google_drive(
    gallery_id: UUID,
    payload: GoogleDriveImportRequest,
    request: Request,
    db: DbSession,
    principal: Annotated[Principal, Depends(require_mutation_permissions("content.edit"))],
) -> GoogleDriveImportResponse:
    drive.require_google_drive_configured()
    gallery = await db.get(Gallery, gallery_id)
    if gallery is None:
        raise ApiError(404, "gallery_not_found", "Gallery not found")
    connection = await db.scalar(
        select(GoogleDriveConnection).where(GoogleDriveConnection.user_id == principal.user.id)
    )
    if connection is None:
        raise ApiError(
            409,
            "google_drive_not_connected",
            "Connect Google Drive before importing a folder",
        )
    folder_id = drive.parse_drive_folder_id(payload.folder_url)
    job = BackgroundJob(
        id=new_id(),
        owner_id=principal.user.id,
        kind="gallery.google_drive_import",
        status="queued",
        progress=0,
        input_json={
            "gallery_id": str(gallery.id),
            "folder_id": folder_id,
            "folder_url": payload.folder_url.strip(),
            "connection_id": str(connection.id),
        },
        result_json={},
    )
    db.add(job)
    record_change(
        db,
        context=event_context(request, principal),
        action="gallery.google_drive_import.queued",
        resource_type="gallery",
        resource_id=gallery.id,
        topic="galleries",
        payload={"gallery_id": str(gallery.id), "job_id": str(job.id), "folder_id": folder_id},
    )
    enqueue_task(
        db,
        task_name="utag.imports.google_drive_folder",
        aggregate_type="background_job",
        aggregate_id=job.id,
        args=[str(job.id)],
        queue="imports",
    )
    await db.commit()
    return GoogleDriveImportResponse(job_id=job.id)
