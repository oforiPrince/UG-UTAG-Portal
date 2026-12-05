import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { WorkspaceRecordPage } from "@/components/dashboard/workspace-record-page";

import { SettingsWorkspace } from "../../settings-workspace";

export const metadata: Metadata = { title: "Homepage carousel" };

export default async function HomepageCarouselPage({
  params,
}: {
  params: Promise<{ slide?: string[] }>;
}) {
  const { slide } = await params;
  if (!slide?.length) return <SettingsWorkspace section="carousel" />;

  const [id, action] = slide;
  if (slide.length > 2 || (action && action !== "edit")) notFound();
  if (id === "new" && !action) {
    return <WorkspaceRecordPage configKey="carousel" mode="create" />;
  }
  return (
    <WorkspaceRecordPage
      configKey="carousel"
      mode={action === "edit" ? "edit" : "details"}
      recordId={id}
    />
  );
}
