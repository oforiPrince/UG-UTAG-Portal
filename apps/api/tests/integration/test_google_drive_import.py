import asyncio
import hashlib
import io
from datetime import UTC, datetime
from uuid import UUID, uuid4

import pytest
from PIL import Image
from sqlalchemy import select

from utag_api.config import Settings, get_settings
from utag_api.database import new_id
from utag_api.models import (
    BackgroundJob,
    Gallery,
    GalleryItem,
    GoogleDriveConnection,
    MediaAsset,
    MediaVariant,
    Session,
    User,
)
from utag_api.security import encrypt_text
from utag_api.services.google_drive import DriveFile, sign_oauth_state
from utag_api.services.storage import quarantine_key
from utag_api.worker import tasks


async def _login(client):  # type: ignore[no-untyped-def]
    response = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.edu.gh", "password": "StrongPassword123"},
    )
    assert response.status_code == 200
    return {"X-CSRF-Token": response.json()["csrf_token"]}


def _configure_google(monkeypatch) -> Settings:  # type: ignore[no-untyped-def]
    settings = Settings(
        _env_file=None,
        google_oauth_client_id="test-client-id",
        google_oauth_client_secret="test-client-secret-value",  # noqa: S106
        app_secret_key="session-secret-with-more-than-32-characters",  # noqa: S106
        field_encryption_key_version="v1",
        field_encryption_keys={"v1": "field-secret-with-more-than-32-characters"},
    )
    monkeypatch.setattr("utag_api.config.get_settings", lambda: settings)
    monkeypatch.setattr("utag_api.services.google_drive.get_settings", lambda: settings)
    monkeypatch.setattr("utag_api.routers.integrations_google_drive.get_settings", lambda: settings)
    get_settings.cache_clear()
    return settings


async def _logged_in_identity(session_factory):  # type: ignore[no-untyped-def]
    async with session_factory() as session:
        row = (
            await session.execute(
                select(User, Session)
                .join(Session, Session.user_id == User.id)
                .where(User.email == "admin@example.edu.gh")
                .order_by(Session.created_at.desc())
                .limit(1)
            )
        ).one()
        return row


@pytest.mark.asyncio
async def test_google_drive_status_unconfigured(client) -> None:  # type: ignore[no-untyped-def]
    await _login(client)
    response = await client.get("/api/v1/integrations/google-drive/status")
    assert response.status_code == 200
    payload = response.json()
    assert payload["configured"] is False
    assert payload["connected"] is False


@pytest.mark.asyncio
async def test_google_drive_import_requires_configuration(client) -> None:  # type: ignore[no-untyped-def]
    headers = await _login(client)
    create = await client.post(
        "/api/v1/galleries",
        headers=headers,
        json={
            "title": "Drive import gallery",
            "status": "draft",
        },
    )
    assert create.status_code == 201
    gallery_id = create.json()["id"]
    response = await client.post(
        f"/api/v1/galleries/{gallery_id}/import/google-drive",
        headers=headers,
        json={
            "folder_url": (
                "https://drive.google.com/drive/folders/12OsdYhfgIBs5XXbheCEP5S44A3Fp9a-S"
            )
        },
    )
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "google_drive_not_configured"


@pytest.mark.asyncio
async def test_google_drive_callback_rejects_another_session(
    client, session_factory, monkeypatch
) -> None:  # type: ignore[no-untyped-def]
    _configure_google(monkeypatch)
    await _login(client)
    user, _ = await _logged_in_identity(session_factory)
    state = sign_oauth_state(
        user_id=user.id,
        session_id=uuid4(),
        nonce="session-bound-state",
    )

    response = await client.get(
        "/api/v1/integrations/google-drive/callback",
        params={"code": "unused-code", "state": state},
        follow_redirects=False,
    )

    assert response.status_code == 302
    assert response.headers["location"].endswith("/dashboard/galleries?drive=error")
    async with session_factory() as session:
        connection = await session.scalar(
            select(GoogleDriveConnection).where(GoogleDriveConnection.user_id == user.id)
        )
        assert connection is None
    get_settings.cache_clear()


