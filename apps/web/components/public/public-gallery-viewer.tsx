"use client";

import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Expand,
  X,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { GalleryPhoto } from "@/components/public/gallery-photo";
import { publicMediaUrl, type PublicMediaVariant } from "@/lib/public-media";
import { cn } from "@/lib/utils";

export type PublicGalleryImage = {
  id: string;
  url: string;
  authenticated_media?: boolean;
  alt_text: string | null;
  caption: string | null;
  credit: string | null;
  allow_download: boolean;
  download_url: string | null;
  original_filename: string | null;
  publishing_visible?: boolean;
};

type PublicGalleryViewerProps = {
  galleryTitle: string;
  images: PublicGalleryImage[];
  appearance?: "public" | "dashboard";
};

const photosPerPage = 18;

function imageSource(
  image: PublicGalleryImage,
  variant: Exclude<PublicMediaVariant, "original">,
) {
  return image.authenticated_media
    ? `${image.url}?v=${variant}`
    : (publicMediaUrl(image.id, variant) ?? image.url);
}

function imageAlt(image: PublicGalleryImage, galleryTitle: string) {
  return image.alt_text ?? image.caption ?? galleryTitle;
}

function nearbyIndices(total: number, current: number) {
  const visible = Math.min(total, 7);
  const start = Math.max(
    0,
    Math.min(current - Math.floor(visible / 2), total - visible),
  );
  return Array.from({ length: visible }, (_, offset) => start + offset);
}

