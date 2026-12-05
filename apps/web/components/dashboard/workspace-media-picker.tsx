"use client";

import { useQuery } from "@tanstack/react-query";
import { Check, FileText, ImageIcon, Images, Search, X } from "lucide-react";
import Image from "next/image";
import { useDeferredValue, useState } from "react";
import { createPortal } from "react-dom";

import { DashboardOverlay } from "@/components/dashboard/dashboard-overlay";
import { DashboardPagination } from "@/components/dashboard/dashboard-pagination";
import { DashboardLoadingPanel } from "@/components/dashboard/dashboard-status";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { display } from "@/lib/workspace-display";
import type { WorkspaceField } from "@/lib/workspaces";

export type MediaAsset = {
  id: string;
  original_filename: string;
  content_type: string;
  byte_size: number;
  status: string;
  is_private: boolean;
  alt_text: string | null;
};

type MediaPage = { items: MediaAsset[]; pages: number; total: number };
type MediaKind = NonNullable<WorkspaceField["media"]>["accept"];

function MediaTile({
  asset,
  selected,
  onSelect,
}: {
  asset: MediaAsset;
  selected: boolean;
  onSelect: () => void;
}) {
  const image = asset.content_type.startsWith("image/");
  const [previewFailed, setPreviewFailed] = useState(false);
  const Icon = image ? ImageIcon : FileText;

  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        "group grid h-full w-full min-w-0 cursor-pointer grid-rows-[auto_1fr] overflow-hidden rounded-xl border bg-paper text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral",
        selected ? "border-coral ring-1 ring-coral" : "border-line hover:border-coral/60",
      )}
    >
      <span className="relative grid aspect-[4/3] w-full place-items-center overflow-hidden bg-panel">
        {image && !previewFailed ? (
          <Image
            fill
            unoptimized
            alt={asset.alt_text || ""}
            className="object-cover motion-safe:transition-transform motion-safe:group-hover:scale-[1.03]"
            sizes="(min-width: 640px) 224px, 45vw"
            src={`/api/v1/media/${encodeURIComponent(asset.id)}/content?v=w480`}
            onError={() => setPreviewFailed(true)}
          />
        ) : (
          <span className="grid size-12 place-items-center rounded-xl border border-line bg-paper text-coral">
            <Icon aria-hidden="true" className="size-6" />
          </span>
        )}
        {selected ? (
          <span className="absolute top-2 right-2 grid size-7 place-items-center rounded-full bg-ink text-paper shadow">
            <Check aria-hidden="true" className="size-4" />
          </span>
        ) : null}
      </span>
      <span className="grid min-w-0 content-start gap-1 px-2.5 py-3 sm:px-3">
        <span className="line-clamp-2 text-sm leading-snug font-semibold wrap-anywhere" title={asset.original_filename}>
          {asset.original_filename}
        </span>
        <span className="text-xs leading-relaxed text-muted">
          {display(asset.content_type, "content_type")}
          {asset.byte_size > 0 ? ` · ${display(asset.byte_size, "byte_size")}` : ""}
          {asset.is_private ? " · Private" : ""}
        </span>
      </span>
    </button>
  );
}

