"use client";

import { AlertTriangle, LoaderCircle, X } from "lucide-react";
import { useId } from "react";

import { DashboardOverlay } from "@/components/dashboard/dashboard-overlay";
import { Button } from "@/components/ui/button";

export type ConfirmDialogState = {
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
};

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogState & {
  open: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const descriptionId = useId();
  if (!open) return null;

  return (
    <DashboardOverlay
      role="alertdialog"
      label={title}
      describedBy={descriptionId}
      opener={null}
      onClose={() => { if (!busy) onCancel(); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-md rounded-2xl border border-line bg-paper p-0 text-ink shadow-2xl backdrop:bg-black/45"
    >
      <header className="flex items-start gap-3 px-4 pt-4 sm:px-6 sm:pt-5">
        {danger ? (
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-red-500/12 text-red-700 dark:text-red-300">
            <AlertTriangle className="size-5" aria-hidden="true" />
          </span>
        ) : null}
        <h2 className="min-w-0 flex-1 self-center text-lg leading-snug font-semibold wrap-anywhere">{title}</h2>
        <Button type="button" size="icon" variant="ghost" className="-mt-1 -mr-1 shrink-0 rounded-lg text-muted" disabled={busy} onClick={onCancel} aria-label="Close confirmation">
          <X aria-hidden="true" className="size-5" />
        </Button>
      </header>
      <div className="px-4 pt-2 pb-4 sm:px-6 sm:pb-5">
        <p id={descriptionId} className="text-sm leading-6 text-muted wrap-anywhere">{description}</p>
      </div>
      <footer className="flex flex-wrap justify-end gap-2 border-t border-line bg-panel/60 px-4 py-3 sm:px-6">
        <Button
          type="button"
          variant="ghost"
          className="rounded-lg px-3"
          disabled={busy}
          onClick={onCancel}
          data-initial-focus
        >
          Cancel
        </Button>
        <Button
          type="button"
          variant={danger ? "danger" : "primary"}
          disabled={busy}
          className="h-auto max-w-full rounded-lg px-3 py-2 text-center whitespace-normal"
          onClick={onConfirm}
        >
          {busy ? <LoaderCircle aria-hidden="true" className="size-4 shrink-0 animate-spin" /> : null}
          {confirmLabel}
        </Button>
      </footer>
    </DashboardOverlay>
  );
}
