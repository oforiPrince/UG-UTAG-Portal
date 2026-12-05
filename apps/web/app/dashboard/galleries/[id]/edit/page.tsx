import { GalleryEditClient } from "./gallery-edit-client";

export default async function DashboardGalleryEditPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ returnTo?: string | string[] }>;
}) {
  const [{ id }, { returnTo }] = await Promise.all([params, searchParams]);
  return (
    <GalleryEditClient
      galleryId={id}
      returnTo={typeof returnTo === "string" ? returnTo : undefined}
    />
  );
}
