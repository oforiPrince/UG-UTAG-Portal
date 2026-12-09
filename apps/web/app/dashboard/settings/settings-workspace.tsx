"use client";

import { useQuery } from "@tanstack/react-query";
import { PanelsTopLeft, Settings2 } from "lucide-react";
import Link from "next/link";
import { redirect, usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { DashboardPageHeading } from "@/components/dashboard/dashboard-page-heading";
import { DashboardLoading } from "@/components/dashboard/dashboard-status";
import { WorkspaceClient } from "@/components/dashboard/workspace-client";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { canAccessDashboardSection, organizationWorkspaceAccess } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { workspacePresentations } from "@/lib/workspace-presentation";
import { workspaces } from "@/lib/workspaces";

import { EmailConfigurationPanel } from "./email-configuration-panel";
import { IntegrationStatusPanel } from "./integration-status-panel";

const sections = [
  { key: "settings", label: "Portal settings", permission: "settings.manage" },
  { key: "organization", label: "Organization", ...organizationWorkspaceAccess },
  {
    key: "feature-flags",
    label: "System configuration",
    permission: "settings.manage",
  },
  { key: "audit", label: "Activity log", permission: "audit.view" },
] as const;

function useSettingsUser() {
  return useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => api<{ permissions: string[]; roles: string[] }>("/api/v1/auth/me"),
    staleTime: 60_000,
  });
}

export function SettingsFrame({ children }: { children: ReactNode }) {
  const user = useSettingsUser();
  const pathname = usePathname();
  if (user.isPending) return <DashboardLoading label="Loading settings…" />;

  const permissions = user.data?.permissions ?? [];
  const availableSections = sections.filter((section) =>
    canAccessDashboardSection(permissions, section),
  );
  const activeSection = sections.find(
    ({ key }) => pathname === workspacePresentations[key].listHref,
  ) ?? sections[0];
  const canView = availableSections.some(({ key }) => key === activeSection.key);
  if (pathname === workspacePresentations.settings.listHref && !canView && availableSections.length) {
    redirect(workspacePresentations[availableSections[0].key].listHref);
  }
  if (canView && pathname.startsWith(`${workspacePresentations.carousel.listHref}/`)) {
    return children;
  }

  return (
    <div className="grid min-w-0 gap-4">
      <DashboardPageHeading icon={Settings2}>Settings</DashboardPageHeading>
      {availableSections.length > 0 && (
        <nav
          aria-label="Settings sections"
          className="workspace-folio flex min-w-0 flex-wrap gap-1.5 p-2"
        >
          {availableSections.map(({ key, label }) => (
            <Link
              key={key}
              href={workspacePresentations[key].listHref}
              scroll={false}
              aria-current={
                activeSection.key === key
                  ? pathname === workspacePresentations[key].listHref
                    ? "page"
                    : "location"
                  : undefined
              }
              className={cn(
                "inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold transition-colors",
                activeSection.key === key
                  ? "bg-coral/12 text-coral"
                  : "text-muted hover:bg-panel hover:text-ink",
              )}
            >
              {label}
            </Link>
          ))}
        </nav>
      )}
      {canView ? children : (
        <p role="status" className="workspace-folio p-4 text-sm text-muted">
          You need permission to view this section.
        </p>
      )}
    </div>
  );
}

export function SettingsWorkspace({
  section,
}: {
  section: (typeof sections)[number]["key"] | "carousel";
}) {
  const user = useSettingsUser();
  const workspace = (
    <WorkspaceClient
      key={section}
      config={workspaces[section]}
      embedded
      headerAction={section === "settings" ? (
        <Button asChild variant="outline" size="sm">
          <Link href={workspacePresentations.carousel.listHref}>
            <PanelsTopLeft aria-hidden="true" className="size-4" /> Homepage carousel
          </Link>
        </Button>
      ) : undefined}
    />
  );
  if (section !== "feature-flags") return workspace;

  const canConfigureEmail = user.data?.roles?.includes("administrator");
  return (
    <>
      <nav aria-label="System configuration sections" className="flex flex-wrap gap-1">
        <Button asChild size="sm" variant="ghost"><a href="#integrations">Integrations</a></Button>
        {canConfigureEmail && <Button asChild size="sm" variant="ghost"><a href="#email-setup">Email setup</a></Button>}
        <Button asChild size="sm" variant="ghost"><a href="#feature-flags">Feature flags</a></Button>
      </nav>
      <div id="integrations" className="scroll-mt-20"><IntegrationStatusPanel /></div>
      {canConfigureEmail && <div id="email-setup" className="scroll-mt-20"><EmailConfigurationPanel /></div>}
      <div id="feature-flags" className="scroll-mt-20">{workspace}</div>
    </>
  );
}
