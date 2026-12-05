"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowDownToLine,
  ArrowRight,
  CalendarDays,
  Check,
  Clock3,
  LockKeyhole,
  Plus,
  Search,
  Users,
  Vote,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useDeferredValue, useState } from "react";

import { useRealtime } from "@/components/realtime-provider";
import { DashboardPageHeading } from "@/components/dashboard/dashboard-page-heading";
import { DashboardPagination } from "@/components/dashboard/dashboard-pagination";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { formatPollDate, type Poll, type PollPage } from "@/lib/polls";
import { cn, formatNumber } from "@/lib/utils";

import {
  PollError,
  PollLoading,
  PollStatusBadge,
  usePollBoundaryRefresh,
} from "./poll-ui";

const pollViews = ["all", "awaiting", "open", "scheduled", "closed", "draft"] as const;
type PollFilter = (typeof pollViews)[number];

function needsVote(poll: Poll) {
  return poll.can_vote && !poll.has_voted;
}

function PollListCard({
  poll,
  receivedAt,
}: {
  poll: Poll;
  receivedAt: number;
}) {
  usePollBoundaryRefresh(poll, receivedAt);
  const deadline = poll.status === "scheduled" ? poll.opens_at
    : poll.status === "closed" ? (poll.closed_at ?? poll.closes_at) : poll.closes_at;
  const deadlineLabel = poll.status === "scheduled" ? "Opens" : poll.status === "closed" ? "Closed" : "Closes";
  const action = needsVote(poll) ? "Vote now" : poll.status === "draft" ? "Continue draft"
    : poll.can_view_results ? "View results" : "View poll";
  return (
    <Link
      href={`/dashboard/polls/${poll.id}`}
      className={cn("workspace-folio group flex h-full min-w-0 flex-col p-4 transition-colors hover:border-coral/65", needsVote(poll) && "border-s-coral border-s-[3px]")}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PollStatusBadge status={poll.status} />
        {poll.has_voted ? (
          <span className="inline-flex items-center gap-1.5 text-[.68rem] font-bold text-muted">
            <Check className="size-3.5" /> You voted
          </span>
        ) : null}
      </div>
      <h2 className="mt-3 text-lg leading-snug font-semibold tracking-tight [overflow-wrap:anywhere]">{poll.title}</h2>
      <p className="mt-1.5 line-clamp-3 flex-1 text-sm leading-6 text-muted [overflow-wrap:anywhere]">
        {poll.question}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-3">
        <span className={cn("inline-flex items-center gap-1.5 text-sm font-semibold text-coral",
          needsVote(poll) && "rounded-md bg-coral/10 px-2 py-1")}>
          {action} <ArrowRight aria-hidden="true" className="size-3.5" />
        </span>
        {deadline && (
          <span className="inline-flex items-center gap-1.5 text-xs text-muted">
            <CalendarDays aria-hidden="true" className="size-3.5" />
            {deadlineLabel} {formatPollDate(deadline)} GMT
          </span>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <LockKeyhole aria-hidden="true" className="size-3.5" />
          {poll.privacy === "named" ? "Named ballot" : "Confidential ballot"}
        </span>
        {poll.can_manage && (
          <span className="inline-flex items-center gap-1.5">
            <Users aria-hidden="true" className="size-3.5" /> {formatNumber(poll.eligible_count)} eligible
          </span>
        )}
      </div>
    </Link>
  );
}

function PollCards({ items, receivedAt }: { items: Poll[]; receivedAt: number }) {
  return (
    <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
      {items.map((poll) => <PollListCard poll={poll} receivedAt={receivedAt} key={poll.id} />)}
    </div>
  );
}

export function PollsClient() {
  const { state: connection } = useRealtime();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = pollViews.find((view) => view === params.get("view")) ?? "all";
  const [search, setSearch] = useState("");
  const q = useDeferredValue(search.trim());
  const [page, setPage] = useState(1);
  const user = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => api<{ permissions: string[] }>("/api/v1/auth/me"),
    staleTime: 60_000,
  });
  const canManage = user.data?.permissions.includes("polls.manage") ?? false;
  const polls = useQuery({
    queryKey: ["polls", "list", state, q, page],
    queryFn: () => {
      const search = new URLSearchParams({ state: state === "awaiting" ? "open" : state, q, page: String(page), page_size: "12" });
      if (state === "awaiting") search.set("awaiting_only", "true");
      if (state === "all") search.set("prioritize_actionable", "true");
      return api<PollPage<Poll>>(`/api/v1/polls?${search}`);
    },
    refetchInterval: connection === "live" ? false : 15_000,
  });
  const tabs: { key: PollFilter; label: string; icon: typeof Vote }[] = [
    { key: "all", label: "All polls", icon: Vote },
    { key: "awaiting", label: "Needs your vote", icon: Vote },
    { key: "open", label: "Open", icon: ArrowDownToLine },
    { key: "scheduled", label: "Upcoming", icon: Clock3 },
    { key: "closed", label: "Closed", icon: Check },
    ...(canManage
      ? [{ key: "draft" as const, label: "Drafts", icon: CalendarDays }]
      : []),
  ];
  const items = polls.data?.items ?? [];
  const awaiting = state === "all" ? items.filter(needsVote) : [];
  const other = state === "all" ? items.filter((poll) => !needsVote(poll)) : items;
  function changeView(view: PollFilter) {
    const next = new URLSearchParams(params.toString());
    if (view === "all") next.delete("view");
    else next.set("view", view);
    setPage(1);
    router.replace(next.size ? `${pathname}?${next}` : pathname, { scroll: false });
  }

  return (
    <div className="grid min-w-0 gap-4">
      <DashboardPageHeading
        icon={Vote}
        description="Vote in association polls and view published results."
        actions={canManage && (
          <Button asChild className="rounded-xl">
            <Link href="/dashboard/polls/new">
              <Plus aria-hidden="true" className="size-4" /> Create poll
            </Link>
          </Button>
        )}
      >
        Polls
      </DashboardPageHeading>
      <div className="workspace-folio flex min-w-0 flex-col justify-between gap-2.5 p-2.5 xl:flex-row xl:items-center">
        <div
          className="flex min-w-0 flex-wrap gap-1"
          role="group"
          aria-label="Filter polls"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                type="button"
                key={tab.key}
                aria-pressed={state === tab.key}
                onClick={() => changeView(tab.key)}
                className={cn(
                  "inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition-colors",
                  state === tab.key
                    ? "bg-coral/12 text-coral"
                    : "text-muted hover:text-ink",
                )}
              >
                <Icon className="size-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
        <label className="dashboard-search-field flex min-h-11 min-w-0 items-center gap-2 rounded-lg border border-line bg-panel px-3 xl:w-70">
          <Search className="size-4 text-muted" />
          <input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            aria-label="Search polls"
            placeholder="Search questions or titles…"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
        </label>
      </div>
      {polls.isLoading ? (
        <PollLoading />
      ) : polls.error ? (
        <PollError retry={() => polls.refetch()} />
      ) : items.length ? (
        <div className="grid gap-5">
          {awaiting.length > 0 && (
            <section className="grid gap-2" aria-label="Polls awaiting your vote">
              <h2 className="text-base font-semibold">Needs your vote</h2>
              <PollCards items={awaiting} receivedAt={polls.dataUpdatedAt} />
            </section>
          )}
          {other.length > 0 && (
            <section className="grid gap-2" aria-label={awaiting.length ? "Other polls" : "Poll list"}>
              {awaiting.length > 0 && <h2 className="text-base font-semibold">Other polls</h2>}
              <PollCards items={other} receivedAt={polls.dataUpdatedAt} />
            </section>
          )}
        </div>
      ) : (
        <div className="workspace-folio grid justify-items-center rounded-3xl p-12 text-center">
          <Vote className="size-9 text-gold" />
          <h2 className="display-type mt-5 text-2xl">
            {page > 1
              ? "No polls on this page"
              : search
                ? "No matching polls"
                : state === "awaiting"
                  ? "No polls need your vote"
                  : state === "draft" ? "No draft polls" : "No polls in this view"}
          </h2>
          <p className="mt-3 max-w-md text-sm leading-6 text-muted">
            {page > 1
              ? "Go to a previous page to see earlier results."
              : search
                ? "Try a different title or question."
                : "Polls you are eligible to participate in will appear here."}
          </p>
          {canManage && !search && page === 1 && (state === "draft" || state === "all") ? (
            <Button asChild className="mt-6">
              <Link href="/dashboard/polls/new">
                <Plus className="size-4" /> Create the first poll
              </Link>
            </Button>
          ) : null}
        </div>
      )}
      {(polls.data || page > 1) && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
          <p>
            {polls.data
              ? `${formatNumber(polls.data.total)} ${polls.data.total === 1 ? "poll" : "polls"} · `
              : ""}
            Times in Accra (GMT)
          </p>
          {(page > 1 || (polls.data?.pages ?? 1) > 1) && (
            <DashboardPagination
              page={page}
              pages={polls.data?.pages ?? page}
              onPage={setPage}
              label="Poll pages"
            />
          )}
        </div>
      )}
    </div>
  );
}
