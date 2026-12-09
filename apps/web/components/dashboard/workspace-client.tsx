"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronLeft,
  CircleAlert,
  CirclePlus,
  Filter,
  FileText,
  LayoutGrid,
  List,
  ImageIcon,
  Inbox,
  LoaderCircle,
  MoveHorizontal,
  PanelsTopLeft,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  type CSSProperties,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";

import { DashboardCsvExport } from "@/components/dashboard/dashboard-csv-export";
import { DashboardPagination } from "@/components/dashboard/dashboard-pagination";
import { DashboardPageHeading } from "@/components/dashboard/dashboard-page-heading";
import {
  DashboardRowNumber,
  DashboardRowNumberHeader,
} from "@/components/dashboard/dashboard-row-number";
import { DashboardLoading } from "@/components/dashboard/dashboard-status";
import { DashboardOverlay } from "@/components/dashboard/dashboard-overlay";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { usePublishingPreview } from "@/components/dashboard/publishing-preview";
import { RecordDetailsView } from "@/components/dashboard/record-details-view";
import { WorkspaceFilterField } from "@/components/dashboard/workspace-filter-field";
import { WorkspaceRowActions } from "@/components/dashboard/workspace-row-actions";
import {
  useWorkspaceColumns,
  WorkspaceColumnPicker,
} from "@/components/dashboard/workspace-column-picker";
import { RichTextEditor } from "@/components/dashboard/rich-text-editor";
import { WorkspaceMediaField } from "@/components/dashboard/workspace-media-field";
import { GoogleDriveGalleryImport } from "@/components/dashboard/google-drive-gallery-import";
import { GalleryPhoto } from "@/components/public/gallery-photo";
import { API_URL, api } from "@/lib/api";
import { formatUtagName } from "@/lib/branding";
import { navigationItemForPath, navigation } from "@/lib/navigation";
import {
  defaultDeliveryCapabilities,
  deliveryAvailable as isDeliveryAvailable,
} from "@/lib/delivery-capabilities";
import {
  compactDateLabel,
  display,
  displayChoice,
  displayTitleWithoutDuplicateSubtitle,
} from "@/lib/workspace-display";
import { additionalDetailEntries, visibleDetailEntries } from "@/lib/workspace-detail";
import { rowActionsFor } from "@/lib/workspace-row-actions";
import {
  documentAudiencesForCategory,
  nextMultiSelectValue,
  workspaceOptionQueryState,
} from "@/lib/workspace-options";
import {
  workspaceFilterMatches,
  workspaceRowFromMutationResult,
} from "@/lib/workspaces";
import {
  collectionLabel,
  wizardStepIndexForField,
  workspacePresentationFor,
  type WorkspaceWizardStep,
} from "@/lib/workspace-presentation";
import {
  availableTableColumns,
  validFilterValue,
  workspaceFilterLabel,
  workspaceTableFilters,
  workspaceTables,
  type WorkspaceFilters,
} from "@/lib/workspace-table";
import type {
  WorkspaceColumn,
  WorkspaceConfig,
  WorkspaceField,
  WorkspaceMutation,
  WorkspaceRow,
} from "@/lib/workspaces";
import {
  cn,
  humanize,
  initials,
  matchCaseStyle,
} from "@/lib/utils";

type FormValue = string | boolean | string[];
type FormValues = Record<string, FormValue>;
type User = { id: string; permissions: string[] };

const SITE_SETTING_LABELS: Record<string, string> = {
  "site.identity": "Site identity",
  "site.contact": "Contact information",
  "site.social": "Social media",
  "site.home": "Homepage introduction",
  "site.about": "About page introduction",
  "site.resources": "Resources introduction",
  "site.footer": "Footer content",
  "site.carousel": "Homepage carousel",
};

const SITE_SETTING_FIELDS: Record<
  string,
  NonNullable<WorkspaceField["structuredFields"]>
> = {
  "site.identity": [
    { key: "name", label: "Association name" },
    { key: "short_name", label: "Short name" },
    { key: "tagline", label: "Tagline" },
  ],
  "site.contact": [
    { key: "email", label: "Public email", type: "email" },
    { key: "phone", label: "Public phone" },
    { key: "address", label: "Office address", type: "textarea" },
    { key: "office_hours", label: "Office hours" },
  ],
  "site.social": [
    { key: "facebook", label: "Facebook URL", type: "url" },
    { key: "x", label: "X / Twitter URL", type: "url" },
    { key: "linkedin", label: "LinkedIn URL", type: "url" },
    { key: "instagram", label: "Instagram URL", type: "url" },
    { key: "youtube", label: "YouTube URL", type: "url" },
  ],
  "site.home": [
    { key: "eyebrow", label: "Section label" },
    { key: "headline", label: "Homepage headline" },
    { key: "introduction", label: "Homepage introduction", type: "textarea" },
  ],
  "site.about": [
    { key: "heading", label: "About heading" },
    { key: "introduction", label: "About introduction", type: "textarea" },
  ],
  "site.resources": [
    { key: "heading", label: "Resources heading" },
    { key: "introduction", label: "Resources introduction", type: "textarea" },
  ],
  "site.footer": [
    { key: "copyright_name", label: "Copyright name" },
    { key: "membership_note", label: "Public footer description", type: "textarea" },
  ],
};

type SelectMenuPosition = {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  placement: "top" | "bottom";
};

type SelectViewportBounds = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

const PAGE_SIZE = 15;
type PageResponse = {
  items: WorkspaceRow[];
  page: number;
  page_size: number;
  total: number;
  pages: number;
};

function useDebouncedValue(value: string, delay = 250) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timeout = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timeout);
  }, [delay, value]);
  return debounced;
}

function optionEndpoint(
  source: NonNullable<WorkspaceField["optionSource"]>,
  search: string,
) {
  if (!source.searchParam || !search.trim()) return source.endpoint;
  const separator = source.endpoint.includes("?") ? "&" : "?";
  return `${source.endpoint}${separator}${encodeURIComponent(source.searchParam)}=${encodeURIComponent(search.trim())}`;
}

function selectViewportBounds(): SelectViewportBounds {
  const visualViewport = window.visualViewport;
  const top = visualViewport?.offsetTop ?? 0;
  const left = visualViewport?.offsetLeft ?? 0;
  const right = left + (visualViewport?.width ?? window.innerWidth);
  let bottom = top + (visualViewport?.height ?? window.innerHeight);
  const bottomNavigation = document.querySelector<HTMLElement>(
    "[data-dashboard-bottom-nav]",
  );
  const navigationRect = bottomNavigation?.getBoundingClientRect();

  if (
    navigationRect &&
    navigationRect.width > 0 &&
    navigationRect.height > 0 &&
    navigationRect.top > top &&
    navigationRect.top < bottom
  ) {
    bottom = navigationRect.top;
  }

  return { top, right, bottom, left };
}

function selectMenuPositionFor(
  trigger: HTMLElement,
  menuHeight = 320,
): SelectMenuPosition {
  const rect = trigger.getBoundingClientRect();
  const viewport = selectViewportBounds();
  const viewportPadding = 12;
  const gap = 8;
  const viewportWidth = Math.max(
    viewport.right - viewport.left,
    viewportPadding * 2 + 1,
  );
  const width = Math.min(
    Math.max(rect.width, 256),
    viewportWidth - viewportPadding * 2,
  );
  const left = Math.min(
    Math.max(viewport.left + viewportPadding, rect.left),
    Math.max(
      viewport.left + viewportPadding,
      viewport.right - width - viewportPadding,
    ),
  );
  const spaceBelow = Math.max(
    0,
    viewport.bottom - rect.bottom - gap - viewportPadding,
  );
  const spaceAbove = Math.max(
    0,
    rect.top - gap - viewport.top - viewportPadding,
  );
  const measuredHeight = menuHeight > 0 ? menuHeight : 320;
  const usefulHeight = Math.min(measuredHeight, 320);
  const placement =
    spaceBelow >= Math.min(usefulHeight, 224) || spaceBelow >= spaceAbove
      ? "bottom"
      : "top";
  const availableHeight = placement === "bottom" ? spaceBelow : spaceAbove;
  const maxHeight = Math.min(320, availableHeight);
  const renderedHeight = Math.min(measuredHeight, maxHeight);
  const top =
    placement === "bottom"
      ? Math.min(
          rect.bottom + gap,
          viewport.bottom - viewportPadding - renderedHeight,
        )
      : Math.max(
          viewport.top + viewportPadding,
          rect.top - gap - renderedHeight,
        );

  return { top, left, width, maxHeight, placement };
}

function sameSelectMenuPosition(
  current: SelectMenuPosition | null,
  next: SelectMenuPosition,
) {
  return (
    current?.top === next.top &&
    current.left === next.left &&
    current.width === next.width &&
    current.maxHeight === next.maxHeight &&
    current.placement === next.placement
  );
}

function workspaceEndpoint(
  config: WorkspaceConfig,
  page: number,
  search: string,
  filters: WorkspaceFilters,
  sort?: { key: string; direction: "asc" | "desc" },
) {
  if (!config.serverPagination) return config.endpoint;
  const [path, existing = ""] = config.endpoint.split("?", 2);
  const params = new URLSearchParams(existing);
  params.set("page", String(page));
  params.set("page_size", String(PAGE_SIZE));
  if (config.serverPagination.searchParam) {
    const value = search.trim();
    if (value) params.set(config.serverPagination.searchParam, value);
    else params.delete(config.serverPagination.searchParam);
  }
  for (const [field, parameter] of Object.entries(
    config.serverPagination.filterParams ?? {},
  )) {
    params.delete(parameter);
    for (const value of filters[field] ?? []) params.append(parameter, value);
  }
  if (config.key === "events" && !params.has("period")) params.set("period", "upcoming");
  if (sort) {
    params.set("sort_by", sort.key);
    params.set("sort_dir", sort.direction);
  }
  return `${path}?${params}`;
}

function pageResponse(data: unknown): PageResponse | null {
  if (
    !data ||
    typeof data !== "object" ||
    !("items" in data) ||
    !Array.isArray((data as { items: unknown }).items)
  ) {
    return null;
  }
  const result = data as Partial<PageResponse>;
  if (
    typeof result.page !== "number" ||
    typeof result.total !== "number" ||
    typeof result.pages !== "number"
  ) {
    return null;
  }
  return result as PageResponse;
}

export function rowsFrom(data: unknown): WorkspaceRow[] {
  if (Array.isArray(data)) return data as WorkspaceRow[];
  if (
    data &&
    typeof data === "object" &&
    "items" in data &&
    Array.isArray((data as { items: unknown }).items)
  ) {
    return (data as { items: WorkspaceRow[] }).items;
  }
  if (data && typeof data === "object") {
    return Object.entries(data).flatMap(([group, value]) =>
      value && typeof value === "object"
        ? Object.entries(value as Record<string, unknown>).map(
            ([key, item]) => ({
              group,
              key,
              value: item,
            }),
          )
        : [{ key: group, value }],
    );
  }
  return [];
}

