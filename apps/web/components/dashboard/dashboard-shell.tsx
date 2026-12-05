"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronRight, LogOut, Menu, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Logo } from "@/components/logo";
import { AccountMenu } from "@/components/dashboard/account-menu";
import { ActivePollPrompt } from "@/components/dashboard/active-poll-prompt";
import { DashboardOverlay } from "@/components/dashboard/dashboard-overlay";
import { DashboardLoading } from "@/components/dashboard/dashboard-status";
import { NotificationBell } from "@/components/dashboard/notification-bell";
import { ThemePicker } from "@/components/dashboard/theme-picker";
import { useRealtime } from "@/components/realtime-provider";
import { Button } from "@/components/ui/button";
import { api, PortalApiError } from "@/lib/api";
import {
  canAccessDashboardSection,
  isNavigationHrefActive,
  navigation,
  navigationItemForPath,
} from "@/lib/navigation";
import { cn, humanize, initials } from "@/lib/utils";

type User = {
  id: string;
  full_name: string;
  email: string;
  profile_media_id: string | null;
  must_change_password: boolean;
  must_complete_executive_profile: boolean;
  roles: string[];
  permissions: string[];
};

const memberShortcuts = ["", "events", "polls", "chat", "documents", "notifications"];
const staffShortcuts = ["", "members", "polls", "events", "chat", "documents"];

