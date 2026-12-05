from types import SimpleNamespace

from httpx import AsyncClient

from utag_api.database import new_id
from utag_api.models import MediaAsset, MediaVariant


async def test_library_filters_before_pagination_and_serves_thumbnails(
    client: AsyncClient, session_factory, monkeypatch
) -> None:  # type: ignore[no-untyped-def]
    async with session_factory() as session:
        assets = []
        for filename, content_type, private, status in (
            ("Campus.jpg", "image/jpeg", False, "ready"),
            ("Campus gate.png", "image/png", False, "ready"),
            ("Campus private.jpg", "image/jpeg", True, "ready"),
            ("Campus guide.pdf", "application/pdf", False, "ready"),
            ("Campus pending.jpg", "image/jpeg", False, "quarantined"),
        ):
            asset_id = new_id()
            assets.append(
                MediaAsset(
                    id=asset_id,
                    storage_key=f"media/{asset_id}/{filename}",
                    original_filename=filename,
                    content_type=content_type,
                    byte_size=10,
                    sha256="a" * 64,
                    status=status,
                    is_private=private,
                )
            )
        session.add_all(assets)
        await session.flush()
        thumbnail_key = f"media/{assets[0].id}/variants/w480.webp"
        session.add(
            MediaVariant(
                id=new_id(),
                asset_id=assets[0].id,
                variant="w480",
                storage_key=thumbnail_key,
                content_type="image/webp",
                byte_size=10,
                sha256="b" * 64,
            )
        )
        await session.commit()

    assert (await client.get("/api/v1/media?kind=image")).status_code == 401
    login = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.edu.gh", "password": "StrongPassword123"},
    )
    assert login.status_code == 200

    images = "/api/v1/media?status=ready&kind=image&is_private=false&q=campus&page_size=1"
    first = await client.get(images)
    second = await client.get(f"{images}&page=2")
    assert first.status_code == second.status_code == 200
    assert first.json()["total"] == second.json()["total"] == 2
    assert {first.json()["items"][0]["id"], second.json()["items"][0]["id"]} == {
        str(assets[0].id),
        str(assets[1].id),
    }
    documents = await client.get("/api/v1/media?status=ready&kind=document&q=campus")
    assert documents.status_code == 200
    assert [item["id"] for item in documents.json()["items"]] == [str(assets[3].id)]
    assert (await client.get("/api/v1/media?kind=video")).status_code == 422

    def get_object(*, Bucket, Key):  # type: ignore[no-untyped-def]
        return {"Body": SimpleNamespace(iter_chunks=lambda **_: iter([Key.encode()]))}

    monkeypatch.setattr(
        "utag_api.routers.media.s3_client", lambda: SimpleNamespace(get_object=get_object)
    )
    thumbnail = await client.get(f"/api/v1/media/{assets[0].id}/content?v=w480")
    assert thumbnail.status_code == 200
    assert thumbnail.headers["content-type"] == "image/webp"
    assert thumbnail.headers["cache-control"] == "private, no-store"
    assert thumbnail.text == thumbnail_key
    fallback = await client.get(f"/api/v1/media/{assets[1].id}/content?v=w480")
    assert fallback.status_code == 200
    assert fallback.headers["content-type"] == "image/png"
    assert fallback.text == assets[1].storage_key