export function WorkspaceSelect({
  id,
  labelledBy,
  describedBy,
  field,
  value,
  autoFocus,
  onChange,
  fallbackOption,
  formValues,
  record,
}: {
  id: string;
  labelledBy: string;
  describedBy?: string;
  field: WorkspaceField;
  value: FormValue;
  autoFocus: boolean;
  onChange: (value: string) => void;
  fallbackOption?: { value: string; label: string };
  formValues?: WorkspaceRow;
  record?: WorkspaceRow;
}) {
  const source = field.optionSource;
  const [menuHost, setMenuHost] = useState<HTMLElement | null>(null);
  const open = menuHost !== null;
  const [search, setSearch] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const [menuPosition, setMenuPosition] = useState<SelectMenuPosition | null>(
    null,
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const remoteSearch = useDebouncedValue(source?.searchParam ? search : "");
  const optionsQuery = useQuery({
    queryKey: [
      "workspace-options",
      source?.queryKey ?? field.key,
      remoteSearch,
    ],
    queryFn: () => api<unknown>(optionEndpoint(source!, remoteSearch)),
    enabled: Boolean(source),
    staleTime: 30_000,
  });
  const dynamicOptions = source
    ? rowsFrom(optionsQuery.data)
        .filter(
          (row) =>
            (source.filter?.(row) ?? true) &&
            (source.filterForValues?.(row, formValues ?? {}, record) ?? true),
        )
        .map((row) => ({ value: source.value(row), label: source.label(row) }))
    : [];
  const loadedOptions = source
    ? dynamicOptions
    : (field.options ?? []).map((option) => ({
        value: option,
        label: humanize(option),
      }));
  const options =
    fallbackOption &&
    String(value) === fallbackOption.value &&
    !source?.filterForValues &&
    !loadedOptions.some((option) => option.value === fallbackOption.value)
      ? [fallbackOption, ...loadedOptions]
      : loadedOptions;
  const optionState = workspaceOptionQueryState(Boolean(source), optionsQuery);
  const dependentDisabled =
    source?.disabledForValues?.(formValues ?? {}, record) ?? false;
  const contextualEmptyLabel = source?.emptyLabelForValues?.(
    formValues ?? {},
    record,
  );
  const emptyLabel = optionState.isLoading
    ? "Loading available options…"
    : optionState.isError
      ? "Options unavailable — refresh and try again"
      : source && options.length === 0
        ? (contextualEmptyLabel ?? source.emptyLabel ?? "No options available")
        : "Select";

  const searchable = Boolean(source) || options.length > 10;
  const selectedOption = options.find(
    (option) => option.value === String(value),
  );
  const searchTerm = search.trim().toLowerCase();
  const remoteSearchSettled =
    Boolean(source?.searchParam) && remoteSearch.trim() === search.trim();
  const filteredOptions = options.filter((option) => {
    if (!searchTerm) return true;
    if (remoteSearchSettled && option.value !== fallbackOption?.value) {
      return true;
    }
    return option.label.toLowerCase().includes(searchTerm);
  });
  const selectedFilteredIndex = filteredOptions.findIndex(
    (option) => option.value === String(value),
  );

  const closeMenu = useCallback((restoreFocus = false) => {
    setMenuHost(null);
    setSearch("");
    setActiveIndex(-1);
    setMenuPosition(null);
    if (restoreFocus) {
      window.requestAnimationFrame(() => triggerRef.current?.focus());
    }
  }, []);

  const updateMenuPosition = useCallback(
    (menuHeight = 320) => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const viewport = selectViewportBounds();
      if (rect.bottom < viewport.top || rect.top > viewport.bottom) {
        closeMenu();
        return;
      }
      const next = selectMenuPositionFor(trigger, menuHeight);
      setMenuPosition((current) =>
        sameSelectMenuPosition(current, next) ? current : next,
      );
    },
    [closeMenu],
  );

  useLayoutEffect(() => {
    if (!open) return;
    updateMenuPosition();
  }, [open, updateMenuPosition]);

  useLayoutEffect(() => {
    if (!open || !menuPosition || !menuRef.current) return;
    updateMenuPosition(menuRef.current.offsetHeight);
  }, [filteredOptions.length, menuPosition, open, updateMenuPosition]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    menuRef.current
      ?.querySelector<HTMLElement>(`[data-option-index="${activeIndex}"]`)
      ?.scrollIntoView?.({ block: "nearest" });
  }, [activeIndex, open]);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        containerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      closeMenu();
    };
    const closeOnFocusLeave = (event: FocusEvent) => {
      if (!menuRef.current) return;
      const target = event.target as Node;
      if (
        containerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      closeMenu();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      closeMenu(true);
    };
    const reposition = (event: Event) => {
      if (
        event.target instanceof Node &&
        menuRef.current?.contains(event.target)
      ) {
        return;
      }
      updateMenuPosition(menuRef.current?.offsetHeight ?? 320);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("focusin", closeOnFocusLeave);
    document.addEventListener("keydown", closeOnEscape);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    window.visualViewport?.addEventListener("resize", reposition);
    window.visualViewport?.addEventListener("scroll", reposition);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("focusin", closeOnFocusLeave);
      document.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
      window.visualViewport?.removeEventListener("resize", reposition);
      window.visualViewport?.removeEventListener("scroll", reposition);
    };
  }, [closeMenu, open, updateMenuPosition]);

  if (searchable) {
    const disabled =
      dependentDisabled || (Boolean(source) && optionState.isLoading);
    const chooseOption = (nextValue: string) => {
      onChange(nextValue);
      closeMenu(true);
    };
    const menu =
      menuHost && menuPosition
        ? createPortal(
            <div
              ref={menuRef}
              className="fixed z-[100] flex flex-col overflow-hidden rounded-xl border border-line bg-paper shadow-[0_18px_55px_rgba(12,25,48,.18)]"
              data-placement={menuPosition.placement}
              style={{
                top: menuPosition.top,
                left: menuPosition.left,
                width: menuPosition.width,
                maxHeight: menuPosition.maxHeight,
              }}
              onPointerDown={(event) => event.stopPropagation()}
            >
              <label className="dashboard-search-field flex min-h-11 shrink-0 items-center gap-2 border-b border-line px-3">
                <Search className="size-4 shrink-0 text-muted" />
                <span className="sr-only">Search {field.label}</span>
                <input
                  autoFocus
                  value={search}
                  aria-controls={`${id}-options`}
                  aria-activedescendant={
                    activeIndex >= 0 ? `${id}-option-${activeIndex}` : undefined
                  }
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setActiveIndex(0);
                  }}
                  onKeyDown={(event) => {
                    if (!filteredOptions.length) return;
                    if (event.key === "ArrowDown") {
                      event.preventDefault();
                      setActiveIndex((current) =>
                        current < filteredOptions.length - 1 ? current + 1 : 0,
                      );
                    } else if (event.key === "ArrowUp") {
                      event.preventDefault();
                      setActiveIndex((current) =>
                        current > 0 && current < filteredOptions.length
                          ? current - 1
                          : filteredOptions.length - 1,
                      );
                    } else if (event.key === "Home") {
                      event.preventDefault();
                      setActiveIndex(0);
                    } else if (event.key === "End") {
                      event.preventDefault();
                      setActiveIndex(filteredOptions.length - 1);
                    } else if (
                      event.key === "Enter" &&
                      activeIndex >= 0 &&
                      activeIndex < filteredOptions.length
                    ) {
                      event.preventDefault();
                      chooseOption(filteredOptions[activeIndex]!.value);
                    }
                  }}
                  placeholder={`Search ${field.label.toLowerCase()}`}
                  className="w-full bg-transparent text-sm font-normal outline-none"
                />
              </label>
              {!field.required && value && !optionState.isLoading ? (
                <button
                  type="button"
                  onClick={() => chooseOption("")}
                  className="flex min-h-10 shrink-0 items-center border-b border-line px-4 text-left text-xs text-muted transition hover:bg-ink/[.04] focus-visible:bg-ink/[.04] focus-visible:outline-none"
                >
                  Clear selection
                </button>
              ) : null}
              <div
                id={`${id}-options`}
                role="listbox"
                aria-labelledby={labelledBy}
                className="scrollbar-subtle min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain p-1.5"
              >
                {optionState.isLoading ? (
                  <p
                    className="px-3 py-4 text-center text-xs font-normal text-muted"
                    role="status"
                  >
                    Searching available options…
                  </p>
                ) : optionState.isError ? (
                  <div className="grid justify-items-center gap-2 px-3 py-4 text-center">
                    <p
                      className="text-xs font-normal text-red-700 dark:text-red-300"
                      role="alert"
                    >
                      Options could not be loaded.
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => optionsQuery.refetch()}
                    >
                      <RefreshCw className="size-3.5" /> Try again
                    </Button>
                  </div>
                ) : null}
                {!optionState.isLoading && !optionState.isError
                  ? filteredOptions.map((option, index) => {
                      const isSelected = option.value === String(value);
                      const isActive = index === activeIndex;
                      return (
                        <button
                          id={`${id}-option-${index}`}
                          key={option.value}
                          type="button"
                          role="option"
                          tabIndex={-1}
                          data-option-index={index}
                          aria-selected={isSelected}
                          onPointerMove={() => setActiveIndex(index)}
                          onClick={() => chooseOption(option.value)}
                          className={cn(
                            "flex min-h-10 w-full items-center justify-between gap-3 rounded-lg px-3 text-left text-xs outline-none transition",
                            isActive ? "bg-ink/[.06]" : "hover:bg-ink/[.04]",
                          )}
                        >
                          <span className="min-w-0 break-words">
                            {option.label}
                          </span>
                          {isSelected ? (
                            <Check className="size-4 shrink-0 text-sky" />
                          ) : null}
                        </button>
                      );
                    })
                  : null}
                {!optionState.isLoading &&
                !optionState.isError &&
                filteredOptions.length === 0 ? (
                  <p
                    className="px-3 py-4 text-center text-xs font-normal text-muted"
                    role="status"
                  >
                    {options.length
                      ? "No matching options"
                      : (contextualEmptyLabel ??
                        source?.emptyLabel ??
                        "No options available")}
                  </p>
                ) : null}
              </div>
            </div>,
            menuHost,
          )
        : null;

    return (
      <div ref={containerRef} className="relative min-w-0">
        <button
          ref={triggerRef}
          id={id}
          type="button"
          role="combobox"
          aria-labelledby={labelledBy}
          aria-describedby={describedBy}
          aria-required={field.required}
          aria-expanded={open}
          aria-controls={`${id}-options`}
          aria-haspopup="listbox"
          autoFocus={autoFocus}
          disabled={disabled}
          onClick={(event) => {
            if (open) closeMenu();
            else {
              setActiveIndex(
                selectedFilteredIndex >= 0
                  ? selectedFilteredIndex
                  : filteredOptions.length
                    ? 0
                    : -1,
              );
              setMenuHost(event.currentTarget.closest<HTMLElement>("dialog[open], .dashboard-canvas") ?? document.body);
            }
          }}
          onKeyDown={(event) => {
            if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
            event.preventDefault();
            setActiveIndex(
              selectedFilteredIndex >= 0
                ? selectedFilteredIndex
                : filteredOptions.length
                  ? 0
                  : -1,
            );
            setMenuHost(event.currentTarget.closest<HTMLElement>("dialog[open], .dashboard-canvas") ?? document.body);
          }}
          className="workspace-control flex min-h-11 w-full min-w-0 items-center justify-between gap-3 rounded-xl px-4 text-left text-base font-normal disabled:cursor-not-allowed disabled:opacity-70 sm:text-sm"
        >
          <span
            className={cn(
              "min-w-0 truncate",
              selectedOption ? "text-ink" : "text-muted",
            )}
          >
            {selectedOption?.label ?? emptyLabel}
          </span>
          {optionState.isLoading ? (
            <LoaderCircle className="size-4 shrink-0 animate-spin text-muted" />
          ) : (
            <ChevronDown
              className={`size-4 shrink-0 text-muted transition ${open ? "rotate-180" : ""}`}
            />
          )}
        </button>
        {menu}
      </div>
    );
  }

  return (
    <div className="relative min-w-0">
      <select
        id={id}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        autoFocus={autoFocus}
        required={field.required}
        value={String(value)}
        disabled={
          dependentDisabled ||
          (Boolean(source) &&
            (optionState.isLoading || optionState.isError || options.length === 0))
        }
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          "workspace-control min-h-11 w-full appearance-none rounded-xl pr-10 pl-4 text-base font-normal disabled:cursor-not-allowed disabled:opacity-70 sm:text-sm",
          !value && "text-muted",
        )}
      >
        <option value="">{emptyLabel}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted" />
    </div>
  );
}

function WorkspaceMultiSelect({
  id,
  labelledBy,
  describedBy,
  field,
  value,
  onChange,
}: {
  id: string;
  labelledBy: string;
  describedBy?: string;
  field: WorkspaceField;
  value: FormValue;
  onChange: (value: string[]) => void;
}) {
  const source = field.optionSource;
  const [search, setSearch] = useState("");
  const remoteSearch = useDebouncedValue(source?.searchParam ? search : "");
  const optionsQuery = useQuery({
    queryKey: [
      "workspace-options",
      source?.queryKey ?? field.key,
      remoteSearch,
    ],
    queryFn: () => api<unknown>(optionEndpoint(source!, remoteSearch)),
    enabled: Boolean(source),
    staleTime: 30_000,
  });
  const options = source
    ? rowsFrom(optionsQuery.data)
        .filter((row) => source.filter?.(row) ?? true)
        .map((row) => ({ value: source.value(row), label: source.label(row) }))
    : (field.options ?? []).map((option) => ({
        value: option,
        label: humanize(option),
      }));
  const selected = Array.isArray(value) ? value : value ? [String(value)] : [];
  const optionState = workspaceOptionQueryState(Boolean(source), optionsQuery);
  const searchable = Boolean(source) || options.length > 10;
  const filteredOptions =
    source?.searchParam && remoteSearch.trim() === search.trim()
      ? options
      : options.filter((option) =>
          option.label.toLowerCase().includes(search.trim().toLowerCase()),
        );

  return (
    <fieldset
      id={id}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      className="workspace-control max-h-64 overflow-y-auto rounded-xl p-2"
    >
      <legend className="sr-only">{field.label}</legend>
      {searchable ? (
        <label className="dashboard-search-field sticky top-0 z-10 mb-1 flex min-h-10 items-center gap-2 rounded-lg bg-panel px-2">
          <Search className="size-4 shrink-0 text-muted" />
          <span className="sr-only">Search {field.label}</span>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={`Search ${field.label.toLowerCase()}`}
            className="w-full bg-transparent text-xs font-normal outline-none"
          />
        </label>
      ) : null}
      {optionState.isLoading ? (
        <p className="px-2 py-3 text-xs font-normal text-muted">
          Loading available options…
        </p>
      ) : optionState.isError ? (
        <div className="grid justify-items-start gap-2 px-2 py-3">
          <p className="text-xs font-normal text-red-700 dark:text-red-300">
            Options could not be loaded.
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => optionsQuery.refetch()}
          >
            <RefreshCw className="size-3.5" /> Try again
          </Button>
        </div>
      ) : filteredOptions.length === 0 ? (
        <p className="px-2 py-3 text-xs font-normal text-muted">
          {options.length
            ? "No matching options"
            : (source?.emptyLabel ?? "No options available")}
        </p>
      ) : (
        filteredOptions.map((option) => (
          <label
            key={option.value}
            className="flex min-h-10 items-center gap-3 rounded-lg px-2 text-xs font-normal hover:bg-ink/[.035]"
          >
            <input
              type="checkbox"
              checked={selected.includes(option.value)}
              onChange={(event) =>
                onChange(
                  nextMultiSelectValue(
                    selected,
                    option.value,
                    event.target.checked,
                  ),
                )
              }
              className="size-4 accent-sky"
            />
            {option.label}
          </label>
        ))
      )}
    </fieldset>
  );
}

function isEmptyValue(value: unknown) {
  return (
    value == null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0) ||
    (typeof value === "object" &&
      !Array.isArray(value) &&
      Object.keys(value).length === 0)
  );
}

const OBJECT_ITEM_LABEL_KEYS = [
  "media_name",
  "filename",
  "original_filename",
  "source_name",
  "title",
  "name",
  "label",
  "full_name",
];

