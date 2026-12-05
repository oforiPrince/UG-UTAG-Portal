import { Suspense } from "react";

import { DashboardLoading } from "@/components/dashboard/dashboard-status";

import { ProfileClient } from "./profile-client";

export default function ProfilePage() {
  return (
    <Suspense fallback={<DashboardLoading label="Loading your profile…" />}>
      <ProfileClient />
    </Suspense>
  );
}
