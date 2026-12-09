import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";

import { Button } from "@/components/ui/button";
import { publicMediaUrl } from "@/lib/public-media";
import { cn } from "@/lib/utils";

export type HomeGalleryHighlight = {
  media_id: string;
  gallery_slug: string;
  gallery_title: string;
  alt_text: string | null;
  preview_width: number;
  preview_height: number | null;
  large_preview_width: number | null;
};

const GAP_REM = 0.75;

function photoAspect(photo: HomeGalleryHighlight) {
  return photo.preview_height
    ? photo.preview_width / photo.preview_height
    : 3 / 2;
}

function GalleryPhoto({
  photo,
  lead = false,
}: {
  photo: HomeGalleryHighlight;
  lead?: boolean;
}) {
  const aspect = photoAspect(photo);
  const preview = publicMediaUrl(photo.media_id, "w480");
  const largePreview = photo.large_preview_width
    ? publicMediaUrl(photo.media_id, "w960")
    : null;

  return (
    <Link
      href={`/gallery/${photo.gallery_slug}`}
      prefetch={false}
      aria-label={`View album: ${photo.gallery_title}${photo.alt_text ? `. ${photo.alt_text}` : ""}`}
      className={cn(
        "relative block min-w-0 overflow-hidden rounded-md bg-panel ring-1 ring-line transition-shadow hover:ring-2 hover:ring-ink/40 focus-visible:z-10",
        lead && "mx-auto w-[var(--lead-mobile-width)] lg:mx-0 lg:w-full",
      )}
      style={
        {
          aspectRatio: aspect,
          ...(lead && {
            "--lead-mobile-width": `min(100%, ${aspect * 22}rem)`,
          }),
        } as CSSProperties
      }
    >
      {/* Use the existing WebP variants directly to preserve their full frames. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={preview ?? undefined}
        srcSet={
          largePreview
            ? `${preview} ${photo.preview_width}w, ${largePreview} ${photo.large_preview_width}w`
            : undefined
        }
        sizes={
          largePreview ? "auto, (min-width: 1024px) 50vw, 100vw" : undefined
        }
        alt={photo.alt_text ?? ""}
        className="absolute inset-0 size-full object-contain"
        loading="lazy"
        decoding="async"
      />
    </Link>
  );
}

export function HomeGalleryPreview({
  photos,
}: {
  photos: HomeGalleryHighlight[];
}) {
  if (photos.length === 0) return null;

  const lead = photos.length % 2 === 1 ? photos[0] : undefined;
  const companions = photos.slice(lead ? 1 : 0);
  // Pair the widest and narrowest images so the two rows have similar heights.
  const sorted = companions.sort((a, b) => photoAspect(b) - photoAspect(a));
  const rows = Array.from({ length: sorted.length / 2 }, (_, index) => [
    sorted[index],
    sorted[sorted.length - 1 - index],
  ]);

  let layout: CSSProperties | undefined;
  if (lead && rows.length) {
    const leadAspect = photoAspect(lead);
    const railAspect =
      1 /
      rows.reduce(
        (inverseAspect, [first, second]) =>
          inverseAspect + 1 / (photoAspect(first) + photoAspect(second)),
        0,
      );
    // Match the lead height to the combined companion rows, accounting for the gutters.
    const leadShare = leadAspect / (leadAspect + railAspect);
    const gutter = (2 - railAspect * (rows.length - 1)) * GAP_REM;
    layout = {
      "--gallery-columns": `calc(${leadShare * 100}% - ${leadShare * gutter}rem) minmax(0, 1fr)`,
      "--gallery-max-width": `min(82rem, ${28 * (leadAspect + railAspect) + gutter}rem)`,
    } as CSSProperties;
  }

  return (
    <section
      aria-labelledby="home-gallery"
      className="px-5 py-16 sm:px-6 lg:px-8 lg:py-20"
    >
      <div className="mx-auto max-w-[82rem]">
        <h2
          id="home-gallery"
          className="display-type text-center text-3xl leading-tight text-ink sm:text-4xl"
        >
          UTAG UG in action
        </h2>
        <div
          className={cn(
            "mx-auto mt-8 grid max-w-lg items-start gap-3",
            layout &&
              "lg:max-w-[var(--gallery-max-width)] lg:grid-cols-[var(--gallery-columns)]",
            !lead && "lg:max-w-3xl",
          )}
          style={layout}
        >
          {lead && <GalleryPhoto photo={lead} lead />}
          {rows.length > 0 && (
            <div className="grid gap-3">
              {rows.map(([first, second]) => (
                <div
                  key={first.media_id}
                  className="grid items-start gap-3"
                  style={{
                    gridTemplateColumns: `minmax(0, ${photoAspect(first)}fr) minmax(0, ${photoAspect(second)}fr)`,
                  }}
                >
                  <GalleryPhoto photo={first} />
                  <GalleryPhoto photo={second} />
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="mt-7 flex justify-center">
          <Button asChild className="rounded-md" variant="outline">
            <Link href="/gallery" prefetch={false}>
              View all albums{" "}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
