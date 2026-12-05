"use client";

import {
  ArrowRight,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  Check,
  ClipboardList,
  Eye,
  FileText,
  ImageIcon,
  LockKeyhole,
  Mail,
  Minus,
  Pencil,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import type { ComponentType } from "react";

import {
  DetailHeader,
  DetailPanel,
} from "@/components/dashboard/dashboard-detail-page";
import { WorkspaceRichTextValue } from "@/components/dashboard/workspace-rich-text-value";
import { WorkspaceRowActions } from "@/components/dashboard/workspace-row-actions";
import { Button } from "@/components/ui/button";
import { display, displayChoice } from "@/lib/workspace-display";
import type { WorkspaceDetailField } from "@/lib/workspace-detail";
import type { WorkspaceDetailSection } from "@/lib/workspace-presentation";
import type { RowActionSet } from "@/lib/workspace-row-actions";
import type { WorkspaceMutation } from "@/lib/workspaces";
import { cn, initials } from "@/lib/utils";

export type DetailEntry = {
  key: string;
  label: string;
  value: unknown;
  richtext?: boolean;
  format?: WorkspaceDetailField["format"];
};

type RecordImage = {
  id: string;
  name: string;
  alt: string;
};

type ValueDisplayComponent = ComponentType<{
  value: unknown;
  fieldKey: string;
  compact?: boolean;
}>;

const CHIP_KEYS = new Set([
  "status",
  "event_type",
  "category",
  "publication_status",
  "outcome",
  "payment_status",
  "fulfilment",
]);

const SPOTLIGHT_KEYS = new Set([
  "when",
  "venue",
  "address",
  "document_date",
  "published_at",
  "starts_at",
  "ends_at",
  "public_id",
  "email",
  "phone_number",
  "position",
  "portfolio",
  "academic_rank",
  "unit_type",
  "parent_name",
  "placement_name",
  "advertiser_name",
]);

const PROSE_KEYS = new Set([
  "short_description",
  "description_html",
  "description",
  "content_html",
  "excerpt",
  "summary",
  "biography_html",
  "alt_text",
  "caption",
  "notes",
  "error_message",
]);

function statusTone(value: unknown) {
  const status = String(value).toLowerCase();
  if (
    [
      "active",
      "published",
      "ready",
      "success",
      "completed",
      "paid",
      "upcoming",
      "ongoing",
      "true",
    ].includes(status)
  ) {
    return "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300";
  }
  if (
    [
      "urgent",
      "rejected",
      "failed",
      "suspended",
      "cancelled",
      "archived",
      "false",
    ].includes(status)
  ) {
    return "bg-red-500/12 text-red-700 dark:text-red-300";
  }
  if (
    ["draft", "queued", "scanning", "pending", "invited", "review"].includes(
      status,
    )
  ) {
    return "bg-gold/18 text-ink";
  }
  return "bg-ink/6 text-ink/80";
}

function formatPlain(value: unknown, key: string) {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string" || typeof value === "number") {
    return displayChoice(value, key);
  }
  return display(value, key);
}

function isBooleanEntry(entry: DetailEntry) {
  if (typeof entry.value === "boolean") return true;
  return (
    entry.format === "boolean" &&
    ["true", "false", "Yes", "No"].includes(String(entry.value))
  );
}

function isAffirmative(value: unknown) {
  return value === true || value === "true" || value === "Yes";
}

function BooleanBadge({ value }: { value: unknown }) {
  const yes = isAffirmative(value);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[.68rem] font-bold tracking-wide",
        yes
          ? "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300"
          : "bg-ink/6 text-ink/60",
      )}
    >
      {yes ? (
        <Check className="size-3.5" aria-hidden="true" />
      ) : (
        <Minus className="size-3.5" aria-hidden="true" />
      )}
      {yes ? "Yes" : "No"}
    </span>
  );
}