export function WorkspaceMediaPicker({
  field,
  opener,
  selectedIds,
  onConfirm,
  onClose,
}: {
  field: WorkspaceField;
  opener: HTMLButtonElement;
  selectedIds: string[];
  onConfirm: (ids: string[]) => void;
  onClose: () => void;
}) {
  const [selection, setSelection] = useState(selectedIds);
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<MediaKind>(field.media?.accept ?? "any");
  const [page, setPage] = useState(1);
  const term = useDeferredValue(search.trim());
  const multiple = Boolean(field.media?.multiple);
  const publicOnly = field.media?.library === "public";
  const library = useQuery({
    queryKey: ["media", "picker", { publicOnly, kind, term, page }] as const,
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ status: "ready", page: String(page), page_size: "18" });
      if (publicOnly) params.set("is_private", "false");
      if (kind !== "any") params.set("kind", kind);
      if (term) params.set("q", term);
      return api<MediaPage>(`/api/v1/media?${params}`, { signal });
    },
    placeholderData: (previousData, previousQuery) => {
      const previous = previousQuery?.queryKey[2];
      return previous?.publicOnly === publicOnly && previous.kind === kind && previous.term === term
        ? previousData
        : undefined;
    },
    staleTime: 30_000,
  });
  const assets = library.data?.items ?? [];
  const total = library.data?.total ?? 0;
  const canConfirm = selection.length > 0 || selectedIds.length > 0;
  const chosenFile = assets.find(({ id }) => id === selection[0]);

  function selectAsset(id: string) {
    setSelection((current) => {
      if (!multiple) return [id];
      return current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id];
    });
  }

  return createPortal(
    <DashboardOverlay
      label="Media library"
      opener={opener}
      onClose={onClose}
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-[48rem] overflow-hidden border-line bg-paper p-0 text-ink shadow-2xl backdrop:bg-black/55 sm:border-l"
    >
      <div className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)_auto]">
        <header className="grid gap-4 border-b border-line px-4 py-4 [padding-top:max(1rem,env(safe-area-inset-top))] sm:px-6 sm:pb-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="hidden size-11 shrink-0 place-items-center rounded-xl bg-coral/10 text-coral sm:grid">
              <Images aria-hidden="true" className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-semibold tracking-tight">Media library</h2>
              <p className="mt-0.5 text-sm text-muted">Choose media for {field.label.toLowerCase()}.</p>
            </div>
            <Button type="button" variant="ghost" size="icon" className="shrink-0 rounded-lg" aria-label="Close media library" data-initial-focus onClick={onClose}>
              <X aria-hidden="true" className="size-5" />
            </Button>
          </div>
          <div className="flex min-w-0 flex-wrap gap-2">
            <div className="relative min-w-0 flex-1">
              <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
              <input
                type="search"
                aria-label="Search media"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search by filename or description"
                className="workspace-control min-h-11 w-full rounded-lg bg-panel pr-3 pl-9 text-base sm:text-sm"
              />
            </div>
            {field.media?.accept === "any" ? (
              <select
                aria-label="File type"
                value={kind}
                onChange={(event) => {
                  const value = event.target.value;
                  setKind(value === "image" || value === "document" ? value : "any");
                  setPage(1);
                }}
                className="workspace-control min-h-11 rounded-lg bg-panel px-3 text-base sm:text-sm"
              >
                <option value="any">All files</option>
                <option value="image">Images</option>
                <option value="document">Documents</option>
              </select>
            ) : null}
          </div>
          {library.data ? (
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <p role="status" className="text-xs font-medium text-muted">{total} {total === 1 ? "file" : "files"}</p>
              {library.data.pages > 1 ? (
                <div className="[&_button]:min-h-11">
                  <DashboardPagination page={page} pages={library.data.pages} onPage={setPage} label="Media library pages" />
                </div>
              ) : null}
            </div>
          ) : null}
        </header>

        <div key={`${term}:${kind}:${page}`} className="min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
          {library.isPending || library.isPlaceholderData ? (
            <DashboardLoadingPanel label="Loading media…" bordered={false} />
          ) : library.isError ? (
            <div className="grid min-h-48 justify-items-center gap-3 rounded-xl border border-line bg-panel p-6 text-center">
              <p role="alert" className="self-end text-sm font-semibold">Media could not be loaded.</p>
              <Button type="button" variant="outline" size="sm" onClick={() => void library.refetch()}>Try again</Button>
            </div>
          ) : assets.length ? (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
              {assets.map((asset) => (
                <li key={asset.id} className="min-w-0">
                  <MediaTile asset={asset} selected={selection.includes(asset.id)} onSelect={() => selectAsset(asset.id)} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="grid min-h-56 place-content-center justify-items-center gap-2 rounded-xl border border-dashed border-line bg-panel px-5 text-center">
              <Images aria-hidden="true" className="mb-1 size-7 text-coral" />
              <p className="font-semibold">{term ? "No matching media" : "No files available"}</p>
              <p className="text-sm text-muted">
                {term ? "Try a different filename or description." : "Upload a file from the form to add it to the library."}
              </p>
            </div>
          )}
        </div>

        <footer className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 border-t border-line bg-panel px-4 pt-3 [padding-bottom:max(0.875rem,env(safe-area-inset-bottom))] sm:px-6">
          <p role="status" className="min-w-0 flex-1 truncate text-sm font-medium text-muted" title={multiple ? undefined : chosenFile?.original_filename}>
            {!multiple && chosenFile ? chosenFile.original_filename : `${selection.length} selected`}
          </p>
          <div className="ml-auto flex flex-wrap justify-end gap-2">
            <Button type="button" variant="ghost" className="rounded-lg px-3" onClick={onClose}>Cancel</Button>
            <Button type="button" className="rounded-lg px-3" disabled={!canConfirm} onClick={() => onConfirm(selection)}>
              {selection.length === 0 ? (canConfirm ? "Clear selection" : "Use selected") : multiple ? `Use ${selection.length} ${selection.length === 1 ? "file" : "files"}` : "Use selected"}
            </Button>
          </div>
        </footer>
      </div>
    </DashboardOverlay>,
    opener.closest(".dashboard-canvas") ?? document.body,
  );
}
