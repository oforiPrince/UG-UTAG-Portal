from datetime import datetime
from itertools import groupby
from typing import TypedDict
from uuid import UUID
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from utag_api.models import Gallery, GalleryItem, MediaAsset, MediaVariant

HIGHLIGHT_LIMIT = 5
ACCRA = ZoneInfo("Africa/Accra")


class GalleryHighlight(TypedDict):
    media_id: UUID
    gallery_slug: str
    gallery_title: str
    alt_text: str | None
    preview_width: int
    preview_height: int | None
    large_preview_width: int | None


async def gallery_highlights(db: AsyncSession, now: datetime) -> list[GalleryHighlight]:
    day = now.astimezone(ACCRA).date().toordinal()
    candidates = (
        select(
            Gallery.slug.label("gallery_slug"),
            Gallery.title.label("gallery_title"),
            MediaAsset.id.label("media_id"),
            MediaAsset.alt_text,
            MediaAsset.sha256,
            MediaVariant.width.label("preview_width"),
            MediaVariant.height.label("preview_height"),
            func.row_number()
            .over(partition_by=(Gallery.id, MediaAsset.sha256), order_by=GalleryItem.position)
            .label("copy_number"),
        )
        .select_from(Gallery)
        .join(GalleryItem, GalleryItem.gallery_id == Gallery.id)
        .join(MediaAsset, MediaAsset.id == GalleryItem.media_asset_id)
        .join(MediaVariant, MediaVariant.asset_id == MediaAsset.id)
        .where(
            Gallery.status == "published",
            MediaAsset.status == "ready",
            MediaAsset.is_private.is_(False),
            MediaAsset.content_type.startswith("image/"),
            MediaVariant.variant == "w480",
            MediaVariant.content_type == "image/webp",
            MediaVariant.width > 0,
        )
        .subquery()
    )
    album = candidates.c.gallery_slug
    ranked = (
        select(
            *candidates.c,
            func.row_number().over(partition_by=album, order_by=candidates.c.sha256).label("rank"),
            func.count().over(partition_by=album).label("photo_count"),
        )
        .where(candidates.c.copy_number == 1)
        .subquery()
    )
    # The checksum order mixes capture sequences. Advancing the start each day
    # guarantees a different first photo when the album has more than one.
    count = ranked.c.photo_count
    offset = (ranked.c.rank - 1 - (day % count) + count) % count
    large_preview_width = (
        select(MediaVariant.width)
        .where(
            MediaVariant.asset_id == ranked.c.media_id,
            MediaVariant.variant == "w960",
            MediaVariant.content_type == "image/webp",
            MediaVariant.width > ranked.c.preview_width,
        )
        .scalar_subquery()
    )
    rows = (
        await db.execute(
            select(ranked, large_preview_width.label("large_preview_width"))
            .where(offset < HIGHLIGHT_LIMIT)
            .order_by(ranked.c.gallery_slug, offset)
        )
    ).all()
    albums = [iter(list(photos)) for _, photos in groupby(rows, key=lambda row: row.gallery_slug)]
    if not albums:
        return []
    start = day % len(albums)
    albums = albums[start:] + albums[:start]
    seen: set[str] = set()
    highlights: list[GalleryHighlight] = []
    for _ in range(HIGHLIGHT_LIMIT):
        for photos in albums:
            photo = next((row for row in photos if row.sha256 not in seen), None)
            if photo is None:
                continue
            seen.add(photo.sha256)
            highlights.append(
                {
                    "media_id": photo.media_id,
                    "gallery_slug": photo.gallery_slug,
                    "gallery_title": photo.gallery_title,
                    "alt_text": photo.alt_text,
                    "preview_width": photo.preview_width,
                    "preview_height": photo.preview_height,
                    "large_preview_width": photo.large_preview_width,
                }
            )
            if len(highlights) == HIGHLIGHT_LIMIT:
                return highlights
    return highlights