function objectItemLabel(item: WorkspaceRow, index: number) {
  for (const key of OBJECT_ITEM_LABEL_KEYS) {
    const value = item[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return `Item ${index + 1}`;
}

function objectItemMeta(item: WorkspaceRow) {
  return Object.entries(item)
    .filter(([key, value]) => {
      return (
        key !== "position" &&
        !OBJECT_ITEM_LABEL_KEYS.includes(key) &&
        !isTechnicalField(key) &&
        !isEmptyValue(value)
      );
    })
    .map(([key, value]) => {
      if (
        typeof value === "string" &&
        (key.endsWith("_url") || (key === "url" && /^https?:\/\//i.test(value)))
      ) {
        return { key, label: humanize(key), href: value, text: "Open" };
      }
      return {
        key,
        label: humanize(key),
        text: display(value, key),
      };
    });
}

function audienceLabel(item: unknown, index: number) {
  if (!item || typeof item !== "object") {
    return displayChoice(item, "audiences");
  }
  const audience = item as WorkspaceRow;
  const type = String(audience.type ?? "");
  const value = String(audience.value ?? "");
  if (type === "general_public") return "General public";
  if (type === "everyone" || type === "all_members") return "All members";
  if (type === "role" && value) {
    const roleLabels: Record<string, string> = {
      member: "Members",
      executive: "Executives",
      editor: "Editors",
      publisher: "Publishers",
      secretary: "Secretaries",
      administrator: "Administrators",
    };
    return roleLabels[value] ?? `${displayChoice(value, "role")} role`;
  }
  if (type === "user") {
    return String(
      audience.full_name ?? audience.email ?? `Selected member ${index + 1}`,
    );
  }
  return objectItemLabel(audience, index);
}

function displayWithPersonCase(
  value: unknown,
  fieldKey: string,
  row?: WorkspaceRow,
) {
  if (fieldKey === "title" && typeof value === "string") {
    const name =
      typeof row?.full_name === "string"
        ? row.full_name
        : [row?.other_name, row?.surname].filter(Boolean).join(" ");
    return name
      ? matchCaseStyle(String(name), value)
      : display(value, fieldKey);
  }
  return display(value, fieldKey);
}

export function ValueDisplay({
  value,
  fieldKey,
  compact = false,
  row,
  dateStyle,
}: {
  value: unknown;
  fieldKey: string;
  compact?: boolean;
  row?: WorkspaceRow;
  dateStyle?: WorkspaceColumn["dateStyle"];
}) {
  if (isEmptyValue(value)) {
    return <span className="text-muted">Not provided</span>;
  }
  if (
    fieldKey === "academic_rank" ||
    fieldKey === "full_name" ||
    fieldKey === "title"
  ) {
    return <>{displayWithPersonCase(value, fieldKey, row)}</>;
  }
  if (fieldKey === "key" && typeof value === "string") {
    return (
      <>{SITE_SETTING_LABELS[value] ?? displayChoice(value, fieldKey)}</>
    );
  }
  if (fieldKey === "audiences" && Array.isArray(value)) {
    return (
      <span className="flex flex-wrap gap-1">
        {value.map((item, index) => (
          <span
            key={`${audienceLabel(item, index)}-${index}`}
            className={
              compact
                ? "workspace-table-chip w-fit max-w-full bg-ink/5 text-muted"
                : "rounded bg-ink/5 px-2.5 py-1 text-[.68rem] font-semibold"
            }
          >
            {audienceLabel(item, index)}
          </span>
        ))}
      </span>
    );
  }
  if (Array.isArray(value)) {
    if (compact && value.some((item) => typeof item === "object")) {
      return <>{display(value, fieldKey)}</>;
    }
    if (value.every((item) => typeof item !== "object")) {
      return (
        <span className={cn("flex flex-wrap", compact ? "gap-1" : "gap-1.5")}>
          {value.map((item, index) => (
            <span
              key={`${String(item)}-${index}`}
              className={
                compact
                  ? "workspace-table-chip w-fit max-w-full bg-ink/5 text-muted"
                  : "rounded bg-ink/5 px-2.5 py-1 text-[.68rem]"
              }
            >
              {displayChoice(item, fieldKey)}
            </span>
          ))}
        </span>
      );
    }
    return (
      <span className="grid min-w-0 grid-cols-1 gap-1.5">
        {value.map((item, index) => {
          if (!item || typeof item !== "object") {
            return (
              <span
                key={index}
                className="min-w-0 rounded-lg border border-line bg-panel px-3 py-2 text-[.7rem] wrap-anywhere"
              >
                {display(item, fieldKey)}
              </span>
            );
          }
          const row = item as WorkspaceRow;
          const label = objectItemLabel(row, index);
          const meta = objectItemMeta(row);
          return (
            <span
              key={index}
              className="grid min-w-0 grid-cols-1 gap-1 rounded-lg border border-line bg-panel px-3 py-2 text-[.7rem] leading-5"
            >
              <b className="min-w-0 font-bold text-ink wrap-anywhere">{label}</b>
              {meta.length > 0 && (
                <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
                  {meta.map((entry) =>
                    "href" in entry && entry.href ? (
                      <a
                        key={entry.key}
                        href={entry.href}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`${entry.text} ${label}`}
                        className="shrink-0 font-bold text-coral underline-offset-2 hover:underline"
                      >
                        {entry.text}
                      </a>
                    ) : (
                      <span key={entry.key} className="min-w-0 max-w-full text-muted wrap-anywhere">
                        <span className="font-semibold text-ink/55">
                          {entry.label}
                        </span>
                        {": "}
                        {entry.text}
                      </span>
                    ),
                  )}
                </span>
              )}
            </span>
          );
        })}
      </span>
    );
  }
  if (compact) {
    const compactDate = compactDateLabel(value, dateStyle ?? "datetime");
    if (compactDate) {
      return <span className="whitespace-nowrap">{compactDate}</span>;
    }
  }
  if (typeof value === "object") {
    return (
      <span className="grid gap-1.5">
        {Object.entries(value as WorkspaceRow)
          .filter(([key]) => !isTechnicalField(key))
          .map(([key, itemValue]) => (
            <span
              key={key}
              className="flex flex-wrap gap-x-2 gap-y-0.5 text-[.7rem] leading-5"
            >
              <span className="font-bold text-muted">{humanize(key)}</span>
              <span>
                {key.endsWith("_url") &&
                typeof itemValue === "string" &&
                itemValue ? (
                  <a
                    href={itemValue}
                    target="_blank"
                    rel="noreferrer"
                    className="font-bold text-coral underline-offset-4 hover:underline"
                  >
                    Open
                  </a>
                ) : (
                  display(itemValue, key)
                )}
              </span>
            </span>
          ))}
      </span>
    );
  }
  return <>{display(value, fieldKey)}</>;
}

const TECHNICAL_FIELDS = new Set([
  "content_json",
  "description_json",
  "id",
  "legacy_id",
  "profile_media_id",
  "request_id",
  "sha256",
  "storage_key",
  "slug",
  "version",
  "metadata",
  "input_json",
  "result_json",
  "payload",
]);

function isTechnicalField(key: string) {
  return (
    TECHNICAL_FIELDS.has(key) || key.endsWith("_id") || key.endsWith("_ids")
  );
}

type RecordImage = {
  id: string;
  name: string;
  alt: string;
};

export function recordImages(row: WorkspaceRow): RecordImage[] {
  const images: RecordImage[] = [];
  const add = (id: unknown, name: unknown, alt: unknown = name) => {
    if (!id) return;
    images.push({
      id: String(id),
      name: name ? String(name) : "Image",
      alt: alt ? String(alt) : "Image preview",
    });
  };

  add(
    row.profile_media_id,
    row.full_name,
    `Profile photo for ${String(row.full_name ?? "member")}`,
  );
  add(row.featured_media_id, row.featured_media_name ?? row.title, row.title);
  if (
    row.media_asset_id &&
    (!row.content_type || String(row.content_type).startsWith("image/"))
  ) {
    add(row.media_asset_id, row.media_name ?? row.title, row.title);
  }
  if (
    row.id &&
    typeof row.content_type === "string" &&
    row.content_type.startsWith("image/") &&
    (!row.status || row.status === "ready")
  ) {
    add(row.id, row.original_filename, row.alt_text ?? row.original_filename);
  }
  if (Array.isArray(row.items)) {
    for (const item of row.items as WorkspaceRow[]) {
      if (
        !item.content_type ||
        String(item.content_type).startsWith("image/")
      ) {
        add(
          item.media_asset_id,
          item.filename ?? item.media_name ?? "Gallery image",
          item.alt_text ?? item.filename,
        );
      }
    }
  }

  return images.filter(
    (image, index) =>
      images.findIndex((candidate) => candidate.id === image.id) === index,
  );
}

function RecordThumbnail({ row }: { row: WorkspaceRow }) {
  const image = recordImages(row)[0];
  if (!image) return null;
  return (
    <span className="relative size-7 shrink-0 overflow-hidden rounded-md bg-ink/5">
      <Image
        fill
        unoptimized
        alt=""
        className="object-cover"
        sizes="28px"
        src={`/api/v1/media/${image.id}/content`}
      />
    </span>
  );
}

function isDateField(key: string) {
  return /(_at|_on|_date)$/.test(key) || key === "date";
}

const columnWidths: Record<string, number> = {
  staff_id: 6.5,
  email: 16,
  status: 9,
  roles: 10,
  email_verified: 8,
  academic_rank: 10,
  college_name: 13,
  school_name: 14,
  department_name: 15,
  parent_name: 13,
  position: 12,
  portfolio: 13,
  placement_name: 12,
  reason: 14,
};

function workspaceColumnWidth(column: WorkspaceColumn) {
  return columnWidths[column.key] ??
    (isDateField(column.key) || column.dateStyle ? 12 : 9);
}

function DirectoryAvatar({
  row,
  name,
  compact = false,
}: {
  row: WorkspaceRow;
  name: string;
  compact?: boolean;
}) {
  const image = recordImages(row)[0];
  const [broken, setBroken] = useState(false);
  const shell = cn(
    "relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-coral/15 text-coral",
    compact ? "size-7" : "size-11",
  );
  if (image && !broken) {
    return (
      <span className={shell}>
        <Image
          fill
          unoptimized
          alt=""
          className="object-cover"
          sizes={compact ? "28px" : "44px"}
          src={`/api/v1/media/${image.id}/content`}
          onError={() => setBroken(true)}
        />
      </span>
    );
  }
  return (
    <span className={shell}>
      <span
        className={
          compact
            ? "text-[.58rem] font-semibold tracking-wide"
            : "text-xs font-semibold tracking-wide"
        }
      >
        {initials(name) || "—"}
      </span>
    </span>
  );
}

function ListEmptyGlyph({ variant }: { variant?: string }) {
  if (variant === "directory") return <Users className="size-5" />;
  if (variant === "media" || variant === "cards") {
    return <ImageIcon className="size-5" />;
  }
  return <Inbox className="size-5" />;
}

function RecordCardMedia({
  row,
  aspect = "landscape",
  galleryCover,
}: {
  row: WorkspaceRow;
  aspect?: "square" | "landscape";
  galleryCover?: boolean;
}) {
  const image = recordImages(row)[0];
  const aspectClass = aspect === "square" ? "aspect-square" : "aspect-[16/10]";
  if (!image) {
    const Icon = typeof row.content_type === "string" && !row.content_type.startsWith("image/")
      ? FileText
      : ImageIcon;
    return (
      <div aria-hidden="true" className={`grid ${aspectClass} place-items-center bg-panel text-muted`}>
        <Icon className="size-8" />
      </div>
    );
  }
  if (galleryCover) {
    const url = `/api/v1/media/${encodeURIComponent(image.id)}/content`;
    return (
      <GalleryPhoto
        key={url}
        alt=""
        className={cn(aspectClass, "w-full")}
        sizes="(min-width: 1280px) 30vw, (min-width: 640px) 48vw, 100vw"
        src={`${url}?v=w480`}
        srcSet={`${url}?v=w480 480w, ${url}?v=w960 960w`}
      />
    );
  }
  return (
    <div
      className={`relative ${aspectClass} overflow-hidden bg-ink/5`}
    >
      <Image
        fill
        unoptimized
        alt={image.alt}
        className="object-cover transition duration-300 group-hover:scale-[1.03]"
        sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 33vw"
        src={`/api/v1/media/${image.id}/content`}
      />
    </div>
  );
}

function statusField(key: string) {
  return [
    "status",
    "priority",
    "outcome",
    "payment_status",
    "is_active",
    "is_public",
    "is_published",
    "is_private",
    "enabled",
  ].includes(key);
}

function statusClass(value: unknown) {
  const status = String(value).toLowerCase();
  if (
    [
      "active",
      "published",
      "ready",
      "success",
      "completed",
      "paid",
      "true",
    ].includes(status)
  ) {
    return "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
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
    return "bg-red-500/10 text-red-700 dark:text-red-300";
  }
  if (
    ["draft", "queued", "scanning", "pending", "invited", "review"].includes(
      status,
    )
  ) {
    return "bg-gold/15 text-ink";
  }
  return "bg-ink/5 text-muted";
}

function columnSubtitle(column: WorkspaceColumn, row: WorkspaceRow) {
  if (!column.subtitleKey) return null;
  const value = row[column.subtitleKey];
  return isEmptyValue(value) ? null : value;
}

function WorkspaceTableCell({
  column,
  row,
  isPrimary,
}: {
  column: WorkspaceColumn;
  row: WorkspaceRow;
  isPrimary: boolean;
}) {
  const value = row[column.key];
  const subtitle = columnSubtitle(column, row);
  const statusLike = statusField(column.key);
  const metricKeys = column.metricKeys ?? [];

  if (isPrimary) {
    const titleValue = displayTitleWithoutDuplicateSubtitle(value, subtitle);
    return (
      <span className="flex min-w-0 items-center gap-2.5">
        {column.key === "full_name" ? (
          <DirectoryAvatar
            compact
            row={row}
            name={displayWithPersonCase(titleValue, column.key, row)}
          />
        ) : (
          <RecordThumbnail row={row} />
        )}
        <span className="min-w-0">
          <span
            className="line-clamp-2 font-semibold text-ink [overflow-wrap:break-word]"
            title={displayWithPersonCase(titleValue, column.key, row)}
          >
            <ValueDisplay
              value={titleValue}
              fieldKey={column.key}
              row={row}
              compact
              dateStyle={column.dateStyle}
            />
          </span>
          {subtitle != null && column.subtitleKey ? (
            <span className="mt-0.5 block truncate text-[12px] font-normal text-muted"
              title={display(subtitle, column.subtitleKey)}>
              <ValueDisplay
                value={subtitle}
                fieldKey={column.subtitleKey}
                row={row}
                compact
              />
            </span>
          ) : null}
        </span>
      </span>
    );
  }

  if (metricKeys.length) {
    const parts = [column.key, ...metricKeys].map((key) => ({
      key,
      value: row[key],
    }));
    const label = parts
      .map(
        (part) =>
          `${display(part.value, part.key)} ${humanize(part.key).toLowerCase()}`,
      )
      .join(", ");
    return (
      <span
        className="inline-flex items-baseline justify-end gap-0 tabular-nums"
        aria-label={label}
        title={label}
      >
        {parts.map((part, index) => (
          <span key={part.key} className="inline-flex items-baseline">
            {index > 0 ? (
              <span className="px-1 font-normal text-muted/80">/</span>
            ) : null}
            <span
              className={
                index === 0 ? "font-medium text-ink" : "text-muted"
              }
            >
              {isEmptyValue(part.value) ? "—" : display(part.value, part.key)}
            </span>
          </span>
        ))}
      </span>
    );
  }

  return (
    <span
      className={cn(
        "flex min-w-0 flex-col items-start gap-0.5",
        column.align === "end" && "items-end text-right",
      )}
    >
      <span
        className={cn(
          "max-w-full",
          statusLike ? `workspace-table-chip w-fit ${statusClass(value)}` : "text-[13px] text-muted",
          column.key === "email" ? "truncate" :
            !statusLike && typeof value === "string" && "line-clamp-2 [overflow-wrap:break-word]",
        )}
        title={typeof value === "string" ? display(value, column.key) : undefined}
      >
        <ValueDisplay
          value={value}
          fieldKey={column.key}
          row={row}
          compact
          dateStyle={column.dateStyle}
        />
      </span>
      {subtitle != null && column.subtitleKey ? (
        <span className="max-w-full truncate text-[12px] font-normal text-muted"
          title={display(subtitle, column.subtitleKey)}>
          <ValueDisplay
            value={subtitle}
            fieldKey={column.subtitleKey}
            row={row}
            compact
          />
        </span>
      ) : null}
    </span>
  );
}

function formatSiteSettingBranding(row: WorkspaceRow): WorkspaceRow {
  const fields = typeof row.key === "string" ? SITE_SETTING_FIELDS[row.key] : undefined;
  const { value } = row;
  if (!fields || !value || typeof value !== "object" || Array.isArray(value)) return row;

  const settings: Record<string, unknown> = { ...value };
  for (const { key, type } of fields) {
    const text = settings[key];
    if ((!type || type === "textarea") && typeof text === "string") {
      settings[key] = formatUtagName(text);
    }
  }
  return { ...row, value: settings };
}

function settingHighlights(value: unknown) {
  let parsed = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value) as unknown;
    } catch {
      return value.trim() ? [{ key: "value", label: "Value", value }] : [];
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return isEmptyValue(parsed)
      ? []
      : [{ key: "value", label: "Value", value: parsed }];
  }
  return Object.entries(parsed)
    .filter(([, item]) => !isEmptyValue(item))
    .filter(([, item]) => {
      if (!item || typeof item !== "object") return true;
      return (
        Array.isArray(item) && item.every((entry) => typeof entry !== "object")
      );
    })
    .slice(0, 4)
    .map(([key, item]) => ({ key, label: humanize(key), value: item }));
}

export function endpointFor(mutation: WorkspaceMutation, row?: WorkspaceRow) {
  if (typeof mutation.endpoint === "string") return mutation.endpoint;
  if (!row) throw new Error("This action requires a selected record");
  return mutation.endpoint(row);
}

function fieldsFor(
  mutation: WorkspaceMutation,
  mode: "create" | "edit",
  permissions: string[],
  deliveryAvailable = true,
) {
  return (mutation.fields ?? [])
    .filter(
      (field) =>
        !(mode === "create" && field.editOnly) &&
        !(mode === "edit" && field.createOnly) &&
        (!field.permission || permissions.includes(field.permission)) &&
        (!field.requiresDelivery || deliveryAvailable),
    )
    .map((field) => {
      if (!deliveryAvailable && mode === "create" && field.key === "staff_id") {
        return {
          ...field,
          required: true,
          help:
            field.help ??
            "Required. The staff ID is the temporary first password until email delivery is configured.",
        };
      }
      return field;
    });
}

function parseStructured(value: FormValue, expectsArray: boolean): unknown {
  if (typeof value !== "string" || !value.trim()) {
    return expectsArray ? [] : {};
  }
  try {
    const parsed = JSON.parse(value) as unknown;
    if (expectsArray) return Array.isArray(parsed) ? parsed : [];
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return expectsArray ? [] : {};
  }
}

function structuredInputValue(value: unknown) {
  if (value == null) return "";
  return typeof value === "object" ? display(value) : String(value);
}

function WorkspaceStructuredEditor({
  id,
  labelledBy,
  field,
  value,
  onChange,
}: {
  id: string;
  labelledBy: string;
  field: WorkspaceField;
  value: FormValue;
  onChange: (value: string) => void;
}) {
  const expectsArray =
    Boolean(field.structuredItemFields) || field.defaultValue === "[]";
  const parsed = parseStructured(value, expectsArray);

  if (expectsArray) {
    const items = Array.isArray(parsed) ? parsed : [];
    const itemFields = field.structuredItemFields ?? [
      { key: "value", label: "Value" },
    ];
    const updateItems = (next: unknown[]) => onChange(JSON.stringify(next));
    return (
      <fieldset
        id={id}
        aria-labelledby={labelledBy}
        className="grid gap-3 rounded-xl border border-line bg-panel p-3"
      >
        <legend className="sr-only">{field.label}</legend>
        {items.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line px-4 py-5 text-center text-xs font-normal text-muted">
            No {field.label.toLowerCase()} added.
          </p>
        ) : null}
        {items.map((item, itemIndex) => {
          const itemRecord: WorkspaceRow =
            item && typeof item === "object" && !Array.isArray(item)
              ? (item as WorkspaceRow)
              : { value: item };
          return (
            <div
              key={itemIndex}
              className="grid gap-3 rounded-xl border border-line bg-paper p-3"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-[.65rem] font-black tracking-wide text-muted uppercase">
                  Item {itemIndex + 1}
                </span>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={`Remove ${field.label.toLowerCase()} item ${itemIndex + 1}`}
                  onClick={() =>
                    updateItems(
                      items.filter(
                        (_, currentIndex) => currentIndex !== itemIndex,
                      ),
                    )
                  }
                >
                  <Trash2 className="size-4 text-red-700 dark:text-red-300" />
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {itemFields.map((itemField) => {
                  const updateItem = (
                    event: React.ChangeEvent<
                      HTMLInputElement | HTMLTextAreaElement
                    >,
                  ) => {
                    const next = [...items];
                    next[itemIndex] = {
                      ...itemRecord,
                      [itemField.key]: event.target.value,
                    };
                    updateItems(next);
                  };
                  return (
                    <label
                      key={itemField.key}
                      className={`grid gap-1.5 text-[.68rem] font-bold ${
                        itemField.type === "textarea" ? "sm:col-span-2" : ""
                      }`}
                    >
                      {itemField.label}
                      {itemField.type === "textarea" ? (
                        <textarea
                          value={structuredInputValue(
                            itemRecord[itemField.key],
                          )}
                          placeholder={itemField.placeholder}
                          onChange={updateItem}
                          className="min-h-24 resize-y rounded-lg border border-line bg-panel p-3 text-xs leading-5 font-normal outline-none focus:border-ink/25"
                        />
                      ) : (
                        <input
                          type={itemField.type ?? "text"}
                          value={structuredInputValue(
                            itemRecord[itemField.key],
                          )}
                          placeholder={itemField.placeholder}
                          onChange={updateItem}
                          className="min-h-11 rounded-lg border border-line bg-panel px-3 text-xs font-normal outline-none focus:border-ink/25"
                        />
                      )}
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="justify-self-start"
          onClick={() =>
            updateItems([
              ...items,
              Object.fromEntries(
                itemFields.map((itemField) => [itemField.key, ""]),
              ),
            ])
          }
        >
          <CirclePlus className="size-4" />
          {field.addItemLabel ?? `Add ${field.label.toLowerCase()} item`}
        </Button>
      </fieldset>
    );
  }

  const record =
    parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as WorkspaceRow)
      : {};
  const configuredFields = field.structuredFields;
  const entries: {
    key: string;
    label: string;
    placeholder?: string;
    type?: "text" | "email" | "url" | "date" | "time" | "textarea";
    value: unknown;
  }[] = configuredFields
    ? configuredFields.map((item) => ({
        ...item,
        value: record[item.key],
      }))
    : Object.entries(record).map(([key, itemValue]) => ({
        key,
        label: humanize(key),
        value: itemValue,
      }));
  const updateRecord = (next: WorkspaceRow) => onChange(JSON.stringify(next));

  return (
    <fieldset
      id={id}
      aria-labelledby={labelledBy}
      className="grid gap-3 rounded-xl border border-line bg-panel p-3"
    >
      <legend className="sr-only">{field.label}</legend>
      {entries.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line px-4 py-5 text-center text-xs font-normal text-muted">
          No values configured.
        </p>
      ) : null}
      {entries.map((entry) => (
        <div
          key={entry.key}
          className="grid gap-2 sm:grid-cols-[9rem_1fr_auto] sm:items-end"
        >
          {configuredFields ? (
            <label className="grid gap-1.5 text-[.68rem] font-bold sm:col-span-2">
              {entry.label}
              {entry.type === "textarea" ? (
                <textarea
                  value={structuredInputValue(entry.value)}
                  placeholder={entry.placeholder}
                  onChange={(event) =>
                    updateRecord({ ...record, [entry.key]: event.target.value })
                  }
                  className="min-h-24 resize-y rounded-lg border border-line bg-paper p-3 text-xs leading-5 font-normal outline-none focus:border-ink/25"
                />
              ) : (
                <input
                  type={entry.type ?? "text"}
                  value={structuredInputValue(entry.value)}
                  placeholder={entry.placeholder}
                  onChange={(event) =>
                    updateRecord({ ...record, [entry.key]: event.target.value })
                  }
                  className="min-h-11 rounded-lg border border-line bg-paper px-3 text-xs font-normal outline-none focus:border-ink/25"
                />
              )}
            </label>
          ) : (
            <>
              <label className="grid gap-1.5 text-[.68rem] font-bold">
                Name
                <input
                  value={entry.key}
                  onChange={(event) => {
                    const next = { ...record };
                    delete next[entry.key];
                    if (event.target.value.trim()) {
                      next[event.target.value.trim()] = entry.value;
                    }
                    updateRecord(next);
                  }}
                  className="min-h-11 rounded-lg border border-line bg-paper px-3 text-xs font-normal outline-none focus:border-ink/25"
                />
              </label>
              <label className="grid gap-1.5 text-[.68rem] font-bold">
                Value
                <input
                  value={structuredInputValue(entry.value)}
                  onChange={(event) =>
                    updateRecord({
                      ...record,
                      [entry.key]: event.target.value,
                    })
                  }
                  className="min-h-11 rounded-lg border border-line bg-paper px-3 text-xs font-normal outline-none focus:border-ink/25"
                />
              </label>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label={`Remove ${entry.label}`}
                onClick={() => {
                  const next = { ...record };
                  delete next[entry.key];
                  updateRecord(next);
                }}
              >
                <Trash2 className="size-4 text-red-700 dark:text-red-300" />
              </Button>
            </>
          )}
        </div>
      ))}
      {!configuredFields ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="justify-self-start"
          onClick={() => {
            let index = entries.length + 1;
            let key = `field_${index}`;
            while (key in record) {
              index += 1;
              key = `field_${index}`;
            }
            updateRecord({ ...record, [key]: "" });
          }}
        >
          <CirclePlus className="size-4" /> Add field
        </Button>
      ) : null}
    </fieldset>
  );
}

function initialFieldValue(
  field: WorkspaceField,
  row?: WorkspaceRow,
): FormValue {
  let value =
    (row && field.valueFromRow ? field.valueFromRow(row) : row?.[field.key]) ??
    field.defaultValue ??
    "";
  if (field.key === "media_asset_ids" && row && Array.isArray(row.items)) {
    value = (row.items as WorkspaceRow[])
      .map((item) => item.media_asset_id)
      .join(", ");
  }
  if (field.type === "checkbox") return Boolean(value);
  if (field.type === "multiselect" || field.media?.multiple) {
    if (Array.isArray(value)) return value.map(String);
    if (typeof value === "string") {
      return value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
    }
    return [];
  }
  if (field.type === "json") {
    if (typeof value === "string") {
      try {
        return JSON.stringify(JSON.parse(value), null, 2);
      } catch {
        return value;
      }
    }
    return JSON.stringify(
      value || (field.defaultValue === "[]" ? [] : {}),
      null,
      2,
    );
  }
  if (field.type === "list" && Array.isArray(value)) return value.join(", ");
  if (field.type === "datetime-local" && typeof value === "string")
    return value.slice(0, 16);
  return value == null ? "" : String(value);
}

function parseFieldValue(field: WorkspaceField, value: FormValue): unknown {
  if (field.type === "checkbox") return Boolean(value);
  if (field.type === "multiselect" || field.media?.multiple) {
    return Array.isArray(value) ? value : [];
  }
  const text = String(value).trim();
  if (!text) return field.emptyValue !== undefined ? field.emptyValue : null;
  if (field.type === "number") {
    const parsed = Number(text);
    if (!Number.isFinite(parsed))
      throw new Error(`${field.label} must be a number`);
    return parsed;
  }
  if (field.type === "json") {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new Error(`${field.label} must contain valid JSON`);
    }
  }
  if (field.type === "list") {
    return text
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (field.type === "datetime-local") return new Date(text).toISOString();
  return text;
}

export function MutationForm({
  config,
  mutation,
  mode,
  row,
  permissions,
  deliveryAvailable = true,
  onSaved,
  close,
  cancelLabel = "Cancel",
  showCloseButton = true,
  steps,
  variant = "dialog",
  draftKey,
  recoverableFields = [],
}: {
  config: WorkspaceConfig;
  mutation: WorkspaceMutation;
  mode: "create" | "edit";
  row?: WorkspaceRow;
  permissions: string[];
  deliveryAvailable?: boolean;
  onSaved?: (row: WorkspaceRow) => void;
  close: () => void;
  cancelLabel?: string;
  showCloseButton?: boolean;
  steps?: WorkspaceWizardStep[];
  variant?: "dialog" | "page";
  draftKey?: string;
  recoverableFields?: string[];
}) {
  const queryClient = useQueryClient();
  const configuredFields = fieldsFor(
    mutation,
    mode,
    permissions,
    deliveryAvailable,
  ).map((field) => {
    const permissionField = field.optionsFor
      ? { ...field, options: field.optionsFor(permissions) }
      : field;
    if (
      config.key === "settings" &&
      field.key === "value" &&
      typeof row?.key === "string" &&
      SITE_SETTING_FIELDS[row.key]
    ) {
      return {
        ...permissionField,
        label: SITE_SETTING_LABELS[row.key] ?? "Setting values",
        structuredFields: SITE_SETTING_FIELDS[row.key],
      };
    }
    return permissionField;
  });
  const [initialValues] = useState<FormValues>(
    () =>
      Object.fromEntries(
        configuredFields.map((field) => [
          field.key,
          initialFieldValue(field, row),
        ]),
      ) as FormValues,
  );
  const [values, setValues] = useState<FormValues>(initialValues);
  const [stepIndex, setStepIndex] = useState(0);
  const [farthestStep, setFarthestStep] = useState(0);
  const [draftReady, setDraftReady] = useState(!draftKey);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [resourceVersion, setResourceVersion] = useState<unknown>(row?.version);
  const mutationRow = row
    ? {
        ...row,
        ...(resourceVersion === undefined ? {} : { version: resourceVersion }),
      }
    : undefined;
  const fields = configuredFields.map((field) =>
    field.optionsForValues
      ? { ...field, options: field.optionsForValues(values) }
      : field,
  );
  const [busyFields, setBusyFields] = useState<string[]>([]);
  const fieldByKey = useMemo(
    () => new Map(fields.map((field) => [field.key, field])),
    [fields],
  );
  const wizardSteps = useMemo(() => {
    if (!steps?.length) return [];
    const configuredKeys = new Set(fields.map((field) => field.key));
    return steps
      .map((step) => ({
        ...step,
        fieldKeys: step.fieldKeys.filter((key) => configuredKeys.has(key)),
      }))
      .filter((step) => step.id === "review" || step.fieldKeys.length > 0);
  }, [fields, steps]);
  const activeStep = wizardSteps[stepIndex];
  const reviewStepActive = activeStep?.id === "review";
  const formNoun = config.detail?.noun ?? config.title.replace(/^All\s+/i, "");
  const visibleFields = activeStep
    ? activeStep.fieldKeys.flatMap((key) => {
        const field = fieldByKey.get(key);
        return field ? [field] : [];
      })
    : fields;
  const dirty = JSON.stringify(values) !== JSON.stringify(initialValues);

  useEffect(() => {
    if (!draftKey) return;
    const recovered: FormValues = {};
    try {
      const stored = window.sessionStorage.getItem(draftKey);
      if (stored) {
        const parsed = JSON.parse(stored) as Record<string, unknown>;
        const allowed = new Set(recoverableFields);
        for (const [key, value] of Object.entries(parsed)) {
          if (!allowed.has(key)) continue;
          if (
            typeof value === "string" ||
            typeof value === "boolean" ||
            (Array.isArray(value) &&
              value.every((item) => typeof item === "string"))
          ) {
            recovered[key] = value;
          }
        }
      }
    } catch {
      window.sessionStorage.removeItem(draftKey);
    }
    const frame = window.requestAnimationFrame(() => {
      if (Object.keys(recovered).length) {
        setValues((current) => ({ ...current, ...recovered }));
      }
      setDraftReady(true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [draftKey, recoverableFields]);

  useEffect(() => {
    if (!draftKey || !draftReady) return;
    const allowed = new Set(recoverableFields);
    const safeDraft = Object.fromEntries(
      Object.entries(values).filter(([key]) => allowed.has(key)),
    );
    if (Object.keys(safeDraft).length) {
      window.sessionStorage.setItem(draftKey, JSON.stringify(safeDraft));
    }
  }, [draftKey, draftReady, recoverableFields, values]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const savedOptionFor = (field: WorkspaceField) => {
    if (!row || !field.selectedLabelFromRow) return undefined;
    const savedValue = row[field.key];
    if (savedValue == null || savedValue === "") return undefined;
    const label = field.selectedLabelFromRow(row);
    return label ? { value: String(savedValue), label } : undefined;
  };

  const updateFieldValue = (field: WorkspaceField, nextValue: FormValue) => {
    setValues((current) => {
      const next = {
        ...current,
        [field.key]: nextValue,
        ...Object.fromEntries(
          (field.clearOnChange ?? []).map((key) => [key, ""]),
        ),
      };
      if (
        config.queryKey !== "documents" ||
        field.key !== "category" ||
        typeof nextValue !== "string"
      ) {
        return next;
      }
      const selectedAudiences = Array.isArray(current.audiences)
        ? current.audiences.map(String)
        : [];
      return {
        ...next,
        audiences: documentAudiencesForCategory(nextValue, selectedAudiences),
      };
    });
  };

  const save = useMutation({
    mutationFn: async () => {
      if (busyFields.length) {
        throw new Error(
          "Wait for the file upload and security check to finish",
        );
      }
      const missingField = fields.find((field) => {
        if (!field.required) return false;
        const value = values[field.key];
        return Array.isArray(value)
          ? value.length === 0
          : value == null || String(value).trim() === "";
      });
      if (missingField) {
        throw new Error(`${missingField.label} is required`);
      }
      if (mutation.clientOnly) {
        return null;
      }
      let payload = Object.fromEntries(
        fields.map((field) => [
          field.key,
          parseFieldValue(field, values[field.key] ?? ""),
        ]),
      );
      if (mutation.prepare) payload = mutation.prepare(payload, mutationRow);
      return api<unknown>(endpointFor(mutation, mutationRow), {
        method: mutation.method ?? "POST",
        headers:
          mutationRow && mutation.headers
            ? mutation.headers(mutationRow)
            : undefined,
        body: payload,
      });
    },
    onSuccess: async (result) => {
      const savedRow = workspaceRowFromMutationResult(result);
      toast.success(mutation.successMessage);
      if (draftKey) window.sessionStorage.removeItem(draftKey);
      await queryClient.invalidateQueries({ queryKey: [config.queryKey] });
      if (onSaved && savedRow) {
        onSaved(savedRow);
        return;
      }
      close();
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Could not save"),
  });

  function missingRequiredField(checkFields: WorkspaceField[]) {
    return checkFields.find((field) => {
      if (!field.required) return false;
      const value = values[field.key];
      return Array.isArray(value)
        ? value.length === 0
        : value == null || String(value).trim() === "";
    });
  }

  function scrollFormTop() {
    const reduceMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (typeof window.scrollTo === "function") {
      window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    }
  }

  function goNext() {
    const missing = missingRequiredField(visibleFields);
    if (missing) {
      toast.error(`${missing.label} is required`);
      document.getElementById(`workspace-${mode}-${missing.key}`)?.focus();
      return;
    }
    const next = Math.min(wizardSteps.length - 1, stepIndex + 1);
    setStepIndex(next);
    setFarthestStep((current) => Math.max(current, next));
    scrollFormTop();
  }

  function goToStep(index: number) {
    if (index < 0 || index > farthestStep) return;
    setStepIndex(index);
    scrollFormTop();
  }

  function requestClose() {
    if (dirty) {
      setConfirmDiscard(true);
      return;
    }
    close();
  }

  function reviewValue(field: WorkspaceField, value: FormValue) {
    if (field.type === "checkbox") return value ? "Yes" : "No";
    if (field.type === "media" || field.type === "multiselect") {
      const count = Array.isArray(value) ? value.length : value ? 1 : 0;
      return `${count} selected`;
    }
    if (field.type === "richtext") {
      return String(value)
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    }
    if (field.type === "json") {
      try {
        const parsed = JSON.parse(String(value)) as unknown;
        if (Array.isArray(parsed))
          return `${parsed.length} item${parsed.length === 1 ? "" : "s"}`;
        if (parsed && typeof parsed === "object") {
          return `${Object.keys(parsed).length} detail${Object.keys(parsed).length === 1 ? "" : "s"}`;
        }
      } catch {
        return "Needs attention";
      }
    }
    return String(value || "Not provided");
  }

  const Heading = variant === "page" ? "h1" : "h2";
  const StepHeading = variant === "page" ? "h2" : "h3";
  return (
    <div className={cn("@container min-w-0", variant === "page" && "dashboard-form-page")}>
      {variant === "page" ? (
        <Button
          type="button"
          variant="ghost"
          className="w-fit max-w-full px-1 text-xs whitespace-normal text-muted hover:bg-transparent hover:text-ink"
          onClick={requestClose}
        >
          <ArrowLeft className="size-4" />
          {mode === "edit"
            ? `Back to ${formNoun.toLowerCase()}`
            : `Back to ${config.title}`}
        </Button>
      ) : null}
      <div className="flex min-w-0 items-start justify-between gap-4">
        <div className="min-w-0">
          <Heading className={variant === "page" ? "display-type text-xl sm:text-2xl" : "text-xl font-semibold tracking-tight"}>
            {mutation.label}
          </Heading>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted">
            {wizardSteps.length
              ? "Required fields are marked. Review your changes in the final step."
              : "Required fields are marked."}
          </p>
        </div>
        {showCloseButton ? (
          <Button
            size="icon"
            variant="ghost"
            onClick={requestClose}
            aria-label="Close form"
            data-workspace-form-close
          >
            <X className="size-5" />
          </Button>
        ) : null}
      </div>
      {wizardSteps.length ? (
        <nav aria-label="Form progress" className="workspace-stepper">
          {wizardSteps.map((step, index) => (
            <button
              key={step.id}
              type="button"
              disabled={index > farthestStep}
              aria-current={index === stepIndex ? "step" : undefined}
              data-complete={index <= farthestStep || undefined}
              onClick={() => goToStep(index)}
              className="workspace-step"
            >
              <span className="workspace-step-node" aria-hidden="true">
                {index !== stepIndex && index <= farthestStep ? (
                  <Check className="size-3" />
                ) : (
                  index + 1
                )}
              </span>
              <span className="workspace-step-label">{step.title}</span>
            </button>
          ))}
        </nav>
      ) : null}
      <form
        className={cn(
          "grid min-w-0 grid-cols-1 gap-5 @min-[40rem]:grid-cols-12",
          variant === "page"
            ? "dashboard-form-card dashboard-form-content workspace-folio rounded-2xl"
            : "mt-5",
        )}
        onSubmit={(event) => {
          event.preventDefault();
          if (wizardSteps.length && !reviewStepActive) {
            goNext();
            return;
          }
          save.mutate();
        }}
      >
        {activeStep ? (
          <div className="col-span-full border-b border-line pb-4">
            <p className="eyebrow text-coral">
              Step {stepIndex + 1} of {wizardSteps.length}
            </p>
            <StepHeading className="mt-1 text-lg font-semibold tracking-tight">
              {activeStep.title}
            </StepHeading>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">
              {activeStep.description}
            </p>
          </div>
        ) : null}
        {reviewStepActive ? (
          <div className="col-span-full grid gap-0">
            {fields
              .filter((field) => !field.hidden)
              .map((field) => {
                const incomplete = Boolean(missingRequiredField([field]));
                const ownerIndex = wizardStepIndexForField(
                  wizardSteps,
                  field.key,
                );
                return (
                  <button
                    key={field.key}
                    type="button"
                    aria-label={`Edit ${field.label}`}
                    onClick={() =>
                      ownerIndex >= 0 ? goToStep(ownerIndex) : undefined
                    }
                    className={cn(
                      "grid gap-1 border-t border-line/80 py-4 text-left transition first:border-t-0 hover:bg-ink/[.02] sm:grid-cols-[11rem_minmax(0,1fr)_auto] sm:items-start sm:gap-6",
                      incomplete && "bg-coral/[.04]",
                    )}
                  >
                    <p className="text-[.62rem] font-bold tracking-[.1em] text-muted uppercase">
                      {field.label}
                    </p>
                    <p className="line-clamp-4 min-w-0 text-sm leading-6 font-medium text-ink wrap-anywhere">
                      {reviewValue(field, values[field.key] ?? "") ||
                        "Not provided"}
                    </p>
                    {incomplete ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-coral">
                        <CircleAlert className="size-3.5" />
                        Required
                      </span>
                    ) : (
                      <span className="text-xs font-semibold text-coral">
                        Edit
                      </span>
                    )}
                  </button>
                );
              })}
          </div>
        ) : (
          visibleFields.map((field, index) => {
            if (field.hidden) return null;
            const value =
              values[field.key] ?? (field.type === "checkbox" ? false : "");
            const wide =
              ["textarea", "richtext", "json", "media", "multiselect"].includes(field.type ?? "") ||
              field.prominent;
            const fieldId = `workspace-${mode}-${field.key}`;
            const labelId = `${fieldId}-label`;
            const help = mode === "edit" ? (field.editHelp ?? field.help) : field.help;
            const helpId = help ? `${fieldId}-help` : undefined;
            return (
              <div
                key={field.key}
                className={cn(
                  "grid min-w-0 content-start gap-2",
                  wide ? "col-span-full" : {
                    2: "@min-[40rem]:col-span-2",
                    5: "@min-[40rem]:col-span-5",
                    6: "@min-[40rem]:col-span-6",
                  }[field.formSpan ?? 6],
                )}
              >
                <label
                  id={labelId}
                  htmlFor={fieldId}
                  className="text-sm font-semibold text-ink"
                >
                  {field.label}
                  {field.required ? (
                    <span className="ml-1 text-coral" aria-hidden="true">
                      *
                    </span>
                  ) : null}
                </label>
                {field.type === "checkbox" ? (
                  <label
                    htmlFor={fieldId}
                    className="workspace-control flex min-h-11 items-center gap-3 rounded-xl px-4 text-sm"
                  >
                    <input
                      id={fieldId}
                      type="checkbox"
                      aria-describedby={helpId}
                      checked={Boolean(value)}
                      onChange={(event) =>
                        setValues((current) => ({
                          ...current,
                          [field.key]: event.target.checked,
                        }))
                      }
                      className="size-4 accent-sky"
                    />
                    <span className="font-normal text-muted">
                      {field.checkboxLabel ?? "Enabled"}
                    </span>
                  </label>
                ) : field.type === "json" ? (
                  <WorkspaceStructuredEditor
                    id={fieldId}
                    labelledBy={labelId}
                    field={field}
                    value={value}
                    onChange={(nextValue) =>
                      setValues((current) => ({
                        ...current,
                        [field.key]: nextValue,
                      }))
                    }
                  />
                ) : field.type === "textarea" ? (
                  <textarea
                    id={fieldId}
                    autoFocus={variant !== "page" && index === 0}
                    aria-describedby={helpId}
                    required={field.required}
                    value={String(value)}
                    placeholder={field.placeholder}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        [field.key]: event.target.value,
                      }))
                    }
                    className="workspace-control min-h-32 rounded-xl p-4 text-base font-normal sm:text-sm"
                  />
                ) : field.type === "richtext" ? (
                  <RichTextEditor
                    id={fieldId}
                    labelledBy={labelId}
                    required={field.required}
                    value={String(value)}
                    placeholder={
                      field.placeholder ?? `Write ${field.label.toLowerCase()}…`
                    }
                    onChange={(nextValue) =>
                      setValues((current) => ({
                        ...current,
                        [field.key]: nextValue,
                      }))
                    }
                  />
                ) : field.type === "media" ? (
                  <>
                    <WorkspaceMediaField
                      id={fieldId}
                      describedBy={helpId}
                      canBrowseLibrary={permissions.includes("media.manage")}
                      field={field}
                      value={Array.isArray(value) ? value : String(value)}
                      downloadBlockedIds={
                        field.media?.downloadControl
                          ? Array.isArray(values.blocked_download_media_ids)
                            ? values.blocked_download_media_ids.map(String)
                            : []
                          : undefined
                      }
                      onBusyChange={(busy) =>
                        setBusyFields((current) =>
                          busy
                            ? [...new Set([...current, field.key])]
                            : current.filter((key) => key !== field.key),
                        )
                      }
                      onChange={(nextValue) =>
                        setValues((current) => {
                          const next = {
                            ...current,
                            [field.key]: nextValue,
                          };
                          if (field.media?.downloadControl) {
                            const selected = Array.isArray(nextValue)
                              ? nextValue.map(String)
                              : nextValue
                                ? [String(nextValue)]
                                : [];
                            const blocked = new Set(
                              (Array.isArray(current.blocked_download_media_ids)
                                ? current.blocked_download_media_ids
                                : []
                              ).map(String),
                            );
                            next.blocked_download_media_ids = selected.filter(
                              (id) => blocked.has(id),
                            );
                          }
                          return next;
                        })
                      }
                      onDownloadBlockedChange={
                        field.media?.downloadControl
                          ? (ids) =>
                              setValues((current) => ({
                                ...current,
                                blocked_download_media_ids: ids,
                              }))
                          : undefined
                      }
                    />
                    {config.queryKey === "galleries" &&
                    field.key === "media_asset_ids" ? (
                      <GoogleDriveGalleryImport
                        galleryId={
                          mode === "edit" && row?.id
                            ? String(row.id)
                            : undefined
                        }
                        folderUrlHint={
                          typeof values.external_album_url === "string"
                            ? values.external_album_url
                            : undefined
                        }
                        onImported={(
                          mediaIds,
                          importedFolderUrl,
                          galleryVersion,
                        ) => {
                          if (galleryVersion !== undefined) {
                            setResourceVersion(galleryVersion);
                          }
                          setValues((current) => {
                            const existing = Array.isArray(
                              current.media_asset_ids,
                            )
                              ? current.media_asset_ids.map(String)
                              : [];
                            const merged = [
                              ...existing,
                              ...mediaIds.filter(
                                (id) => !existing.includes(id),
                              ),
                            ];
                            return {
                              ...current,
                              media_asset_ids: merged,
                              external_album_url:
                                current.external_album_url || importedFolderUrl,
                            };
                          });
                        }}
                      />
                    ) : null}
                  </>
                ) : field.type === "select" ? (
                  <WorkspaceSelect
                    id={fieldId}
                    labelledBy={labelId}
                    describedBy={helpId}
                    field={field}
                    value={value}
                    autoFocus={variant !== "page" && index === 0}
                    fallbackOption={savedOptionFor(field)}
                    formValues={values}
                    record={mutationRow}
                    onChange={(nextValue) => updateFieldValue(field, nextValue)}
                  />
                ) : field.type === "multiselect" ? (
                  <WorkspaceMultiSelect
                    id={fieldId}
                    labelledBy={labelId}
                    describedBy={helpId}
                    field={field}
                    value={value}
                    onChange={(nextValue) =>
                      setValues((current) => ({
                        ...current,
                        [field.key]: nextValue,
                      }))
                    }
                  />
                ) : (
                  <input
                    id={fieldId}
                    aria-describedby={helpId}
                    autoFocus={variant !== "page" && index === 0}
                    required={field.required}
                    type={
                      field.type === "list" ? "text" : (field.type ?? "text")
                    }
                    step={field.type === "number" ? "any" : undefined}
                    value={String(value)}
                    placeholder={field.placeholder}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        [field.key]: event.target.value,
                      }))
                    }
                    className={cn("workspace-control min-h-11 rounded-xl px-4 text-base sm:text-sm", field.prominent && "font-semibold")}
                  />
                )}
                {help ? (
                  <p id={helpId} className="max-w-prose text-[.8125rem] leading-5 text-muted">
                    {help}
                  </p>
                ) : null}
              </div>
            );
          })
        )}
        <footer
          className={`col-span-full flex flex-wrap justify-between gap-2 ${
            variant === "page"
              ? "dashboard-action-dock"
              : "mt-4 border-t border-line/80 pt-4"
          }`}
        >
          <div className="flex min-w-0 flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className={variant === "page" ? "min-h-11" : undefined}
              onClick={requestClose}
            >
              {cancelLabel}
            </Button>
            {wizardSteps.length && stepIndex > 0 ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className={variant === "page" ? "min-h-11" : undefined}
                onClick={() => goToStep(stepIndex - 1)}
              >
                <ChevronLeft className="size-4" /> Back
              </Button>
            ) : null}
          </div>
          <Button
            size="sm"
            disabled={save.isPending || busyFields.length > 0}
            className={cn(
              variant === "page" && "ml-auto min-h-11",
              mutation.danger && "bg-red-700 text-white hover:bg-red-800",
            )}
          >
            {save.isPending || busyFields.length > 0 ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : mode === "create" ? (
              <CirclePlus className="size-4" />
            ) : (
              <Pencil className="size-4" />
            )}
            {wizardSteps.length && !reviewStepActive
              ? "Continue"
              : busyFields.length
                ? "Checking upload…"
                : (mutation.submitLabel ??
                  (mode === "create" ? mutation.label : "Save changes"))}
          </Button>
        </footer>
      </form>
      <ConfirmDialog
        open={confirmDiscard}
        title="Discard unsaved changes?"
        description="The changes in this form have not been saved. Leaving now will discard this editing session."
        confirmLabel="Discard changes"
        danger
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={() => {
          if (draftKey) window.sessionStorage.removeItem(draftKey);
          setConfirmDiscard(false);
          close();
        }}
      />
    </div>
  );
}

type WorkspacePanel = { opener: HTMLElement | null } & (
  | { view: "details"; row: WorkspaceRow }
  | { view: "edit"; row: WorkspaceRow; mutation: WorkspaceMutation }
  | { view: "create"; mutation: WorkspaceMutation }
);

export function WorkspaceClient({
  config,
  headerAction,
  embedded = false,
}: {
  config: WorkspaceConfig;
  headerAction?: React.ReactNode;
  /** Kept for tabbed hubs that previously hid the list title. */
  embedded?: boolean;
}) {
  const router = useRouter();
  const openPreview = usePublishingPreview();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const presentation = workspacePresentationFor(config);
  const [search, setSearch] = useState(() => searchParams.get("q") ?? "");
  const [panel, setPanel] = useState<WorkspacePanel | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState<{
    mutation: WorkspaceMutation;
    row: WorkspaceRow;
  }>();
  const table = config.key ? workspaceTables[config.key] : undefined;
  const filterDefinitions = useMemo(() => workspaceTableFilters(config, table), [config, table]);
  const [filtersOpen, setFiltersOpen] = useState(() =>
    filterDefinitions.some((filter) => filter.key !== "period" && searchParams.has(filter.key)),
  );
  const [columnsOpen, setColumnsOpen] = useState(false);
  const filtersId = useId();
  const columnsId = useId();
  const [filterSelection, setFilters] = useState<WorkspaceFilters>(() =>
    Object.fromEntries(
      filterDefinitions.map((filter) => [filter.key, searchParams.getAll(filter.key)]),
    ),
  );
  const gridScroll = useRef<HTMLDivElement>(null);
  const [hasHorizontalOverflow, setHasHorizontalOverflow] = useState(false);
  const observeGridScroll = useCallback((element: HTMLDivElement | null) => {
    gridScroll.current = element;
    const grid = element?.querySelector("table");
    if (!element || !grid || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(() => {
      setHasHorizontalOverflow(element.scrollWidth > element.clientWidth + 1);
    });
    observer.observe(element);
    observer.observe(grid);
    return () => {
      observer.disconnect();
      gridScroll.current = null;
    };
  }, []);
  const selectAll = useRef<HTMLInputElement>(null);
  const [rowSelection, setRowSelection] = useState<{ scope: string; ids: string[] } | null>(null);
  const [sortSelection, setSort] = useState<
    | {
        key: string;
        direction: "asc" | "desc";
      }
    | undefined
  >(() => {
    const key = searchParams.get("sort_by");
    if (!key) return undefined;
    return {
      key,
      direction: searchParams.get("sort_dir") === "desc" ? "desc" : "asc",
    };
  });
  const [page, setPage] = useState(() => {
    const parsed = Number(searchParams.get("page") ?? "1");
    return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
  });
  const user = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => api<User>("/api/v1/auth/me"),
    staleTime: 60_000,
  });
  const permissions = user.data?.permissions ?? [];
  const tableAuthorizationPending = Boolean(table && user.isPending);
  const can = (permission: string) => permissions.includes(permission);
  const visibleFilters = filterDefinitions.filter((filter) =>
    filter.key !== "period" && (!filter.permission || can(filter.permission)),
  );
  const filters = useMemo(
    () => Object.fromEntries(filterDefinitions.flatMap((filter) => {
      if (filter.permission && !user.data?.permissions.includes(filter.permission)) return [];
      const values = [...new Set(filterSelection[filter.key])].filter((value) => validFilterValue(filter, value));
      return values.length ? [[filter.key, filter.multiple ? values : values.slice(-1)]] : [];
    })),
    [filterDefinitions, filterSelection, user.data?.permissions],
  );
  const columnOptions = availableTableColumns(config, table, permissions);
  const columnPreferences = useWorkspaceColumns(table ? config.key : undefined, user.data?.id);
  const selectedColumns = columnOptions.filter((column, index) =>
    index === 0 || (columnPreferences.selection ? columnPreferences.selection.includes(column.key) : !column.optional),
  );
  const memberEmail = config.key === "members" && selectedColumns.some(({ key }) => key === "email");
  const visibleColumns = selectedColumns
    .filter(({ key }) => !memberEmail || key !== "email")
    .map((column) => {
      if (memberEmail && column.key === "full_name") {
        return { ...column, subtitleKey: "email" };
      }
      return column.subtitleKey && selectedColumns.some(({ key }) => key === column.subtitleKey)
        ? { ...column, subtitleKey: undefined }
        : column;
    });
  const sortableColumns = selectedColumns.filter((column) =>
    !config.serverPagination || config.serverPagination.sortFields?.includes(column.key),
  );
  const sort = sortSelection && sortableColumns.some((column) => column.key === sortSelection.key)
    ? sortSelection
    : undefined;
  const organizationFilter = visibleFilters.find(({ input }) => input === "organization");
  const organization = useQuery({
    queryKey: ["organization", "table-filter-options"],
    queryFn: () => api<{ id: string; name: string; unit_type: string }[]>("/api/v1/organization/units?include_inactive=true"),
    enabled: Boolean(organizationFilter && user.data && (filtersOpen || filters[organizationFilter.key])),
    staleTime: 60_000,
  });

  const debouncedSearch = useDebouncedValue(search);
  const queryEndpoint = workspaceEndpoint(
    config,
    page,
    debouncedSearch,
    filters,
    sort,
  );

  useEffect(() => {
    if (tableAuthorizationPending) return;
    const { pathname, search, hash } = window.location;
    const params = new URLSearchParams(search);
    const current = params.toString();
    if (debouncedSearch.trim()) params.set("q", debouncedSearch.trim());
    else params.delete("q");
    for (const filter of filterDefinitions) {
      if (filter.permission && !user.data) continue;
      const values = filters[filter.key] ?? [];
      const current = params.getAll(filter.key);
      if (values.length === current.length && values.every((value, index) => value === current[index])) continue;
      params.delete(filter.key);
      for (const value of values) params.append(filter.key, value);
    }
    if (sort) {
      params.set("sort_by", sort.key);
      params.set("sort_dir", sort.direction);
    } else {
      params.delete("sort_by");
      params.delete("sort_dir");
    }
    if (page > 1) params.set("page", String(page));
    else params.delete("page");
    const query = params.toString();
    // The workspace owns these parameters and updates its rows independently of the route.
    if (query !== current) {
      window.history.replaceState(null, "", `${pathname}${query ? `?${query}` : ""}${hash}`);
    }
  }, [
    filterDefinitions,
    debouncedSearch,
    filters,
    page,
    sort,
    tableAuthorizationPending,
    user.data,
  ]);

  const capabilities = useQuery({
    queryKey: ["public", "capabilities"],
    queryFn: () =>
      api<typeof defaultDeliveryCapabilities>("/api/v1/public/capabilities"),
    staleTime: 60_000,
    placeholderData: defaultDeliveryCapabilities,
  });
  const deliveryOn = isDeliveryAvailable(
    capabilities.data ?? defaultDeliveryCapabilities,
  );
  const query = useQuery({
    queryKey: [config.queryKey, "workspace", queryEndpoint],
    queryFn: () => api<unknown>(queryEndpoint),
    enabled: !table || user.isSuccess,
    placeholderData: table ? (previous) => previous : undefined,
  });
  const action = useMutation({
    mutationFn: async ({
      mutation,
      row,
    }: {
      mutation: WorkspaceMutation;
      row: WorkspaceRow;
    }) =>
      api(endpointFor(mutation, row), {
        method: mutation.method ?? "POST",
        headers: mutation.headers ? mutation.headers(row) : undefined,
      }),
    onSuccess: async (data, variables) => {
      const apiMessage =
        data &&
        typeof data === "object" &&
        "message" in data &&
        typeof (data as { message: unknown }).message === "string"
          ? (data as { message: string }).message
          : null;
      toast.success(apiMessage ?? variables.mutation.successMessage);
      await queryClient.invalidateQueries({ queryKey: [config.queryKey] });
      setPendingConfirmation(undefined);
      setPanel(null);
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Action failed"),
  });

  const mediaLibrary = presentation?.listVariant === "media";
  const compactMedia = mediaLibrary && searchParams.get("view") === "list";
  function changeMediaView(list: boolean) {
    if (list === compactMedia) return;
    const params = new URLSearchParams(searchParams.toString());
    if (list) params.set("view", "list");
    else params.delete("view");
    window.history.replaceState(null, "", params.size ? `${pathname}?${params}` : pathname);
  }

  const cardLayout = ["cards", "editorial", "agenda", "media"].includes(
    presentation?.listVariant ?? "",
  );
  const showsTable = config.layout !== "grid" && !cardLayout &&
    presentation?.listVariant !== "directory" &&
    presentation?.listVariant !== "settings" &&
    visibleColumns.length > 0;
  const searchedRows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const records = rowsFrom(query.data);
    const displayed = config.key === "settings" ? records.map(formatSiteSettingBranding) : records;
    return displayed.filter((row) => {
      if (config.key === "settings" && row.key === "site.carousel") return false;
      return !needle || config.serverPagination?.searchParam ||
        Object.values(row).some((value) => display(value).toLowerCase().includes(needle));
    });
  }, [config.key, config.serverPagination, query.data, search]);
  const rows = useMemo(() => {
    const result = searchedRows.filter((row) =>
      Object.entries(filters).every(([key, expected]) =>
        config.serverPagination?.filterParams?.[key] || expected.some((value) => workspaceFilterMatches(row[key], value)),
      ),
    );
    if (!sort || config.serverPagination) return result;
    return result.sort((left, right) => {
      const a = left[sort.key];
      const b = right[sort.key];
      const comparison =
        typeof a === "number" && typeof b === "number"
          ? a - b
          : display(a, sort.key).localeCompare(display(b, sort.key), "en", {
              numeric: true,
              sensitivity: "base",
            });
      return sort.direction === "asc" ? comparison : -comparison;
    });
  }, [config.serverPagination, filters, searchedRows, sort]);

  const serverPage = config.serverPagination ? pageResponse(query.data) : null;
  const pageCount = serverPage
    ? Math.max(1, serverPage.pages)
    : Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const rowOffset =
    ((serverPage?.page ?? currentPage) - 1) * (serverPage?.page_size ?? PAGE_SIZE);
  const visibleRows = config.serverPagination
    ? rows
    : rows.slice(rowOffset, rowOffset + PAGE_SIZE);
  const recordTotal = serverPage?.total ?? rows.length;
  const lastRowNumber = Math.max(recordTotal, rowOffset + visibleRows.length);
  const tableUpdating = query.isPlaceholderData || search.trim() !== debouncedSearch.trim();
  const csvExport = config.csvExport && can("members.export") ? config.csvExport : null;
  const dataColumns = visibleColumns.slice(1);
  const bodyColumnsWidth = dataColumns.reduce((total, column) => total + workspaceColumnWidth(column), 0);
  const tableStyle: CSSProperties & Record<`--dashboard-${string}`, string> = {
    "--dashboard-row-number-width": `${String(lastRowNumber).length * 0.45}rem`,
    "--dashboard-body-columns-width": `${bodyColumnsWidth}rem`,
    "--dashboard-data-column-count": String(Math.max(1, dataColumns.length)),
  };
  const selectionScope = JSON.stringify([user.data?.id, pathname, search, filters, sort, currentPage]);
  if (rowSelection && rowSelection.scope !== selectionScope) setRowSelection(null);
  const selectableIds = csvExport && showsTable && !tableUpdating
    ? visibleRows.flatMap((row) => typeof row.id === "string" ? [row.id] : [])
    : [];
  const selectedIds = rowSelection?.scope === selectionScope
    ? selectableIds.filter((id) => rowSelection.ids.includes(id))
    : [];

  useEffect(() => {
    if (gridScroll.current) gridScroll.current.scrollTop = 0;
  }, [currentPage, filters, search, sort]);

  useLayoutEffect(() => {
    const grid = gridScroll.current;
    if (!grid?.style.minBlockSize || query.isPlaceholderData) return;
    const frame = requestAnimationFrame(() => grid.style.removeProperty("min-block-size"));
    return () => cancelAnimationFrame(frame);
  }, [currentPage, query.data, query.isPlaceholderData]);

  function changePage(nextPage: number) {
    const grid = gridScroll.current;
    // Keep the grid from briefly collapsing while React replaces its rows in WebKit.
    if (grid) grid.style.minBlockSize = `${grid.clientHeight}px`;
    setPage(nextPage);
  }

  function selectRows(ids: string[]) {
    setRowSelection(ids.length ? { scope: selectionScope, ids } : null);
  }
  function detailFieldsFor(row: WorkspaceRow) {
    if (!config.detail) return [];
    if (presentation?.viewIncludesListedFields) {
      return visibleDetailEntries(row, config.detail, permissions);
    }
    const listedKeys = new Set(visibleColumns.map(({ key }) => key));

    if (showsTable) {
      visibleColumns.forEach((column, index) => {
        if (index > 0 && column.metricKeys?.length) {
          column.metricKeys.forEach((key) => listedKeys.add(key));
        } else if (column.subtitleKey) {
          listedKeys.add(column.subtitleKey);
        }
        if (!isEmptyValue(row[column.key])) {
          column.representedKeys?.forEach((key) => listedKeys.add(key));
        }
      });
    }

    if (presentation?.listVariant === "settings") {
      listedKeys.add("description");
    }

    return additionalDetailEntries(row, config.detail, permissions, listedKeys);
  }

  function canViewRow(row: WorkspaceRow) {
    return Boolean(
      (presentation?.listPreviewKind && typeof row.id === "string") ||
      presentation?.detailHref?.(row) ||
      config.detailHref?.(row) ||
      detailFieldsFor(row).length,
    );
  }

  const curatedDetails = panel?.view === "details" ? detailFieldsFor(panel.row) : [];
  const detailTitleKey =
    config.detail?.titleKey ?? config.columns[0]?.key ?? "id";
  const detailNoun = config.detail?.noun ?? "Record";

  function closePanel() {
    setPanel(null);
  }

  function openDetails(row: WorkspaceRow, trigger: HTMLElement) {
    const opener = trigger instanceof HTMLTableRowElement
      ? trigger.querySelector<HTMLButtonElement>('button[aria-label="View"]')
      : trigger;
    if (presentation?.listPreviewKind && typeof row.id === "string") {
      openPreview({ kind: presentation.listPreviewKind, id: row.id }, opener ?? undefined);
      return;
    }
    const href = presentation?.detailHref?.(row) ?? config.detailHref?.(row);
    if (href) {
      const current = `${pathname}${searchParams.toString() ? `?${searchParams.toString()}` : ""}`;
      router.push(`${href}?returnTo=${encodeURIComponent(current)}`);
      return;
    }
    if (detailFieldsFor(row).length) setPanel({ view: "details", row, opener });
  }

  function openEditor(row: WorkspaceRow, mutation: WorkspaceMutation) {
    const href =
      mutation === config.update
        ? (presentation?.editHref?.(row) ?? config.updateHref?.(row))
        : undefined;
    if (href) {
      const current = `${pathname}${searchParams.toString() ? `?${searchParams.toString()}` : ""}`;
      router.push(`${href}?returnTo=${encodeURIComponent(current)}`);
      return;
    }
    const opener = panel?.opener ?? document.activeElement;
    setPanel({ view: "edit", row, mutation, opener: opener instanceof HTMLElement ? opener : null });
  }

  function toggleSort(key: string) {
    setPage(1);
    setSort((current) =>
      current?.key === key
        ? { key, direction: current.direction === "asc" ? "desc" : "asc" }
        : { key, direction: "asc" },
    );
  }

  function openCreate(event: React.MouseEvent<HTMLButtonElement>) {
    if (!config.create) return;
    if (presentation?.createHref) {
      const current = `${pathname}${searchParams.toString() ? `?${searchParams.toString()}` : ""}`;
      router.push(
        `${presentation.createHref}?returnTo=${encodeURIComponent(current)}`,
      );
      return;
    }
    setPanel({ mutation: config.create, view: "create", opener: event.currentTarget });
  }

  function runAction(mutation: WorkspaceMutation, row: WorkspaceRow) {
    if (mutation.confirm) {
      setPendingConfirmation({ mutation, row });
      return;
    }
    if (mutation.previewKind) {
      if (typeof row.id === "string") openPreview({ kind: mutation.previewKind, id: row.id });
      return;
    }
    if (mutation.open || mutation.openMode === "tab") {
      window.open(
        mutation.href
          ? mutation.href(row)
          : `${API_URL}${endpointFor(mutation, row)}`,
        "_blank",
        "noopener,noreferrer",
      );
      return;
    }
    action.mutate({ mutation, row });
  }

  function handleRowMutation(row: WorkspaceRow, mutation: WorkspaceMutation) {
    if (mutation.fields?.length) {
      openEditor(row, mutation);
      return;
    }
    runAction(mutation, row);
  }

  const collection = collectionLabel(config.detail?.noun);
  const hasActiveQuery =
    Boolean(search.trim()) || Object.keys(filters).some((key) => key !== "period");
  const organizationOptions = (Array.isArray(organization.data) ? organization.data : []).filter((unit) => unit.unit_type !== "committee").map((unit) => ({
    value: unit.id,
    label: `${unit.name} · ${humanize(unit.unit_type)}`,
  }));
  const activeFilterEntries = visibleFilters.flatMap((filter) => {
    return (filters[filter.key] ?? []).map((value) => {
      const label = filter.input === "organization"
        ? organizationOptions.find((option) => option.value === value)?.label ?? "Selected organization unit"
        : workspaceFilterLabel(filter, value);
      return { key: filter.key, filterLabel: filter.label, label, value };
    });
  });
  const quickViews = (table?.views ?? []).filter((view) =>
    visibleFilters.some((filter) => filter.key === view.filter),
  );
  function changeFilter(key: string, values: string[]) {
    setPage(1);
    setFilters((current) => ({ ...current, [key]: values }));
  }

  function toggleQuickView(key: string, value: string) {
    const current = filters[key] ?? [];
    changeFilter(key, current.includes(value)
      ? current.filter((item) => item !== value)
      : filterDefinitions.find((filter) => filter.key === key)?.multiple ? [...current, value] : [value]);
  }
  const compactSort = showsTable && sortableColumns.length > 0;
  const HeadingIcon = navigationItemForPath(navigation, pathname)?.icon;
  const exportFilters = new URLSearchParams(queryEndpoint.split("?", 2)[1]);
  exportFilters.delete("page");
  exportFilters.delete("page_size");
  const selectedExportFilters = new URLSearchParams(exportFilters);
  for (const id of selectedIds) selectedExportFilters.append("ids", id);
  const exportAction = csvExport && (
    <DashboardCsvExport
      config={{ ...csvExport, endpoint: `${csvExport.endpoint}?${exportFilters}` }}
      className="px-2.5"
      disabled={tableUpdating}
      description="Choose which fields to include for all records matching the current filters, across all pages."
    />
  );
  const actions = (
    <>
      {config.create && can(config.create.permission) ? (
        <Button size="sm" className="min-h-11 rounded-xl px-3 text-sm" onClick={openCreate}>
          <CirclePlus aria-hidden="true" className="size-4 shrink-0" /> {config.create.label}
        </Button>
      ) : null}
      {headerAction}
      {!showsTable && exportAction}
    </>
  );

  return (
    <div className="grid min-w-0 gap-4">
      {!embedded && <DashboardPageHeading icon={HeadingIcon} actions={actions}>{config.title}</DashboardPageHeading>}
      <Card className={cn("overflow-hidden", showsTable && "dashboard-grid-card")}>
        {embedded && (
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
            <h2 className="text-lg font-semibold tracking-tight">{config.title}</h2>
            <div className="dashboard-page-actions">{actions}</div>
          </div>
        )}
        <div role={showsTable ? "group" : undefined} aria-label={showsTable ? "Table controls" : undefined} className="dashboard-grid-toolbar flex min-w-0 flex-wrap items-center gap-2.5 border-b border-line px-4 py-3 sm:px-5">
          <label className="dashboard-grid-search dashboard-search-field flex min-h-10 min-w-0 basis-full items-center gap-2.5 rounded-md border border-line bg-panel px-3 md:max-w-sm md:flex-1 md:basis-56">
            <Search aria-hidden="true" className="size-4 shrink-0 text-muted" />
            <span className="sr-only">Search {collection}</span>
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder={`Search ${collection}`}
              className="w-full min-w-0 flex-1 bg-transparent py-2 text-sm outline-none focus-visible:outline-none"
            />
            {search ? (
              <button
                type="button"
                className="grid size-7 place-items-center rounded-full text-muted transition hover:bg-ink/8 hover:text-ink"
                onClick={() => {
                  setSearch("");
                  setPage(1);
                }}
                aria-label="Clear search"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </label>
          {compactSort && (
            <label className="inline-flex min-h-10 max-w-[44%] min-w-0 items-center gap-1.5 rounded-md border border-line bg-panel px-2.5 md:hidden">
              <ArrowUpDown aria-hidden="true" className="size-3.5 shrink-0 text-muted" />
              <span className="sr-only">Sort {collection}</span>
              <select
                className="min-h-9 min-w-0 bg-transparent text-xs font-semibold"
                value={sort ? `${sort.key}:${sort.direction}` : ""}
                onChange={(event) => {
                  const [key, direction] = event.target.value.split(":");
                  setSort(key ? { key, direction: direction === "desc" ? "desc" : "asc" } : undefined);
                  setPage(1);
                }}
              >
                <option value="">Sort by</option>
                {sortableColumns.map((column) => (
                  <optgroup key={column.key} label={column.label}>
                    <option value={`${column.key}:asc`}>{column.label} ↑</option>
                    <option value={`${column.key}:desc`}>{column.label} ↓</option>
                  </optgroup>
                ))}
              </select>
            </label>
          )}
          <div className="dashboard-grid-controls ml-auto flex min-w-0 flex-wrap items-center gap-2 max-md:ml-0">
            {mediaLibrary && (
              <div role="group" aria-label="Media layout" className="flex gap-1">
                <Button size="sm" variant={compactMedia ? "ghost" : "outline"} aria-pressed={!compactMedia}
                  onClick={() => changeMediaView(false)} className="px-2">
                  <LayoutGrid aria-hidden="true" className="size-4" /> Grid
                </Button>
                <Button size="sm" variant={compactMedia ? "outline" : "ghost"} aria-pressed={compactMedia}
                  onClick={() => changeMediaView(true)} className="px-2">
                  <List aria-hidden="true" className="size-4" /> List
                </Button>
              </div>
            )}
            {visibleFilters.length ? (
              <Button
                size="sm"
                variant={
                  filtersOpen || activeFilterEntries.length ? "ghost" : "outline"
                }
                aria-expanded={filtersOpen}
                aria-controls={filtersOpen ? filtersId : undefined}
                className="rounded-lg px-2.5"
                onClick={() => { setColumnsOpen(false); setFiltersOpen((value) => !value); }}
              >
                <Filter className="size-4" /> Filters
                {activeFilterEntries.length ? (
                  <span className="grid size-5 place-items-center rounded-full bg-ink text-[.58rem] text-paper">
                    {activeFilterEntries.length}
                  </span>
                ) : null}
              </Button>
            ) : null}
            {table && showsTable && user.data?.id ? (
              <Button
                size="sm"
                variant={columnsOpen ? "ghost" : "outline"}
                aria-expanded={columnsOpen}
                aria-controls={columnsOpen ? columnsId : undefined}
                className="rounded-lg px-2.5"
                onClick={() => { setFiltersOpen(false); setColumnsOpen((open) => !open); }}
              >
                <PanelsTopLeft aria-hidden="true" className="size-4" /> Columns
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => query.refetch()}
              disabled={query.isFetching}
              aria-label="Refresh"
              title="Refresh"
              className="rounded-lg px-2.5"
            >
              <RefreshCw
                aria-hidden="true"
                className={`size-4 ${query.isFetching ? "motion-safe:animate-spin" : ""}`}
              />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
            {showsTable && exportAction}
          </div>
        </div>

        {presentation?.listVariant === "agenda" && (
          <div role="group" aria-label="Event dates" className="flex flex-wrap gap-1 border-b border-line px-3 py-2 sm:px-5">
            {(["upcoming", "past", "all"] as const).map((period) => {
              const active = (filters.period?.[0] ?? "upcoming") === period;
              return (
                <Button key={period} size="sm" variant={active ? "outline" : "ghost"} aria-pressed={active}
                  onClick={() => changeFilter("period", period === "upcoming" ? [] : [period])}>
                  {period === "all" ? "All events" : humanize(period)}
                </Button>
              );
            })}
          </div>
        )}

        {filtersOpen && visibleFilters.length ? (
          <div id={filtersId} className="grid gap-3 border-b border-line bg-panel px-4 py-4 sm:px-5">
            <div className="grid items-start gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,11rem),1fr))]">
              {visibleFilters.map((filter) => (
                <WorkspaceFilterField
                  key={filter.key}
                  filter={filter}
                  filters={filters}
                  rows={searchedRows}
                  catalog={organizationOptions}
                  loading={filter.input === "organization" && organization.isFetching}
                  onChange={(values) => changeFilter(filter.key, values)}
                />
              ))}
            </div>
            {(activeFilterEntries.length > 0 || organization.error) && (
              <div className="flex flex-wrap items-center gap-2">
                {activeFilterEntries.length > 0 && (
                  <Button size="sm" variant="ghost" onClick={() => { setPage(1); setFilters({}); }}>
                    Clear filters
                  </Button>
                )}
                {organization.error && (
                  <Button size="sm" variant="ghost" onClick={() => void organization.refetch()}>
                    Retry loading units
                  </Button>
                )}
              </div>
            )}
          </div>
        ) : null}

        {columnsOpen && showsTable && user.data?.id && (
          <WorkspaceColumnPicker
            id={columnsId}
            columns={columnOptions}
            selected={selectedColumns.map((column) => column.key)}
            onChange={(selected) => {
              if (sort && !selected.includes(sort.key)) {
                setSort(undefined);
                setPage(1);
              }
              columnPreferences.save(selected);
            }}
            onReset={() => {
              if (sort && columnOptions.some((column) => column.key === sort.key && column.optional)) {
                setSort(undefined);
                setPage(1);
              }
              columnPreferences.save(null);
            }}
          />
        )}

        {hasActiveQuery ? (
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
            <span className="text-[.62rem] font-black tracking-[.08em] text-muted uppercase">
              Showing
            </span>
            {search.trim() ? (
              <button
                type="button"
                className="inline-flex min-h-8 min-w-0 max-w-full items-center gap-1.5 rounded-lg border border-line bg-panel px-3 text-xs font-semibold [overflow-wrap:anywhere]"
                onClick={() => {
                  setSearch("");
                  setPage(1);
                }}
              >
                “{search.trim()}”
                <X className="size-3" />
              </button>
            ) : null}
            {activeFilterEntries.map((filter) => (
              <button
                key={`${filter.key}:${filter.value}`}
                type="button"
                className="inline-flex min-h-8 min-w-0 max-w-full items-center gap-1.5 rounded-lg border border-line bg-panel px-3 text-xs font-semibold [overflow-wrap:anywhere]"
                aria-label={`Remove ${filter.filterLabel} filter: ${filter.label}`}
                onClick={() => changeFilter(filter.key, filters[filter.key].filter((value) => value !== filter.value))}
              >
                {filter.filterLabel}: {filter.label}
                <X className="size-3" />
              </button>
            ))}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setPage(1);
                setSearch("");
                setFilters({});
              }}
            >
              Clear all
            </Button>
          </div>
        ) : null}

        {showsTable && !query.isLoading && !tableAuthorizationPending && !query.isError && (
          <div
            className="dashboard-grid-selection flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-line px-4 py-1.5 text-xs sm:px-5"
            data-selected={selectedIds.length > 0 || undefined}
          >
            {selectedIds.length === 0 && quickViews.length > 0 && (
              <div aria-label="Quick filters" role="group" className="flex min-w-0 flex-wrap items-center gap-1">
                {quickViews.map((view) => {
                  const active = filters[view.filter]?.includes(view.value) ?? false;
                  return (
                    <button
                      key={`${view.filter}:${view.value}`}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleQuickView(view.filter, view.value)}
                      className={cn(
                        "min-h-8 rounded-md border px-2.5 text-xs font-semibold transition-colors",
                        active ? "border-coral/25 bg-coral/10 text-coral" : "border-transparent text-muted hover:bg-ink/5 hover:text-ink",
                      )}
                      >
                        {view.label}
                      </button>
                    );
                  })}
                </div>
            )}
            <div className={cn("flex flex-wrap items-center justify-between gap-x-3 gap-y-1", !selectedIds.length && "ml-auto max-[460px]:w-full")}>
              {selectedIds.length === 0 && visibleRows.length > 0 && hasHorizontalOverflow && (
                <span className="inline-flex items-center gap-1">
                  <MoveHorizontal aria-hidden="true" className="size-3.5" />
                  Scroll for columns
                </span>
              )}
              <span className="ml-auto font-semibold tabular-nums" role="status">
                {selectedIds.length
                  ? `${selectedIds.length} selected`
                  : tableUpdating ? "Updating results…" :
                    `${recordTotal.toLocaleString("en-GH")} ${recordTotal === 1 ? config.detail?.noun.toLowerCase() ?? "record" : collection}${hasActiveQuery ? " matching current filters" : " on file"}`}
              </span>
            </div>
            {csvExport && selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="ghost" onClick={() => {
                  selectRows([]);
                  selectAll.current?.focus({ preventScroll: true });
                }}>Clear selection</Button>
                <DashboardCsvExport
                  config={{ ...csvExport, endpoint: `${csvExport.endpoint}?${selectedExportFilters}` }}
                  label="Export selected"
                  description={`Choose fields for the ${selectedIds.length} selected ${selectedIds.length === 1 ? "row" : "rows"}.`}
                />
              </div>
            )}
          </div>
        )}

        {query.isLoading || tableAuthorizationPending ? (
          <DashboardLoading label={`Loading ${collection}…`} />
        ) : query.error ? (
          <div className="grid place-items-center px-6 py-12 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-ink/5 text-muted">
              <Inbox className="size-5" />
            </span>
            <p className="mt-4 text-lg font-semibold tracking-tight">
              {config.title} could not be loaded
            </p>
            <p className="mt-2 max-w-md text-sm leading-6 text-muted">
              Check your connection or access, then try again.
            </p>
            <Button size="sm" className="mt-5" onClick={() => query.refetch()}>
              <RefreshCw className="size-4" /> Try again
            </Button>
          </div>
        ) : rows.length === 0 ? (
          <div className="grid place-items-center px-6 py-12 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-ink/5 text-muted">
              <ListEmptyGlyph variant={presentation?.listVariant} />
            </span>
            <p className="mt-4 text-lg font-semibold tracking-tight">
              {hasActiveQuery
                ? `No matching ${collection}`
                : `No ${collection} yet`}
            </p>
            <p className="mt-2 max-w-md text-sm leading-6 text-muted">
              {hasActiveQuery
                ? "Try a different search or clear the current filters."
                : config.create && can(config.create.permission)
                  ? `Create the first ${config.detail?.noun.toLowerCase() ?? "item"} to get started.`
                  : "Nothing has been added here yet."}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {hasActiveQuery ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setPage(1);
                    setSearch("");
                    setFilters({});
                  }}
                >
                  Clear search and filters
                </Button>
              ) : null}
            </div>
          </div>
        ) : presentation?.listVariant === "directory" ? (
          <div className="grid gap-3 p-3 sm:p-4 lg:grid-cols-2">
            {visibleRows.map((row, index) => {
              const hasView = canViewRow(row);
              const RecordSurface = hasView ? "button" : "div";
              const rowActions = rowActionsFor(
                row,
                config,
                permissions,
                user.data?.id,
                deliveryOn,
                presentation?.listViewReplacesActionLabel,
              );
              const titleKey = visibleColumns[0]?.key ?? "title";
              const title = displayWithPersonCase(row[titleKey], titleKey, row);
              const metaColumns = visibleColumns.slice(1);
              return (
                <article
                  key={String(row.id ?? row.key ?? index)}
                  className="flex flex-col overflow-hidden rounded-xl border border-line/70 bg-paper"
                >
                  <RecordSurface
                    type={hasView ? "button" : undefined}
                    className="flex min-w-0 flex-1 items-center gap-3 px-3 py-3 text-left"
                    onClick={hasView ? (event) => openDetails(row, event.currentTarget) : undefined}
                  >
                    <DirectoryAvatar row={row} name={title} />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold leading-5 break-words">
                        {title}
                      </h3>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {metaColumns.map((column) => {
                          const value = row[column.key];
                          if (value == null || value === "") return null;
                          return (
                            <span
                              key={column.key}
                              className={
                                statusField(column.key)
                                  ? `inline-flex rounded px-2 py-0.5 text-[.62rem] font-bold ${statusClass(value)}`
                                  : "workspace-chip"
                              }
                            >
                              {statusField(column.key)
                                ? displayChoice(value, column.key)
                                : displayWithPersonCase(
                                    value,
                                    column.key,
                                    row,
                                  )}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  </RecordSurface>
                  <div className="border-t border-line/70 px-3 py-2">
                    <WorkspaceRowActions
                      actions={rowActions}
                      pending={action.isPending}
                      onView={hasView ? (opener) => openDetails(row, opener) : undefined}
                      onMutation={(mutation) =>
                        handleRowMutation(row, mutation)
                      }
                      onEdit={() => openEditor(row, rowActions.update!)}
                      onDelete={() => runAction(rowActions.delete!, row)}
                      compact
                    />
                  </div>
                </article>
              );
            })}
          </div>
        ) : presentation?.listVariant === "settings" ? (
          <div className="grid gap-3 p-3 sm:p-4 lg:grid-cols-2">
            {visibleRows.map((row, index) => {
              const hasView = canViewRow(row);
              const RecordSurface = hasView ? "button" : "div";
              const rowActions = rowActionsFor(
                row,
                config,
                permissions,
                user.data?.id,
                deliveryOn,
                presentation?.listViewReplacesActionLabel,
              );
              const highlights = settingHighlights(row.value);
              const statusValue = row.enabled ?? row.is_public;
              return (
                <article
                  key={String(row.id ?? row.key ?? index)}
                  className="overflow-hidden rounded-xl border border-line/70 bg-paper"
                >
                  <RecordSurface
                    type={hasView ? "button" : undefined}
                    className={cn("block w-full p-4 text-left", hasView && "transition hover:bg-ink/[.02]")}
                    onClick={hasView ? (event) => openDetails(row, event.currentTarget) : undefined}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="eyebrow text-coral">
                          {row.enabled === undefined
                            ? "Portal content"
                            : "Portal capability"}
                        </p>
                        <h3 className="mt-1.5 text-sm font-semibold">
                          <ValueDisplay
                            value={row.key}
                            fieldKey="key"
                            row={row}
                          />
                        </h3>
                      </div>
                      {statusValue !== undefined ? (
                        <span
                          className={`shrink-0 rounded px-2.5 py-1 text-[.62rem] font-bold ${statusClass(statusValue)}`}
                        >
                          {row.enabled !== undefined
                            ? row.enabled
                              ? "Enabled"
                              : "Disabled"
                            : row.is_public
                              ? "Public"
                              : "Internal"}
                        </span>
                      ) : null}
                    </div>
                    {typeof row.description === "string" && row.description ? (
                      <p className="mt-3 text-xs leading-5 text-muted">
                        {row.description}
                      </p>
                    ) : null}
                    {highlights.length ? (
                      <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                        {highlights.map((item) => (
                          <div key={item.key} className="min-w-0">
                            <dt className="text-[.58rem] font-black tracking-wide text-muted uppercase">
                              {item.label}
                            </dt>
                            <dd className="mt-1 truncate text-xs font-bold">
                              <ValueDisplay
                                value={item.value}
                                fieldKey={item.key}
                                row={row}
                                compact
                              />
                            </dd>
                          </div>
                        ))}
                      </dl>
                    ) : null}
                  </RecordSurface>
                  <div className="border-t border-line px-4 py-3">
                    <WorkspaceRowActions
                      actions={rowActions}
                      pending={action.isPending}
                      onView={hasView ? (opener) => openDetails(row, opener) : undefined}
                      onMutation={(mutation) =>
                        handleRowMutation(row, mutation)
                      }
                      onEdit={() => openEditor(row, rowActions.update!)}
                      onDelete={() => runAction(rowActions.delete!, row)}
                      compact
                    />
                  </div>
                </article>
              );
            })}
          </div>
        ) : presentation?.listVariant === "editorial" || presentation?.listVariant === "agenda" || compactMedia ? (
          <div className="divide-y divide-line">
            {visibleRows.map((row, index) => {
              const agenda = presentation?.listVariant === "agenda";
              const eventDate = agenda ? compactDateLabel(row.start_date, "date") : null;
              const endDate = agenda && row.end_date !== row.start_date ? compactDateLabel(row.end_date, "date") : null;
              const eventTime = agenda && !isEmptyValue(row.start_time) ? display(row.start_time, "start_time") : null;
              const venue = agenda && !isEmptyValue(row.venue) ? display(row.venue, "venue") : agenda && row.is_online ? "Online" : null;
              const hasView = canViewRow(row);
              const RecordTitle = hasView ? "button" : "span";
              const rowActions = rowActionsFor(row, config, permissions, user.data?.id, deliveryOn);
              const status = typeof row.status === "string" ? row.status : undefined;
              const published = status === "published" && typeof row.published_at === "string";
              const date = compactDateLabel(compactMedia ? row.created_at : published ? row.published_at : row.updated_at, "date");
              const titleKey = compactMedia ? "original_filename" : "title";
              const excerpt = agenda ? row.short_description : row.excerpt;
              const summary = typeof excerpt === "string" && excerpt.trim();
              return (
                <article key={String(row.id ?? index)} className="flex min-w-0 items-start gap-3 px-4 py-3.5 sm:px-5">
                  {compactMedia && (
                    <span className="grid size-10 shrink-0 place-items-center rounded-md bg-panel text-muted">
                      {recordImages(row).length ? <RecordThumbnail row={row} /> : <FileText aria-hidden="true" className="size-4" />}
                    </span>
                  )}
                  {eventDate && (
                    <div className="grid w-20 shrink-0 gap-0.5 rounded-md border border-line bg-panel px-1.5 py-2 text-center text-xs font-semibold tabular-nums sm:w-24">
                      <span>{eventDate}</span>
                      {endDate && <span className="font-normal text-muted">to {endDate}</span>}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <h2 className="text-sm font-semibold [overflow-wrap:anywhere]">
                      <RecordTitle
                        type={hasView ? "button" : undefined}
                        className={hasView ? "text-left underline-offset-4 hover:underline" : undefined}
                        onClick={hasView ? (event) => openDetails(row, event.currentTarget) : undefined}
                      >
                        {display(row[titleKey], titleKey)}
                      </RecordTitle>
                    </h2>
                    {summary && <p className="mt-1 line-clamp-1 text-sm text-muted [overflow-wrap:anywhere]">{summary}</p>}
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                      {eventTime && <span>{eventTime} {typeof row.timezone === "string" && row.timezone !== "Africa/Accra" ? row.timezone : "GMT"}</span>}
                      {venue && <span className="min-w-0 [overflow-wrap:anywhere]">{venue}</span>}
                      {agenda && row.registered === true && <span className="workspace-table-chip bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">Registered</span>}
                      {agenda && row.registered !== true && row.registration_required === true &&
                        (status === "upcoming" || status === "ongoing") && (
                          <span className="workspace-table-chip bg-coral/10 text-coral">Registration required</span>
                        )}
                      {agenda && typeof row.publication_status === "string" && row.publication_status !== "published" && (
                        <span className="workspace-table-chip bg-panel text-muted">{displayChoice(row.publication_status, "status")}</span>
                      )}
                      {status && (!agenda || status !== "upcoming") && <span className={`workspace-table-chip ${statusClass(status)}`}>{displayChoice(status, "status")}</span>}
                      {config.key === "announcements" && typeof row.priority === "string" && row.priority !== "normal" && (
                        <span className={`workspace-table-chip ${statusClass(row.priority)}`}>{displayChoice(row.priority, "priority")} priority</span>
                      )}
                      {compactMedia && typeof row.content_type === "string" && <span>{display(row.content_type, "content_type")}</span>}
                      {compactMedia && row.is_private === true && <span>Private</span>}
                      {!agenda && date && <span>{compactMedia ? "Uploaded" : published ? "Published" : "Updated"} {date}</span>}
                    </div>
                  </div>
                  <WorkspaceRowActions
                    actions={rowActions}
                    pending={action.isPending}
                    onView={hasView ? (opener) => openDetails(row, opener) : undefined}
                    onMutation={(mutation) => handleRowMutation(row, mutation)}
                    onEdit={() => openEditor(row, rowActions.update!)}
                    onDelete={() => runAction(rowActions.delete!, row)}
                    compact
                  />
                </article>
              );
            })}
          </div>
        ) : config.layout === "grid" || cardLayout ? (
          <div className="grid gap-3 p-3 sm:grid-cols-2 sm:p-4 xl:grid-cols-3">
            {visibleRows.map((row, index) => {
              const hasView = canViewRow(row);
              const RecordSurface = hasView ? "button" : "div";
              const rowActions = rowActionsFor(
                row,
                config,
                permissions,
                user.data?.id,
                deliveryOn,
                presentation?.listViewReplacesActionLabel,
              );
              const titleKey = visibleColumns[0]?.key ?? "title";
              const metaColumns = visibleColumns.slice(1);
              const albumCard =
                presentation?.listVariant === "media" ||
                config.key === "galleries";
              return (
                <article
                  key={String(row.id ?? row.key ?? index)}
                  className="group overflow-hidden rounded-xl border border-line/70 bg-paper text-left"
                >
                  <RecordSurface
                    type={hasView ? "button" : undefined}
                    className="w-full text-left"
                    onClick={hasView ? (event) => openDetails(row, event.currentTarget) : undefined}
                  >
                    <RecordCardMedia
                      row={row}
                      galleryCover={config.key === "galleries"}
                      aspect={
                        albumCard
                          ? "landscape"
                          : (config.gridAspect ?? "landscape")
                      }
                    />
                    <div className="grid gap-2 p-3">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold leading-5 break-words">
                          {displayWithPersonCase(row[titleKey], titleKey, row)}
                        </h3>
                        {metaColumns.length ? (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {metaColumns.map((column) => {
                              const value = row[column.key];
                              if (
                                value == null ||
                                value === "" ||
                                column.key === "media_name"
                              ) {
                                return null;
                              }
                              if (
                                column.key === "is_private" &&
                                value !== true &&
                                value !== "true"
                              ) {
                                return null;
                              }
                              const chipLabel =
                                column.key === "is_private"
                                  ? "Private"
                                  : column.key === "content_type" &&
                                      typeof value === "string"
                                    ? value.split("/").pop() || value
                                    : column.key === "items" && Array.isArray(value)
                                      ? `${value.length} ${value.length === 1 ? "image" : "images"}`
                                      : column.dateStyle && typeof value === "string"
                                        ? `${column.label} ${compactDateLabel(value, column.dateStyle) ?? display(value, column.key)}`
                                        : statusField(column.key)
                                          ? displayWithPersonCase(value, column.key, row)
                                          : `${column.label}: ${displayWithPersonCase(value, column.key, row)}`;
                              return (
                                <span
                                  key={column.key}
                                  className={
                                    statusField(column.key)
                                      ? `inline-flex rounded px-2.5 py-1 text-[.62rem] font-bold ${statusClass(value)}`
                                      : "workspace-chip"
                                  }
                                >
                                  {chipLabel}
                                </span>
                              );
                            })}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </RecordSurface>
                  <div className="border-t border-line/70 px-3 py-2">
                    <WorkspaceRowActions
                      actions={rowActions}
                      pending={action.isPending}
                      onView={hasView ? (opener) => openDetails(row, opener) : undefined}
                      onMutation={(mutation) =>
                        handleRowMutation(row, mutation)
                      }
                      onEdit={() => openEditor(row, rowActions.update!)}
                      onDelete={() => runAction(rowActions.delete!, row)}
                      compact
                    />
                  </div>
                </article>
              );
            })}
          </div>
        ) : visibleColumns.length === 0 ? (
          <div className="grid gap-3 p-3 sm:grid-cols-2 sm:p-4 xl:grid-cols-3">
            {visibleRows.map((row, index) => {
              const hasView = canViewRow(row);
              const RecordSurface = hasView ? "button" : "div";
              const rowActions = rowActionsFor(
                row,
                config,
                permissions,
                user.data?.id,
                deliveryOn,
                presentation?.listViewReplacesActionLabel,
              );
              return (
                <div
                  key={String(row.id ?? row.key ?? index)}
                  className="rounded-xl border border-line/70 bg-paper p-4 text-left"
                >
                  <RecordSurface
                    type={hasView ? "button" : undefined}
                    className="w-full text-left"
                    onClick={hasView ? (event) => openDetails(row, event.currentTarget) : undefined}
                  >
                    <span className="text-[.62rem] font-black tracking-wide text-coral uppercase">
                      {humanize(String(row.group ?? "Metric"))}
                    </span>
                    <b className="mt-1.5 block text-sm font-semibold">
                      {humanize(String(row.key ?? "Value"))}
                    </b>
                    <span className="mt-2 block text-lg font-semibold">
                      {display(row.value, String(row.key ?? "value"))}
                    </span>
                  </RecordSurface>
                  <div className="mt-4 border-t border-line pt-3">
                    <WorkspaceRowActions
                      actions={rowActions}
                      pending={action.isPending}
                      onView={hasView ? (opener) => openDetails(row, opener) : undefined}
                      onMutation={(mutation) =>
                        handleRowMutation(row, mutation)
                      }
                      onEdit={() => openEditor(row, rowActions.update!)}
                      onDelete={() => runAction(rowActions.delete!, row)}
                      compact
                    />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div
            ref={observeGridScroll}
            className="dashboard-grid-scroll scrollbar-subtle"
            role="region"
            aria-label={`${config.title} scroll area`}
            aria-busy={tableUpdating}
            data-member-email={memberEmail || undefined}
            style={tableStyle}
            tabIndex={0}
          >
            <table
              className="dashboard-data-grid dashboard-workspace-grid w-full text-left"
              aria-label={config.title}
              role="table"
              data-primary-only={visibleColumns.length === 1 || undefined}
            >
              <thead role="rowgroup">
                <tr role="row">
                  <DashboardRowNumberHeader className="dashboard-grid-index" />
                  {csvExport && (
                    <th scope="col" className="dashboard-grid-select">
                      <input
                        type="checkbox"
                        aria-label="Select all rows on this page"
                        ref={(element) => {
                          selectAll.current = element;
                          if (element) element.indeterminate = selectedIds.length > 0 && selectedIds.length < selectableIds.length;
                        }}
                        disabled={!selectableIds.length}
                        checked={selectableIds.length > 0 && selectedIds.length === selectableIds.length}
                        onChange={(event) => selectRows(event.target.checked ? selectableIds : [])}
                      />
                    </th>
                  )}
                  {visibleColumns.map((column, columnIndex) => {
                    const includesEmail = columnIndex === 0 && memberEmail;
                    const sortable =
                      !config.serverPagination ||
                      Boolean(
                        config.serverPagination.sortFields?.includes(
                          column.key,
                        ),
                      );
                    const sorted = sort?.key === column.key;
                    const emailSorted = includesEmail && sort?.key === "email";
                    const SortIcon = sorted ? (sort.direction === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
                    const EmailSortIcon = emailSorted
                      ? (sort.direction === "asc" ? ArrowUp : ArrowDown)
                      : ArrowUpDown;
                    return (
                      <th
                        key={column.key}
                        scope="col"
                        role="columnheader"
                        aria-label={includesEmail ? column.label : undefined}
                        aria-sort={
                          sorted || emailSorted
                            ? sort?.direction === "asc"
                              ? "ascending"
                              : "descending"
                            : undefined
                        }
                        style={columnIndex > 0
                          ? { width: `calc(${workspaceColumnWidth(column)}rem + var(--grid-extra-column-width))` }
                          : undefined}
                        className={cn(
                          "px-3 py-2",
                          columnIndex === 0 && "dashboard-grid-record",
                          column.align === "end" && "text-right",
                          (isDateField(column.key) || column.dateStyle) &&
                            "whitespace-nowrap",
                        )}
                      >
                        {sortable ? (
                          <button
                            type="button"
                            className={cn(
                              "inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold hover:text-ink",
                              includesEmail ? "min-h-5" : "min-h-7",
                              sorted ? "text-coral" : "text-muted",
                            )}
                            onClick={() => toggleSort(column.key)}
                          >
                            {column.label}
                            <SortIcon aria-hidden="true" className={cn("size-3 shrink-0", !sorted && "opacity-55")} />
                          </button>
                        ) : (
                          <span className="text-xs font-semibold text-muted">
                            {column.label}
                          </span>
                        )}
                        {includesEmail && (
                          <button
                            type="button"
                            className={cn(
                              "flex min-h-5 items-center gap-1 text-[.68rem] font-medium hover:text-ink",
                              emailSorted ? "text-coral" : "text-muted",
                            )}
                            onClick={() => toggleSort("email")}
                          >
                            Email
                            <EmailSortIcon aria-hidden="true" className={cn("size-3 shrink-0", !emailSorted && "opacity-55")} />
                          </button>
                        )}
                      </th>
                    );
                  })}
                  <th
                    scope="col"
                    role="columnheader"
                    className="dashboard-grid-actions px-3 py-2 text-right text-xs font-semibold whitespace-nowrap text-muted"
                  >
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {visibleRows.map((row, index) => {
                  const hasView = canViewRow(row);
                  const rowActions = rowActionsFor(
                    row,
                    config,
                    permissions,
                    user.data?.id,
                    deliveryOn,
                    presentation?.listViewReplacesActionLabel,
                  );
                  const rowId = typeof row.id === "string" ? row.id : undefined;
                  const isSelected = rowId != null && selectedIds.includes(rowId);
                  return (
                    <tr
                      role="row"
                      key={String(row.id ?? row.key ?? index)}
                      data-selected={isSelected || undefined}
                      className={hasView ? "cursor-pointer" : undefined}
                      onClick={hasView ? (event) => openDetails(row, event.currentTarget) : undefined}
                    >
                      <DashboardRowNumber
                        number={rowOffset + index + 1}
                        className="dashboard-grid-index"
                      />
                      {csvExport && (
                        <td className="dashboard-grid-select" onClick={(event) => event.stopPropagation()}>
                          {rowId && (
                            <input
                              type="checkbox"
                              aria-label={`Select ${display(row[visibleColumns[0].key], visibleColumns[0].key)}`}
                              checked={isSelected}
                              disabled={tableUpdating}
                              onChange={(event) => selectRows(event.target.checked
                                ? [...selectedIds, rowId]
                                : selectedIds.filter((id) => id !== rowId))}
                            />
                          )}
                        </td>
                      )}
                      {visibleColumns.map((column, columnIndex) => {
                        const primary = columnIndex === 0;
                        const Cell = primary ? "th" : "td";
                        const content = <WorkspaceTableCell column={column} row={row} isPrimary={primary} />;
                        return (
                          <Cell
                            scope={primary ? "row" : undefined}
                            key={column.key}
                            className={cn(
                              "px-3 py-3 text-[13px] leading-snug",
                              primary && "dashboard-grid-record text-left font-normal",
                              column.align === "end" && "text-right tabular-nums",
                              (isDateField(column.key) || column.dateStyle) && "whitespace-nowrap",
                            )}
                          >
                            {primary && hasView ? (
                              <button type="button" className="dashboard-grid-record-link block w-full text-left"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  openDetails(row, event.currentTarget);
                                }}>
                                {content}
                              </button>
                            ) : content}
                          </Cell>
                        );
                      })}
                      <td role="cell" className="dashboard-grid-actions w-px px-3 py-2 text-right whitespace-nowrap">
                        <WorkspaceRowActions
                          actions={rowActions}
                          pending={action.isPending}
                          onView={hasView ? (opener) => openDetails(row, opener) : undefined}
                          onMutation={(mutation) =>
                            handleRowMutation(row, mutation)
                          }
                          onEdit={() => openEditor(row, rowActions.update!)}
                          onDelete={() => runAction(rowActions.delete!, row)}
                          compact
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!query.isLoading && !query.isError && !tableAuthorizationPending && (
          <div className="dashboard-grid-footer flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5 text-xs text-muted sm:px-5">
            {showsTable ? (
              <span className="tabular-nums">{visibleRows.length > 0
                ? `Rows ${(rowOffset + 1).toLocaleString("en-GH")}–${(rowOffset + visibleRows.length).toLocaleString("en-GH")}`
                : "0 rows"}</span>
            ) : (
              <span>
                {recordTotal} {recordTotal === 1 ? (config.detail?.noun.toLowerCase() ?? "item") : collection}
                {hasActiveQuery ? " matching current filters" : " on file"}
              </span>
            )}
            {recordTotal > 0 && (
              <DashboardPagination page={currentPage} pages={pageCount} onPage={changePage} label={`${config.title} pages`} />
            )}
          </div>
        )}
      </Card>

      {panel && (panel.view !== "details" || curatedDetails.length > 0) ? (
        <DashboardOverlay
          key={panel.view}
          opener={panel.opener}
          label={panel.view === "details" ? `${detailNoun} details` : panel.mutation.label}
          className={cn(
            "fixed inset-0 m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] rounded-2xl border border-line bg-paper p-0 text-ink shadow-2xl backdrop:bg-black/45",
            panel.view === "details" ? "max-w-xl overflow-hidden" : "max-w-2xl overflow-y-auto overscroll-contain",
          )}
          onClose={(dialog) => {
            if (panel.view === "details") closePanel();
            else dialog.querySelector<HTMLButtonElement>("[data-workspace-form-close]")?.click();
          }}
        >
          {panel.view === "details" ? (
            <RecordDetailsView
              variant="dialog"
              title={display(panel.row[detailTitleKey], detailTitleKey)}
              entries={curatedDetails.map(({ field, value }) => ({
                key: field.key,
                label: field.label,
                value: field.key === "academic_rank" || field.key === "title"
                  ? displayWithPersonCase(value, field.key, panel.row)
                  : value,
                richtext: field.format === "richtext",
                format: field.format,
              }))}
              onClose={closePanel}
              ValueDisplay={ValueDisplay}
            />
          ) : (
            <div className="p-4 sm:p-6">
              <MutationForm
                key={`${panel.view}-${panel.mutation.label}-${
                  panel.view === "edit" ? String(panel.row.id) : "new"
                }`}
                config={config}
                mutation={panel.mutation}
                mode={panel.view === "create" ? "create" : "edit"}
                row={panel.view === "edit" ? panel.row : undefined}
                permissions={permissions}
                deliveryAvailable={deliveryOn}
                close={closePanel}
              />
            </div>
          )}
        </DashboardOverlay>
      ) : null}
      <ConfirmDialog
        open={Boolean(pendingConfirmation)}
        title={pendingConfirmation?.mutation.label ?? "Confirm action"}
        description={
          pendingConfirmation?.mutation.confirm ?? "Confirm this action."
        }
        confirmLabel={pendingConfirmation?.mutation.label}
        danger={pendingConfirmation?.mutation.danger}
        busy={action.isPending}
        onCancel={() => setPendingConfirmation(undefined)}
        onConfirm={() => {
          if (pendingConfirmation) action.mutate(pendingConfirmation);
        }}
      />
    </div>
  );
}
