import { ArrowLeft, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function DetailBackLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 w-fit items-center gap-2 rounded-lg px-2 text-sm font-semibold text-muted transition-colors hover:bg-paper hover:text-ink"
    >
      <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
      {children}
    </Link>
  );
}

export function DetailHeader({
  label,
  title,
  description,
  identity,
  status,
  actions,
  cover,
}: {
  label: string;
  title: string;
  description?: string;
  identity?: ReactNode;
  status?: ReactNode;
  actions?: ReactNode;
  cover?: ReactNode;
}) {
  return (
    <header className={cn("record-hero", cover && "record-hero--with-cover")}>
      <div className="record-hero-content">
        <div className="flex min-w-0 items-center gap-3.5 sm:gap-5">
          {identity}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <p className="record-kind">{label}</p>
              {status}
            </div>
            <h1 className="record-title display-type">{title}</h1>
            {description && (
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted [overflow-wrap:anywhere]">
                {description}
              </p>
            )}
          </div>
        </div>
        {actions && <div className="record-hero-actions">{actions}</div>}
      </div>
      {cover && <div className="record-hero-cover">{cover}</div>}
    </header>
  );
}

export function DetailPanel({
  title,
  icon: Icon,
  description,
  children,
  className,
}: {
  title: string;
  icon?: LucideIcon;
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-label={title} className={cn("record-panel", className)}>
      <div className="record-panel-heading">
        {Icon && (
          <span className="record-panel-icon">
            <Icon aria-hidden="true" className="size-[1.125rem]" />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight sm:text-lg">
            {title}
          </h2>
          {description && (
            <p className="mt-0.5 text-sm leading-5 text-muted">{description}</p>
          )}
        </div>
      </div>
      {children}
    </section>
  );
}
