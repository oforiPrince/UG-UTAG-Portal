import { GalleryDetailClient } from "./gallery-detail-client";

export default async function DashboardGalleryDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ returnTo?: string | string[] }>;
}) {
  const [{ id }, { returnTo }] = await Promise.all([params, searchParams]);
  return (
    <GalleryDetailClient
      galleryId={id}
      returnTo={typeof returnTo === "string" ? returnTo : undefined}
    />
  );
}
