"use client";

import { ChevronDown } from "lucide-react";

import {
  tableFilterOptions,
  workspaceFilterLabel,
  type WorkspaceFilters,
} from "@/lib/workspace-table";
import type { WorkspaceFilter, WorkspaceRow } from "@/lib/workspaces";

const controlClass =
  "flex min-h-10 w-full min-w-0 items-center rounded-md border border-line bg-paper px-3 text-sm font-medium text-ink";

export function WorkspaceFilterField({
  filter,
  filters,
  rows,
  catalog,
  loading,
  onChange,
}: {
  filter: WorkspaceFilter;
  filters: WorkspaceFilters;
  rows: WorkspaceRow[];
  catalog: { value: string; label: string }[];
  loading: boolean;
  onChange: (values: string[]) => void;
}) {
  const selected = filters[filter.key] ?? [];
  if (filter.input === "date") {
    return (
      <label className="grid min-w-0 gap-1.5 text-xs font-semibold">
        {filter.label}
        <input
          type="date"
          className={controlClass}
          value={selected[0] ?? ""}
          onChange={(event) =>
            onChange(event.target.value ? [event.target.value] : [])
          }
        />
      </label>
    );
  }

  const choices = tableFilterOptions(
    filter,
    filter.input === "organization"
      ? catalog
      : (filter.options ?? []).map((value) => ({
          value,
          label: workspaceFilterLabel(filter, value),
        })),
    rows,
    filters,
  );
  const allLabel = loading ? "Loading units…" : "All";
  const choiceLabel = (option: (typeof choices)[number]) =>
    option.count === undefined
      ? option.label
      : `${option.label} (${option.count})`;

  if (!filter.multiple) {
    return (
      <label className="grid min-w-0 gap-1.5 text-xs font-semibold">
        {filter.label}
        <select
          className={controlClass}
          value={selected[0] ?? ""}
          onChange={(event) =>
            onChange(event.target.value ? [event.target.value] : [])
          }
        >
          <option value="">{allLabel}</option>
          {choices.map((option) => (
            <option key={option.value} value={option.value}>
              {choiceLabel(option)}
            </option>
          ))}
        </select>
      </label>
    );
  }

  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-xs font-semibold">{filter.label}</legend>
      <details className="group">
        <summary
          className={`${controlClass} cursor-pointer list-none justify-between gap-2 [&::-webkit-details-marker]:hidden`}
          aria-label={`${filter.label}, ${selected.length ? `${selected.length} selected` : allLabel}`}
        >
          <span className="min-w-0 truncate">
            {selected.length === 1
              ? choices.find((option) => option.value === selected[0])?.label
              : selected.length
                ? `${selected.length} selected`
                : allLabel}
          </span>
          <ChevronDown
            aria-hidden="true"
            className="size-3.5 shrink-0 text-muted group-open:rotate-180"
          />
        </summary>
        <div className="mt-1 max-h-48 overflow-y-auto rounded-md border border-line bg-paper p-1">
          {choices.length ? (
            choices.map((option) => (
              <label
                key={option.value}
                className="flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-2 text-xs hover:bg-panel"
              >
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-coral"
                  checked={selected.includes(option.value)}
                  onChange={(event) =>
                    onChange(
                      event.target.checked
                        ? [...selected, option.value]
                        : selected.filter((value) => value !== option.value),
                    )
                  }
                />
                {choiceLabel(option)}
              </label>
            ))
          ) : (
            <p className="p-2 text-xs text-muted">
              {loading ? allLabel : "No options available"}
            </p>
          )}
        </div>
      </details>
    </fieldset>
  );
}
