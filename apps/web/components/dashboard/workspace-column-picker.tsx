"use client";

import { useCallback, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import type { WorkspaceColumn } from "@/lib/workspaces";

const changeEvent = "utag:table-columns";
const unsavedPreferences = new Map<string, string>();

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(changeEvent, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(changeEvent, listener);
  };
}

function readPreference(key: string) {
  if (!key) return null;
  if (unsavedPreferences.has(key)) return unsavedPreferences.get(key) ?? null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function serverPreference() {
  return null;
}

export function useWorkspaceColumns(
  table: string | undefined,
  viewerId: string | undefined,
) {
  const key =
    table && viewerId ? `utag:table-columns:${viewerId}:${table}` : "";
  const snapshot = useSyncExternalStore(
    subscribe,
    useCallback(() => readPreference(key), [key]),
    serverPreference,
  );
  // Store only column keys. The current permissions always determine what is selectable.
  const selection = snapshot?.split(",") ?? null;

  function save(columns: string[] | null) {
    if (!key) return;
    const value = columns?.join(",") ?? "";
    try {
      if (columns) window.localStorage.setItem(key, value);
      else window.localStorage.removeItem(key);
      unsavedPreferences.delete(key);
    } catch {
      if (columns) unsavedPreferences.set(key, value);
      else unsavedPreferences.delete(key);
    }
    window.dispatchEvent(new Event(changeEvent));
  }

  return { selection, save };
}

export function WorkspaceColumnPicker({
  id,
  columns,
  selected,
  onChange,
  onReset,
}: {
  id: string;
  columns: WorkspaceColumn[];
  selected: string[];
  onChange: (columns: string[]) => void;
  onReset: () => void;
}) {
  return (
    <fieldset
      id={id}
      className="min-w-0 border-b border-line bg-panel px-4 pb-4 sm:px-5"
    >
      <legend className="sr-only">Visible columns</legend>
      <div className="flex flex-wrap items-center justify-between gap-x-4 py-2">
        <p className="text-sm font-semibold">Visible columns</p>
        <Button size="sm" variant="ghost" onClick={onReset}>
          Reset columns
        </Button>
      </div>
      <div className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(min(100%,12rem),1fr))]">
        {columns.map((column, index) => (
          <label
            key={column.key}
            className="flex min-h-10 min-w-0 items-center gap-2 rounded-lg border border-line px-3 text-sm"
          >
            <input
              type="checkbox"
              checked={selected.includes(column.key)}
              disabled={index === 0}
              className="size-4 shrink-0 accent-current"
              onChange={(event) =>
                onChange(
                  event.target.checked
                    ? [...selected, column.key]
                    : selected.filter((key) => key !== column.key),
                )
              }
            />
            <span>{column.label}</span>
            {index === 0 && (
              <span className="ml-auto text-xs text-muted">Pinned</span>
            )}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
