import type { Metadata } from "next";
import { Suspense } from "react";

import { DashboardLoading } from "@/components/dashboard/dashboard-status";
import { PublishingPreviewProvider } from "@/components/dashboard/publishing-preview";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";

export const metadata: Metadata = {
  title: "Dashboard",
  robots: { index: false, follow: false },
};
export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <DashboardShell>
      <Suspense fallback={<DashboardLoading />}>
        <PublishingPreviewProvider>{children}</PublishingPreviewProvider>
      </Suspense>
    </DashboardShell>
  );
}