function LiveState() {
  const { state } = useRealtime();
  const label =
    state === "live"
      ? "Live updates connected"
      : state === "connecting"
        ? "Reconnecting live updates"
        : "Live updates offline";
  return (
    <span title={label} aria-label={label} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-line bg-panel px-2.5 text-xs font-medium text-muted">
      <span
        className={cn(
          "size-1.5 rounded-full",
          state === "live"
            ? "bg-emerald-500"
            : state === "connecting"
              ? "motion-safe:animate-pulse bg-amber-500"
              : "bg-muted/70",
        )}
      />
      <span>{state === "live" ? "Live" : state === "connecting" ? "Connecting" : "Offline"}</span>
    </span>
  );
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [overlay, setOverlay] = useState<{
    kind: "navigation" | "search";
    pathname: string;
    opener: HTMLElement | null;
  }>();
  const [commandQuery, setCommandQuery] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const activeOverlay = overlay?.pathname === pathname ? overlay : undefined;
  const closeOverlay = () => setOverlay(undefined);
  function openOverlay(kind: "navigation" | "search", opener: HTMLElement) {
    setCommandQuery("");
    setOverlay({ kind, pathname, opener });
  }
  const user = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => api<User>("/api/v1/auth/me"),
    retry: false,
  });
  const expired =
    user.error instanceof PortalApiError && user.error.status === 401;
  const identity = expired ? undefined : user.data;
  const setupPath = identity?.must_change_password
    ? "/dashboard/profile?password=required"
    : identity?.must_complete_executive_profile
      ? "/dashboard/profile?executive=required"
      : undefined;
  const redirectingToProfile = Boolean(
    setupPath && pathname !== "/dashboard/profile",
  );

  useEffect(() => {
    if (expired) {
      const next = pathname + window.location.search;
      router.replace(`/login?${new URLSearchParams({ next })}`);
    } else if (setupPath && pathname !== "/dashboard/profile") {
      router.replace(setupPath);
    }
  }, [expired, pathname, router, setupPath]);

  useEffect(() => {
    if (!identity) return;
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        const opener =
          document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
        if (activeOverlay?.kind === "navigation") return;
        setCommandQuery("");
        setOverlay(
          activeOverlay ? undefined : { kind: "search", pathname, opener },
        );
      }
    };
    const desktop = window.matchMedia("(min-width: 1024px)");
    const handleResize = () => {
      if (desktop.matches && activeOverlay?.kind === "navigation") {
        setOverlay(undefined);
      }
    };
    const handleHistoryNavigation = () => setOverlay(undefined);
    window.addEventListener("popstate", handleHistoryNavigation);
    window.addEventListener("keydown", handler);
    desktop.addEventListener("change", handleResize);
    return () => {
      window.removeEventListener("popstate", handleHistoryNavigation);
      window.removeEventListener("keydown", handler);
      desktop.removeEventListener("change", handleResize);
    };
  }, [activeOverlay, identity, pathname]);

  const items = identity
    ? navigation.filter((item) => canAccessDashboardSection(identity.permissions, item))
    : [];
  const sidebarItems = items.filter(
    (item) => !("hideFromSidebar" in item && item.hideFromSidebar),
  );
  const groups = [...new Set(sidebarItems.map((item) => item.group))];
  const current = navigationItemForPath(items, pathname);
  const search = commandQuery.trim().toLowerCase();
  const commandItems = items.filter((item) =>
    `${item.label} ${item.group}`.toLowerCase().includes(search),
  );
  const hasStaffTools = identity?.permissions.some((permission) =>
    ["members.view", "content.publish", "content.edit", "polls.manage", "settings.manage"].includes(permission),
  );
  const mobileItems = (hasStaffTools ? staffShortcuts : memberShortcuts)
    .flatMap((section) => sidebarItems.filter((item) =>
      item.href === (section ? `/dashboard/${section}` : "/dashboard"),
    ))
    .slice(0, 4);
  const moreIsActive = sidebarItems.some(
    (item) => isNavigationHrefActive(item.href, pathname) && !mobileItems.includes(item),
  );

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await api("/api/v1/auth/logout", { method: "POST" });
      router.replace("/login");
      router.refresh();
    } catch (error) {
      setLoggingOut(false);
      toast.error(
        error instanceof Error ? error.message : "Could not sign out",
      );
    }
  }

  const sidebar = (mobile: boolean) => (
    <>
      <div className="flex min-h-[5.25rem] items-center justify-between gap-3 border-b border-white/10 px-5">
        <div className="grid justify-items-start gap-0.5">
          <Logo surface="dark" compact />
          <span className="pl-0.5 text-[.69rem] font-semibold tracking-[.08em] text-slate-300 uppercase">
            UG UTAG Member Portal
          </span>
        </div>
        {mobile && (
          <button
            className="grid size-10 place-items-center rounded-full text-white/75"
            onClick={closeOverlay}
            aria-label="Close navigation"
            data-initial-focus
          >
            <X className="size-5" />
          </button>
        )}
      </div>
      <nav
        aria-label="Dashboard sections"
        className="scrollbar-subtle min-h-0 flex-1 overflow-y-auto px-3 py-4"
      >
        {groups.map((group) => (
          <div key={group} className="mb-4 last:mb-0">
            {group && (
              <p className="px-3 pb-2 text-[.69rem] font-semibold tracking-wide text-slate-400 uppercase">
                {group}
              </p>
            )}
            <div className="grid gap-1">
              {sidebarItems
                .filter((item) => item.group === group)
                .map((item) => {
                  const Icon = item.icon;
                  const active = isNavigationHrefActive(item.href, pathname);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={
                        active
                          ? item.href === pathname
                            ? "page"
                            : "location"
                          : undefined
                      }
                      onClick={mobile ? closeOverlay : undefined}
                      className="dashboard-nav-link flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-slate-200 transition-colors hover:bg-white/10 hover:text-white"
                    >
                      <Icon
                        className={cn("size-[1.05rem]", active && "text-gold")}
                      />
                      {item.label}
                    </Link>
                  );
                })}
            </div>
          </div>
        ))}
      </nav>
      <div className="flex min-h-[4.25rem] shrink-0 items-center gap-3 border-t border-white/10 px-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/10 text-xs font-semibold text-white">
          {initials(identity?.full_name ?? "UG")}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{identity?.full_name}</p>
          <p className="truncate text-xs text-slate-300">
            {identity?.roles.map(humanize).join(" · ")}
          </p>
        </div>
        <button
          onClick={logout}
          disabled={loggingOut}
          title="Sign out"
          aria-label="Sign out"
          className="grid size-10 shrink-0 place-items-center rounded-lg text-slate-200 hover:bg-white/10 hover:text-white"
        >
          <LogOut aria-hidden="true" className="size-4" />
        </button>
      </div>
    </>
  );

  if (!identity || redirectingToProfile) {
    return (
      <div className="dashboard-canvas min-h-screen">
        <main id="main-content" className="dashboard-frame dashboard-main">
          {user.isError && !expired ? (
            <div className="workspace-folio grid justify-items-start gap-3 rounded-2xl p-6">
              <h1 className="display-type text-2xl">
                Dashboard could not be loaded
              </h1>
              <p className="text-sm text-muted">
                Check your connection and try again.
              </p>
              <Button
                onClick={() => void user.refetch()}
                disabled={user.isFetching}
              >
                Retry
              </Button>
            </div>
          ) : (
            <DashboardLoading
              label={expired ? "Taking you to sign in…" : redirectingToProfile ? "Opening your profile…" : "Loading dashboard…"}
            />
          )}
        </main>
      </div>
    );
  }

  return (
    <div className="dashboard-canvas min-h-screen">
      <aside className="dashboard-sidebar fixed inset-y-0 left-0 z-50 hidden w-(--dashboard-sidebar-width) flex-col lg:flex">
        {sidebar(false)}
      </aside>
      {activeOverlay?.kind === "navigation" && (
        <DashboardOverlay
          label="Dashboard navigation menu"
          opener={activeOverlay.opener}
          onClose={closeOverlay}
          className="dashboard-sidebar fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(19rem,88vw)] max-w-none p-0 shadow-2xl backdrop:bg-black/40"
        >
          <aside className="flex h-full flex-col">{sidebar(true)}</aside>
        </DashboardOverlay>
      )}
      <div className="min-w-0 lg:pl-(--dashboard-sidebar-width)">
        <header className="sticky top-0 z-40 border-b border-line bg-paper/95 backdrop-blur-xl">
          <div className="dashboard-frame relative flex h-[calc(4rem-1px)] items-center justify-between">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <button
                className="grid size-10 shrink-0 place-items-center rounded-lg text-ink hover:bg-panel lg:hidden"
                onClick={(event) =>
                  openOverlay("navigation", event.currentTarget)
                }
                aria-label="Open navigation"
                aria-haspopup="dialog"
              >
                <Menu className="size-5" />
              </button>
              {current?.group && (
                <span className="hidden items-center gap-2 text-sm text-muted lg:flex">
                  {current.group}
                  <ChevronRight aria-hidden="true" className="size-3" />
                </span>
              )}
              <p className="truncate text-sm font-semibold tracking-tight">
                {current?.label ?? "Dashboard"}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
              <span className="hidden xl:inline-flex">
                <LiveState />
              </span>
              <button
                onClick={(event) => openOverlay("search", event.currentTarget)}
                className="inline-flex min-h-10 min-w-10 items-center justify-center gap-2 rounded-lg text-muted transition-colors hover:bg-panel hover:text-ink lg:border lg:border-line lg:bg-panel lg:px-3"
                aria-label="Search pages"
                aria-haspopup="dialog"
              >
                <Search aria-hidden="true" className="size-4" />
                <span className="hidden text-sm font-medium lg:inline">Search pages</span>
                <kbd className="hidden rounded border border-line bg-paper px-1.5 py-0.5 text-[.69rem] xl:inline">⌘ / Ctrl K</kbd>
              </button>
              <ThemePicker />
              <NotificationBell enabled />
              <AccountMenu
                key={pathname}
                name={identity.full_name}
                profileMediaId={identity.profile_media_id}
                loggingOut={loggingOut}
                onLogout={() => void logout()}
              />
            </div>
          </div>
        </header>
        <main id="main-content" className="dashboard-frame dashboard-main">
          {user.isError && (
            <div
              role="status"
              className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper p-3 text-sm"
            >
              Could not refresh your session.
              <Button
                variant="outline"
                size="sm"
                onClick={() => void user.refetch()}
                disabled={user.isFetching}
              >
                Retry
              </Button>
            </div>
          )}
          {children}
        </main>
      </div>
      <nav
        aria-label="Dashboard navigation"
        data-dashboard-bottom-nav
        className="fixed inset-x-3 z-40 flex justify-between rounded-2xl border border-line bg-paper/95 p-1 shadow-[0_12px_40px_rgba(10,24,43,.2)] backdrop-blur-xl [bottom:calc(0.75rem+env(safe-area-inset-bottom))] lg:hidden"
      >
        {mobileItems.map((item) => {
          const Icon = item.icon;
          const active = isNavigationHrefActive(item.href, pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={
                active
                  ? item.href === pathname
                    ? "page"
                    : "location"
                  : undefined
              }
              className={cn(
                "flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 text-center text-[.625rem] leading-tight font-bold text-muted hover:text-ink",
                active && "bg-ink/10 text-ink",
              )}
            >
              <Icon className={cn("size-4 shrink-0", active && "text-coral")} />
              <span className="line-clamp-2">{item.label}</span>
            </Link>
          );
        })}
        <button
          onClick={(event) => openOverlay("navigation", event.currentTarget)}
          aria-haspopup="dialog"
          aria-current={moreIsActive ? "location" : undefined}
          className={cn(
            "flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[.625rem] leading-tight font-bold text-muted hover:text-ink",
            moreIsActive && "bg-ink/10 text-ink",
          )}
        >
          <Menu className={cn("size-4", moreIsActive && "text-coral")} />
          More
        </button>
      </nav>
      {activeOverlay?.kind === "search" && (
        <DashboardOverlay
          label="Page search"
          opener={activeOverlay.opener}
          onClose={closeOverlay}
          className="workspace-folio fixed inset-x-0 top-[12dvh] mx-auto mt-0 max-h-[80dvh] w-[calc(100%-2rem)] max-w-xl overflow-auto p-0 text-ink backdrop:bg-black/25"
        >
          <div className="flex items-center gap-3 border-b border-line px-5 focus-within:border-ink/35">
            <Search className="size-5 shrink-0 text-muted" />
            <input
              data-initial-focus
              value={commandQuery}
              onChange={(event) => setCommandQuery(event.target.value)}
              placeholder="Find a page…"
              aria-label="Search pages"
              className="min-h-16 w-full bg-transparent text-sm outline-none"
            />
            <button
              onClick={closeOverlay}
              aria-label="Close page search"
              className="grid size-10 shrink-0 place-items-center rounded-full text-muted hover:bg-ink/5"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="max-h-80 overflow-y-auto p-2">
            {commandItems.length === 0 ? (
              <p role="status" className="px-3 py-5 text-sm text-muted">
                No pages match your search.
              </p>
            ) : (
              commandItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={closeOverlay}
                    className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold hover:bg-ink/5"
                  >
                    <Icon className="size-4 text-coral" />
                    {item.label}
                  </Link>
                );
              })
            )}
          </div>
        </DashboardOverlay>
      )}
      {user.data ? (
        <ActivePollPrompt
          enabled={Boolean(
            !user.data.must_change_password &&
            !user.data.must_complete_executive_profile,
          )}
          pathname={pathname}
          userId={user.data.id}
        />
      ) : null}
    </div>
  );
}
