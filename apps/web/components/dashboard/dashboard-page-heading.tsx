import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export function DashboardPageHeading({
  children,
  description,
  actions,
  icon: Icon,
}: {
  children: ReactNode;
  description?: string;
  actions?: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className="dashboard-page-heading">
      <div className="flex min-w-0 items-start gap-3 sm:gap-3.5">
        {Icon && (
          <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-paper text-coral sm:size-11">
            <Icon aria-hidden="true" className="size-5" />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="dashboard-page-title display-type">{children}</h1>
          {description && (
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted">
              {description}
            </p>
          )}
        </div>
      </div>
      {actions && <div className="dashboard-page-actions">{actions}</div>}
    </div>
  );
}
