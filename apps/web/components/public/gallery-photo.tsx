"use client";

import { ImageIcon, RotateCw } from "lucide-react";
import { useCallback, useState } from "react";

import { cn } from "@/lib/utils";

export function GalleryPhoto({
  src,
  srcSet,
  sizes,
  alt,
  className,
  priority = false,
  fit = "cover",
}: {
  src: string;
  srcSet?: string;
  sizes?: string;
  alt: string;
  className?: string;
  priority?: boolean;
  fit?: "cover" | "contain";
}) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);
  const isViewer = fit === "contain";
  const handleCachedImage = useCallback((image: HTMLImageElement | null) => {
    if (image?.complete) {
      setState(image.naturalWidth ? "ready" : "failed");
    }
  }, []);

  return (
    <span
      className={cn(
        "relative flex min-h-0 min-w-0 items-center justify-center overflow-hidden",
        isViewer
          ? "pointer-events-none size-full"
          : "bg-[linear-gradient(135deg,var(--panel),var(--line))]",
        className,
      )}
      data-photo-state={state}
    >
      {state !== "ready" && (
        <span
          aria-hidden={!isViewer}
          role={isViewer ? "status" : undefined}
          className={cn(
            "absolute inset-0 grid place-content-center justify-items-center gap-2 px-3 text-center text-xs",
            isViewer ? "text-white/75" : "text-muted",
          )}
        >
          <ImageIcon aria-hidden="true" className="size-6 opacity-55" />
          {state === "failed" ? (
            <>
              <span>Photo unavailable</span>
              {isViewer && (
                <button
                  type="button"
                  className="pointer-events-auto inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/30 bg-white/10 px-3 font-semibold text-white hover:bg-white/20 focus-visible:outline-gold"
                  onClick={() => {
                    setState("loading");
                    setAttempt((value) => value + 1);
                  }}
                >
                  <RotateCw aria-hidden="true" className="size-3.5" /> Retry
                  photo
                </button>
              )}
            </>
          ) : isViewer ? (
            <span>Loading photo…</span>
          ) : null}
        </span>
      )}
      {/* The media API already supplies sized images and same-origin authorization. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={attempt}
        ref={handleCachedImage}
        alt={alt}
        className={cn(
          "select-none motion-safe:transition-opacity motion-safe:duration-200",
          isViewer
            ? "pointer-events-auto block max-h-full max-w-full object-contain shadow-2xl"
            : "absolute inset-0 size-full object-cover object-[center_9%]",
          isViewer &&
            state === "ready" &&
            "motion-safe:animate-[gallery-image-in_220ms_ease-out]",
          state === "failed" && "opacity-0",
        )}
        decoding="async"
        draggable={false}
        fetchPriority={priority ? "high" : undefined}
        loading={priority ? "eager" : "lazy"}
        onError={() => setState("failed")}
        onLoad={() => setState("ready")}
        sizes={sizes}
        srcSet={attempt ? undefined : srcSet}
        src={
          attempt
            ? `${src}${src.includes("?") ? "&" : "?"}retry=${attempt}`
            : src
        }
      />
    </span>
  );
}
