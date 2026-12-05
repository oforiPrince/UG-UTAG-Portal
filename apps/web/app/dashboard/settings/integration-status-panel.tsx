"use client";

import { useQuery } from "@tanstack/react-query";
import { HardDrive, Mail, MessageSquare } from "lucide-react";

import { DashboardLoading } from "@/components/dashboard/dashboard-status";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api } from "@/lib/api";
import type { DeliveryCapabilities } from "@/lib/delivery-capabilities";
import { cn } from "@/lib/utils";

type IntegrationConfigurationStatus = DeliveryCapabilities & {
  google_drive: boolean;
};

const integrations = [
  { key: "email_delivery", label: "Email", icon: Mail },
  { key: "sms_delivery", label: "SMS", icon: MessageSquare },
  { key: "google_drive", label: "Google Drive", icon: HardDrive },
] as const;

export function IntegrationStatusPanel() {
  const status = useQuery({
    queryKey: ["settings", "integration-status"],
    queryFn: () =>
      api<IntegrationConfigurationStatus>("/api/v1/admin/integrations/status"),
    retry: false,
  });
  const data = status.data;

  return (
    <section aria-labelledby="integration-status-heading">
      <Card className="overflow-hidden">
        <h2
          id="integration-status-heading"
          className="border-b border-line px-4 py-3 text-lg font-semibold tracking-tight sm:px-5"
        >
          Integration status
        </h2>
        {status.isPending ? (
          <DashboardLoading label="Checking integrations…" />
        ) : status.isError || !data ? (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
            <p role="status" className="text-sm text-muted">
              Integration status could not be loaded.
            </p>
            <Button
              size="sm"
              variant="outline"
              className="rounded-lg"
              disabled={status.isFetching}
              onClick={() => void status.refetch()}
            >
              Try again
            </Button>
          </div>
        ) : (
          <dl className="grid divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {integrations.map(({ key, label, icon: Icon }) => {
              const configured = data[key];
              return (
                <div
                  key={key}
                  className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 sm:px-5"
                >
                  <dt className="flex items-center gap-2 text-sm font-medium">
                    <Icon aria-hidden="true" className="size-4 shrink-0 text-muted" />
                    {label}
                  </dt>
                  <dd
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold",
                      configured
                        ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-400/12 dark:text-emerald-200"
                        : "bg-panel text-muted",
                    )}
                  >
                    <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                    {configured ? "Configured" : "Not configured"}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}
      </Card>
    </section>
  );
}
