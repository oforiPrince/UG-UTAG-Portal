import { sentenceCaseLabel } from "./utils";
import { displayChoice, shouldHumanize } from "./workspace-display";
import {
  workspaceFilterMatches,
  type WorkspaceColumn,
  type WorkspaceConfig,
  type WorkspaceFilter,
  type WorkspaceRow,
} from "./workspaces";

type TableColumn = WorkspaceColumn & {
  permissions?: readonly string[];
  optional?: boolean;
};

type TableView = {
  label: string;
  filter: string;
  value: string;
};

type WorkspaceTable = {
  columnOrder?: string[];
  extraColumns?: TableColumn[];
  columnRules?: Record<string, Omit<TableColumn, keyof WorkspaceColumn>>;
  filters?: WorkspaceFilter[];
  views: TableView[];
};

type FilterOption = { value: string; label: string; count?: number };

export type WorkspaceFilters = Record<string, string[]>;

const yesNo = ["true", "false"];

function facet(key: string, label: string): WorkspaceFilter {
  return { key, label, facet: true };
}

function activeFilter(label = "Availability"): WorkspaceFilter {
  return {
    ...facet("is_active", label),
    options: yesNo,
    labels: { true: "Active", false: "Inactive" },
  };
}

export const workspaceTables: Record<string, WorkspaceTable> = {
  members: {
    columnOrder: [
      "full_name", "staff_id", "email",
      "status", "roles", "email_verified", "last_login_at",
      "academic_rank", "college_name", "school_name", "department_name",
    ],
    columnRules: {
      email: {
        permissions: ["members.update", "members.create", "members.export"],
      },
      roles: { permissions: ["members.update", "members.roles"] },
    },
    extraColumns: [
      { key: "college_name", label: "College", optional: true },
      { key: "school_name", label: "School", optional: true },
      { key: "department_name", label: "Department", optional: true },
      {
        key: "staff_id",
        label: "Staff ID",
        optional: true,
        permissions: ["members.update"],
      },
      {
        key: "email_verified",
        label: "Email verified",
        optional: true,
        permissions: ["members.credentials"],
      },
      {
        key: "last_login_at",
        label: "Last sign-in",
        optional: true,
        dateStyle: "datetime",
        permissions: ["members.credentials"],
      },
    ],
    filters: [
      { key: "unit_id", label: "Organization unit", input: "organization", multiple: true },
      { key: "academic_rank", label: "Academic rank" },
      {
        key: "email_verified",
        label: "Email verification",
        options: yesNo,
        labels: { true: "Verified", false: "Unverified" },
        permission: "members.credentials",
      },
    ],
    views: [
      { label: "Active", filter: "status", value: "active" },
      { label: "Invited", filter: "status", value: "invited" },
      { label: "Unverified", filter: "email_verified", value: "false" },
    ],
  },
  executives: {
    columnOrder: [
      "full_name", "position", "portfolio", "term_number", "is_acting",
      "is_active", "appointed_on", "is_public",
    ],
    extraColumns: [
      { key: "portfolio", label: "Portfolio", optional: true },
      { key: "term_number", label: "Term", optional: true, align: "end" },
      { key: "is_acting", label: "Acting", optional: true },
      {
        key: "appointed_on",
        label: "Appointed",
        dateStyle: "date",
        permissions: ["executives.manage"],
      },
      {
        key: "is_public",
        label: "Public profile",
        optional: true,
        permissions: ["executives.manage"],
      },
    ],
    filters: [
      {
        key: "is_active",
        label: "Appointment",
        options: yesNo,
        labels: { true: "Current", false: "Past" },
      },
      {
        key: "is_acting",
        label: "Capacity",
        options: yesNo,
        labels: { true: "Acting", false: "Substantive" },
      },
      {
        key: "term_number",
        label: "Term",
        multiple: true,
        options: Array.from({ length: 20 }, (_, i) => String(i + 1)),
      },
    ],
    views: [
      { label: "Current", filter: "is_active", value: "true" },
      { label: "Past", filter: "is_active", value: "false" },
      { label: "Acting", filter: "is_acting", value: "true" },
    ],
  },
  organization: {
    filters: [activeFilter(), facet("parent_name", "Parent unit")],
    views: [
      { label: "Colleges", filter: "unit_type", value: "college" },
      { label: "Schools", filter: "unit_type", value: "school" },
      { label: "Departments", filter: "unit_type", value: "department" },
    ],
  },
  documents: {
    columnOrder: [
      "title", "category", "document_date", "sender", "receiver", "status",
      "version", "legal_hold", "retention_class",
    ],
    extraColumns: [
      { key: "version", label: "Version", permissions: ["documents.manage"], align: "end" },
      {
        key: "legal_hold",
        label: "Legal hold",
        optional: true,
        permissions: ["documents.manage"],
      },
      {
        key: "retention_class",
        label: "Retention class",
        optional: true,
        permissions: ["documents.manage"],
      },
      { key: "sender", label: "Sender", optional: true },
      { key: "receiver", label: "Recipient", optional: true },
    ],
    filters: [
      { key: "dated_from", label: "Dated from", input: "date" },
      { key: "dated_through", label: "Dated through", input: "date" },
      {
        key: "legal_hold",
        label: "Legal hold",
        options: yesNo,
        labels: { true: "On hold", false: "No hold" },
        permission: "documents.manage",
      },
    ],
    views: [
      { label: "Published", filter: "status", value: "published" },
      { label: "In review", filter: "status", value: "review" },
      { label: "On legal hold", filter: "legal_hold", value: "true" },
    ],
  },
  adverts: {
    columnOrder: [
      "title", "placement_name", "status", "payment_status",
      "starts_at", "ends_at", "impressions",
    ],
    extraColumns: [
      { key: "placement_name", label: "Placement", optional: true },
      { key: "ends_at", label: "End date", optional: true, dateStyle: "date" },
      { key: "payment_status", label: "Payment", optional: true },
    ],
    filters: [
      facet("placement_name", "Placement"),
      {
        ...facet("is_house_ad", "Campaign type"),
        options: yesNo,
        labels: { true: "House ad", false: "Client ad" },
      },
      facet("payment_status", "Payment"),
    ],
    views: [
      { label: "Live", filter: "status", value: "active" },
      { label: "Scheduled", filter: "status", value: "scheduled" },
      { label: "House ads", filter: "is_house_ad", value: "true" },
    ],
  },
  "advert-slots": {
    columnOrder: ["name", "key", "size", "is_active", "description"],
    extraColumns: [
      { key: "key", label: "Placement key", optional: true },
      { key: "description", label: "Description", optional: true },
    ],
    filters: [
      activeFilter(),
      facet("location", "Site location"),
      facet("size", "Size"),
    ],
    views: [
      { label: "Active", filter: "is_active", value: "true" },
      { label: "Inactive", filter: "is_active", value: "false" },
    ],
  },
  "advert-plans": {
    extraColumns: [
      {
        key: "updated_at",
        label: "Last updated",
        optional: true,
        dateStyle: "date",
      },
    ],
    filters: [
      activeFilter(),
      facet("placement_name", "Placement"),
      facet("duration_days", "Duration (days)"),
    ],
    views: [
      { label: "Active", filter: "is_active", value: "true" },
      { label: "Inactive", filter: "is_active", value: "false" },
    ],
  },
  "advert-orders": {
    columnOrder: [
      "advertiser_name", "campaign_name", "status", "starts_on", "ends_on", "created_at",
    ],
    extraColumns: [
      { key: "ends_on", label: "Ends", optional: true, dateStyle: "date" },
      {
        key: "created_at",
        label: "Booked on",
        optional: true,
        dateStyle: "date",
      },
    ],
    filters: [facet("plan_name", "Plan"), facet("advertiser_name", "Client")],
    views: [
      { label: "Pending approval", filter: "status", value: "pending" },
      { label: "Unpaid", filter: "payment_status", value: "unpaid" },
      { label: "Paid", filter: "payment_status", value: "paid" },
    ],
  },
  "advert-advertisers": {
    columnOrder: [
      "organization_name", "email", "phone", "member_name", "is_active", "created_at",
    ],
    extraColumns: [
      { key: "phone", label: "Phone", optional: true },
      { key: "member_name", label: "Linked member", optional: true },
      { key: "created_at", label: "Added", optional: true, dateStyle: "date" },
    ],
    filters: [activeFilter()],
    views: [
      { label: "Active", filter: "is_active", value: "true" },
      { label: "Inactive", filter: "is_active", value: "false" },
    ],
  },
  audit: {
    columnOrder: [
      "actor_name", "action", "resource_type", "outcome", "created_at", "reason", "request_id",
    ],
    extraColumns: [
      { key: "request_id", label: "Request ID", optional: true },
      { key: "resource_type", label: "Resource type", optional: true },
      { key: "reason", label: "Reason", optional: true },
    ],
    filters: [
      {
        key: "outcome",
        label: "Outcome",
        options: ["success", "failure", "denied"],
        multiple: true,
      },
      { key: "occurred_from", label: "Occurred from", input: "date" },
      { key: "occurred_through", label: "Occurred through", input: "date" },
    ],
    views: [
      { label: "Successful", filter: "outcome", value: "success" },
      { label: "Failed", filter: "outcome", value: "failure" },
    ],
  },
};

