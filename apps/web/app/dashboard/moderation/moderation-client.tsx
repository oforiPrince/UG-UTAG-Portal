"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Eye,
  FileWarning,
  LoaderCircle,
  RotateCcw,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { DashboardOverlay } from "@/components/dashboard/dashboard-overlay";
import { DashboardPageHeading } from "@/components/dashboard/dashboard-page-heading";
import { DashboardLoading } from "@/components/dashboard/dashboard-status";
import { PublishingPreview } from "@/components/dashboard/publishing-preview-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { api } from "@/lib/api";
import {
  type ModerationKind,
  moderationEditHref,
} from "@/lib/moderation-links";
import { humanize } from "@/lib/utils";

type ModerationStatus =
  | "all"
  | "review"
  | "scheduled"
  | "published"
  | "draft"
  | "withdrawn"
  | "archived";
type ModerationDecision = "approve" | "changes_requested" | "withdraw";
type ModerationItem = {
  id: string;
  kind: ModerationKind;
  title: string;
  summary: string;
  status: string;
  updated_at: string;
  version: number | null;
  public_url: string | null;
};

const filters: { value: ModerationStatus; label: string }[] = [
  { value: "review", label: "Needs review" },
  { value: "scheduled", label: "Scheduled" },
  { value: "published", label: "Published" },
  { value: "draft", label: "Drafts" },
  { value: "all", label: "All content" },
];

