"use client";

import { useQuery } from "@tanstack/react-query";
import { Bell, FileWarning, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { DashboardOverlay } from "@/components/dashboard/dashboard-overlay";
import { DashboardLoadingPanel } from "@/components/dashboard/dashboard-status";
import type { PreviewTarget } from "@/components/dashboard/publishing-preview";
import { NotificationMessageBody } from "@/components/dashboard/notification-message-body";
import { DocumentPreview } from "@/components/documents/document-preview";
import {
  ArticleContent,
  type Article,
} from "@/components/public/article-content";
import { EventContent, type Event } from "@/components/public/event-content";
import { GalleryContent } from "@/components/public/gallery-content";
import { Button } from "@/components/ui/button";
import { api, PortalApiError } from "@/lib/api";
import { dashboardListReturnTo, withDashboardReturnTo } from "@/lib/dashboard-paths";
import { memberDocumentPreview, type MemberDocument } from "@/lib/documents";
import type { DashboardGallery } from "@/lib/galleries";
import { humanize } from "@/lib/utils";

type Announcement = { title: string; content_html: string; priority: string };

async function loadPreview({ kind, id }: PreviewTarget) {
  const recordId = encodeURIComponent(id);
  switch (kind) {
    case "news":
      return {
        kind,
        article: await api<Article>(`/api/v1/content/articles/${recordId}`),
      };
    case "announcement":
      return {
        kind,
        announcement: await api<Announcement>(
          `/api/v1/content/announcements/${recordId}`,
        ),
      };
    case "event":
      try {
        return { kind, event: await api<Event>(`/api/v1/events/${recordId}`) };
      } catch (error) {
        // Moderators can already preview drafts they may not manage in Events.
        if (!(error instanceof PortalApiError) || error.status !== 404)
          throw error;
        const draft = await api<{ event: Event | null }>(
          `/api/v1/moderation/event/${recordId}/preview`,
        );
        if (!draft.event) throw error;
        return { kind, event: draft.event };
      }
    case "gallery":
      return {
        kind,
        gallery: await api<DashboardGallery>(`/api/v1/galleries/${recordId}`),
      };
    case "document":
      return {
        kind,
        document: await api<MemberDocument>(`/api/v1/documents/${recordId}`),
      };
  }
}

function mediaContentUrl(id: string) {
  return `/api/v1/media/${encodeURIComponent(id)}/content`;
}

function PreviewContent({
  item,
}: {
  item: Awaited<ReturnType<typeof loadPreview>>;
}) {
  switch (item.kind) {
    case "news":
      return (
        <ArticleContent
          article={item.article}
          preview
          coverSrc={
            item.article.featured_media_id
              ? mediaContentUrl(item.article.featured_media_id)
              : null
          }
        />
      );
    case "event":
      return (
        <EventContent
          event={item.event}
          preview
          coverSrc={
            item.event.featured_media_id
              ? mediaContentUrl(item.event.featured_media_id)
              : null
          }
        />
      );
    case "gallery": {
      const gallery = item.gallery;
      return (
        <GalleryContent
          preview
          gallery={{
            ...gallery,
            images: gallery.items
              .filter((image) => image.publishing_visible !== false)
              .map((image) => ({
                id: image.id,
                url: mediaContentUrl(image.media_asset_id),
                authenticated_media: true,
                caption: image.caption,
                alt_text: image.alt_text ?? null,
                credit: image.credit ?? null,
                allow_download: image.allow_download,
                download_url: image.allow_download
                  ? mediaContentUrl(image.media_asset_id)
                  : null,
                original_filename: image.media_name,
              })),
          }}
        />
      );
    }
    case "document": {
      const isPublic =
        item.document.category === "external" &&
        item.document.audiences.some(
          (audience) => audience.type === "general_public",
        );
      const document = memberDocumentPreview(item.document);
      return (
        <div className="mx-auto w-full min-w-0 max-w-[92rem] px-4 py-8 sm:px-6 sm:py-12 lg:px-8 lg:py-14">
          <DocumentPreview
            document={isPublic ? { ...document, details: [] } : document}
            privateView={!isPublic}
          />
        </div>
      );
    }
    case "announcement":
      return (
        <div className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
          <article className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-xl border border-line bg-paper p-4 sm:gap-4 sm:p-5">
            <span className="grid size-10 place-items-center rounded-xl bg-coral/10 text-coral">
              <Bell className="size-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <h1 className="text-sm font-bold [overflow-wrap:anywhere]">
                {item.announcement.title}
              </h1>
              <NotificationMessageBody html={item.announcement.content_html} />
              <p className="mt-2 text-[.58rem] font-bold text-muted">
                Official announcement · {humanize(item.announcement.priority)}
              </p>
            </div>
          </article>
        </div>
      );
  }
}

export function PublishingPreview({ target }: { target: PreviewTarget }) {
  const preview = useQuery({
    queryKey: ["publishing-preview", target.kind, target.id],
    queryFn: () => loadPreview(target),
    retry: false,
    gcTime: 0,
  });
  return (
    preview.isPending ? (
      <DashboardLoadingPanel label="Loading publishing preview…" />
    ) : preview.isError ? (
      <div className="grid gap-3 justify-items-center px-5 py-12 text-center">
        <FileWarning aria-hidden="true" className="size-7 text-coral" />
        <p role="status" className="font-bold">
          Preview could not be loaded.
        </p>
        <p className="text-sm text-muted">
          The item may be unavailable or restricted to another audience.
        </p>
        <Button
          variant="outline"
          size="sm"
          disabled={preview.isFetching}
          onClick={() => void preview.refetch()}
        >
          Try again
        </Button>
      </div>
    ) : (
      <PreviewContent item={preview.data} />
    )
  );
}

export function PublishingPreviewDialog({
  target,
  opener,
  onClose,
}: {
  target: PreviewTarget;
  opener: HTMLElement | null;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const documentList = "/dashboard/documents";
  const documentPath = `${documentList}/${encodeURIComponent(target.id)}`;
  const query = new URLSearchParams(searchParams?.toString());
  query.delete("preview");
  const returnTo = dashboardListReturnTo(
    query.size ? `${pathname}?${query}` : pathname,
    documentList,
  );
  const documentDetails =
    target.kind === "document" && pathname !== documentPath
      ? withDashboardReturnTo(documentPath, returnTo)
      : undefined;

  return (
    <DashboardOverlay
      label="Publishing preview"
      className="public-site publishing-preview fixed inset-0 m-auto h-[calc(100dvh-1rem)] max-h-none min-h-0 w-[calc(100%-1rem)] max-w-[92rem] overflow-hidden rounded-2xl border border-line bg-paper p-0 shadow-2xl backdrop:bg-black/45 sm:h-[calc(100dvh-3rem)] sm:w-[calc(100%-3rem)]"
      opener={opener}
      onClose={onClose}
    >
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-line bg-paper px-4 py-2 sm:px-6">
          <div>
            <p className="text-sm font-bold">Publishing preview</p>
            <p className="text-xs text-muted">
              {target.kind === "announcement"
                ? "Member inbox"
                : target.kind === "document"
                  ? "Document viewer"
                  : "Public website"}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            {documentDetails && (
              <Button asChild variant="outline" size="sm">
                <Link href={documentDetails} onClick={onClose}>View details</Link>
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              type="button"
              aria-label="Close preview"
              data-initial-focus
              onClick={onClose}
            >
              <X aria-hidden="true" className="size-5" />
            </Button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-auto overscroll-contain">
          <PublishingPreview target={target} />
        </div>
      </div>
    </DashboardOverlay>
  );
}
