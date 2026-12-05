import { notFound } from "next/navigation";
import { Suspense } from "react";

import { DashboardLoading } from "@/components/dashboard/dashboard-status";

import { WorkspaceRecordPage } from "@/components/dashboard/workspace-record-page";
import { routedWorkspace } from "@/lib/workspace-presentation";

export default async function NewWorkspaceRecordPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const routed = routedWorkspace(section);
  if (!routed) notFound();
  return (
    <Suspense fallback={<DashboardLoading label="Preparing the form…" />}>
      <WorkspaceRecordPage configKey={routed.configKey} mode="create" />
    </Suspense>
  );
}
