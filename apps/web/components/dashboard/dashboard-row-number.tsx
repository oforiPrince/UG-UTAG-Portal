import { cn } from "@/lib/utils";

export function DashboardRowNumberHeader({ className }: { className?: string } = {}) {
  return (
    <th
      scope="col"
      role="columnheader"
      aria-label="Row number"
      className={cn("w-px px-3 py-2 text-right font-semibold whitespace-nowrap text-muted", className)}
    >
      #
    </th>
  );
}

export function DashboardRowNumber({
  number,
  className,
}: {
  number: number;
  className?: string;
}) {
  return (
    <td
      role="cell"
      className={cn("dashboard-row-number w-px px-3 py-2 text-right whitespace-nowrap text-muted tabular-nums", className)}
    >
      {number}
    </td>
  );
}
