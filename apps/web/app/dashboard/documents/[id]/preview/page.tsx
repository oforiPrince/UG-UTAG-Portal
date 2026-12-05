import { redirect } from "next/navigation";

import { publishingPreviewLink } from "@/lib/dashboard-paths";

export default async function LegacyDocumentPreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ returnTo?: string | string[] }>;
}) {
  const [{ id }, { returnTo }] = await Promise.all([params, searchParams]);
  redirect(
    publishingPreviewLink(
      "document",
      id,
      typeof returnTo === "string" ? returnTo : undefined,
    ),
  );
}
