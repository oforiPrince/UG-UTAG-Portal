"use client";

import { Eye, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEventHandler,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";
import {
  overflowRowItems,
  type RowActionSet,
} from "@/lib/workspace-row-actions";
import type { WorkspaceMutation } from "@/lib/workspaces";
import { cn } from "@/lib/utils";

type MenuPosition = { top: number; left: number };

function menuPositionFor(
  trigger: HTMLElement,
  menuHeight: number,
  width: number,
): MenuPosition {
  const rect = trigger.getBoundingClientRect();
  const gap = 4;
  const viewportPad = 8;
  let top = rect.bottom + gap;
  let left = rect.right - width;

  if (top + menuHeight > window.innerHeight - viewportPad) {
    top = Math.max(viewportPad, rect.top - gap - menuHeight);
  }
  left = Math.min(
    Math.max(viewportPad, left),
    window.innerWidth - width - viewportPad,
  );
  return { top, left };
}

function IconActionButton({
  compact,
  label,
  expanded,
  controls,
  hasPopup = false,
  onClick,
  children,
}: {
  compact: boolean;
  label: string;
  expanded?: boolean;
  controls?: string;
  hasPopup?: boolean;
  onClick: MouseEventHandler<HTMLButtonElement>;
  children: ReactNode;
}) {
  const popupProps = hasPopup
    ? {
        "aria-haspopup": "menu" as const,
        "aria-expanded": expanded,
        "aria-controls": controls,
      }
    : {};

  if (compact) {
    return (
      <button
        type="button"
        className="grid size-7 min-h-7 place-items-center rounded-md text-muted hover:bg-ink/5 hover:text-ink"
        aria-label={label}
        title={label}
        onClick={onClick}
        {...popupProps}
      >
        {children}
      </button>
    );
  }

  return (
    <Button
      size="icon"
      variant="ghost"
      className="size-8 min-h-8 text-muted hover:text-ink"
      aria-label={label}
      title={label}
      onClick={onClick}
      {...popupProps}
    >
      {children}
    </Button>
  );
}

function menuItems(menu: HTMLElement | null) {
  return Array.from(
    menu?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ??
      [],
  );
}

export function WorkspaceRowActions({
  actions,
  pending = false,
  onView,
  onMutation,
  onEdit,
  onDelete,
  compact = false,
  detail = false,
}: {
  actions: RowActionSet;
  pending?: boolean;
  onView?: (opener: HTMLButtonElement) => void;
  onMutation: (mutation: WorkspaceMutation) => void;
  onEdit: () => void;
  onDelete: () => void;
  compact?: boolean;
  detail?: boolean;
}) {
  const [menuHost, setMenuHost] = useState<HTMLElement | null>(null);
  const open = menuHost !== null;
  const [position, setPosition] = useState<MenuPosition | null>(null);
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const overflow = overflowRowItems(actions);
  const menuWidth = detail ? 224 : 192;

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const estimatedHeight = Math.min(320, 8 + overflow.length * 40);
    setPosition(
      menuPositionFor(triggerRef.current, estimatedHeight, menuWidth),
    );
  }, [menuWidth, overflow.length]);

  const closeMenu = useCallback((restoreFocus = false) => {
    setMenuHost(null);
    setPosition(null);
    if (restoreFocus) {
      triggerRef.current?.querySelector("button")?.focus();
    }
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    if (menuRef.current && triggerRef.current) {
      setPosition(
        menuPositionFor(
          triggerRef.current,
          menuRef.current.offsetHeight,
          menuWidth,
        ),
      );
      menuItems(menuRef.current)[0]?.focus();
    }
  }, [menuWidth, open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (
        containerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      closeMenu();
    }
    function onReposition() {
      updatePosition();
    }
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [closeMenu, open, updatePosition]);

  function onMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const items = menuItems(menuRef.current);
    if (!items.length) return;
    const index = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      items[(index + 1 + items.length) % items.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      items[(index - 1 + items.length) % items.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      items[items.length - 1]?.focus();
    } else if (event.key === "Tab") {
      closeMenu();
    }
  }

  const menu =
    menuHost && position
      ? createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-label={detail ? "Record actions" : "Row actions"}
            className="workspace-folio fixed z-[95] max-h-[calc(100dvh-1rem)] overflow-y-auto rounded-xl py-1 shadow-lg"
            style={{ top: position.top, left: position.left, width: menuWidth }}
            onClick={(event) => event.stopPropagation()}
            onMouseDown={(event) => event.stopPropagation()}
            onKeyDown={onMenuKeyDown}
          >
            {overflow.map((item) => {
              const danger =
                item.kind === "delete" || item.mutation.danger === true;
              return (
                <button
                  key={`${item.kind}-${item.mutation.label}`}
                  type="button"
                  role="menuitem"
                  className={cn(
                    "flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs font-bold hover:bg-ink/5",
                    danger ? "text-red-700 dark:text-red-300" : "text-ink",
                  )}
                  disabled={pending}
                  aria-haspopup={
                    item.kind === "mutation" && item.mutation.previewKind
                      ? "dialog"
                      : undefined
                  }
                  onClick={() => {
                    closeMenu(true);
                    if (item.kind === "update") onEdit();
                    else if (item.kind === "delete") onDelete();
                    else onMutation(item.mutation);
                  }}
                >
                  {item.kind === "update" ? (
                    <Pencil className="size-3.5 shrink-0" aria-hidden="true" />
                  ) : null}
                  {item.kind === "delete" ? (
                    <Trash2 className="size-3.5 shrink-0" aria-hidden="true" />
                  ) : null}
                  {item.mutation.label}
                </button>
              );
            })}
          </div>,
          menuHost,
        )
      : null;

  function toggleOverflow() {
    if (open) {
      closeMenu();
      return;
    }
    const trigger = triggerRef.current;
    if (trigger) {
      setPosition(
        menuPositionFor(
          trigger,
          Math.min(320, 8 + overflow.length * 40),
          menuWidth,
        ),
      );
    }
    setMenuHost(
      trigger?.closest<HTMLElement>("dialog[open], .dashboard-canvas") ??
        document.body,
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative flex flex-nowrap items-center justify-end gap-0.5"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          event.preventDefault();
          closeMenu(true);
        }
        event.stopPropagation();
      }}
    >
      {onView && (
        <IconActionButton
          compact={compact}
          label="View"
          onClick={(event) => {
            closeMenu();
            onView(event.currentTarget);
          }}
        >
          <Eye className="size-3.5" aria-hidden="true" />
        </IconActionButton>
      )}
      {overflow.length ? (
        <>
          <span ref={triggerRef} className="inline-flex">
            {detail ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="min-h-11 rounded-lg"
                aria-haspopup="menu"
                aria-expanded={open}
                aria-controls={menuId}
                onClick={toggleOverflow}
              >
                <MoreHorizontal className="size-4" aria-hidden="true" /> Actions
              </Button>
            ) : (
              <IconActionButton
                compact={compact}
                label="More actions"
                hasPopup
                expanded={open}
                controls={menuId}
                onClick={toggleOverflow}
              >
                <MoreHorizontal className="size-3.5" aria-hidden="true" />
              </IconActionButton>
            )}
          </span>
          {menu}
        </>
      ) : null}
    </div>
  );
}
