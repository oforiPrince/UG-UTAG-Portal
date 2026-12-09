from datetime import UTC, datetime, timedelta
from hashlib import sha256
from types import SimpleNamespace

import pytest

from utag_api.database import new_id
from utag_api.models import FeatureFlag, Gallery, GalleryItem, MediaAsset, MediaVariant
from utag_api.routers import public


@pytest.mark.asyncio
async def test_home_rotates_public_gallery_previews(client, session_factory, monkeypatch) -> None:
    end_of_day = datetime(2026, 12, 9, 23, 59, tzinfo=UTC)
    clock = end_of_day
    monkeypatch.setattr(public, "datetime", SimpleNamespace(now=lambda tz: clock.astimezone(tz)))

    albums = {
        slug: Gallery(
            id=new_id(), slug=slug, title=slug.title(), status=status, published_at=end_of_day
        )
        for slug, status in (
            ("get-together", "published"),
            ("congress", "published"),
            ("website-launch", "published"),
            ("unavailable", "published"),
            ("draft", "draft"),
        )
    }
    photo_digests: dict[str, str] = {}
    async with session_factory() as db:
        db.add_all(albums.values())
        await db.flush()

        def add_photo(
            slug: str,
            position: int,
            content: str,
            *,
            private: bool = False,
            status: str = "ready",
            preview: bool = True,
        ) -> None:
            asset_id = new_id()
            digest = sha256(content.encode()).hexdigest()
            photo_digests[str(asset_id)] = digest
            db.add_all(
                [
                    MediaAsset(
                        id=asset_id,
                        original_filename=f"{content}.jpg",
                        storage_key=f"media/{asset_id}/original.jpg",
                        content_type="image/jpeg",
                        byte_size=100,
                        sha256=digest,
                        is_private=private,
                        status=status,
                    ),
                    GalleryItem(
                        gallery_id=albums[slug].id, media_asset_id=asset_id, position=position
                    ),
                ]
            )
            if preview:
                db.add(
                    MediaVariant(
                        asset_id=asset_id,
                        variant="w480",
                        storage_key=f"media/{asset_id}/w480.webp",
                        content_type="image/webp",
                        byte_size=20,
                        width=400,
                        height=600,
                        sha256=digest,
                    )
                )

        for slug in ("get-together", "congress", "website-launch"):
            add_photo(slug, 0, "shared")
            add_photo(slug, 1, "shared")
            for position in range(2, 9):
                add_photo(slug, position, f"{slug}-{position}")
        add_photo("unavailable", 0, "private", private=True)
        add_photo("unavailable", 1, "processing", status="quarantined")
        add_photo("unavailable", 2, "missing-preview", preview=False)
        add_photo("draft", 0, "draft-photo")
        await db.commit()

    async def get_highlights():
        response = await client.get("/api/v1/public/home")
        assert response.status_code == 200
        return response.json()["gallery_highlights"]

    first = await get_highlights()
    assert await get_highlights() == first
    assert len(first) == 5
    assert {photo["gallery_slug"] for photo in first[:3]} == {
        "get-together",
        "congress",
        "website-launch",
    }
    assert len({photo_digests[photo["media_id"]] for photo in first}) == 5
    assert all(
        photo["preview_width"] == 400
        and photo["preview_height"] == 600
        and photo["large_preview_width"] is None
        for photo in first
    )

    clock = end_of_day + timedelta(minutes=1)
    second = await get_highlights()
    assert second[0]["gallery_slug"] != first[0]["gallery_slug"]
    assert {photo["media_id"] for photo in second} != {photo["media_id"] for photo in first}

    async with session_factory() as db:
        db.add(FeatureFlag(key="public-gallery", enabled=False))
        await db.commit()
    assert await get_highlights() == []
