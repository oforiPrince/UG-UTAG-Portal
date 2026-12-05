"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Monitor, RefreshCw, Smartphone } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { api } from "@/lib/api";

type Session = {
  id: string;
  last_seen_at: string;
  expires_at: string;
  user_agent: string;
  current: boolean;
};

function describeDevice(agent: string) {
  const platform = /iPad/i.test(agent) ? "iPad" : /iPhone/i.test(agent) ? "iPhone"
    : /Android/i.test(agent) ? "Android" : /Windows/i.test(agent) ? "Windows"
      : /Macintosh|Mac OS/i.test(agent) ? "Mac" : /Linux/i.test(agent) ? "Linux" : "";
  const browser = /Edg(?:A|iOS)?\//i.test(agent) ? "Edge"
    : /Firefox\/|FxiOS\//i.test(agent) ? "Firefox"
      : /Chrome\/|CriOS\//i.test(agent) ? "Chrome"
        : /Safari\//i.test(agent) ? "Safari" : "Browser";
  return {
    label: platform ? `${browser} on ${platform}` : browser,
    Icon: /Android|iPhone|iPad|Mobile/i.test(agent) ? Smartphone : Monitor,
  };
}

function sessionTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "Time unavailable" : date.toLocaleString("en-GH", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function ProfileSessions({ userId }: { userId: string }) {
  const sessionsKey = ["auth", "sessions", userId] as const;
  const heading = useRef<HTMLHeadingElement>(null);
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<Session>();
  const sessions = useQuery({
    queryKey: sessionsKey,
    queryFn: () => api<Session[]>("/api/v1/auth/sessions"),
  });
  const revoke = useMutation({
    mutationFn: (session: Session) => api(`/api/v1/auth/sessions/${encodeURIComponent(session.id)}`, { method: "DELETE" }),
    onSuccess: (_, session) => {
      queryClient.setQueryData<Session[]>(sessionsKey, (current) => current?.filter(({ id }) => id !== session.id));
      setSelected(undefined);
      void queryClient.invalidateQueries({ queryKey: sessionsKey });
      toast.success("Device signed out");
    },
    onError: (error) => toast.error(error.message || "Could not sign out this device"),
  });
  useLayoutEffect(() => {
    if (revoke.isSuccess) heading.current?.focus({ preventScroll: true });
  }, [revoke.isSuccess]);
  const entries = (sessions.data ?? []).toSorted((left, right) => Number(right.current) - Number(left.current));

  return (
    <section className="workspace-folio min-w-0 self-start overflow-hidden" aria-labelledby="profile-sessions-heading">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 border-b border-line px-4 py-4 sm:px-5">
        <div className="min-w-0">
          <h3 ref={heading} tabIndex={-1} id="profile-sessions-heading" className="font-semibold text-ink">Signed-in devices</h3>
          <p className="mt-1 text-sm text-muted">Review where your account is signed in.</p>
        </div>
        <Button type="button" variant="ghost" size="sm" className="px-2" disabled={sessions.isFetching} onClick={() => void sessions.refetch()}>
          <RefreshCw aria-hidden="true" className="size-4" /> Refresh
        </Button>
      </header>
      {sessions.isPending ? (
        <p className="px-4 py-5 text-sm text-muted sm:px-5" role="status">Checking active sessions…</p>
      ) : sessions.isError ? (
        <p className="px-4 py-5 text-sm text-muted sm:px-5" role="status">Devices could not be loaded. Try refreshing.</p>
      ) : entries.length === 0 ? (
        <p className="px-4 py-5 text-sm text-muted sm:px-5">No signed-in devices to show.</p>
      ) : (
        <ul className="divide-y divide-line">
          {entries.map((session) => {
            const { label, Icon } = describeDevice(session.user_agent);
            return (
              <li key={session.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-2 px-4 py-4 sm:px-5">
                <span className="grid size-9 place-items-center rounded-lg bg-panel text-coral"><Icon aria-hidden="true" className="size-4" /></span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">{label}</span>
                    {session.current ? <span className="workspace-table-chip bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">This device</span> : null}
                  </div>
                  <p className="mt-1 text-xs leading-5 text-muted">Last active <time dateTime={session.last_seen_at}>{sessionTime(session.last_seen_at)}</time></p>
                  <p className="text-xs leading-5 text-muted">Expires <time dateTime={session.expires_at}>{sessionTime(session.expires_at)}</time></p>
                  {!session.current ? (
                    <Button type="button" variant="outline" size="sm" className="mt-2" aria-label={`Sign out ${label}`} onClick={(event) => {
                      event.currentTarget.focus();
                      setSelected(session);
                    }}>Sign out</Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmDialog
        open={Boolean(selected)}
        title="Sign out this device?"
        description={selected ? `${describeDevice(selected.user_agent).label} will need to sign in again.` : ""}
        confirmLabel="Sign out device"
        danger
        busy={revoke.isPending}
        onCancel={() => setSelected(undefined)}
        onConfirm={() => { if (selected && !selected.current) revoke.mutate(selected); }}
      />
    </section>
  );
}