export function workspaceTableFilters(
  config: WorkspaceConfig,
  table?: WorkspaceTable,
) {
  const filters = new Map(
    (config.filters ?? []).map((filter) => [filter.key, filter]),
  );
  for (const filter of table?.filters ?? []) filters.set(filter.key, filter);
  if (config.key === "members") {
    const ranks = config.create?.fields?.find(
      (field) => field.key === "academic_rank",
    )?.options;
    if (ranks)
      filters.set("academic_rank", {
        key: "academic_rank",
        label: "Academic rank",
        options: ranks,
        multiple: true,
      });
  }
  return [...filters.values()].map((filter) => ({
    ...filter,
    multiple: filter.multiple ?? Boolean(table && !config.serverPagination && filter.input !== "date"),
  }));
}

export function availableTableColumns(
  config: WorkspaceConfig,
  table: WorkspaceTable | undefined,
  permissions: string[],
) {
  const columns = [
    ...config.columns.map((column) => ({
      ...column,
      ...table?.columnRules?.[column.key],
    })),
    ...(table?.extraColumns ?? []),
  ].filter(
    (column) =>
      !["slug", "media_name", "rules", "value"].includes(column.key) &&
      (column.key !== "version" || config.key === "documents") &&
      (!column.permissions ||
        column.permissions.some((permission) =>
          permissions.includes(permission),
        )),
  );
  if (!table?.columnOrder) return columns;
  const priority = new Map(table.columnOrder.map((key, index) => [key, index]));
  return columns.sort((left, right) =>
    (priority.get(left.key) ?? priority.size) - (priority.get(right.key) ?? priority.size),
  );
}

