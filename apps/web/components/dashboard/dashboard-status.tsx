import { LoaderCircle } from "lucide-react";

export function DashboardLoading({
  label = "Loading dashboard…",
}: { label?: string }) {
  return <span role="status" className="sr-only">{label}</span>;
}

export function DashboardLoadingPanel({
  label,
  bordered = true,
}: {
  label: string;
  bordered?: boolean;
}) {
  return (
    <div
      className={
        bordered
          ? "dashboard-status-panel workspace-folio"
          : "dashboard-status-panel"
      }
      role="status"
    >
      <span className="grid size-11 place-items-center rounded-xl bg-panel text-coral">
        <LoaderCircle
          aria-hidden="true"
          className="size-5 motion-safe:animate-spin"
        />
      </span>
      <p className="text-sm font-semibold text-muted">{label}</p>
    </div>
  );
}
