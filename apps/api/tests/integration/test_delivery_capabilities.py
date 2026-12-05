from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock
from uuid import UUID

import pytest
from httpx import AsyncClient
from pydantic import SecretStr
from sqlalchemy import delete, select

from utag_api.config import get_settings
from utag_api.database import new_id
from utag_api.errors import ApiError
from utag_api.models import (
    AuditEvent,
    EmailConfiguration,
    Permission,
    User,
    UserPermissionGrant,
    UserRole,
)
from utag_api.security import hash_password
from utag_api.services.delivery import (
    EMAIL_CONFIGURATION_ID,
    delivery_available,
    email_delivery_enabled,
    public_capabilities,
    require_email_delivery,
    sms_delivery_enabled,
)


def test_capabilities_reflect_smtp_configuration() -> None:
    assert public_capabilities(
        SimpleNamespace(
            smtp_host="smtp.example.org",
            smtp_username="utag@example.org",
            smtp_password=SimpleNamespace(get_secret_value=lambda: "secret"),
        )
    ) == {
        "email_delivery": True,
        "sms_delivery": False,
    }
    assert public_capabilities(
        SimpleNamespace(smtp_host=None, smtp_username=None, smtp_password=None)
    ) == {
        "email_delivery": False,
        "sms_delivery": False,
    }
    assert public_capabilities(
        SimpleNamespace(
            smtp_host="smtp.gmail.com",
            smtp_username="",
            smtp_password=SimpleNamespace(get_secret_value=lambda: ""),
        )
    ) == {
        "email_delivery": False,
        "sms_delivery": False,
    }
    assert email_delivery_enabled(
        SimpleNamespace(
            smtp_host="smtp.example.org",
            smtp_username="utag@example.org",
            smtp_password=SimpleNamespace(get_secret_value=lambda: "secret"),
        )
    )
    assert not email_delivery_enabled(
        SimpleNamespace(smtp_host=None, smtp_username=None, smtp_password=None)
    )
    assert not email_delivery_enabled(
        SimpleNamespace(
            smtp_host="smtp.gmail.com",
            smtp_username="",
            smtp_password=SimpleNamespace(get_secret_value=lambda: ""),
        )
    )
    assert not sms_delivery_enabled(SimpleNamespace(smtp_host="smtp.example.org"))
    assert delivery_available(
        SimpleNamespace(
            smtp_host="smtp.example.org",
            smtp_username="utag@example.org",
            smtp_password=SimpleNamespace(get_secret_value=lambda: "secret"),
        )
    )
    assert not delivery_available(
        SimpleNamespace(smtp_host=None, smtp_username=None, smtp_password=None)
    )


