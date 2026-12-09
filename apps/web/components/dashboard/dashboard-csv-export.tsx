"use client";

import { ArrowDownToLine, LoaderCircle, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { DashboardOverlay } from "@/components/dashboard/dashboard-overlay";
import { Button } from "@/components/ui/button";
import { API_URL } from "@/lib/api";
import type { DashboardCsvConfig } from "@/lib/dashboard-exports";

function ExportDialog({
  config,
  description,
  opener,
  onClose,
}: {
  config: DashboardCsvConfig;
  description: string;
  opener: HTMLElement;
  onClose: () => void;
}) {
  const descriptionId = useId();
  const fields = config.groups.flatMap((group) =>
    group.fields.map((field) => field.key),
  );
  const [selection, setSelection] = useState(() => new Set(fields));
  const selectedFields = fields.filter((field) => selection.has(field));
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  function close() {
    request.current?.abort();
    onClose();
  }

  function toggle(key: string, checked: boolean) {
    setSelection((current) => {
      const next = new Set(current);
      if (checked) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  async function download() {
    if (request.current || !selectedFields.length) return;
    const controller = new AbortController();
    request.current = controller;
    setExporting(true);
    setError("");
    try {
      const url = new URL(
        `${API_URL}${config.endpoint}`,
        window.location.origin,
      );
      url.searchParams.set("fields", selectedFields.join(","));
      const response = await fetch(url, {
        credentials: "include",
        cache: "no-store",
        signal: controller.signal,
      });
      if (
        !response.ok ||
        !response.headers.get("content-type")?.startsWith("text/csv")
      ) {
        throw new Error(
          response.status === 401
            ? "Sign in again to download this export."
            : response.status === 403
              ? "You don’t have permission to download this export."
              : "The CSV could not be downloaded. Try again.",
        );
      }
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = config.filename;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
      onClose();
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(
          failure instanceof Error && !(failure instanceof TypeError)
            ? failure.message
            : "The CSV could not be downloaded. Try again.",
        );
      }
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setExporting(false);
    }
  }

  return (
    <DashboardOverlay
      label={config.title}
      describedBy={descriptionId}
      opener={opener}
      onClose={close}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-xl overflow-hidden rounded-2xl border border-line bg-paper p-0 text-ink shadow-2xl backdrop:bg-black/45 sm:max-h-[calc(100dvh-3rem)]"
    >
      <form
        className="flex max-h-[calc(100dvh-1rem)] flex-col sm:max-h-[calc(100dvh-3rem)]"
        onSubmit={(event) => {
          event.preventDefault();
          void download();
        }}
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
          <div>
            <h2
              className="text-lg font-semibold"
              tabIndex={-1}
              data-initial-focus
            >
              {config.title}
            </h2>
            <p id={descriptionId} className="mt-1 text-sm text-muted">
              {description}
            </p>
          </div>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Close export"
            className="shrink-0"
            onClick={close}
          >
            <X aria-hidden="true" className="size-5" />
          </Button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3 sm:px-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-2">
            <span className="text-sm text-muted" role="status">
              {selectedFields.length} of {fields.length} fields selected
            </span>
            <div className="flex flex-wrap gap-1">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={exporting || selectedFields.length === fields.length}
                onClick={() => setSelection(new Set(fields))}
              >
                Select all
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={exporting || selectedFields.length === 0}
                onClick={() => setSelection(new Set())}
              >
                Clear all
              </Button>
            </div>
          </div>
          {config.groups.map((group) => (
            <fieldset
              key={group.label}
              className="mb-3 last:mb-0"
              disabled={exporting}
            >
              <legend className="mb-1 text-sm font-semibold">
                {group.label}
              </legend>
              <div className="grid gap-1 sm:grid-cols-2">
                {group.fields.map((field) => (
                  <label
                    key={field.key}
                    className="flex min-h-11 min-w-0 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm hover:bg-panel"
                  >
                    <input
                      type="checkbox"
                      className="size-4 shrink-0 accent-coral"
                      checked={selection.has(field.key)}
                      onChange={(event) =>
                        toggle(field.key, event.target.checked)
                      }
                    />
                    {field.label}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
        <footer className="border-t border-line px-4 py-3 sm:px-5">
          {error && (
            <p
              className="mb-3 text-sm text-red-700 dark:text-red-300"
              role="alert"
            >
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={exporting || !selectedFields.length}
            >
              {exporting ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-4 animate-spin"
                />
              ) : (
                <ArrowDownToLine aria-hidden="true" className="size-4" />
              )}
              {exporting ? "Preparing CSV…" : "Download CSV"}
            </Button>
          </div>
        </footer>
      </form>
    </DashboardOverlay>
  );
}

export function DashboardCsvExport({
  config,
  description,
  className,
  label = "Export",
  disabled = false,
}: {
  config: DashboardCsvConfig;
  description: string;
  className?: string;
  label?: string;
  disabled?: boolean;
}) {
  const [opener, setOpener] = useState<HTMLButtonElement | null>(null);
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className={className}
        disabled={disabled}
        aria-haspopup="dialog"
        onClick={(event) => setOpener(event.currentTarget)}
      >
        <ArrowDownToLine aria-hidden="true" className="size-4" /> {label}
      </Button>
      {opener && (
        <ExportDialog
          config={config}
          description={description}
          opener={opener}
          onClose={() => setOpener(null)}
        />
      )}
    </>
  );
}