@pytest.mark.asyncio
async def test_google_drive_callback_stores_current_users_connection(
    client, session_factory, monkeypatch
) -> None:  # type: ignore[no-untyped-def]
    _configure_google(monkeypatch)
    await _login(client)
    user, portal_session = await _logged_in_identity(session_factory)
    state = sign_oauth_state(
        user_id=user.id,
        session_id=portal_session.id,
        nonce="session-bound-state",
    )

    async def exchange(_code: str) -> dict[str, object]:
        return {
            "access_token": "google-access-token",
            "refresh_token": "google-refresh-token",
            "expires_in": 3600,
            "scope": "openid email https://www.googleapis.com/auth/drive.readonly",
        }

    async def userinfo(_access_token: str) -> dict[str, object]:
        return {"sub": "google-sub-current-user", "email": "editor@gmail.com"}

    monkeypatch.setattr(
        "utag_api.routers.integrations_google_drive.drive.exchange_code_for_tokens",
        exchange,
    )
    monkeypatch.setattr(
        "utag_api.routers.integrations_google_drive.drive.fetch_userinfo",
        userinfo,
    )

    response = await client.get(
        "/api/v1/integrations/google-drive/callback",
        params={"code": "valid-code", "state": state},
        follow_redirects=False,
    )

    assert response.status_code == 302
    assert response.headers["location"].endswith("/dashboard/galleries?drive=connected")
    async with session_factory() as session:
        connection = await session.scalar(
            select(GoogleDriveConnection).where(GoogleDriveConnection.user_id == user.id)
        )
        assert connection is not None
        assert connection.google_sub == "google-sub-current-user"
        assert connection.google_email == "editor@gmail.com"
        assert connection.access_token_encrypted != b"google-access-token"
        assert connection.refresh_token_encrypted != b"google-refresh-token"
    get_settings.cache_clear()


