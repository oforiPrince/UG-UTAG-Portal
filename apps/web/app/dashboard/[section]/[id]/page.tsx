import { notFound } from "next/navigation";
import { Suspense } from "react";

import { DashboardLoading } from "@/components/dashboard/dashboard-status";

import { WorkspaceRecordPage } from "@/components/dashboard/workspace-record-page";
import { routedWorkspace } from "@/lib/workspace-presentation";

export default async function WorkspaceRecordDetailPage({
  params,
}: {
  params: Promise<{ section: string; id: string }>;
}) {
  const { section, id } = await params;
  const routed = routedWorkspace(section);
  if (!routed) notFound();
  return (
    <Suspense fallback={<DashboardLoading label="Loading record details…" />}>
      <WorkspaceRecordPage
        configKey={routed.configKey}
        mode="details"
        recordId={id}
      />
    </Suspense>
  );
}