function ValueNode({
  entry,
  ValueDisplay,
  prose = false,
}: {
  entry: DetailEntry;
  ValueDisplay: ValueDisplayComponent;
  prose?: boolean;
}) {
  if (isBooleanEntry(entry)) {
    return <BooleanBadge value={entry.value} />;
  }
  if (entry.richtext && typeof entry.value === "string") {
    return (
      <div
        className={
          prose
            ? "[&_.rich-text-content]:text-sm [&_.rich-text-content]:leading-7"
            : undefined
        }
      >
        <WorkspaceRichTextValue html={entry.value} />
      </div>
    );
  }
  if (
    prose &&
    (typeof entry.value === "string" || typeof entry.value === "number")
  ) {
    return (
      <p className="text-sm leading-7 whitespace-pre-wrap text-ink">
        {formatPlain(entry.value, entry.key)}
      </p>
    );
  }
  if (typeof entry.value === "string") {
    const value = entry.value.trim();
    const webLink =
      (entry.key.endsWith("_url") || entry.key === "website") &&
      /^https?:\/\/[^\s/]+/i.test(value);
    const href =
      entry.key === "email" && /^[^\s@?&#]+@[^\s@?&#]+$/.test(value)
        ? `mailto:${encodeURIComponent(value).replace("%40", "@")}`
        : ["phone", "phone_number"].includes(entry.key) &&
            /^\+?[0-9(). -]+$/.test(value)
          ? `tel:${value.replace(/[^+\d]/g, "")}`
          : webLink
            ? value
            : undefined;
    if (href) {
      return (
        <a
          href={href}
          target={webLink ? "_blank" : undefined}
          rel={webLink ? "noreferrer" : undefined}
          className="font-semibold text-coral underline-offset-4 hover:underline"
        >
          {value}
        </a>
      );
    }
  }
  return <ValueDisplay value={entry.value} fieldKey={entry.key} />;
}

const sectionIcons: Record<string, LucideIcon> = {
  access: LockKeyhole,
  activity: ClipboardList,
  association: UserRound,
  contact: Mail,
  office: BriefcaseBusiness,
  organization: Building2,
  profile: UserRound,
  schedule: CalendarDays,
  publishing: ClipboardList,
  visibility: LockKeyhole,
};

function isProse(entry: DetailEntry) {
  return (
    entry.richtext || entry.format === "richtext" || PROSE_KEYS.has(entry.key)
  );
}

function detailGroups(
  entries: DetailEntry[],
  sections: WorkspaceDetailSection[],
) {
  const available = new Map(entries.map((entry) => [entry.key, entry]));
  const groups = sections.flatMap((section) => {
    const fields = section.fieldKeys.flatMap((key) => {
      const entry = available.get(key);
      available.delete(key);
      return entry ? [entry] : [];
    });
    return fields.length ? [{ ...section, entries: fields }] : [];
  });
  const ungrouped = [...available.values()];
  if (groups.length) {
    return ungrouped.length
      ? [
          ...groups,
          { id: "other", title: "Additional details", entries: ungrouped },
        ]
      : groups;
  }

  const keyDetails = ungrouped.filter(
    (entry) => !isProse(entry) && SPOTLIGHT_KEYS.has(entry.key),
  );
  const writing = ungrouped.filter(isProse);
  const rest = ungrouped.filter(
    (entry) => !writing.includes(entry) && !keyDetails.includes(entry),
  );
  return [
    ...(keyDetails.length
      ? [{ id: "key", title: "Key details", entries: keyDetails }]
      : []),
    ...writing.map((entry) => ({
      id: entry.key,
      title: entry.label,
      entries: [entry],
      hideFieldLabel: true,
    })),
    ...(rest.length
      ? [{ id: "other", title: "Additional details", entries: rest }]
      : []),
  ];
}

function RecordActions({
  actions,
  pending,
  onMutation,
  onEdit,
  onDelete,
}: {
  actions: RowActionSet;
  pending: boolean;
  onMutation: (mutation: WorkspaceMutation) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const shortcut =
    actions.primary.find((item) => item.previewKind) ??
    (!actions.update
      ? actions.primary.find(
          (item) => !item.danger && !item.confirm && !item.fields?.length,
        )
      : undefined);

  if (
    !actions.update &&
    !actions.delete &&
    !actions.primary.length &&
    !actions.secondary.length
  )
    return null;

  return (
    <>
      {actions.update && (
        <Button
          type="button"
          size="sm"
          className="min-h-11 rounded-lg shadow-none"
          disabled={pending}
          onClick={onEdit}
        >
          <Pencil aria-hidden="true" className="size-4" />
          {actions.update.label}
        </Button>
      )}
      {shortcut && (
        <Button
          type="button"
          size="sm"
          variant={actions.update ? "outline" : "primary"}
          className="min-h-11 rounded-lg shadow-none"
          aria-haspopup={shortcut.previewKind ? "dialog" : undefined}
          disabled={pending}
          onClick={() => onMutation(shortcut)}
        >
          {shortcut.previewKind && (
            <Eye aria-hidden="true" className="size-4" />
          )}
          {shortcut.label}
        </Button>
      )}
      <WorkspaceRowActions
        detail
        actions={{
          ...actions,
          update: undefined,
          primary: actions.primary.filter((item) => item !== shortcut),
        }}
        pending={pending}
        onMutation={onMutation}
        onEdit={onEdit}
        onDelete={onDelete}
      />
    </>
  );
}

type RecordDetailsProps = {
  title: string;
  entries: DetailEntry[];
  ValueDisplay: ValueDisplayComponent;
} & (
  { variant: "dialog"; onClose: () => void } |
  {
    variant: "page";
    noun: string;
    subtitle?: string;
    images: RecordImage[];
    heroShape?: "landscape" | "portrait";
    actions: RowActionSet;
    actionPending: boolean;
    onPrimaryAction: (mutation: WorkspaceMutation) => void;
    onEdit: () => void;
    onDelete: () => void;
    sections?: WorkspaceDetailSection[];
  }
);

export function RecordDetailsView(props: RecordDetailsProps) {
  const { title, entries, ValueDisplay } = props;
  const page = props.variant === "page";
  const chips = entries.filter(
    (entry) =>
      CHIP_KEYS.has(entry.key) ||
      entry.format === "status" ||
      entry.key.endsWith("_status") ||
      entry.key.endsWith("_type") ||
      (!page && entry.key === "is_active" && isBooleanEntry(entry)),
  );
  const chipKeys = new Set(chips.map((entry) => entry.key));
  const badges = chips.length > 0 && (
    <div className="flex min-w-0 flex-wrap gap-1.5">
      {chips.map((entry) => {
        const active = !page && entry.key === "is_active";
        const label = active
          ? (isAffirmative(entry.value) ? "Active" : "Inactive")
          : formatPlain(entry.value, entry.key);
        return (
          <span
            key={entry.key}
            className={cn(
              "rounded px-2.5 py-1 text-xs leading-4 font-semibold",
              statusTone(active ? label : entry.value),
            )}
          >
            {label}
          </span>
        );
      })}
    </div>
  );
  if (!page) {
    const { onClose } = props;
    const details = entries.filter((entry) => !chipKeys.has(entry.key));

    return (
      <div className="flex max-h-[calc(100dvh-1.5rem)] min-h-0 flex-col">
        <header className="flex shrink-0 items-start gap-3 px-4 py-4 sm:gap-4 sm:px-6 sm:py-5">
          <div className="grid min-w-0 flex-1 gap-2 self-center">
            <h2 className="text-xl leading-snug font-semibold tracking-tight wrap-anywhere">{title}</h2>
            {badges}
          </div>
          <Button type="button" size="icon" variant="ghost" className="-mt-1 -mr-1 shrink-0 rounded-lg text-muted" onClick={onClose} aria-label="Close details" data-initial-focus>
            <X aria-hidden="true" className="size-5" />
          </Button>
        </header>

        {details.length > 0 && (
          <div className="min-h-0 overflow-y-auto overscroll-contain border-t border-line px-4 py-4 sm:px-6">
            <dl className="grid min-w-0 gap-x-6 gap-y-3.5 sm:grid-cols-2">
              {details.map((entry) => {
                const prose = isProse(entry);
                const wide = prose || (typeof entry.value === "object" && entry.value !== null);
                return (
                  <div key={entry.key} className={cn("min-w-0", wide && "sm:col-span-2")}>
                    <dt className="text-xs font-medium text-muted">{entry.label}</dt>
                    <dd className="mt-1 min-w-0 text-sm leading-6 text-ink wrap-anywhere">
                      <ValueNode entry={entry} ValueDisplay={ValueDisplay} prose={prose} />
                    </dd>
                  </div>
                );
              })}
            </dl>
          </div>
        )}

        <footer className="flex shrink-0 justify-end border-t border-line bg-panel/60 px-4 py-3 sm:px-6">
          <Button type="button" variant="outline" className="rounded-lg px-4" onClick={onClose}>Close</Button>
        </footer>
      </div>
    );
  }

  const { noun, subtitle, images, heroShape, actions, actionPending, onPrimaryAction, onEdit, onDelete, sections = [] } = props;
  const portrait = heroShape === "portrait" ? images[0] : undefined;
  const [featured, ...additional] = portrait ? images.slice(1, 5) : images.slice(0, 5);
  const person = ["member", "executive"].includes(noun.toLowerCase());
  const identity = (
    <span className="record-identity relative">
      {portrait ? (
        <Image
          fill
          unoptimized
          alt={portrait.alt}
          className="object-cover"
          sizes="72px"
          src={`/api/v1/media/${portrait.id}/content`}
        />
      ) : person ? (
        <span aria-hidden="true" className="text-xl font-semibold tracking-tight sm:text-2xl">
          {initials(title.replace(/^(?:dr|prof|professor|mr|mrs|ms|miss|rev|sir|madam)\.?\s+/i, ""))}
        </span>
      ) : (
        <FileText aria-hidden="true" className="size-6 sm:size-7" />
      )}
    </span>
  );
  const controls = actions.update || actions.delete || actions.primary.length || actions.secondary.length ? (
    <RecordActions actions={actions} pending={actionPending} onMutation={onPrimaryAction} onEdit={onEdit} onDelete={onDelete} />
  ) : undefined;

  const groups = detailGroups(
    entries.filter((entry) => !chipKeys.has(entry.key)),
    sections,
  );

  return (
    <div className="@container/detail grid min-w-0 gap-5">
      <DetailHeader
        label={noun}
        title={title}
        description={subtitle}
        identity={identity}
        status={badges}
        actions={controls}
      />

      {groups.length >= 4 && (
        <nav aria-label="Record sections" className="record-detail-nav">
          {groups.map((group) => (
            <a
              key={group.id}
              href={`#record-${group.id}`}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-muted transition-colors hover:bg-paper hover:text-ink"
            >
              {group.title}
              <ArrowRight aria-hidden="true" className="size-3 opacity-65" />
            </a>
          ))}
        </nav>
      )}

      {groups.length ? (
        <div
          className={cn(
            "grid min-w-0 items-start gap-4",
            page && "@min-[48rem]/detail:grid-cols-2",
          )}
        >
          {groups.map((group) => {
            const writing = group.entries.filter(isProse);
            const facts = group.entries.filter((entry) => !isProse(entry));
            return (
              <div
                key={group.id}
                id={page ? `record-${group.id}` : undefined}
                className={cn(
                  "record-detail-section min-w-0",
                  page &&
                    (writing.length > 0 || groups.length === 1) &&
                    "@min-[48rem]/detail:col-span-2",
                )}
              >
                <DetailPanel
                  title={group.title}
                  description={
                    "description" in group ? group.description : undefined
                  }
                  icon={sectionIcons[group.id]}
                >
                  {writing.length > 0 && (
                    <div className="grid min-w-0 gap-4 p-4 [overflow-wrap:anywhere] sm:p-5">
                      {writing.map((entry) => (
                        <div
                          key={entry.key}
                          className="grid min-w-0 max-w-[76ch] gap-1.5"
                        >
                          {!("hideFieldLabel" in group) &&
                            entry.label !== group.title && (
                              <h3 className="text-xs font-semibold text-muted">
                                {entry.label}
                              </h3>
                            )}
                          <ValueNode
                            entry={entry}
                            ValueDisplay={ValueDisplay}
                            prose
                          />
                        </div>
                      ))}
                    </div>
                  )}
                  {facts.length > 0 && (
                    <dl
                      className={cn(
                        "record-facts",
                        writing.length > 0 && "border-t border-line",
                      )}
                    >
                      {facts.map((entry) => (
                        <div
                          key={entry.key}
                          className={cn(
                            "min-w-0",
                            typeof entry.value === "object" &&
                              entry.value !== null &&
                              "col-span-full",
                          )}
                        >
                          <dt className="mb-1 text-xs font-medium text-muted">
                            {entry.label}
                          </dt>
                          <dd className="text-sm leading-6 font-medium text-ink [overflow-wrap:anywhere]">
                            <ValueNode
                              entry={entry}
                              ValueDisplay={ValueDisplay}
                            />
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </DetailPanel>
              </div>
            );
          })}
        </div>
      ) : (
        !featured &&
        !portrait && (
          <p className="record-panel px-4 py-8 text-center text-sm text-muted">
            No additional details for this {noun.toLowerCase()}.
          </p>
        )
      )}

      {featured && (
        <DetailPanel title="Media" icon={ImageIcon}>
          <div className="grid gap-3 p-3 sm:p-4">
            <div className="relative h-[clamp(11rem,31vw,24rem)] overflow-hidden rounded-xl bg-panel">
              <Image
                fill
                unoptimized
                alt={featured.alt}
                className="object-contain"
                sizes="(max-width: 768px) 100vw, 70vw"
                src={`/api/v1/media/${featured.id}/content`}
              />
            </div>
            {additional.length > 0 && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {additional.map((image) => (
                  <div
                    key={image.id}
                    className="relative aspect-[4/3] overflow-hidden rounded-lg bg-panel"
                  >
                    <Image
                      fill
                      unoptimized
                      alt={image.alt}
                      className="object-cover"
                      sizes="(max-width: 640px) 50vw, 30vw"
                      src={`/api/v1/media/${image.id}/content`}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </DetailPanel>
      )}
    </div>
  );
}
