import { contentPreviewSections } from "@/lib/dashboard-paths";
import { workspacePresentations } from "@/lib/workspace-presentation";
import { workspaces } from "@/lib/workspaces";

export type ModerationKind = keyof typeof contentPreviewSections;

export function moderationEditHref(
  kind: ModerationKind,
  id: string,
  permissions: readonly string[],
) {
  const section = contentPreviewSections[kind];
  const permission = workspaces[section]?.update?.permission;
  if (!permission || !permissions.includes(permission)) return undefined;
  return workspacePresentations[section]?.editHref?.({
    id: encodeURIComponent(id),
  });
}
