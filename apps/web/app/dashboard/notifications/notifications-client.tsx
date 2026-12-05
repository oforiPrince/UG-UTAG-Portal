"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import {
  ArrowLeft,
  Bell,
  Check,
  CheckCheck,
  LoaderCircle,
  RefreshCw,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useDeferredValue, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { NotificationMessageBody } from "@/components/dashboard/notification-message-body";
import { RichTextEditor } from "@/components/dashboard/rich-text-editor";
import { DashboardPageHeading } from "@/components/dashboard/dashboard-page-heading";
import { DashboardLoading } from "@/components/dashboard/dashboard-status";
import { DashboardPagination } from "@/components/dashboard/dashboard-pagination";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { api, PortalApiError } from "@/lib/api";
import { humanize } from "@/lib/utils";

type Notice = {
  id: string;
  category: string;
  priority: string;
  title: string;
  body: string;
  deep_link: string | null;
  read_at: string | null;
  created_at: string;
};
type AlertRecipient = { id: string; full_name: string };
type User = { permissions: string[] };
type Page<T> = { items: T[]; pages: number };

function SendDirectAlertDialog({ close }: { close: () => void }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const term = search.trim();
  const deferredSearch = useDeferredValue(term);
  const searchReady = term.length >= 2 && term === deferredSearch;
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [priority, setPriority] = useState("normal");
  const [deepLink, setDeepLink] = useState("");
  const recipients = useQuery({
    queryKey: ["notification-recipients", deferredSearch, page],
    queryFn: () => {
      const params = new URLSearchParams({
        q: deferredSearch,
        page: String(page),
      });
      return api<Page<AlertRecipient>>(
        `/api/v1/notifications/recipients?${params}`,
      );
    },
    enabled: searchReady,
  });
  const visible = searchReady ? (recipients.data?.items ?? []) : [];
  const allVisibleSelected =
    visible.length > 0 &&
    visible.every((recipient) => selected.includes(recipient.id));
  const lookupDenied =
    recipients.error instanceof PortalApiError &&
    recipients.error.status === 403;
  const canSend = selected.length > 0 && !lookupDenied;
  const send = useMutation({
    mutationFn: () =>
      api("/api/v1/notifications/send", {
        method: "POST",
        body: {
          user_ids: selected,
          category: "direct",
          priority,
          title,
          body,
          deep_link: deepLink || null,
        },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["notifications"] });
      toast.success(
        `Direct alert sent to ${selected.length} member${selected.length === 1 ? "" : "s"}`,
      );
      close();
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Could not send direct alert",
      ),
  });

  function toggle(id: string) {
    setSelected((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  }

  return (
    <div
      className="fixed inset-0 z-[90] flex justify-end bg-ink/20"
      onMouseDown={close}
    >
      <section
        className="h-full w-full max-w-2xl overflow-y-auto bg-paper p-6 shadow-2xl sm:p-8"
        role="dialog"
        aria-modal="true"
        aria-label="Send direct alert"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div>
            <p className="eyebrow text-coral">Member-specific communication</p>
            <h3 className="display-type mt-3 text-4xl">Send direct alert</h3>
            <p className="mt-3 max-w-xl text-sm leading-6 text-muted">
              Use this for a one-off alert to selected members. Publish official
              or role-wide communications from{" "}
              <Link
                className="font-bold text-coral underline"
                href="/dashboard/announcements"
              >
                Announcements
              </Link>
              .
            </p>
          </div>
          <Button
            size="icon"
            variant="ghost"
            onClick={close}
            aria-label="Close"
          >
            <X className="size-5" />
          </Button>
        </div>
        {lookupDenied ? (
          <p
            role="status"
            className="mt-6 rounded-xl border border-line bg-panel p-4 text-sm text-muted"
          >
            Your account no longer has permission to search for alert
            recipients.
          </p>
        ) : (
          <form
            className="mt-8 grid gap-5"
            onSubmit={(event) => {
              event.preventDefault();
              if (!canSend || send.isPending) return;
              if (!body.trim()) {
                toast.error("Write an alert message before sending.");
                return;
              }
              send.mutate();
            }}
          >
            <label className="grid gap-2 text-xs font-bold">
              Title
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                required
                placeholder="Enter the alert title"
                className="min-h-15 rounded-xl border border-line bg-panel px-5 text-base font-semibold outline-none focus:border-ink/25"
              />
            </label>
            <div className="grid gap-2 text-xs font-bold">
              <label
                id="notification-message-label"
                htmlFor="notification-message"
              >
                Message <span className="text-coral">*</span>
              </label>
              <RichTextEditor
                id="notification-message"
                labelledBy="notification-message-label"
                value={body}
                onChange={setBody}
                required
                placeholder="Write the notification message…"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-2 text-xs font-bold">
                Priority
                <select
                  value={priority}
                  onChange={(event) => setPriority(event.target.value)}
                  className="min-h-11 rounded-xl border border-line bg-panel px-4 text-sm font-normal outline-none"
                >
                  {["low", "normal", "high", "urgent"].map((item) => (
                    <option key={item} value={item}>
                      {humanize(item)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-2 text-xs font-bold">
                Dashboard link
                <input
                  value={deepLink}
                  onChange={(event) => setDeepLink(event.target.value)}
                  placeholder="/dashboard/events"
                  className="min-h-11 rounded-xl border border-line bg-panel px-4 text-sm font-normal outline-none"
                />
              </label>
            </div>

            <section>
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-black">Recipients</h4>
                <button
                  type="button"
                  disabled={visible.length === 0}
                  className="text-xs font-bold text-coral disabled:opacity-50"
                  onClick={() =>
                    setSelected((current) =>
                      visible.every((member) => current.includes(member.id))
                        ? current.filter(
                            (id) => !visible.some((member) => member.id === id),
                          )
                        : [
                            ...new Set([
                              ...current,
                              ...visible.map((member) => member.id),
                            ]),
                          ],
                    )
                  }
                >
                  {allVisibleSelected ? "Deselect visible" : "Select visible"}
                </button>
              </div>
              <label className="dashboard-search-field mt-3 flex min-h-11 items-center gap-3 rounded-xl border border-line bg-panel px-3">
                <Search className="size-4 text-muted" />
                <input
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                  aria-label="Search active members"
                  placeholder="Name or exact email"
                  maxLength={320}
                  className="w-full bg-transparent text-sm outline-none"
                />
              </label>
              <div className="mt-3 max-h-64 divide-y divide-line overflow-y-auto rounded-xl border border-line">
                {term.length < 2 ? (
                  <p className="p-3 text-sm text-muted">
                    Enter at least two characters to find active recipients.
                  </p>
                ) : !searchReady || recipients.isPending ? (
                  <p role="status" className="p-3 text-sm text-muted">
                    Loading recipients…
                  </p>
                ) : recipients.isError ? (
                  <div
                    role="status"
                    className="grid justify-items-start gap-2 p-3 text-sm"
                  >
                    <p>Recipients could not be loaded.</p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void recipients.refetch()}
                      disabled={recipients.isFetching}
                    >
                      Retry
                    </Button>
                  </div>
                ) : visible.length === 0 ? (
                  <p role="status" className="p-3 text-sm text-muted">
                    {page > 1
                      ? "There are no recipients on this page."
                      : "No active members match your search."}
                  </p>
                ) : (
                  visible.map((member) => (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => toggle(member.id)}
                      aria-pressed={selected.includes(member.id)}
                      className="flex w-full items-center gap-3 p-3 text-left hover:bg-ink/[.025]"
                    >
                      <span className="min-w-0 flex-1">
                        <b className="block truncate text-xs">
                          {member.full_name}
                        </b>
                      </span>
                      <span
                        className={`grid size-6 place-items-center rounded-full border ${selected.includes(member.id) ? "border-sky bg-sky text-white" : "border-line"}`}
                      >
                        {selected.includes(member.id) ? (
                          <Check className="size-3.5" />
                        ) : null}
                      </span>
                    </button>
                  ))
                )}
              </div>
              {searchReady &&
                (page > 1 || (recipients.data?.pages ?? 1) > 1) && (
                  <div className="mt-3">
                    <DashboardPagination
                      page={page}
                      pages={recipients.data?.pages ?? page}
                      onPage={setPage}
                      label="Recipient pages"
                    />
                  </div>
                )}
            </section>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
              <span className="text-xs text-muted">
                {selected.length} selected
              </span>
              <Button disabled={send.isPending || !canSend}>
                {send.isPending ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <Send className="size-4" />
                )}
                Send direct alert
              </Button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}

function notificationCategory(category: string) {
  if (category === "announcement") return "Official announcement";
  if (category === "direct") return "Direct alert";
  return humanize(category);
}

function messageExcerpt(html: string) {
  if (typeof document === "undefined") return "";
  const template = document.createElement("template");
  template.innerHTML = html.replace(/<\/(?:p|li|blockquote)>|<br\s*\/?>/gi, "$& ");
  return (template.content.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 220);
}

export function NotificationsClient() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const unreadOnly = searchParams.get("view") === "unread";
  const [sending, setSending] = useState(false);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Notice>();
  const [deleteTarget, setDeleteTarget] = useState<Notice>();
  const opener = useRef<HTMLButtonElement | null>(null);
  const listHeading = useRef<HTMLHeadingElement>(null);
  const detailHeading = useRef<HTMLHeadingElement>(null);

  const user = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => api<User>("/api/v1/auth/me"),
  });
  const query = useQuery({
    queryKey: ["notifications", "list", page, unreadOnly],
    queryFn: () =>
      api<Page<Notice>>(`/api/v1/notifications?page=${page}&page_size=30${unreadOnly ? "&unread_only=true" : ""}`),
  });

  function markSelectedRead(id?: string) {
    setSelected((current) => current && (!id || current.id === id)
      ? { ...current, read_at: current.read_at ?? new Date().toISOString() }
      : current);
  }

  const read = useMutation({
    mutationFn: (id: string) =>
      api(`/api/v1/notifications/${id}/read`, { method: "POST" }),
    onSuccess: async (_, id) => {
      markSelectedRead(id);
      await queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: () => toast.error("Could not mark the notification as read."),
  });
  const deleteNotification = useMutation({
    mutationFn: (id: string) =>
      api(`/api/v1/notifications/${id}/permanent`, { method: "DELETE" }),
    onSuccess: async (_, id) => {
      setSelected((current) => current?.id === id ? undefined : current);
      setDeleteTarget(undefined);
      await queryClient.invalidateQueries({ queryKey: ["notifications"] });
      toast.success("Notification deleted permanently");
    },
    onError: () => toast.error("Could not delete the notification."),
  });
  const readAll = useMutation({
    mutationFn: () => api("/api/v1/notifications/read-all", { method: "POST" }),
    onSuccess: async () => {
      markSelectedRead();
      setPage(1);
      await queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: () => toast.error("Could not mark notifications as read."),
  });

  const selectedId = selected?.id;
  useLayoutEffect(() => {
    if (selectedId) {
      if (window.matchMedia?.("(width < 64rem)").matches) {
        detailHeading.current?.scrollIntoView?.({ block: "start" });
      }
      detailHeading.current?.focus({ preventScroll: true });
    } else if (opener.current) {
      const trigger = opener.current;
      opener.current = null;
      (trigger.isConnected ? trigger : listHeading.current)?.focus();
    }
  }, [selectedId]);

  function changeView(unread: boolean) {
    if (unread === unreadOnly) return;
    const params = new URLSearchParams(searchParams.toString());
    if (unread) params.set("view", "unread");
    else params.delete("view");
    const search = params.toString();
    setPage(1);
    setSelected(undefined);
    router.replace(search ? `${pathname}?${search}` : pathname, { scroll: false });
  }

  const link = selected?.deep_link;
  const related = link?.startsWith("/") && !link.startsWith("//") && !link.includes("\\") ? link : null;
  const items = query.data?.items ?? [];

  return (
    <div className="grid min-w-0 gap-4">
      <DashboardPageHeading
        icon={Bell}
        actions={user.data?.permissions.includes("notifications.manage") && (
          <Button variant="outline" onClick={() => setSending(true)}>
            <Send aria-hidden="true" className="size-4" /> Send direct alert
          </Button>
        )}
      >
        Notifications
      </DashboardPageHeading>

      <div className={`grid min-w-0 items-start gap-4 ${selected ? "lg:grid-cols-[minmax(17rem,0.85fr)_minmax(0,1.3fr)]" : ""}`}>
        <section aria-label="Notification list" className={selected ? "hidden min-w-0 lg:grid lg:gap-3" : "grid min-w-0 gap-3"}>
          <h2 ref={listHeading} tabIndex={-1} className="sr-only">Notification list</h2>
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
              <div className="flex gap-1" role="group" aria-label="Notification views">
                <Button size="sm" variant={unreadOnly ? "ghost" : "outline"} aria-pressed={!unreadOnly} onClick={() => changeView(false)}>All</Button>
                <Button size="sm" variant={unreadOnly ? "outline" : "ghost"} aria-pressed={unreadOnly} onClick={() => changeView(true)}>Unread</Button>
              </div>
              <div className="flex flex-wrap gap-1">
                <Button size="sm" variant="ghost" onClick={() => readAll.mutate()} disabled={readAll.isPending}>
                  <CheckCheck aria-hidden="true" className="size-4" /> Mark all read
                </Button>
                <Button size="sm" variant="ghost" aria-label="Refresh notifications" onClick={() => void query.refetch()} disabled={query.isFetching}>
                  <RefreshCw aria-hidden="true" className="size-4" />
                </Button>
              </div>
            </div>
            {query.isLoading ? (
              <DashboardLoading label="Loading notifications…" />
            ) : query.error ? (
              <div className="grid justify-items-center gap-3 px-5 py-9 text-center">
                <p className="font-semibold">Inbox could not be loaded</p>
                <Button size="sm" variant="outline" onClick={() => void query.refetch()}>Try again</Button>
              </div>
            ) : items.length ? (
              <ul className="divide-y divide-line">
                {items.map((item) => {
                  const excerpt = messageExcerpt(item.body);
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        aria-pressed={item.id === selectedId}
                        className={`grid w-full min-w-0 gap-1 px-4 py-3 text-left hover:bg-panel sm:px-5 ${item.id === selectedId ? "bg-coral/10" : ""}`}
                        onClick={(event) => {
                          opener.current = event.currentTarget;
                          setSelected(item);
                          if (!item.read_at && !(read.isPending && read.variables === item.id)) read.mutate(item.id);
                        }}
                      >
                        <span className="flex min-w-0 items-baseline justify-between gap-3">
                          <span className={`min-w-0 text-sm [overflow-wrap:anywhere] ${item.read_at ? "font-medium" : "font-bold"}`}>
                            {!item.read_at && (
                              <>
                                <span aria-hidden="true" className="mr-1.5 inline-block size-1.5 rounded-full bg-coral" />
                                <span className="sr-only">Unread · </span>
                              </>
                            )}
                            {item.title}
                          </span>
                          <span className="shrink-0 text-xs text-muted">
                            {formatDistanceToNow(new Date(item.created_at), { addSuffix: true })}
                          </span>
                        </span>
                        {excerpt && <span className="line-clamp-1 text-xs leading-5 text-muted [overflow-wrap:anywhere]">{excerpt}</span>}
                        <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                          {notificationCategory(item.category)}
                          {item.priority !== "normal" && <span className="rounded bg-gold/15 px-1.5 py-0.5 font-semibold text-ink">{humanize(item.priority)} priority</span>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="grid justify-items-center gap-2 px-5 py-10 text-center">
                <Bell aria-hidden="true" className="size-6 text-muted" />
                <p className="font-semibold">{page > 1 ? "No notices on this page" : unreadOnly ? "No unread notifications" : "No notifications yet"}</p>
                {unreadOnly && page === 1 && (
                  <Button size="sm" variant="ghost" onClick={() => changeView(false)}>View all notifications</Button>
                )}
              </div>
            )}
          </Card>

          {(page > 1 || (query.data?.pages ?? 1) > 1) && (
            <DashboardPagination
              page={page}
              pages={query.data?.pages ?? page}
              onPage={setPage}
              label="Notification pages"
            />
          )}
        </section>

        {selected && (
          <section aria-label="Notification details" className="workspace-folio min-w-0 p-4 sm:p-5 lg:sticky lg:top-20">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <Button type="button" variant="ghost" size="sm" className="-ml-2 lg:hidden" onClick={() => setSelected(undefined)}>
                <ArrowLeft aria-hidden="true" className="size-4" /> Back to notifications
              </Button>
              <Button type="button" variant="ghost" size="sm" className="ml-auto hidden lg:inline-flex" onClick={() => setSelected(undefined)}>
                <X aria-hidden="true" className="size-4" /> Close details
              </Button>
            </div>
            <h2 ref={detailHeading} tabIndex={-1} className="scroll-mt-20 text-lg font-semibold [overflow-wrap:anywhere]">{selected.title}</h2>
            <p className="mt-1 text-xs text-muted">
              {notificationCategory(selected.category)} · {humanize(selected.priority)} priority ·{" "}
              {formatDistanceToNow(new Date(selected.created_at), { addSuffix: true })}
            </p>
            <div className="mt-4 border-t border-line pt-3">
              <NotificationMessageBody html={selected.body} />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {related && <Button asChild size="sm" variant="outline"><Link href={related}>Open related item</Link></Button>}
              {!selected.read_at && (
                <Button size="sm" variant="ghost" disabled={read.isPending && read.variables === selected.id} onClick={() => read.mutate(selected.id)}>
                  Mark notification as read
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(selected)}>
                <Trash2 aria-hidden="true" className="size-4" /> Delete notification
              </Button>
            </div>
          </section>
        )}
      </div>

      {sending && user.data?.permissions.includes("notifications.manage") && (
        <SendDirectAlertDialog close={() => setSending(false)} />
      )}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this notification?"
        description={`“${deleteTarget?.title ?? "Notification"}” will be permanently removed from your inbox. This cannot be undone.`}
        confirmLabel="Delete notification"
        danger
        busy={deleteNotification.isPending}
        onCancel={() => setDeleteTarget(undefined)}
        onConfirm={() => { if (deleteTarget) deleteNotification.mutate(deleteTarget.id); }}
      />
    </div>
  );
}
