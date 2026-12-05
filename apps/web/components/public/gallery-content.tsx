import type { ReactNode } from "react";

import { ArrowLeft, Camera, ExternalLink } from "lucide-react";
import Link from "next/link";

import {
  PublicGalleryViewer,
  type PublicGalleryImage,
} from "@/components/public/public-gallery-viewer";

export type Gallery = {
  slug: string;
  title: string;
  description: string;
  external_album_url: string | null;
  images: PublicGalleryImage[];
};

export function GalleryContent({
  gallery,
  inlineAd,
  preview = false,
}: {
  gallery: Gallery;
  inlineAd?: ReactNode;
  preview?: boolean;
}) {
  return (
    <>
      <header className="border-b-2 border-gold bg-[#122b48] text-white">
        <div className="mx-auto max-w-[82rem] px-5 pt-6 pb-8 sm:px-6 sm:pt-8 sm:pb-10 lg:px-8">
          {!preview && (
            <Link
              href="/gallery"
              className="inline-flex min-h-10 items-center gap-2 rounded text-sm font-semibold text-white/78 hover:text-white focus-visible:outline-gold"
            >
              <ArrowLeft className="size-4" /> Back to galleries
            </Link>
          )}
          <div className="mt-3 flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
            <div className="min-w-0 flex-[1_1_35rem]">
              <h1 className="display-type text-[clamp(2rem,4.5vw,3.6rem)] leading-[1.07] tracking-[-0.045em] text-white [overflow-wrap:anywhere]">
                {gallery.title}
              </h1>
              {gallery.description && (
                <div
                  className="mt-3 max-w-3xl text-sm leading-7 text-white/78 sm:text-base [&_a]:font-bold [&_a]:text-gold [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-gold [&_blockquote]:pl-4 [&_h2]:font-bold [&_h2]:text-white [&_h3]:font-bold [&_h3]:text-white [&_li]:ml-5 [&_li]:list-disc [&_p+p]:mt-3"
                  dangerouslySetInnerHTML={{ __html: gallery.description }}
                />
              )}
            </div>
            {gallery.external_album_url && (
              <a
                className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-white/30 bg-white/8 px-4 text-sm font-semibold text-white transition hover:border-white/60 hover:bg-white/14 focus-visible:outline-gold"
                href={gallery.external_album_url}
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink aria-hidden="true" className="size-4" /> Open full
                album
              </a>
            )}
          </div>
        </div>
      </header>
      {inlineAd}
      <section className="mx-auto max-w-[82rem] px-5 pt-6 pb-12 sm:px-6 sm:pt-8 lg:px-8 lg:pb-16">
        {gallery.images.length === 0 ? (
          <div className="grid min-h-64 place-items-center rounded-md border border-dashed border-line bg-panel text-center">
            <div>
              <Camera className="mx-auto size-8 text-coral" />
              <p className="mt-3 text-sm font-bold">
                {gallery.external_album_url
                  ? "This gallery links to an external album."
                  : "No approved public images in this gallery."}
              </p>
            </div>
          </div>
        ) : (
          <PublicGalleryViewer
            key={gallery.slug}
            galleryTitle={gallery.title}
            images={gallery.images}
          />
        )}
      </section>
    </>
  );
}
