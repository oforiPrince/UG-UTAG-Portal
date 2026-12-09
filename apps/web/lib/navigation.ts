import {
  Bell,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  FileText,
  Flag,
  GalleryHorizontal,
  ImageIcon,
  LayoutDashboard,
  Megaphone,
  MessageSquareText,
  Newspaper,
  Settings2,
  UserRoundCog,
  Users,
  Vote,
} from "lucide-react";

import {
  contentPreviewSections,
  isContentPreviewKind,
  organizationSettingsPath,
} from "@/lib/dashboard-paths";

export const organizationWorkspaceAccess = {
  permission: "members.view",
  alternatePermissions: ["organization.manage"],
} as const;

export function canAccessDashboardSection(
  permissions: readonly string[],
  section: { permission: string; alternatePermissions?: readonly string[] },
) {
  return permissions.includes(section.permission) ||
    (section.alternatePermissions?.some((permission) => permissions.includes(permission)) ?? false);
}

export const navigation = [
  {
    label: "Overview",
    href: "/dashboard",
    icon: LayoutDashboard,
    permission: "dashboard.view",
    group: "",
  },
  {
    label: "Members",
    href: "/dashboard/members",
    icon: Users,
    permission: "members.view",
    group: "Association",
  },
  {
    label: "Executives",
    href: "/dashboard/executives",
    icon: BriefcaseBusiness,
    permission: "members.view",
    group: "Association",
  },
  {
    label: "Organization",
    href: organizationSettingsPath,
    icon: Building2,
    ...organizationWorkspaceAccess,
    group: "Operations",
    hideFromSidebar: true,
  },
  {
    label: "News",
    href: "/dashboard/news",
    icon: Newspaper,
    permission: "content.view",
    group: "Publishing",
  },
  {
    label: "Announcements",
    href: "/dashboard/announcements",
    icon: Megaphone,
    permission: "content.view",
    group: "Publishing",
  },
  {
    label: "Events",
    href: "/dashboard/events",
    icon: CalendarDays,
    permission: "dashboard.view",
    group: "Publishing",
  },
  {
    label: "Documents",
    href: "/dashboard/documents",
    icon: FileText,
    permission: "documents.view",
    group: "Knowledge",
  },
  {
    label: "Media library",
    href: "/dashboard/media",
    icon: ImageIcon,
    permission: "media.manage",
    group: "Knowledge",
    hideFromSidebar: true,
  },
  {
    label: "Galleries",
    href: "/dashboard/galleries",
    icon: GalleryHorizontal,
    permission: "content.view",
    group: "Knowledge",
  },
  {
    label: "Notifications",
    href: "/dashboard/notifications",
    icon: Bell,
    permission: "dashboard.view",
    group: "Communications",
  },
  {
    label: "Polls",
    href: "/dashboard/polls",
    icon: Vote,
    permission: "dashboard.view",
    group: "Communications",
  },
  {
    label: "Chat",
    href: "/dashboard/chat",
    icon: MessageSquareText,
    permission: "chat.use",
    group: "Communications",
  },
  {
    label: "Adverts",
    href: "/dashboard/adverts",
    icon: Flag,
    permission: "adverts.manage",
    group: "Operations",
  },
  {
    label: "Settings",
    href: "/dashboard/settings",
    icon: Settings2,
    permission: "settings.manage",
    alternatePermissions: [
      "audit.view",
      organizationWorkspaceAccess.permission,
      ...organizationWorkspaceAccess.alternatePermissions,
    ],
    group: "Operations",
  },
  {
    label: "Profile",
    href: "/dashboard/profile",
    icon: UserRoundCog,
    permission: "dashboard.view",
    group: "Account",
  },
] as const;

export type NavItem = (typeof navigation)[number];

export function isNavigationHrefActive(href: string, pathname: string) {
  if (
    href === "/dashboard/news" &&
    /^\/dashboard\/content(?:\/|$)/.test(pathname)
  )
    return true;
  const previewKind = pathname.match(
    /^\/dashboard\/preview\/([^/]+)\/[^/]+\/?$/,
  )?.[1];
  if (
    previewKind &&
    isContentPreviewKind(previewKind) &&
    href === `/dashboard/${contentPreviewSections[previewKind]}`
  ) {
    return true;
  }
  if (
    href === "/dashboard/adverts" &&
    pathname.startsWith("/dashboard/advert-orders/")
  ) {
    return true;
  }
  return (
    pathname === href ||
    (href !== "/dashboard" && pathname.startsWith(`${href}/`))
  );
}

export function navigationItemForPath(
  items: readonly NavItem[],
  pathname: string,
) {
  return (
    items.find((item) => item.href === pathname) ??
    items.find((item) => isNavigationHrefActive(item.href, pathname))
  );
}
