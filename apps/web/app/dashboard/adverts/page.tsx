import { Suspense } from "react";

import { DashboardLoading } from "@/components/dashboard/dashboard-status";
import { AdvertsClient } from "./adverts-client";

export default function AdvertsPage() {
  return (
    <Suspense
      fallback={<DashboardLoading label="Loading advertising workspace…" />}
    >
      <AdvertsClient />
    </Suspense>
  );
}
