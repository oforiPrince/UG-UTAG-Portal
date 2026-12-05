"use client";

import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const themes = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
] as const;

export function ThemePicker() {
  const { theme, setTheme } = useTheme();
  const selected = themes.find((option) => option.value === theme) ?? themes[0];
  const SelectedIcon = selected.icon;
  const [open, setOpen] = useState(false);
  const id = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    const container = containerRef.current;
    container
      ?.querySelector<HTMLButtonElement>('[role="menuitemradio"][aria-checked="true"]')
      ?.focus();

    function handleOutsidePointer(event: PointerEvent) {
      if (event.target instanceof Node && !container?.contains(event.target)) {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handleOutsidePointer);
    return () => document.removeEventListener("pointerdown", handleOutsidePointer);
  }, [open]);

  function closeMenu() {
    triggerRef.current?.focus();
    setOpen(false);
  }

  function handleMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" || event.key === "Tab") {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
      }
      closeMenu();
      return;
    }

    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>(
        '[role="menuitemradio"]',
      ),
    );
    const currentIndex = items.findIndex((item) => item === document.activeElement);
    let nextIndex: number;
    switch (event.key) {
      case "ArrowDown":
        nextIndex = (currentIndex + 1) % items.length;
        break;
      case "ArrowUp":
        nextIndex = (currentIndex - 1 + items.length) % items.length;
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = items.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    items[nextIndex]?.focus();
  }

  return (
    <div
      ref={containerRef}
      className="relative shrink-0"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-label="Theme"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        title={`Theme: ${selected.label}`}
        className={cn(
          buttonVariants({ size: "icon", variant: "ghost" }),
          "size-10 rounded-lg",
          open && "bg-panel",
        )}
        onClick={() => setOpen((current) => !current)}
      >
        <SelectedIcon aria-hidden="true" className="size-4" />
      </button>
      {open && (
        <div
          id={id}
          role="menu"
          aria-label="Theme"
          className="absolute top-[calc(100%+0.5rem)] right-0 z-50 w-36 rounded-xl border border-line bg-paper p-1 shadow-[0_12px_32px_rgba(12,25,48,0.18)]"
          onKeyDown={handleMenuKeyDown}
        >
          {themes.map(({ value, label, icon: Icon }) => {
            const checked = selected.value === value;
            return (
              <button
                key={value}
                type="button"
                role="menuitemradio"
                aria-checked={checked}
                tabIndex={-1}
                className={cn(
                  "flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm font-medium hover:bg-panel focus-visible:bg-panel",
                  checked && "bg-coral/10 text-coral",
                )}
                onClick={() => {
                  setTheme(value);
                  closeMenu();
                }}
              >
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                {label}
                {checked && <Check aria-hidden="true" className="ml-auto size-4" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
