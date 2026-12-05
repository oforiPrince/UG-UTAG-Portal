"use client";

import dynamic from "next/dynamic";
import { usePathname, useSearchParams } from "next/navigation";
import { createContext, type ReactNode, useContext, useState } from "react";

import {
  readPublishingPreview,
  type PublishingPreviewKind,
} from "@/lib/dashboard-paths";

const PublishingPreviewDialog = dynamic(() =>
  import("./publishing-preview-dialog").then(
    (module) => module.PublishingPreviewDialog,
  ),
);

export type PreviewTarget = { kind: PublishingPreviewKind; id: string };

const openPreviewContext = createContext<
  (target: PreviewTarget, opener?: HTMLElement) => void
>(() => {});

export function usePublishingPreview() {
  return useContext(openPreviewContext);
}

export function PublishingPreviewProvider({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const [selection, setSelection] = useState<{
    target: PreviewTarget;
    pathname: string;
    opener: HTMLElement | null;
  }>();
  const currentSelection =
    selection?.pathname === pathname ? selection : undefined;
  const linkedPreview = readPublishingPreview(params.get("preview"));
  const target = currentSelection?.target ?? linkedPreview;

  function openPreview(next: PreviewTarget, opener?: HTMLElement) {
    setSelection({
      target: next,
      pathname,
      opener:
        opener ??
        (document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null),
    });
  }

  function closePreview() {
    setSelection(undefined);
    if (linkedPreview) {
      const url = new URL(window.location.href);
      url.searchParams.delete("preview");
      window.history.replaceState(
        null,
        "",
        url.pathname + url.search + url.hash,
      );
    }
  }

  return (
    <openPreviewContext.Provider value={openPreview}>
      {children}
      {target && (
        <PublishingPreviewDialog
          key={`${target.kind}:${target.id}`}
          target={target}
          opener={currentSelection?.opener ?? null}
          onClose={closePreview}
        />
      )}
    </openPreviewContext.Provider>
  );
}
