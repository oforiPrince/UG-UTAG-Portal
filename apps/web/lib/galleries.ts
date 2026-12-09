import type { WorkspaceRow } from "@/lib/workspaces";

export type DashboardGalleryItem = {
  id: string;
  media_asset_id: string;
  media_name: string | null;
  alt_text?: string | null;
  credit?: string | null;
  publishing_visible?: boolean;
  position: number;
  caption: string | null;
  allow_download: boolean;
};

export type DashboardGallery = WorkspaceRow & {
  id: string;
  slug: string;
  title: string;
  description: string;
  external_album_url: string | null;
  status: "draft" | "review" | "published" | "archived";
  published_at: string | null;
  created_at: string;
  updated_at: string;
  version: number;
  items: DashboardGalleryItem[];
};

export function galleryDetailQueryKey(galleryId: string) {
  return ["galleries", "detail", galleryId] as const;
}

export function dashboardGalleryPhoto(item: DashboardGalleryItem) {
  const url = `/api/v1/media/${encodeURIComponent(item.media_asset_id)}/content`;
  return {
    id: item.id,
    url,
    authenticated_media: true,
    caption: item.caption,
    alt_text: item.alt_text ?? null,
    credit: item.credit ?? null,
    allow_download: item.allow_download,
    download_url: item.allow_download ? url : null,
    original_filename: item.media_name,
    publishing_visible: item.publishing_visible,
  };
}
