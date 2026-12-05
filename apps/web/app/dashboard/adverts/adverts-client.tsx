"use client";

import { Flag } from "lucide-react";
import { type KeyboardEvent, useCallback, useId, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { DashboardPageHeading } from "@/components/dashboard/dashboard-page-heading";
import { WorkspaceClient } from "@/components/dashboard/workspace-client";
import { workspaceTableFilters, workspaceTables } from "@/lib/workspace-table";
import { workspaces } from "@/lib/workspaces";

const ADVERT_TABS = [
  {
    id: "campaigns",
    label: "Campaigns",
    workspaceKey: "adverts",
  },
  {
    id: "clients",
    label: "Clients",
    workspaceKey: "advert-advertisers",
  },
  {
    id: "placements",
    label: "Placements",
    workspaceKey: "advert-slots",
  },
  {
    id: "plans",
    label: "Plans",
    workspaceKey: "advert-plans",
  },
  {
    id: "orders",
    label: "Orders",
    workspaceKey: "advert-orders",
  },
] as const;

type AdvertTabId = (typeof ADVERT_TABS)[number]["id"];

const TAB_IDS = new Set<string>(ADVERT_TABS.map((tab) => tab.id));

function resolveTab(value: string | null): AdvertTabId {
  if (value && TAB_IDS.has(value)) return value as AdvertTabId;
  return "campaigns";
}

export function AdvertsClient() {
  const router = useRouter();
  const pathname = usePathname();
  const tabsId = useId();
  const searchParams = useSearchParams();
  const activeTab = useMemo(
    () => resolveTab(searchParams.get("tab")),
    [searchParams],
  );
  const current =
    ADVERT_TABS.find((tab) => tab.id === activeTab) ?? ADVERT_TABS[0];
  const config = workspaces[current.workspaceKey];
  const table = workspaceTables[current.workspaceKey];

  const selectTab = useCallback(
    (tab: AdvertTabId) => {
      if (tab === activeTab) return;
      const params = new URLSearchParams(searchParams.toString());
      for (const key of ["q", "sort_by", "sort_dir", "page"]) params.delete(key);
      for (const filter of workspaceTableFilters(config, table)) params.delete(filter.key);
      if (tab === "campaigns") params.delete("tab");
      else params.set("tab", tab);
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      });
    },
    [activeTab, config, pathname, router, searchParams, table],
  );

  function moveTab(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const count = ADVERT_TABS.length;
    const target = {
      ArrowLeft: (index + count - 1) % count,
      ArrowRight: (index + 1) % count,
      Home: 0,
      End: count - 1,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    const tab = ADVERT_TABS[target];
    document.getElementById(`${tabsId}-${tab.id}`)?.focus();
    selectTab(tab.id);
  }

  return (
    <div className="grid min-w-0 gap-4">
      <DashboardPageHeading icon={Flag}>Adverts</DashboardPageHeading>
      <div
        className="workspace-folio flex min-w-0 flex-wrap gap-1.5 p-2"
        role="tablist"
        aria-label="Advert sections"
      >
        {ADVERT_TABS.map((tab, index) => (
          <button
            key={tab.id}
            type="button"
            id={`${tabsId}-${tab.id}`}
            role="tab"
            tabIndex={activeTab === tab.id ? 0 : -1}
            aria-selected={activeTab === tab.id}
            aria-controls={`${tabsId}-${tab.id}-panel`}
            onKeyDown={(event) => moveTab(event, index)}
            onClick={() => selectTab(tab.id)}
            className={`min-h-10 rounded-lg px-3.5 text-sm font-semibold transition-colors ${
              activeTab === tab.id
                ? "bg-coral/12 text-coral"
                : "text-muted hover:bg-panel hover:text-ink"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {ADVERT_TABS.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`${tabsId}-${tab.id}-panel`}
          aria-labelledby={`${tabsId}-${tab.id}`}
          hidden={tab.id !== activeTab}
          tabIndex={0}
        >
          {tab.id === activeTab && config && (
            <WorkspaceClient config={config} embedded />
          )}
        </div>
      ))}
    </div>
  );
}
