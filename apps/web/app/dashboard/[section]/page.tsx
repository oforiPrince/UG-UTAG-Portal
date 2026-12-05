import { redirect } from "next/navigation";

import { workspacePresentations } from "@/lib/workspace-presentation";

import { WorkspacePageClient } from "./workspace-page-client";

const ADVERT_SECTION_TABS: Record<string, string> = {
  "advert-advertisers": "/dashboard/adverts?tab=clients",
  "advert-slots": "/dashboard/adverts?tab=placements",
  "advert-plans": "/dashboard/adverts?tab=plans",
  "advert-orders": "/dashboard/adverts?tab=orders",
};

export default async function WorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const { section } = await params;
  if (section === "administrators") redirect("/dashboard/members");
  if (section === "feature-flags") {
    const { q } = await searchParams;
    const href = workspacePresentations[section].listHref;
    const search = Array.isArray(q) ? q[0] : q;
    redirect(search ? `${href}?${new URLSearchParams({ q: search })}` : href);
  }
  const advertRedirect = ADVERT_SECTION_TABS[section];
  if (advertRedirect) redirect(advertRedirect);
  return <WorkspacePageClient section={section} />;
}
