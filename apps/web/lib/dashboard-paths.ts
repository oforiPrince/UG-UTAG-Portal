const internalOrigin = "https://dashboard.invalid";

export const activityLogPath = "/dashboard/settings/activity-log";
export const organizationSettingsPath = "/dashboard/settings/organization";

export const contentPreviewSections = {
  news: "news",
  announcement: "announcements",
  event: "events",
  document: "documents",
  gallery: "galleries",
} as const;

export function isContentPreviewKind(
  kind: string,
): kind is keyof typeof contentPreviewSections {
  return Object.hasOwn(contentPreviewSections, kind);
}

export function dashboardReturnTo(value: string | null, fallback: string) {
  if (!value?.startsWith("/") || value.startsWith("//")) return fallback;
  try {
    const url = new URL(value, internalOrigin);
    if (
      url.origin === internalOrigin &&
      (url.pathname === "/dashboard" || url.pathname.startsWith("/dashboard/"))
    ) {
      return url.pathname + url.search + url.hash;
    }
  } catch {
    // Ignore malformed destinations and use the known dashboard route.
  }
  return fallback;
}

export function dashboardListReturnTo(value: string | null, fallback: string) {
  const destination = dashboardReturnTo(value, fallback);
  return new URL(destination, internalOrigin).pathname === fallback
    ? destination
    : fallback;
}

export function withDashboardReturnTo(href: string, returnTo: string) {
  const url = new URL(href, internalOrigin);
  url.searchParams.set("returnTo", returnTo);
  return url.pathname + url.search + url.hash;
}

export type PublishingPreviewKind = keyof typeof contentPreviewSections;

export function readPublishingPreview(value: string | null) {
  if (!value) return undefined;
  const parts = value.split(":");
  const [kind, id] = parts;
  return parts.length === 2 &&
    /^[a-z0-9_-]{1,128}$/i.test(id) &&
    isContentPreviewKind(kind)
    ? { kind, id }
    : undefined;
}

export function publishingPreviewLink(
  kind: PublishingPreviewKind,
  id: string,
  returnTo?: string,
) {
  const list = `/dashboard/${contentPreviewSections[kind]}`;
  const parent = dashboardListReturnTo(returnTo ?? null, list);
  const url = new URL(parent, internalOrigin);
  url.searchParams.set("preview", `${kind}:${id}`);
  return url.pathname + url.search + url.hash;
}