def test_require_email_delivery_raises_when_disabled(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setattr(
        "utag_api.services.delivery.get_settings",
        lambda: SimpleNamespace(smtp_host=None, smtp_username=None, smtp_password=None),
    )
    with pytest.raises(ApiError) as raised:
        require_email_delivery()
    assert raised.value.status_code == 503
    assert raised.value.code == "email_delivery_disabled"


async def test_public_capabilities_endpoint(
    client: AsyncClient, monkeypatch
) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setattr(
        "utag_api.services.delivery.get_settings",
        lambda: SimpleNamespace(
            smtp_host="smtp.example.org",
            smtp_username="utag@example.org",
            smtp_password=SimpleNamespace(get_secret_value=lambda: "secret"),
        ),
    )
    response = await client.get("/api/v1/public/capabilities")
    assert response.status_code == 200
    assert response.json() == {"email_delivery": True, "sms_delivery": False}

    monkeypatch.setattr(
        "utag_api.services.delivery.get_settings",
        lambda: SimpleNamespace(smtp_host=None, smtp_username=None, smtp_password=None),
    )
    disabled = await client.get("/api/v1/public/capabilities")
    assert disabled.status_code == 200
    assert disabled.json() == {"email_delivery": False, "sms_delivery": False}


async def test_admin_saves_email_credentials_and_sends_a_test_to_their_account(
    client: AsyncClient, session_factory, monkeypatch: pytest.MonkeyPatch
) -> None:  # type: ignore[no-untyped-def]
    endpoint = "/api/v1/admin/integrations/email"
    assert (await client.get(endpoint)).status_code == 401
    deployment = get_settings().model_copy(
        update={
            "smtp_host": "relay.example.org",
            "smtp_port": 587,
            "smtp_use_tls": True,
            "smtp_username": None,
            "smtp_password": None,
        }
    )
    monkeypatch.setattr("utag_api.routers.admin.get_settings", lambda: deployment)
    monkeypatch.setattr("utag_api.services.delivery.get_settings", lambda: deployment)
    smtp = MagicMock()
    monkeypatch.setattr("utag_api.services.delivery.smtplib.SMTP", smtp)
    async_limit = AsyncMock()
    monkeypatch.setattr("utag_api.routers.admin.enforce_rate_limit", async_limit)
    signed_in = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.edu.gh", "password": "StrongPassword123"},
    )
    assert signed_in.status_code == 200
    csrf = {"X-CSRF-Token": signed_in.json()["csrf_token"]}
    initial = await client.get(endpoint)
    assert initial.json()["relay_ready"] is True
    assert initial.json()["configured"] is False

    sender = {"sender_name": "UG UTAG", "sender_email": "portal@example.org"}
    credentials = {"username": "smtp-fixture-user", "password": "smtp-fixture-secret"}
    assert (await client.put(endpoint, json={**sender, **credentials})).status_code == 403
    assert (await client.put(endpoint, headers=csrf, json=sender)).status_code == 422
    saved = await client.put(endpoint, headers=csrf, json={**sender, **credentials})
    assert saved.status_code == 200, saved.json()
    assert saved.json()["configured"] is True
    assert "username" not in saved.json() and "password" not in saved.json()
    assert "smtp-fixture" not in (await client.get(endpoint)).text
    assert "smtp-fixture" not in (await client.get("/api/v1/admin/settings")).text
    assert (await client.get("/api/v1/public/capabilities")).json() == {
        "email_delivery": True, "sms_delivery": False,
    }
    assert (await client.get("/api/v1/admin/integrations/status")).json()["email_delivery"]
    updated = await client.put(
        endpoint, headers=csrf, json={**sender, "sender_name": "Secretariat"}
    )
    assert updated.status_code == 200
    assert updated.json()["configured"] is True

    assert (await client.post(f"{endpoint}/test")).status_code == 403
    sent = await client.post(
        f"{endpoint}/test", headers=csrf, json={"recipient": "somebody-else@example.org"}
    )
    assert sent.status_code == 200, sent.json()
    smtp.assert_called_once_with("relay.example.org", 587, timeout=8)
    connection = smtp.return_value.__enter__.return_value
    connection.login.assert_called_once_with(credentials["username"], credentials["password"])
    assert connection.starttls.call_args.kwargs["context"].check_hostname
    message = connection.send_message.call_args.args[0]
    assert str(message["From"]) == "Secretariat <portal@example.org>"
    assert str(message["To"]) == "admin@example.edu.gh"
    async_limit.assert_awaited_once()

    connection.send_message.side_effect = OSError("provider returned confidential diagnostics")
    rejected = await client.post(f"{endpoint}/test", headers=csrf)
    assert rejected.status_code == 502
    assert rejected.json()["error"]["code"] == "test_email_failed"
    assert "confidential diagnostics" not in rejected.text

    async with session_factory() as session:
        row = await session.get(EmailConfiguration, EMAIL_CONFIGURATION_ID)
        assert row is not None and row.credentials_encrypted
        assert b"smtp-fixture" not in row.credentials_encrypted
        audit = await session.scalars(
            select(AuditEvent).where(AuditEvent.resource_id == EMAIL_CONFIGURATION_ID)
        )
        assert sorted(entry.action for entry in audit) == [
            "integration.email.test_sent", "integration.email.updated", "integration.email.updated",
        ]


async def test_admin_integration_status_requires_settings_access(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch, session_factory
) -> None:  # type: ignore[no-untyped-def]
    endpoint = "/api/v1/admin/integrations/status"
    assert (await client.get(endpoint)).status_code == 401
    login = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.edu.gh", "password": "StrongPassword123"},
    )
    assert login.status_code == 200
    user_id = UUID(login.json()["user"]["id"])
    async with session_factory() as session:
        await session.execute(delete(UserRole).where(UserRole.user_id == user_id))
        await session.commit()
    assert (await client.get(endpoint)).status_code == 403
    assert (await client.get("/api/v1/admin/integrations/email")).status_code == 403

    async with session_factory() as session:
        permission = await session.scalar(
            select(Permission).where(Permission.key == "settings.manage")
        )
        assert permission is not None
        session.add(
            UserPermissionGrant(
                id=new_id(),
                user_id=user_id,
                permission_id=permission.id,
                granted_by_id=user_id,
                granted_at=datetime.now(UTC),
            )
        )
        await session.commit()

    assert (await client.get("/api/v1/admin/integrations/email")).status_code == 403

    configured = get_settings().model_copy(
        update={
            "smtp_host": "smtp.fixture.example",
            "smtp_username": "fixture-user",
            "smtp_password": SecretStr("mail-fixture"),
            "google_oauth_client_id": "drive-fixture",
            "google_oauth_client_secret": SecretStr("drive-fixture-secret"),
            "field_encryption_key_version": "v1",
            "field_encryption_keys": {"v1": "fixture-key"},
        }
    )
    monkeypatch.setattr("utag_api.routers.admin.get_settings", lambda: configured)
    status = await client.get(endpoint)
    assert status.status_code == 200
    assert status.headers["cache-control"] == "no-store"
    assert status.json() == {
        "email_delivery": True,
        "sms_delivery": False,
        "google_drive": True,
    }

    disabled = configured.model_copy(
        update={"smtp_password": None, "google_oauth_client_secret": None}
    )
    monkeypatch.setattr("utag_api.routers.admin.get_settings", lambda: disabled)
    status = await client.get(endpoint)
    assert status.status_code == 200
    assert status.json() == {
        "email_delivery": False,
        "sms_delivery": False,
        "google_drive": False,
    }


