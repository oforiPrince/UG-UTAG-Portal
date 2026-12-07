import { notFound } from "next/navigation";

import { AdSlotBanner } from "@/components/public/ad-slot-banner";
import { PublicShell } from "@/components/public/public-shell";
import { publicApi } from "@/lib/api";
import {
  GalleryContent,
  type Gallery,
} from "@/components/public/gallery-content";

export default async function GalleryDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const gallery = await publicApi<Gallery | null>(
    `/api/v1/public/galleries/${encodeURIComponent(slug)}`,
    null,
    { revalidate: false },
  );
  if (!gallery) notFound();

  return (
    <PublicShell stickyHeader={false}>
      <GalleryContent
        gallery={gallery}
        inlineAd={<AdSlotBanner slotKey="content-inline" context="article" />}
      />
    </PublicShell>
  );
}
