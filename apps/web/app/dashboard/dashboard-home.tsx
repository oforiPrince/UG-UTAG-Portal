"use client";

import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import {
  Activity,
  ArrowRight,
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  FileText,
  LayoutDashboard,
  MapPin,
  MessageSquareText,
  Users,
  Vote,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { DashboardLoading } from "@/components/dashboard/dashboard-status";
import { WorkspaceRichTextValue } from "@/components/dashboard/workspace-rich-text-value";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api } from "@/lib/api";
import { activityLogPath, dashboardReturnTo } from "@/lib/dashboard-paths";
import { formatPollDate, type Poll, type PollPage } from "@/lib/polls";
import { formatNumber, humanize } from "@/lib/utils";

type Metric = {
  key: string;
  label: string;
  value: number | string;
};
type Event = {
  id: string;
  title: string;
  start_date: string;
  venue: string | null;
  registrations: number;
  registered: boolean;
};
type Notice = {
  id: string;
  title: string;
  priority: string;
  created_at: string;
  read_at: string | null;
  deep_link?: string | null;
};
type ActivityEntry = {
  id: string;
  action: string;
  actor_name: string;
  resource_type: string;
  created_at: string;
};
type Overview = {
  metrics: Metric[];
  upcoming_events: Event[];
  recent_notifications: Notice[];
  recent_activity: ActivityEntry[];
  sections: string[];
  executive_appointment: { position: string; biography_html: string } | null;
};

const accraTime = { timeZone: "Africa/Accra" };
const dateLabel = new Intl.DateTimeFormat("en-GH", {
  ...accraTime,
  weekday: "long",
  day: "numeric",
  month: "long",
});
const eventDay = new Intl.DateTimeFormat("en-GH", {
  ...accraTime,
  day: "2-digit",
});
const eventMonth = new Intl.DateTimeFormat("en-GH", {
  ...accraTime,
  month: "short",
});

const metrics = {
  members: { icon: Users, href: "/dashboard/members" },
  documents: { icon: FileText, href: "/dashboard/documents" },
  events: { icon: CalendarDays, href: "/dashboard/events" },
  unread: { icon: Bell, href: "/dashboard/notifications" },
};

function PanelTitle({
  children,
  href,
  linkLabel,
}: {
  children: ReactNode;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3.5 sm:px-5">
      <h2 className="text-lg font-semibold tracking-tight">{children}</h2>
      {href && (
        <Link
          href={href}
          className="inline-flex min-h-8 items-center gap-1.5 rounded-md text-sm font-semibold text-coral hover:underline"
        >
          {linkLabel}
          <ArrowRight aria-hidden="true" className="size-3.5" />
        </Link>
      )}
    </div>
  );
}

function OverviewLink({
  href,
  icon: Icon,
  title,
  children,
}: {
  href: string;
  icon: typeof Vote;
  title: string;
  children?: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="group flex min-h-14 items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-panel"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-coral/10 text-coral">
        <Icon aria-hidden="true" className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm leading-5 font-semibold [overflow-wrap:anywhere]">
          {title}
        </span>
        {children && (
          <span className="mt-0.5 block text-xs leading-5 text-muted">
            {children}
          </span>
        )}
      </span>
      <ArrowRight
        aria-hidden="true"
        className="size-4 shrink-0 text-muted group-hover:text-coral"
      />
    </Link>
  );
}

