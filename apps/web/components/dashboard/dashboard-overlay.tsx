"use client";

import { type ReactNode, useLayoutEffect, useRef } from "react";

export function DashboardOverlay({
  children,
  className,
  label,
  describedBy,
  role,
  onClose,
  opener,
}: {
  children: ReactNode;
  className: string;
  label: string;
  describedBy?: string;
  role?: "alertdialog";
  onClose: (dialog: HTMLDialogElement) => void;
  opener: HTMLElement | null;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const previousFocus = opener ?? document.activeElement;
    dialog.showModal();
    dialog.querySelector<HTMLElement>("[data-initial-focus]")?.focus();
    return () => {
      dialog.close();
      // A confirmation and its parent can unmount in the same commit.
      queueMicrotask(() => {
        if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
          previousFocus.focus();
        }
      });
    };
  }, [opener]);

  return (
    <dialog
      ref={ref}
      role={role}
      aria-label={label}
      aria-describedby={describedBy}
      className={`print-hidden ${className}`}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose(event.currentTarget);
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose(event.currentTarget);
      }}
      onKeyDown={(event) => {
        if (
          event.key !== "Tab" ||
          (event.target instanceof Element &&
            event.target.closest("dialog") !== event.currentTarget)
        )
          return;
        const controls = Array.from(
          event.currentTarget.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((element) =>
          element.closest("dialog") === event.currentTarget &&
          element.getClientRects().length > 0,
        );
        const first = controls[0];
        const last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }}
    >
      {children}
    </dialog>
  );
}