export function ModerationClient() {
  const queryClient = useQueryClient();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const previewKey = searchParams.get("review");
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const previewOpener = useRef<HTMLButtonElement | null>(null);
  const queueHeading = useRef<HTMLHeadingElement>(null);
  const [status, setStatus] = useState<ModerationStatus>("review");
  const [decision, setDecision] = useState<{
    item: ModerationItem;
    value: ModerationDecision;
    opener: HTMLElement;
  }>();
  const [note, setNote] = useState("");
  const user = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => api<{ permissions: string[] }>("/api/v1/auth/me"),
    staleTime: 60_000,
  });
  const queue = useQuery({
    queryKey: ["moderation"],
    queryFn: () => api<ModerationItem[]>("/api/v1/moderation"),
  });
  const visible = useMemo(
    () =>
      (queue.data ?? []).filter(
        (item) => status === "all" || item.status === status,
      ),
    [queue.data, status],
  );
  const counts = useMemo(
    () =>
      (queue.data ?? []).reduce<Record<string, number>>((result, item) => {
        result[item.status] = (result[item.status] ?? 0) + 1;
        return result;
      }, {}),
    [queue.data],
  );
  const selected = queue.data?.find((item) => `${item.kind}:${item.id}` === previewKey);
  const selectedKey = selected && `${selected.kind}:${selected.id}`;
  const selectedEditHref = selected && moderationEditHref(
    selected.kind, selected.id, user.data?.permissions ?? [],
  );

  function setPreview(item: ModerationItem | null) {
    const key = item ? `${item.kind}:${item.id}` : null;
    if (key === previewKey) return;
    const params = new URLSearchParams(searchParams.toString());
    if (key) params.set("review", key);
    else params.delete("review");
    const query = params.toString();
    const href = query ? `${pathname}?${query}` : pathname;
    if (key && !previewKey) window.history.pushState(null, "", href);
    else window.history.replaceState(null, "", href);
  }

  useLayoutEffect(() => {
    if (selectedKey) {
      const heading = previewHeading.current;
      if (window.matchMedia("(width < 80rem)").matches) heading?.scrollIntoView({ block: "start" });
      heading?.focus({ preventScroll: true });
    } else if (previewOpener.current) {
      const opener = previewOpener.current;
      previewOpener.current = null;
      (opener.isConnected ? opener : queueHeading.current)?.focus();
    }
  }, [selectedKey]);

  function openDecision(item: ModerationItem, value: ModerationDecision, opener: HTMLElement) {
    setNote("");
    setDecision({ item, value, opener });
  }

  const saveDecision = useMutation({
    mutationFn: ({
      item,
      value,
    }: {
      item: ModerationItem;
      value: ModerationDecision;
    }) =>
      api<ModerationItem>(`/api/v1/moderation/${item.kind}/${item.id}`, {
        method: "POST",
        body: {
          decision: value,
          note,
          expected_version: item.version,
        },
      }),
    onSuccess: async (_result, variables) => {
      toast.success(
        variables.value === "approve"
          ? "Content published"
          : variables.value === "changes_requested"
            ? "Content returned for changes"
            : "Content withdrawn",
      );
      await queryClient.invalidateQueries({ queryKey: ["moderation"] });
      setDecision(undefined);
      setNote("");
      if (status !== "all") setPreview(null);
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Moderation action failed",
      ),
  });

  return (
    <div className="grid min-w-0 gap-4">
      <DashboardPageHeading icon={ClipboardCheck}>
        Moderation
      </DashboardPageHeading>
      <div className={`grid min-w-0 items-start gap-4 ${selected ? "xl:grid-cols-[minmax(18rem,0.8fr)_minmax(0,1.55fr)]" : ""}`}>
        <section aria-label="Publishing queue" className={selected ? "hidden min-w-0 xl:block" : "min-w-0"}>
          <h2 ref={queueHeading} tabIndex={-1} className="sr-only">Publishing queue</h2>
          <div
            className="workspace-folio mb-3 flex min-w-0 flex-wrap items-center gap-1 px-2 py-2"
            role="group"
            aria-label="Filter by status"
          >
            {filters.map((filter) => (
              <button
                key={filter.value}
                type="button"
                aria-pressed={status === filter.value}
                onClick={() => {
                  setStatus(filter.value);
                  if (selected && filter.value !== "all" && selected.status !== filter.value) setPreview(null);
                }}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold ${status === filter.value ? "bg-coral/12 text-coral" : "text-muted hover:bg-panel hover:text-ink"}`}
              >
                {filter.label}
                {filter.value !== "all" && queue.isSuccess && (
                  <span className="rounded bg-panel px-1 py-0.5 tabular-nums">{counts[filter.value] ?? 0}</span>
                )}
              </button>
            ))}
          </div>

          {queue.isLoading ? (
            <DashboardLoading label="Loading publishing queue…" />
          ) : queue.error ? (
            <Card>
              <CardContent className="py-10 text-center">
                <FileWarning aria-hidden="true" className="mx-auto size-7 text-coral" />
                <p className="mt-3 font-semibold">The moderation queue could not be loaded.</p>
                <Button variant="outline" size="sm" className="mt-3" onClick={() => void queue.refetch()}>Try again</Button>
              </CardContent>
            </Card>
          ) : visible.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center">
                <CheckCircle2 aria-hidden="true" className="mx-auto size-7 text-emerald-600 dark:text-emerald-300" />
                <p className="mt-3 font-semibold">{status === "review" ? "No items need review" : "No content in this view"}</p>
              </CardContent>
            </Card>
          ) : (
            <ul className="workspace-folio divide-y divide-line overflow-hidden">
              {visible.map((item) => (
                <li key={`${item.kind}-${item.id}`}>
                  <article
                    className={`flex min-w-0 flex-wrap items-start justify-between gap-2 px-4 py-3 ${selected?.id === item.id && selected.kind === item.kind ? "bg-coral/10" : ""}`}
                  >
                    <div className="min-w-0 flex-1">
                      <h2 className="text-sm font-semibold [overflow-wrap:anywhere]">{item.title}</h2>
                      {item.summary && <p className="mt-1 line-clamp-1 text-xs text-muted [overflow-wrap:anywhere]">{item.summary}</p>}
                      <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                        <span>{humanize(item.kind)}</span>
                        <span>{humanize(item.status)}</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock3 aria-hidden="true" className="size-3" />
                          {formatDistanceToNow(new Date(item.updated_at), { addSuffix: true })}
                        </span>
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      aria-pressed={selected?.id === item.id && selected.kind === item.kind}
                      onClick={(event) => {
                        previewOpener.current = event.currentTarget;
                        setPreview(item);
                      }}
                    >
                      <Eye aria-hidden="true" className="size-3.5" /> Preview
                    </Button>
                  </article>
                </li>
              ))}
            </ul>
          )}
        </section>

        {selected && (
          <section aria-label="Publishing preview" className="workspace-folio min-w-0 overflow-hidden xl:sticky xl:top-20">
            <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 border-b border-line p-4">
              <div className="min-w-0">
                <Button type="button" variant="ghost" size="sm" className="-ml-2 xl:hidden" onClick={() => setPreview(null)}>
                  <ArrowLeft aria-hidden="true" className="size-4" /> Back to queue
                </Button>
                <h2 ref={previewHeading} tabIndex={-1} className="scroll-mt-20 text-sm font-semibold">
                  Publishing preview
                </h2>
                <p className="mt-1 text-xs text-muted">{humanize(selected.kind)} · {humanize(selected.status)}</p>
              </div>
              <Button type="button" variant="ghost" size="sm" className="hidden xl:inline-flex" onClick={() => setPreview(null)}>
                <X aria-hidden="true" className="size-4" /> Close preview
              </Button>
              <div className="flex w-full flex-wrap gap-2">
                {selectedEditHref && (
                  <Button asChild size="sm" variant="outline">
                    <Link href={selectedEditHref}>Edit <ArrowUpRight aria-hidden="true" className="size-3.5" /></Link>
                  </Button>
                )}
                {selected.status === "review" ? (
                  <>
                    <Button size="sm" variant="outline" onClick={(event) => openDecision(selected, "changes_requested", event.currentTarget)}>
                      <RotateCcw aria-hidden="true" className="size-3.5" /> Return
                    </Button>
                    <Button size="sm" onClick={(event) => openDecision(selected, "approve", event.currentTarget)}>
                      <CheckCircle2 aria-hidden="true" className="size-3.5" /> Publish
                    </Button>
                  </>
                ) : selected.status === "published" ? (
                  <Button size="sm" variant="outline" onClick={(event) => openDecision(selected, "withdraw", event.currentTarget)}>
                    Withdraw
                  </Button>
                ) : null}
              </div>
            </div>
            <div className="public-site min-w-0 xl:max-h-[calc(100dvh-13rem)] xl:overflow-auto xl:overscroll-contain">
              <PublishingPreview target={{ kind: selected.kind, id: selected.id }} />
            </div>
          </section>
        )}
      </div>

      {decision ? (
        <DashboardOverlay
          label="Confirm moderation decision"
          opener={decision.opener}
          onClose={() => { if (!saveDecision.isPending) setDecision(undefined); }}
          className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-line bg-paper p-6 shadow-2xl backdrop:bg-black/45 sm:p-8"
        >
            <div className="flex items-start justify-between gap-5">
              <div>
                <p className="eyebrow text-coral">Moderation decision</p>
                <h2 className="mt-3 text-2xl font-black">
                  {decision.value === "approve"
                    ? "Publish this content?"
                    : decision.value === "changes_requested"
                      ? "Return for changes"
                      : "Withdraw from the public site"}
                </h2>
              </div>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Close moderation dialog"
                disabled={saveDecision.isPending}
                onClick={() => setDecision(undefined)}
              >
                <X className="size-5" />
              </Button>
            </div>
            <p className="mt-3 text-sm text-muted">{decision.item.title}</p>
            <label className="mt-6 grid gap-2 text-xs font-bold">
              Decision note{" "}
              {decision.value === "approve" ? "(optional)" : "(required)"}
              <textarea
                data-initial-focus
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder={
                  decision.value === "approve"
                    ? "Optional internal publication note"
                    : "Give the editor a clear, actionable reason"
                }
                className="min-h-32 rounded-xl border border-line bg-panel p-4 text-sm font-normal outline-none focus:border-ink/25"
              />
            </label>
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDecision(undefined)}>
                Cancel
              </Button>
              <Button
                disabled={
                  saveDecision.isPending ||
                  (decision.value !== "approve" && note.trim().length === 0)
                }
                onClick={() =>
                  saveDecision.mutate({
                    item: decision.item,
                    value: decision.value,
                  })
                }
              >
                {saveDecision.isPending ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : null}
                Confirm decision
              </Button>
            </div>
        </DashboardOverlay>
      ) : null}
    </div>
  );
}