export function DashboardHome() {
  const identity = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () =>
      api<{ full_name: string; permissions: string[] }>("/api/v1/auth/me"),
  });
  const overview = useQuery({
    queryKey: ["dashboard", "overview"],
    queryFn: () => api<Overview>("/api/v1/dashboard/overview"),
    refetchInterval: 120_000,
  });
  const permissions = identity.data?.permissions ?? [];
  const canChat = permissions.includes("chat.use");
  const canReadDocuments = permissions.includes("documents.view");
  const polls = useQuery({
    queryKey: ["polls", "overview"],
    queryFn: () =>
      api<PollPage<Poll>>(
        "/api/v1/polls?state=open&eligible_only=true&awaiting_only=true&page_size=3",
      ),
    refetchInterval: 60_000,
  });

  const data = overview.data;
  const unread = data?.metrics.find((metric) => metric.key === "unread")?.value;
  const pollItems = polls.data?.items ?? [];
  const pendingPolls = pollItems.filter(
    (poll) => poll.can_vote && !poll.has_voted,
  );
  const hasActions = pendingPolls.length > 0 || Number(unread) > 0;
  const attentionUnavailable = overview.isError || polls.isError;
  const appointment = data?.executive_appointment;

  return (
    <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
      <section className="dashboard-overview-banner relative overflow-hidden rounded-2xl p-5 sm:px-7 sm:py-6">
        <div className="relative flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div className="min-w-0">
            <p className="mb-2.5 flex items-center gap-2 text-xs font-medium text-[#eac775]">
              <CalendarDays aria-hidden="true" className="size-3.5" />
              {dateLabel.format(new Date())}
            </p>
            <h1 className="display-type dashboard-page-title">Overview</h1>
            {identity.data?.full_name && (
              <p className="mt-1.5 text-sm leading-6 text-slate-200 [overflow-wrap:anywhere]">
                Welcome, {identity.data.full_name}.
              </p>
            )}
          </div>
          <div className="flex min-w-0 flex-wrap gap-2">
            <Button asChild variant="gold">
              <Link href="/dashboard/polls">
                Browse polls{" "}
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </Button>
            {canChat && (
              <Button asChild variant="outline" className="border-white/25 bg-white/8 px-4 font-semibold text-white hover:border-white/50 hover:bg-white/15">
                <Link href="/dashboard/chat">
                  <MessageSquareText aria-hidden="true" className="size-4" /> Open chat
                </Link>
              </Button>
            )}
          </div>
        </div>
      </section>

      {overview.isPending ? (
        <DashboardLoading label="Loading latest association updates…" />
      ) : null}

      {overview.isError && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper px-4 py-3"
          role="status"
        >
          <p className="text-sm font-semibold">
            {data
              ? "Some overview data could not be refreshed."
              : "Association updates could not be loaded."}
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void overview.refetch()}
          >
            Try again
          </Button>
        </div>
      )}

      <section className="grid min-w-0 items-start gap-4 md:grid-cols-2 sm:gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card>
          <PanelTitle>Needs attention</PanelTitle>
          <div className="space-y-0.5 p-2 sm:px-3">
            {pendingPolls.map((poll) => (
              <OverviewLink
                key={poll.id}
                href={`/dashboard/polls/${encodeURIComponent(poll.id)}`}
                icon={Vote}
                title={poll.title}
              >
                Vote now{poll.closes_at ? ` · Closes ${formatPollDate(poll.closes_at)} GMT` : ""}
              </OverviewLink>
            ))}
            {Number(unread) > 0 && (
              <OverviewLink
                href="/dashboard/notifications?view=unread"
                icon={Bell}
                title={`${unread} unread ${Number(unread) === 1 ? "notification" : "notifications"}`}
              >
                Open your inbox
              </OverviewLink>
            )}
            {!hasActions && !attentionUnavailable && (
              <p className="flex items-center gap-3 px-2 py-3 text-sm text-muted">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-panel text-coral">
                  <Check aria-hidden="true" className="size-4" />
                </span>
                {polls.isPending || overview.isPending
                  ? "Checking for updates…"
                  : "No pending items in the latest updates."}
              </p>
            )}
            {polls.isError && (
              <p className="px-2 py-2 text-sm text-muted">
                Some updates are unavailable.{" "}
                <button
                  className="font-semibold text-coral hover:underline"
                  onClick={() => void polls.refetch()}
                >
                  Retry
                </button>
              </p>
            )}
            {(polls.data?.total ?? 0) > pendingPolls.length && (
              <Link
                href="/dashboard/polls?view=awaiting"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-coral hover:bg-panel"
              >
                View polls awaiting your vote{" "}
                <ArrowRight aria-hidden="true" className="size-3.5" />
              </Link>
            )}
          </div>
        </Card>

        {data && (
          <Card>
            <PanelTitle href="/dashboard/events" linkLabel="All events">
              Upcoming events
            </PanelTitle>
            {data.upcoming_events.length ? (
              <ul className="divide-y divide-line/75 px-2 sm:px-3">
                {data.upcoming_events.map((event) => (
                  <li key={event.id}>
                    <Link
                      href={`/dashboard/events/${encodeURIComponent(event.id)}`}
                      className="group grid min-h-[4.5rem] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-panel"
                    >
                      <span className="grid h-12 w-11 content-center justify-items-center rounded-lg border border-line bg-panel">
                        <b className="text-lg leading-none tabular-nums">
                          {eventDay.format(new Date(event.start_date))}
                        </b>
                        <small className="mt-0.5 text-[.68rem] font-semibold text-coral uppercase">
                          {eventMonth.format(new Date(event.start_date))}
                        </small>
                      </span>
                      <span className="min-w-0">
                        <b className="block text-sm leading-5 [overflow-wrap:anywhere]">
                          {event.title}
                        </b>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs leading-5 text-muted">
                          {event.venue && (
                            <span className="inline-flex min-w-0 items-center gap-1">
                              <MapPin
                                aria-hidden="true"
                                className="size-3 shrink-0"
                              />
                              <span className="truncate">{event.venue}</span>
                            </span>
                          )}
                          {event.registered ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-coral">
                              <Check aria-hidden="true" className="size-3" />{" "}
                              Registered
                            </span>
                          ) : (
                            <span>
                              {formatNumber(event.registrations)} registered
                            </span>
                          )}
                        </span>
                      </span>
                      <ArrowRight
                        aria-hidden="true"
                        className="size-4 text-muted group-hover:text-coral"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-sm text-muted">
                No upcoming events are on the calendar.
              </p>
            )}
          </Card>
        )}
      </section>

      {data && data.metrics.length > 0 && (
        <section
          aria-label="Key figures"
          className="grid grid-cols-2 gap-2.5 md:gap-4 lg:grid-cols-3 xl:grid-cols-4"
        >
          {data.metrics.map((metric) => {
            const { icon: Icon, href } = metrics[
              metric.key as keyof typeof metrics
            ] ?? { icon: LayoutDashboard, href: null };
            const body = (
              <>
                <div className="flex items-start justify-between gap-1">
                  <span className="grid size-9 place-items-center rounded-lg bg-coral/10 text-coral sm:size-10">
                    <Icon aria-hidden="true" className="size-[1.1rem]" />
                  </span>
                  {href && (
                    <ArrowRight
                      aria-hidden="true"
                      className="size-4 text-muted"
                    />
                  )}
                </div>
                <strong className="mt-3 block text-2xl leading-none font-semibold tracking-tight tabular-nums sm:text-3xl">
                  {typeof metric.value === "number"
                    ? formatNumber(metric.value)
                    : metric.value}
                </strong>
                <span className="mt-1.5 block text-xs leading-5 font-medium text-muted sm:text-sm">
                  {metric.label}
                </span>
              </>
            );
            const className = "workspace-folio block p-3.5 sm:p-4";
            return href ? (
              <Link
                key={metric.key}
                href={href}
                className={
                  className + " transition-colors hover:border-coral/70"
                }
              >
                {body}
              </Link>
            ) : (
              <div key={metric.key} className={className}>
                {body}
              </div>
            );
          })}
        </section>
      )}

      <section
        aria-label="Recent information"
        className="grid min-w-0 gap-4 sm:gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]"
      >
        <Card>
          <PanelTitle href="/dashboard/notifications" linkLabel="Open inbox">
            Recent notifications
          </PanelTitle>
          {data?.recent_notifications.length ? (
            <ul className="divide-y divide-line/75 px-2 sm:px-3">
              {data.recent_notifications.slice(0, 4).map((item) => (
                <li key={item.id}>
                  <OverviewLink
                    href={dashboardReturnTo(
                      item.deep_link ?? null,
                      "/dashboard/notifications",
                    )}
                    icon={Bell}
                    title={item.title}
                  >
                    {item.read_at ? "Read" : "Unread"} ·{" "}
                    {formatDistanceToNow(new Date(item.created_at), {
                      addSuffix: true,
                    })}
                  </OverviewLink>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-6 text-sm text-muted">
              {data
                ? "No recent notifications."
                : "Open your inbox to check for updates."}
            </p>
          )}
        </Card>
        {permissions.includes("audit.view") && data?.sections.includes("activity") && (
          <Card>
            <PanelTitle href={activityLogPath} linkLabel="Activity log">
              Recent association changes
            </PanelTitle>
            {data.recent_activity.length ? (
              <ul className="divide-y divide-line/75 px-2 sm:px-3">
                {data.recent_activity.slice(0, 4).map((entry) => (
                  <li key={entry.id}>
                    <OverviewLink
                      href={activityLogPath}
                      icon={Activity}
                      title={humanize(entry.action)}
                    >
                      {entry.actor_name} · {humanize(entry.resource_type)} ·{" "}
                      {formatDistanceToNow(new Date(entry.created_at), {
                        addSuffix: true,
                      })}
                    </OverviewLink>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-sm text-muted">
                No recent audit activity.
              </p>
            )}
          </Card>
        )}
        {appointment && (
          <Card>
            <PanelTitle
              href="/dashboard/profile"
              linkLabel="Edit public profile"
            >
              Your executive appointment
            </PanelTitle>
            <div className="p-4 sm:p-5">
              <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
                <BriefcaseBusiness
                  aria-hidden="true"
                  className="size-4 text-coral"
                />{" "}
                {humanize(appointment.position)}
              </p>
              <WorkspaceRichTextValue html={appointment.biography_html} />
            </div>
          </Card>
        )}
        {canReadDocuments && (
          <Card>
            <PanelTitle href="/dashboard/documents" linkLabel="Browse library">
              Member resources
            </PanelTitle>
            <div className="p-2 sm:px-3">
              <OverviewLink
                href="/dashboard/documents"
                icon={FileText}
                title="Documents and circulars"
              >
                Find files shared with you
              </OverviewLink>
            </div>
          </Card>
        )}
      </section>
    </div>
  );
}
