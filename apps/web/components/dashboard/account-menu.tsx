"use client";

import { LogOut, UserRound } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

import { initials } from "@/lib/utils";

const itemClass =
  "flex min-h-10 w-full items-center gap-2 rounded-md px-2.5 text-left text-sm font-medium hover:bg-panel focus-visible:bg-panel";

export function AccountMenu({
  name,
  profileMediaId,
  loggingOut,
  onLogout,
}: {
  name: string;
  profileMediaId: string | null;
  loggingOut: boolean;
  onLogout: () => void;
}) {
  const menuId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const profileItem = useRef<HTMLAnchorElement>(null);
  const logoutItem = useRef<HTMLButtonElement>(null);
  const [openAt, setOpenAt] = useState<"first" | "last" | null>(null);

  useEffect(() => {
    if (!openAt) return;
    (openAt === "first" ? profileItem : logoutItem).current?.focus();

    function closeOnOutsideClick(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !container.current?.contains(event.target)
      ) {
        setOpenAt(null);
      }
    }
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () =>
      document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [openAt]);

  function closeMenu() {
    trigger.current?.focus();
    setOpenAt(null);
  }

  return (
    <div
      ref={container}
      className="relative ml-1 shrink-0"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpenAt(null);
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-label="Account menu"
        aria-haspopup="menu"
        aria-expanded={openAt !== null}
        aria-controls={openAt ? menuId : undefined}
        className="grid size-10 place-items-center rounded-md transition-colors hover:bg-panel aria-expanded:bg-panel"
        onClick={() => setOpenAt((open) => (open ? null : "first"))}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpenAt(event.key === "ArrowDown" ? "first" : "last");
          }
        }}
      >
        <span
          aria-hidden="true"
          className="relative grid size-8 place-items-center overflow-hidden rounded-full bg-ink text-[.65rem] font-bold text-paper"
        >
          {profileMediaId ? (
            <Image
              fill
              unoptimized
              alt=""
              className="object-cover"
              sizes="32px"
              src={`/api/v1/media/${profileMediaId}/content`}
            />
          ) : (
            initials(name)
          )}
        </span>
      </button>
      {openAt && (
        <div
          id={menuId}
          role="menu"
          aria-label="Account"
          className="absolute end-0 top-[calc(100%+0.5rem)] z-50 w-44 rounded-xl border border-line bg-paper p-1 shadow-[0_12px_32px_rgba(12,25,48,0.18)]"
          onKeyDown={(event) => {
            if (event.key === "Escape" || event.key === "Tab") {
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
              }
              closeMenu();
            } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              (document.activeElement === profileItem.current
                ? logoutItem
                : profileItem
              ).current?.focus();
            } else if (event.key === "Home" || event.key === "End") {
              event.preventDefault();
              (event.key === "Home"
                ? profileItem
                : logoutItem
              ).current?.focus();
            }
          }}
        >
          <Link
            ref={profileItem}
            href="/dashboard/profile"
            role="menuitem"
            tabIndex={-1}
            className={itemClass}
            onClick={closeMenu}
          >
            <UserRound aria-hidden="true" className="size-4 shrink-0" /> Profile
          </Link>
          <button
            ref={logoutItem}
            type="button"
            role="menuitem"
            tabIndex={-1}
            aria-disabled={loggingOut}
            className={itemClass}
            onClick={onLogout}
          >
            <LogOut aria-hidden="true" className="size-4 shrink-0" />
            {loggingOut ? "Logging out…" : "Log out"}
          </button>
        </div>
      )}
    </div>
  );
}