async def test_forgot_password_and_credential_actions_require_email(
    client: AsyncClient, monkeypatch, session_factory
) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setattr(
        "utag_api.services.delivery.get_settings",
        lambda: SimpleNamespace(smtp_host=None, smtp_username=None, smtp_password=None),
    )
    forgot = await client.post(
        "/api/v1/auth/forgot-password",
        json={"email": "admin@example.edu.gh"},
    )
    assert forgot.status_code == 503
    assert forgot.json()["error"]["code"] == "email_delivery_disabled"

    login = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.edu.gh", "password": "StrongPassword123"},
    )
    headers = {"X-CSRF-Token": login.json()["csrf_token"]}
    created = await client.post(
        "/api/v1/members",
        headers=headers,
        json={
            "email": "temp.pass@example.edu.gh",
            "staff_id": "UGTEMP01",
            "title": "Dr.",
            "other_name": "Kojo",
            "surname": "Mensah",
            "roles": ["member"],
            "send_invitation": True,
        },
    )
    assert created.status_code == 201
    body = created.json()
    assert body["status"] == "active"
    assert body["must_change_password"] is True
    member_id = body["id"]

    access = await client.post(
        f"/api/v1/members/{member_id}/access-link",
        headers=headers,
    )
    assert access.status_code == 503

    # Change the password away from staff ID, then reset without email.
    async with session_factory() as session:
        member = await session.get(User, UUID(member_id))
        assert member is not None
        member.password_hash = hash_password("ChangedPass123!")
        member.must_change_password = False
        member.email_verified = True
        await session.commit()

    reset = await client.post(
        f"/api/v1/members/{member_id}/password-reset",
        headers=headers,
    )
    assert reset.status_code == 200
    assert "staff ID" in reset.json()["message"]

    signed_in = await client.post(
        "/api/v1/auth/login",
        json={"email": "temp.pass@example.edu.gh", "password": "UGTEMP01"},
    )
    assert signed_in.status_code == 200
    assert signed_in.json()["user"]["must_change_password"] is True

    old_password = await client.post(
        "/api/v1/auth/login",
        json={"email": "temp.pass@example.edu.gh", "password": "ChangedPass123!"},
    )
    assert old_password.status_code == 401

    # Unverified active members can still be force-reset by an administrator.
    async with session_factory() as session:
        member = await session.get(User, UUID(member_id))
        assert member is not None
        member.password_hash = hash_password("AnotherPass123!")
        member.must_change_password = False
        member.email_verified = False
        await session.commit()

    # The temporary-member login above replaced the test client's session cookie.
    # Restore the administrator identity before exercising an administrator action.
    admin_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.edu.gh", "password": "StrongPassword123"},
    )
    assert admin_login.status_code == 200
    headers = {"X-CSRF-Token": admin_login.json()["csrf_token"]}

    unverified_reset = await client.post(
        f"/api/v1/members/{member_id}/password-reset",
        headers=headers,
    )
    assert unverified_reset.status_code == 200
    assert "staff ID" in unverified_reset.json()["message"]

    unverified_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "temp.pass@example.edu.gh", "password": "UGTEMP01"},
    )
    assert unverified_login.status_code == 200
    assert unverified_login.json()["user"]["must_change_password"] is True


async def test_create_member_without_staff_id_fails_when_email_off(
    client: AsyncClient, monkeypatch
) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setattr(
        "utag_api.services.delivery.get_settings",
        lambda: SimpleNamespace(smtp_host=None, smtp_username=None, smtp_password=None),
    )
    login = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.edu.gh", "password": "StrongPassword123"},
    )
    headers = {"X-CSRF-Token": login.json()["csrf_token"]}
    created = await client.post(
        "/api/v1/members",
        headers=headers,
        json={
            "email": "missing.staff@example.edu.gh",
            "title": "Dr.",
            "other_name": "Ama",
            "surname": "Boateng",
            "roles": ["member"],
            "send_invitation": False,
        },
    )
    assert created.status_code == 422
    assert created.json()["error"]["code"] == "staff_id_required"