function GalleryLightbox({
  activeIndex,
  galleryTitle,
  images,
  onChange,
  onDismiss,
}: PublicGalleryViewerProps & {
  activeIndex: number;
  onChange: (index: number) => void;
  onDismiss: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const titleId = useId();
  const statusId = useId();
  const current = images[activeIndex];
  const total = images.length;
  const goPrevious = () => onChange((activeIndex - 1 + total) % total);
  const goNext = () => onChange((activeIndex + 1) % total);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    closeButtonRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      if (dialog.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-describedby={statusId}
      aria-labelledby={titleId}
      className="m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-transparent p-0 text-white backdrop:bg-[#06111f]/96 backdrop:backdrop-blur-sm"
      onClose={(event) => {
        // A close event from effect cleanup can arrive after the dialog reopens.
        if (!event.currentTarget.open) onDismiss();
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          goPrevious();
        } else if (event.key === "ArrowRight") {
          event.preventDefault();
          goNext();
        } else if (event.key === "Home") {
          event.preventDefault();
          onChange(0);
        } else if (event.key === "End") {
          event.preventDefault();
          onChange(total - 1);
        } else if (event.key === "Escape") {
          event.preventDefault();
          dialogRef.current?.close();
        }
      }}
    >
      <div className="relative h-dvh overflow-hidden bg-[radial-gradient(circle_at_50%_35%,#142c47_0%,#081522_48%,#050c13_100%)]">
        <header className="absolute inset-x-0 top-0 z-20 flex min-h-20 items-start gap-3 bg-gradient-to-b from-[#06111f]/96 via-[#06111f]/84 to-transparent px-3 pt-3 pb-8 sm:min-h-24 sm:items-center sm:px-5 sm:pt-3 sm:pb-10">
          <div className="min-w-0 flex-1">
            <p
              id={titleId}
              className="truncate text-sm font-bold text-white sm:text-base"
            >
              {galleryTitle}
            </p>
            <p
              id={statusId}
              aria-live="polite"
              className="mt-0.5 text-[.68rem] font-extrabold tracking-[.12em] text-gold uppercase"
            >
              Image {activeIndex + 1} of {total}
            </p>
          </div>

          <p className="hidden text-xs text-white/52 lg:block">
            Use arrow keys to browse
          </p>
          {current.allow_download && current.download_url ? (
            <a
              aria-label={`Download image ${activeIndex + 1}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/16 bg-white/8 px-3 text-xs font-bold text-white transition hover:border-gold/60 hover:bg-white/14 focus-visible:outline-gold sm:px-4"
              download={current.original_filename ?? undefined}
              href={current.download_url}
            >
              <Download aria-hidden="true" className="size-4" />
              <span className="hidden sm:inline">Download</span>
            </a>
          ) : null}
          <button
            ref={closeButtonRef}
            aria-label="Close image viewer"
            className="grid size-11 shrink-0 place-items-center rounded-full border border-white/16 bg-white/8 text-white transition hover:border-white/34 hover:bg-white/14 focus-visible:outline-gold"
            onClick={() => dialogRef.current?.close()}
            type="button"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>

        <div
          className="absolute inset-0 flex min-h-0 items-center justify-center overflow-hidden px-3 py-20 sm:px-20 sm:py-24 lg:px-24"
          onClick={(event) => {
            if (event.target === event.currentTarget)
              dialogRef.current?.close();
          }}
          onTouchEnd={(event) => {
            const start = touchStartRef.current;
            touchStartRef.current = null;
            if (!start) return;
            const touch = event.changedTouches[0];
            const deltaX = touch.clientX - start.x;
            const deltaY = touch.clientY - start.y;
            if (Math.abs(deltaX) < 55 || Math.abs(deltaX) < Math.abs(deltaY)) {
              return;
            }
            if (deltaX > 0) goPrevious();
            else goNext();
          }}
          onTouchStart={(event) => {
            const touch = event.touches[0];
            touchStartRef.current = { x: touch.clientX, y: touch.clientY };
          }}
        >
          <GalleryPhoto
            key={current.id}
            alt={imageAlt(current, galleryTitle)}
            fit="contain"
            priority
            src={imageSource(current, "w1600")}
          />

          {total > 1 ? (
            <>
              <button
                aria-label="View previous image"
                className="absolute left-3 hidden size-13 place-items-center rounded-full border border-white/16 bg-[#07131f]/66 text-white shadow-xl backdrop-blur-md transition hover:scale-105 hover:border-gold/60 hover:bg-[#10263c] focus-visible:outline-gold sm:grid lg:left-6"
                onClick={goPrevious}
                type="button"
              >
                <ChevronLeft aria-hidden="true" className="size-6" />
              </button>
              <button
                aria-label="View next image"
                className="absolute right-3 hidden size-13 place-items-center rounded-full border border-white/16 bg-[#07131f]/66 text-white shadow-xl backdrop-blur-md transition hover:scale-105 hover:border-gold/60 hover:bg-[#10263c] focus-visible:outline-gold sm:grid lg:right-6"
                onClick={goNext}
                type="button"
              >
                <ChevronRight aria-hidden="true" className="size-6" />
              </button>
            </>
          ) : null}
        </div>

        <footer className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[#06111f]/96 via-[#06111f]/86 to-transparent px-3 pt-8 pb-3 sm:px-5 sm:pt-10 sm:pb-4">
          <div className="mx-auto flex max-w-6xl items-center gap-3">
            {total > 1 ? (
              <button
                aria-label="View previous image"
                className="grid size-11 shrink-0 place-items-center rounded-full border border-white/16 bg-white/8 text-white sm:hidden"
                onClick={goPrevious}
                type="button"
              >
                <ChevronLeft aria-hidden="true" className="size-5" />
              </button>
            ) : null}

            <div className="min-w-0 flex-1 sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6">
              <div className="min-w-0">
                {current.caption ? (
                  <p className="line-clamp-2 text-xs leading-5 text-white/84 sm:text-sm">
                    {current.caption}
                  </p>
                ) : (
                  <p className="text-xs text-white/46">{galleryTitle}</p>
                )}
                {current.credit ? (
                  <p className="mt-1 text-[.68rem] font-semibold text-white/50">
                    Credit: {current.credit}
                  </p>
                ) : null}
              </div>

              {total > 1 ? (
                <div
                  aria-label="Nearby images"
                  className="mt-3 hidden items-center gap-1.5 sm:flex"
                  role="group"
                >
                  {nearbyIndices(total, activeIndex).map((index) => {
                    const image = images[index];
                    const selected = index === activeIndex;
                    return (
                      <button
                        key={image.id}
                        aria-label={`View image ${index + 1}`}
                        aria-pressed={selected}
                        className={`relative h-11 w-14 overflow-hidden rounded border transition focus-visible:outline-gold ${
                          selected
                            ? "border-gold ring-1 ring-gold"
                            : "border-white/14 opacity-52 hover:border-white/44 hover:opacity-100"
                        }`}
                        onClick={() => onChange(index)}
                        type="button"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          alt=""
                          aria-hidden="true"
                          className="h-full w-full object-cover"
                          loading="lazy"
                          decoding="async"
                          src={imageSource(image, "w480")}
                        />
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>

            {total > 1 ? (
              <button
                aria-label="View next image"
                className="grid size-11 shrink-0 place-items-center rounded-full border border-white/16 bg-white/8 text-white sm:hidden"
                onClick={goNext}
                type="button"
              >
                <ChevronRight aria-hidden="true" className="size-5" />
              </button>
            ) : null}
          </div>
        </footer>
      </div>
    </dialog>
  );
}

function GalleryTile({
  image,
  index,
  total,
  galleryTitle,
  dashboard,
  featured,
  onOpen,
}: {
  image: PublicGalleryImage;
  index: number;
  total: number;
  galleryTitle: string;
  dashboard: boolean;
  featured: boolean;
  onOpen: (index: number, opener: HTMLButtonElement) => void;
}) {
  const lead = featured && index === 0;
  const canDownload = image.allow_download && image.download_url;
  const thumbnail = imageSource(image, "w480");
  const medium = imageSource(image, "w960");
  return (
    <figure
      className={cn("min-w-0", lead && "col-span-2 @min-[44rem]:col-span-1")}
    >
      <div
        className={cn(
          "relative isolate overflow-hidden bg-panel ring-1 ring-inset ring-line",
          dashboard ? "aspect-[4/3] rounded-lg" : "aspect-[4/3] rounded-xl",
          featured &&
            "aspect-square @min-[44rem]:aspect-auto @min-[44rem]:h-[clamp(15rem,27vw,25rem)]",
          lead &&
            "aspect-[5/4] @min-[32rem]:aspect-[16/9] @min-[44rem]:aspect-auto",
        )}
      >
        <button
          aria-label={`Open image ${index + 1} of ${total}`}
          data-gallery-photo-index={index}
          className="group absolute inset-0 block size-full cursor-zoom-in overflow-hidden rounded-[inherit] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold"
          onClick={(event) => onOpen(index, event.currentTarget)}
          type="button"
        >
          <GalleryPhoto
            alt={imageAlt(image, galleryTitle)}
            className="size-full motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.035]"
            priority={index === 0}
            sizes={
              lead
                ? "(min-width: 1320px) 520px, (min-width: 768px) 46vw, 100vw"
                : dashboard
                  ? "(min-width: 1024px) 24vw, 50vw"
                  : "(min-width: 1320px) 405px, (min-width: 780px) 32vw, 50vw"
            }
            src={lead ? medium : thumbnail}
            srcSet={
              lead
                ? `${thumbnail} 480w, ${medium} 960w, ${imageSource(image, "w1600")} 1600w`
                : `${thumbnail} 480w, ${medium} 960w`
            }
          />
          <span
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute flex items-center gap-2 rounded-full bg-[#08182b]/80 text-white backdrop-blur-sm",
              lead
                ? "bottom-3 left-3 px-3 py-2 text-xs font-semibold sm:bottom-4 sm:left-4"
                : "top-2 right-2 p-2 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 [@media(hover:none)]:opacity-100",
            )}
          >
            <Expand className="size-4" />
            {lead && "View photo"}
          </span>
        </button>
        {canDownload && !dashboard && (
          <a
            aria-label={`Download photo ${index + 1}`}
            className="absolute right-2 bottom-2 grid size-11 place-items-center rounded-full bg-[#08182b]/80 text-white transition hover:bg-[#08182b] focus-visible:outline-gold sm:right-3 sm:bottom-3"
            download={image.original_filename ?? undefined}
            href={image.download_url ?? undefined}
          >
            <Download aria-hidden="true" className="size-4" />
          </a>
        )}
      </div>

      {(dashboard || image.caption || image.credit) && (
        <figcaption
          className={cn(
            "min-w-0 pt-2 text-xs leading-5 text-muted [overflow-wrap:anywhere]",
            dashboard && "px-0.5",
          )}
        >
          {dashboard && (
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <span className="font-semibold text-ink">
                Photo {String(index + 1).padStart(2, "0")}
              </span>
              <span className="text-[.6875rem] leading-4">
                {image.allow_download ? "Download on" : "View only"}
              </span>
            </div>
          )}
          {dashboard && image.publishing_visible === false && (
            <p className="font-semibold text-coral">
              Hidden from public gallery
            </p>
          )}
          {image.caption && <p>{image.caption}</p>}
          {image.credit && (
            <p className="text-[.6875rem]">Credit: {image.credit}</p>
          )}
        </figcaption>
      )}
    </figure>
  );
}

function PhotoPageArrows({
  page,
  pages,
  onChange,
}: {
  page: number;
  pages: number;
  onChange: (page: number) => void;
}) {
  const buttonClass =
    "grid size-11 shrink-0 place-items-center rounded-lg border border-line bg-paper text-ink transition hover:border-coral/40 hover:bg-panel focus-visible:outline-2 focus-visible:outline-coral disabled:opacity-35 disabled:hover:border-line disabled:hover:bg-paper";

  return (
    <>
      <button
        aria-label="Previous photo page"
        className={buttonClass}
        disabled={page === 0}
        onClick={() => onChange(page - 1)}
        type="button"
      >
        <ChevronLeft aria-hidden="true" className="size-4" />
      </button>
      <button
        aria-label="Next photo page"
        className={buttonClass}
        disabled={page + 1 === pages}
        onClick={() => onChange(page + 1)}
        type="button"
      >
        <ChevronRight aria-hidden="true" className="size-4" />
      </button>
    </>
  );
}

export function PublicGalleryViewer({
  galleryTitle,
  images,
  appearance = "public",
}: PublicGalleryViewerProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [requestedPage, setRequestedPage] = useState(0);
  const [publicPhotoLimit, setPublicPhotoLimit] = useState(photosPerPage);
  const galleryRef = useRef<HTMLDivElement>(null);
  const loadMoreRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const dashboard = appearance === "dashboard";
  const pages = Math.ceil(images.length / photosPerPage);
  const page = Math.min(requestedPage, Math.max(pages - 1, 0));
  const start = dashboard ? page * photosPerPage : 0;
  const visible = images.slice(
    start,
    dashboard ? start + photosPerPage : publicPhotoLimit,
  );
  const end = start + visible.length;
  const openingSpread = !dashboard && visible.length >= 3;
  const featureCount = openingSpread ? 3 : 0;
  const hasMorePublicPhotos = !dashboard && end < images.length;
  const nextPublicLimit = Math.min(publicPhotoLimit + photosPerPage, images.length);
  const range =
    pages > 1
      ? `${dashboard && visible.length > 1 ? `${start + 1}–${end}` : end} of ${images.length} photos`
      : `${images.length} ${images.length === 1 ? "photo" : "photos"}`;

  useEffect(() => {
    const button = loadMoreRef.current;
    if (
      !hasMorePublicPhotos ||
      activeIndex !== null ||
      !button ||
      typeof IntersectionObserver === "undefined"
    ) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        setPublicPhotoLimit((limit) => Math.max(limit, nextPublicLimit));
      },
      { rootMargin: "0px 0px 240px 0px" },
    );
    observer.observe(button);
    return () => observer.disconnect();
  }, [activeIndex, hasMorePublicPhotos, nextPublicLimit, publicPhotoLimit]);

  function loadMorePhotos() {
    setPublicPhotoLimit((limit) => Math.max(limit, nextPublicLimit));
    window.requestAnimationFrame(() => {
      galleryRef.current
        ?.querySelector<HTMLButtonElement>(`[data-gallery-photo-index="${end}"]`)
        ?.focus();
    });
  }

  function changePage(next: number) {
    setRequestedPage(next);
    window.requestAnimationFrame(() => {
      toolbarRef.current?.focus({ preventScroll: true });
      toolbarRef.current?.scrollIntoView?.({
        block: "start",
        behavior: "instant",
      });
    });
  }

  function openViewer(index: number, opener: HTMLButtonElement) {
    openerRef.current = opener;
    setActiveIndex(index);
  }

  function dismissViewer() {
    setActiveIndex(null);
    window.requestAnimationFrame(() => openerRef.current?.focus());
  }

  function renderTile(image: PublicGalleryImage, localIndex: number) {
    return (
      <GalleryTile
        key={image.id}
        image={image}
        index={start + localIndex}
        total={images.length}
        galleryTitle={galleryTitle}
        dashboard={dashboard}
        featured={localIndex < featureCount}
        onOpen={openViewer}
      />
    );
  }

  return (
    <div ref={galleryRef} className={cn("@container min-w-0", dashboard && "p-3 sm:p-5")}>
      <div
        ref={toolbarRef}
        tabIndex={-1}
        className="mb-4 flex scroll-mt-28 flex-wrap items-center justify-between gap-3 outline-none"
      >
        <div className="min-w-0">
          {!dashboard && (
            <h2 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
              Photos
            </h2>
          )}
          <p
            role="status"
            className={cn(
              "text-sm text-muted tabular-nums",
              !dashboard && "mt-0.5",
            )}
          >
            {range}
          </p>
        </div>
        {dashboard && pages > 1 && (
          <nav
            aria-label="Photo pages"
            className="flex flex-wrap items-center gap-1.5"
          >
            <span className="relative">
              <select
                aria-label="Photo page"
                value={page}
                onChange={(event) => {
                  setRequestedPage(Number(event.target.value));
                }}
                className="h-11 appearance-none rounded-lg border border-line bg-paper py-1 pr-8 pl-3 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-coral"
              >
                {Array.from({ length: pages }, (_, index) => (
                  <option key={index} value={index}>
                    Page {index + 1} of {pages}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute top-3.5 right-2.5 size-4 text-muted"
              />
            </span>
            <span className="hidden @min-[24rem]:contents">
              <PhotoPageArrows page={page} pages={pages} onChange={changePage} />
            </span>
          </nav>
        )}
      </div>

      {openingSpread && (
        <div className="mb-5 grid grid-cols-2 items-start gap-2.5 @min-[44rem]:grid-cols-[1.45fr_1fr_1fr] @min-[44rem]:gap-4">
          {visible.slice(0, featureCount).map(renderTile)}
        </div>
      )}

      {visible.length > featureCount && (
        <div
          className={cn(
            "grid grid-cols-2 items-start gap-x-2.5 gap-y-4 @min-[34rem]:grid-cols-3 @min-[34rem]:gap-x-4",
            dashboard ? "@min-[51rem]:grid-cols-4" : "@min-[61rem]:grid-cols-4",
          )}
        >
          {visible
            .slice(featureCount)
            .map((image, index) => renderTile(image, index + featureCount))}
        </div>
      )}

      {hasMorePublicPhotos && (
        <div className="mt-5 flex justify-center border-t border-line pt-4 [overflow-anchor:none]">
          <button
            ref={loadMoreRef}
            className="inline-flex min-h-11 items-center rounded-lg border border-line bg-paper px-4 text-sm font-semibold text-ink hover:bg-panel"
            onClick={loadMorePhotos}
            type="button"
          >
            Load more photos
          </button>
        </div>
      )}

      {dashboard && pages > 1 && (
        <nav
          aria-label="Photo pages at end of grid"
          className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-4"
        >
          <span className="text-sm text-muted tabular-nums">
            Page {page + 1} of {pages}
          </span>
          <div className="flex items-center gap-1.5">
            <PhotoPageArrows page={page} pages={pages} onChange={changePage} />
          </div>
        </nav>
      )}

      {activeIndex !== null && images.length > 0 && (
        <GalleryLightbox
          activeIndex={Math.min(activeIndex, images.length - 1)}
          galleryTitle={galleryTitle}
          images={images}
          onChange={setActiveIndex}
          onDismiss={dismissViewer}
        />
      )}
    </div>
  );
}