export function validFilterValue(filter: WorkspaceFilter, value: string) {
  if (!value || value.length > 250) return false;
  if (filter.input === "organization")
    return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
  if (filter.input === "date") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000"))
      return false;
    const date = new Date(`${value}T00:00:00Z`);
    return (
      Number.isFinite(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    );
  }
  return !filter.options || filter.options.includes(value);
}

export function workspaceFilterLabel(filter: WorkspaceFilter, value: string) {
  if (filter.input === "date") return value;
  const customLabel = filter.labels?.[value];
  if (customLabel) return customLabel;
  if (shouldHumanize(filter.key) || (filter.facet && !filter.options)) {
    return displayChoice(value, filter.key);
  }
  return sentenceCaseLabel(value.replace(/[._]+/g, " "));
}

export function tableFilterOptions(
  filter: WorkspaceFilter,
  options: readonly FilterOption[],
  rows: WorkspaceRow[],
  active: WorkspaceFilters,
) {
  const counts = new Map<string, { value: string; count: number }>();
  if (filter.facet) {
    for (const row of rows) {
      const value = row[filter.key];
      if (
        !(
          typeof value === "string" ||
          typeof value === "number" ||
          typeof value === "boolean"
        ) ||
        value === ""
      )
        continue;
      const key = String(value).toLowerCase();
      const entry = counts.get(key) ?? { value: String(value), count: 0 };
      const matches = Object.entries(active).every(
        ([field, expected]) =>
          field === filter.key || expected.some((item) => workspaceFilterMatches(row[field], item)),
      );
      counts.set(key, { ...entry, count: entry.count + Number(matches) });
    }
  }

  const choices: FilterOption[] = options.length
    ? options.map((option) => ({
        ...option,
        count: filter.facet
          ? (counts.get(option.value.toLowerCase())?.count ?? 0)
          : undefined,
      }))
    : [...counts.values()]
        .map(({ value, count }) => ({
          value,
          label: workspaceFilterLabel(filter, value),
          count,
        }))
        .sort((a, b) =>
          a.label.localeCompare(b.label, "en", { numeric: true }),
        );
  for (const selected of active[filter.key] ?? []) {
    if (!choices.some((choice) => choice.value === selected)) {
      choices.unshift({
        value: selected,
        label:
          filter.input === "organization"
            ? "Selected organization unit"
            : workspaceFilterLabel(filter, selected),
        count: filter.facet ? (counts.get(selected.toLowerCase())?.count ?? 0) : undefined,
      });
    }
  }
  return choices;
}