@pytest.mark.asyncio
async def test_google_drive_import_requires_connection(client, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    _configure_google(monkeypatch)
    headers = await _login(client)
    create = await client.post(
        "/api/v1/galleries",
        headers=headers,
        json={
            "title": "Needs Drive connection",
            "status": "draft",
            "external_album_url": (
                "https://drive.google.com/drive/folders/12OsdYhfgIBs5XXbheCEP5S44A3Fp9a-S"
            ),
        },
    )
    assert create.status_code == 201
    gallery_id = create.json()["id"]

    status = await client.get("/api/v1/integrations/google-drive/status")
    assert status.status_code == 200
    assert status.json()["configured"] is True
    assert status.json()["connected"] is False

    response = await client.post(
        f"/api/v1/galleries/{gallery_id}/import/google-drive",
        headers=headers,
        json={
            "folder_url": (
                "https://drive.google.com/drive/folders/12OsdYhfgIBs5XXbheCEP5S44A3Fp9a-S"
            )
        },
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "google_drive_not_connected"
    get_settings.cache_clear()


@pytest.mark.asyncio
async def test_google_drive_import_queues_job(client, session_factory, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    _configure_google(monkeypatch)
    headers = await _login(client)

    async with session_factory() as session:
        user = await session.scalar(select(User).where(User.email == "admin@example.edu.gh"))
        assert user is not None
        access = encrypt_text("access-token")
        refresh = encrypt_text("refresh-token")
        assert access and refresh
        session.add(
            GoogleDriveConnection(
                id=new_id(),
                user_id=user.id,
                google_sub="google-sub-1",
                google_email="admin@gmail.com",
                access_token_encrypted=access,
                refresh_token_encrypted=refresh,
                token_expires_at=datetime.now(UTC),
                scopes="https://www.googleapis.com/auth/drive.readonly",
            )
        )
        await session.commit()

    create = await client.post(
        "/api/v1/galleries",
        headers=headers,
        json={
            "title": "Import queue gallery",
            "status": "draft",
            "external_album_url": (
                "https://drive.google.com/drive/folders/12OsdYhfgIBs5XXbheCEP5S44A3Fp9a-S"
            ),
        },
    )
    assert create.status_code == 201
    gallery_id = create.json()["id"]

    response = await client.post(
        f"/api/v1/galleries/{gallery_id}/import/google-drive",
        headers=headers,
        json={
            "folder_url": (
                "https://drive.google.com/drive/folders/12OsdYhfgIBs5XXbheCEP5S44A3Fp9a-S"
            )
        },
    )
    assert response.status_code == 200
    job_id = response.json()["job_id"]
    assert job_id

    job_response = await client.get(f"/api/v1/jobs/{job_id}")
    assert job_response.status_code == 200
    assert job_response.json()["kind"] == "gallery.google_drive_import"
    assert job_response.json()["status"] == "queued"

    async with session_factory() as session:
        job = await session.get(BackgroundJob, UUID(job_id))
        assert job is not None
        assert job.input_json["folder_id"] == "12OsdYhfgIBs5XXbheCEP5S44A3Fp9a-S"
        gallery = await session.get(Gallery, UUID(gallery_id))
        assert gallery is not None

    get_settings.cache_clear()


@pytest.mark.asyncio
async def test_google_drive_import_only_counts_new_attachments_toward_the_limit(
    session_factory, monkeypatch
) -> None:  # type: ignore[no-untyped-def]
    gallery_id, connection_id, job_id = new_id(), new_id(), new_id()
    photo = DriveFile(id="new-photo", name="new.jpg", mime_type="image/jpeg", size=3)
    async with session_factory() as session:
        owner_id = await session.scalar(select(User.id))
        original = MediaAsset(
            id=new_id(),
            storage_key="original.jpg",
            original_filename="original.jpg",
            content_type="image/jpeg",
            byte_size=3,
            sha256=hashlib.sha256(b"old").hexdigest(),
            status="ready",
            is_private=False,
        )
        extra = MediaAsset(
            id=new_id(),
            storage_key=photo.name,
            original_filename=photo.name,
            content_type=photo.mime_type,
            byte_size=photo.size,
            sha256=hashlib.sha256(b"new").hexdigest(),
            status="ready",
            is_private=False,
        )
        session.add_all(
            [
                Gallery(id=gallery_id, slug="large-gallery", title="Large gallery"),
                GoogleDriveConnection(
                    id=connection_id,
                    user_id=owner_id,
                    google_sub="test-google-sub",
                    google_email="editor@example.com",
                    access_token_encrypted=b"unused",
                    refresh_token_encrypted=b"unused",
                    token_expires_at=datetime.now(UTC),
                    scopes="",
                ),
                BackgroundJob(
                    id=job_id,
                    owner_id=owner_id,
                    kind="gallery.google_drive_import",
                    status="queued",
                    input_json={
                        "connection_id": str(connection_id),
                        "folder_id": "large-folder",
                        "gallery_id": str(gallery_id),
                    },
                ),
                original,
                extra,
            ]
        )
        await session.flush()
        session.add_all(
            GalleryItem(gallery_id=gallery_id, media_asset_id=original.id, position=position)
            for position in range(500)
        )
        await session.commit()

    async def access_token(_connection: GoogleDriveConnection) -> str:
        return "test-token"

    async def list_images(
        _access_token: str, _folder_id: str, *, max_bytes: int
    ) -> tuple[list[DriveFile], list[DriveFile]]:
        original = DriveFile(id="existing", name="existing.jpg", mime_type="image/jpeg", size=3)
        return [original, photo], []

    async def download(_access_token: str, file_id: str, *, max_bytes: int) -> bytes:
        return b"new" if file_id == photo.id else b"old"

    monkeypatch.setattr(tasks, "MAX_GALLERY_IMAGES", 501)
    monkeypatch.setattr(tasks, "SessionFactory", session_factory)
    monkeypatch.setattr(tasks, "s3_client", lambda: None)
    monkeypatch.setattr(tasks.drive, "ensure_access_token", access_token)
    monkeypatch.setattr(tasks.drive, "list_importable_images", list_images)
    monkeypatch.setattr(tasks.drive, "download_file", download)

    await tasks._import_google_drive_folder(job_id)

    async with session_factory() as session:
        job = await session.get(BackgroundJob, job_id)
        added_item = await session.scalar(
            select(GalleryItem).where(
                GalleryItem.gallery_id == gallery_id, GalleryItem.position == 500
            )
        )
        assert job is not None
        assert job.status == "completed"
        assert job.result_json["listed"] == 2
        assert job.result_json["skipped_capacity"] == 0
        assert job.result_json["attached"] == 1
        assert added_item is not None
        assert added_item.media_asset_id == extra.id


@pytest.mark.asyncio
async def test_processed_photo_variant_points_to_published_original(
    session_factory, monkeypatch
) -> None:  # type: ignore[no-untyped-def]
    from unittest.mock import Mock

    source = io.BytesIO()
    Image.new("RGB", (32, 32)).save(source, format="JPEG")
    content = source.getvalue()
    asset_id = new_id()
    async with session_factory() as session:
        session.add(
            MediaAsset(
                id=asset_id,
                storage_key=quarantine_key(asset_id, "photo.jpg"),
                original_filename="photo.jpg",
                content_type="image/jpeg",
                byte_size=len(content),
                sha256=hashlib.sha256(content).hexdigest(),
                status="scanning",
            )
        )
        await session.commit()

    storage = Mock()
    storage.get_object.return_value = {"Body": io.BytesIO(content)}
    monkeypatch.setattr(tasks, "SessionFactory", session_factory)
    monkeypatch.setattr(tasks, "s3_client", lambda: storage)
    monkeypatch.setattr(tasks, "_clamav_scan", lambda _source: None)

    await asyncio.to_thread(tasks.process_media, str(asset_id))

    async with session_factory() as session:
        asset = await session.get(MediaAsset, asset_id)
        original = await session.scalar(
            select(MediaVariant).where(
                MediaVariant.asset_id == asset_id, MediaVariant.variant == "original"
            )
        )
        assert asset is not None
        assert asset.status == "ready"
        assert original is not None
        assert original.storage_key == asset.storage_key == f"media/{asset_id}/photo.jpg"
