import { notFound, redirect } from "next/navigation";

import {
  isContentPreviewKind,
  publishingPreviewLink,
} from "@/lib/dashboard-paths";

export default async function LegacyPublishingPreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ kind: string; id: string }>;
  searchParams: Promise<{ returnTo?: string | string[] }>;
}) {
  const [{ kind, id }, { returnTo }] = await Promise.all([
    params,
    searchParams,
  ]);
  if (!isContentPreviewKind(kind)) notFound();
  redirect(
    publishingPreviewLink(
      kind,
      id,
      typeof returnTo === "string" ? returnTo : undefined,
    ),
  );
}
