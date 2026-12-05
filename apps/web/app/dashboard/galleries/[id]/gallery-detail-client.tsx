"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarClock,
  Download,
  ExternalLink,
  Eye,
  ImageIcon,
  Link2,
  Pencil,
  PanelsTopLeft,
  RefreshCw,
  Trash2,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import {
  DetailBackLink,
  DetailHeader,
  DetailPanel,
} from "@/components/dashboard/dashboard-detail-page";
import { usePublishingPreview } from "@/components/dashboard/publishing-preview";
import { WorkspaceRichTextValue } from "@/components/dashboard/workspace-rich-text-value";
import { DashboardLoading } from "@/components/dashboard/dashboard-status";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PortalApiError, api } from "@/lib/api";
import {
  dashboardListReturnTo,
  withDashboardReturnTo,
} from "@/lib/dashboard-paths";
import { galleryDetailQueryKey, type DashboardGallery } from "@/lib/galleries";
import { workspaces } from "@/lib/workspaces";
import { cn, humanize } from "@/lib/utils";

type User = { permissions: string[] };

function formatDateTime(value: string | null) {
  if (!value) return "Not published";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";
  return new Intl.DateTimeFormat("en-GH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Accra",
  }).format(date);
}

function GalleryLoadError({
  error,
  retry,
  backHref,
}: {
  error: Error;
  retry: () => void;
  backHref: string;
}) {
  const missing = error instanceof PortalApiError && error.status === 404;
  return (
    <Card className="p-8 text-center sm:p-12">
      <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-ink/5 text-muted">
        <ImageIcon className="size-5" />
      </span>
      <h1 className="display-type mt-5 text-2xl">
        {missing ? "Gallery not found" : "Gallery could not be loaded"}
      </h1>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
        {missing
          ? "This gallery may have been removed or the link is no longer valid."
          : "Check your connection or access, then try again."}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button asChild variant="outline">
          <Link href={backHref}>
            <ArrowLeft className="size-4" /> Back to galleries
          </Link>
        </Button>
        {!missing ? (
          <Button onClick={retry}>
            <RefreshCw className="size-4" /> Try again
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

export function GalleryDetailClient({
  galleryId,
  returnTo,
}: {
  galleryId: string;
  returnTo?: string;
}) {
  const router = useRouter();
  const openPreview = usePublishingPreview();
  const backHref = dashboardListReturnTo(
    returnTo ?? null,
    "/dashboard/galleries",
  );
  const queryClient = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const gallery = useQuery({
    queryKey: galleryDetailQueryKey(galleryId),
    queryFn: () =>
      api<DashboardGallery>(
        `/api/v1/galleries/${encodeURIComponent(galleryId)}`,
      ),
  });
  const user = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => api<User>("/api/v1/auth/me"),
    staleTime: 60_000,
  });
  const remove = useMutation({
    mutationFn: () =>
      api(`/api/v1/galleries/${encodeURIComponent(galleryId)}/permanent`, {
        method: "DELETE",
      }),
    onSuccess: async () => {
      toast.success(
        workspaces.galleries.delete?.successMessage ?? "Gallery deleted",
      );
      await queryClient.invalidateQueries({ queryKey: ["galleries"] });
      router.replace(backHref);
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Could not delete"),
  });

  if (gallery.isLoading) return <DashboardLoading label="Loading gallery…" />;
  if (gallery.error) {
    return (
      <GalleryLoadError
        backHref={backHref}
        error={gallery.error}
        retry={() => void gallery.refetch()}
      />
    );
  }
  if (!gallery.data) return null;

  const record = gallery.data;
  const imageCount = record.items.length;
  const editPath = `/dashboard/galleries/${record.id}/edit`;
  const editHref =
    backHref === "/dashboard/galleries"
      ? editPath
      : withDashboardReturnTo(editPath, backHref);
  const canEdit = user.data?.permissions.includes("content.edit") ?? false;
  const canDelete = user.data?.permissions.includes("records.delete") ?? false;

  const cover = record.items[0];
  return (
    <div className="@container/detail grid min-w-0 gap-4">
      <DetailBackLink href={backHref}>Back to galleries</DetailBackLink>
      <DetailHeader
        label="Gallery"
        title={record.title}
        status={
          <span className="rounded bg-coral/10 px-2.5 py-1 text-xs font-semibold text-coral">
            {humanize(record.status)}
          </span>
        }
        description={`${imageCount} ${imageCount === 1 ? "image" : "images"} · Last updated ${formatDateTime(record.updated_at)}`}
        identity={
          <span className="record-identity">
            <ImageIcon aria-hidden="true" className="size-6" />
          </span>
        }
        cover={
          cover && (
            <Image
              fill
              unoptimized
              priority
              alt={cover.caption ?? cover.media_name ?? record.title}
              className="object-cover"
              sizes="(max-width: 768px) 90vw, 28vw"
              src={`/api/v1/media/${cover.media_asset_id}/content?v=w960`}
            />
          )
        }
        actions={
          <>
            {canEdit && (
              <Button
                asChild
                size="sm"
                className="min-h-11 rounded-lg shadow-none"
              >
                <Link href={editHref}>
                  <Pencil aria-hidden="true" className="size-4" /> Edit gallery
                </Link>
              </Button>
            )}
            <Button
              size="sm"
              variant={canEdit ? "outline" : "primary"}
              aria-haspopup="dialog"
              className="min-h-11 rounded-lg shadow-none"
              onClick={(event) =>
                openPreview(
                  { kind: "gallery", id: record.id },
                  event.currentTarget,
                )
              }
            >
              <Eye aria-hidden="true" className="size-4" /> Preview
            </Button>
          </>
        }
      />

      <div className="grid min-w-0 items-start gap-5 @min-[55rem]/detail:grid-cols-[minmax(0,1fr)_minmax(15rem,30%)]">
        <div className="grid min-w-0 gap-5">
          {record.description && (
            <DetailPanel title="Introduction" icon={PanelsTopLeft}>
              <div className="p-4 [overflow-wrap:anywhere] sm:p-5 [&_.rich-text-content]:min-h-0 [&_.rich-text-content]:p-0 [&_.rich-text-content]:text-sm">
                <WorkspaceRichTextValue html={record.description} />
              </div>
            </DetailPanel>
          )}

          <DetailPanel
            title="Gallery images"
            icon={ImageIcon}
            description="Shown in public display order"
          >
            {imageCount ? (
              <div className="grid gap-3 p-3 sm:grid-cols-2 sm:p-4">
                {record.items.map((item, index) => (
                  <figure
                    key={item.id}
                    className={cn(
                      "overflow-hidden rounded-xl bg-ink/5",
                      index === 0 && imageCount > 1 && "sm:col-span-2",
                    )}
                  >
                    <div
                      className={cn(
                        "relative overflow-hidden bg-ink/5",
                        index === 0 && imageCount > 1
                          ? "aspect-[16/9]"
                          : "aspect-[4/3]",
                      )}
                    >
                      <Image
                        fill
                        unoptimized
                        alt={
                          item.caption ??
                          item.media_name ??
                          `${record.title}, image ${index + 1}`
                        }
                        className="object-cover"
                        sizes={
                          index === 0
                            ? "(max-width: 1280px) 100vw, 70vw"
                            : "(max-width: 640px) 100vw, 40vw"
                        }
                        priority={index === 0}
                        src={`/api/v1/media/${item.media_asset_id}/content?v=w480`}
                      />
                      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 bg-gradient-to-t from-black/70 via-black/15 to-transparent px-4 pt-10 pb-3 text-white">
                        <span className="text-xs font-semibold">
                          Photo {String(index + 1).padStart(2, "0")}
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded bg-black/35 px-2.5 py-1 text-[.6rem] font-bold backdrop-blur-sm">
                          {item.allow_download ? (
                            <Download className="size-3" />
                          ) : null}
                          {item.allow_download ? "Download on" : "View only"}
                        </span>
                      </div>
                    </div>
                    {item.caption ? (
                      <figcaption className="px-4 py-3 text-xs leading-5 text-muted">
                        {item.caption}
                      </figcaption>
                    ) : null}
                  </figure>
                ))}
              </div>
            ) : (
              <div className="dashboard-status-panel">
                <div>
                  <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-ink/5 text-muted">
                    <ImageIcon className="size-5" />
                  </span>
                  <p className="mt-4 font-bold">No images in this gallery</p>
                  <p className="mt-1 text-xs leading-5 text-muted">
                    Add photographs from the editor, or link an external album
                    for visitors.
                  </p>
                  {canEdit ? (
                    <Button asChild className="mt-5" size="sm">
                      <Link href={editHref}>
                        <Pencil className="size-4" /> Add images
                      </Link>
                    </Button>
                  ) : null}
                </div>
              </div>
            )}
          </DetailPanel>
        </div>

        <aside className="grid min-w-0 gap-4 @min-[55rem]/detail:sticky @min-[55rem]/detail:top-24">
          <DetailPanel title="Publishing" icon={CalendarClock}>
            <dl className="divide-y divide-line/70">
              <div className="px-6 py-4">
                <dt className="text-[.65rem] font-bold tracking-[.08em] text-muted uppercase">
                  Status
                </dt>
                <dd className="mt-2 text-sm font-bold">
                  {humanize(record.status)}
                </dd>
              </div>
              <div className="px-6 py-4">
                <dt className="text-[.65rem] font-bold tracking-[.1em] text-muted uppercase">
                  Public address
                </dt>
                <dd className="mt-2 min-w-0 break-all text-sm font-medium">
                  /gallery/{record.slug}
                </dd>
              </div>
              <div className="px-6 py-4">
                <dt className="flex items-center gap-1.5 text-[.65rem] font-bold tracking-[.1em] text-muted uppercase">
                  <CalendarClock className="size-3.5" /> Published
                </dt>
                <dd className="mt-2 text-sm font-medium">
                  {formatDateTime(record.published_at)}
                </dd>
              </div>
              <div className="px-6 py-4">
                <dt className="text-[.65rem] font-bold tracking-[.1em] text-muted uppercase">
                  Created
                </dt>
                <dd className="mt-2 text-sm font-medium">
                  {formatDateTime(record.created_at)}
                </dd>
              </div>
            </dl>
            {canDelete && (
              <div className="border-t border-line p-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-11 rounded-lg text-red-700 hover:bg-red-500/10 dark:text-red-300"
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 aria-hidden="true" className="size-4" /> Delete
                  gallery
                </Button>
              </div>
            )}
          </DetailPanel>

          {record.external_album_url ? (
            <DetailPanel title="External album" icon={Link2}>
              <div className="p-4">
                <a
                  href={record.external_album_url}
                  target="_blank"
                  rel="noreferrer"
                  className="dashboard-button inline-flex min-h-10 max-w-full items-center gap-2 border border-line px-4 text-xs font-bold text-ink transition hover:border-ink/30"
                >
                  <ExternalLink className="size-3.5 shrink-0" />
                  <span className="truncate">Open external album</span>
                </a>
              </div>
            </DetailPanel>
          ) : null}
        </aside>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this gallery?"
        description={
          workspaces.galleries.delete?.confirm ??
          "Permanently delete this gallery? This cannot be undone. Its shared media assets will be retained."
        }
        confirmLabel="Delete gallery"
        danger
        busy={remove.isPending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => remove.mutate()}
      />
    </div>
  );
}
