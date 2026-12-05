import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";

export function DashboardPagination({
  page,
  pages,
  onPage,
  label,
}: {
  page: number;
  pages: number;
  onPage: (page: number) => void;
  label: string;
}) {
  const lastPage = Math.max(1, pages);
  return (
    <nav
      aria-label={label}
      className="flex flex-wrap items-center gap-2 text-xs text-muted"
    >
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={page <= 1}
        onClick={() => onPage(Math.min(page - 1, lastPage))}
        aria-label="Previous page"
      >
        <ChevronLeft className="size-4" />
      </Button>
      <span aria-live="polite">
        {page > lastPage
          ? "This page is no longer available"
          : `Page ${page} of ${lastPage}`}
      </span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={page >= lastPage}
        onClick={() => onPage(page + 1)}
        aria-label="Next page"
      >
        <ChevronRight className="size-4" />
      </Button>
    </nav>
  );
}
