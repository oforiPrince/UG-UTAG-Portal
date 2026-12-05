import { Suspense } from "react";

import { DashboardLoading } from "@/components/dashboard/dashboard-status";

import { WorkspaceRecordPage } from "@/components/dashboard/workspace-record-page";

export default function NewGalleryPage() {
  return (
    <Suspense fallback={<DashboardLoading label="Preparing the gallery editor…" />}>
      <WorkspaceRecordPage configKey="galleries" mode="create" />
    </Suspense>
  );
}
