"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Printer } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import {
  DashboardRowNumber,
  DashboardRowNumberHeader,
} from "@/components/dashboard/dashboard-row-number";
import { DashboardLoading } from "@/components/dashboard/dashboard-status";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { sortLeadership } from "@/lib/leadership";
import { displayChoice } from "@/lib/workspace-display";

type Executive = {
  id: string;
  full_name: string;
  title: string;
  academic_rank: string | null;
  position: string;
  portfolio: string | null;
  appointed_on: string | null;
  ended_on: string | null;
  term_number: number;
  is_acting: boolean;
  is_active: boolean;
};

export function ExecutiveRosterClient() {
  const [appointment, setAppointment] = useState("");
  const [term, setTerm] = useState("");
  const [showPortfolio, setShowPortfolio] = useState(true);
  const query = useQuery({
    queryKey: ["executives", "print-roster"],
    queryFn: async () => {
      const rows: Executive[] = [];
      let page = 1;
      let pages: number;
      do {
        const result = await api<{ items: Executive[]; pages: number }>(
          `/api/v1/executives?include_past=true&page_size=100&page=${page}`,
        );
        rows.push(...result.items);
        pages = result.pages;
        page += 1;
      } while (page <= pages);
      return rows;
    },
  });

  const ordered = sortLeadership(query.data ?? []);
  const terms = [...new Set(ordered.map((item) => item.term_number))].sort((a, b) => a - b);
  const visible = ordered.filter((item) => !term || item.term_number === Number(term));
  const current = visible.filter((item) => item.is_active);
  const past = visible.filter((item) => !item.is_active);

  return (
    <div className="print-roster workspace-folio mx-auto max-w-5xl p-4 sm:p-8">
      <div className="print-hidden mb-6 flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="outline">
          <Link href="/dashboard/executives">
            <ArrowLeft className="size-4" /> Back to appointments
          </Link>
        </Button>
        <Button onClick={() => window.print()}>
          <Printer className="size-4" /> Print roster
        </Button>
      </div>

      <header className="border-b-4 border-gold pb-6">
        <p className="text-xs font-black tracking-[.18em] text-coral uppercase">
          University of Ghana branch
        </p>
        <h1 className="dashboard-page-title display-type mt-3">UTAG executive roster</h1>
        <p className="mt-3 text-sm text-muted">
          {appointment === "current" ? "Current appointments" : appointment === "past" ? "Past appointments" : "Current and past executive appointments"}
          {term ? ` · Term ${term}` : ""}
        </p>
      </header>

      {query.isLoading ? (
        <DashboardLoading label="Loading executive roster…" />
      ) : query.error ? (
        <div className="dashboard-status-panel" role="status">
          <p className="text-sm text-muted">The executive roster could not be loaded.</p>
          <Button size="sm" variant="outline" onClick={() => void query.refetch()}>Try again</Button>
        </div>
      ) : (
        <div className="grid gap-8 py-8">
          <div className="print-hidden flex flex-wrap items-end gap-3">
            <label className="grid gap-1.5 text-xs font-semibold">
              Appointment
              <select value={appointment} onChange={(event) => setAppointment(event.target.value)}
                className="min-h-11 rounded-lg border border-line bg-panel px-3 text-sm font-normal">
                <option value="">All appointments</option>
                <option value="current">Current</option>
                <option value="past">Past</option>
              </select>
            </label>
            <label className="grid gap-1.5 text-xs font-semibold">
              Term
              <select value={term} onChange={(event) => setTerm(event.target.value)}
                className="min-h-11 rounded-lg border border-line bg-panel px-3 text-sm font-normal">
                <option value="">All terms</option>
                {terms.map((number) => <option key={number} value={number}>Term {number}</option>)}
              </select>
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={showPortfolio} onChange={(event) => setShowPortfolio(event.target.checked)} />
              Show portfolio
            </label>
          </div>
          {appointment !== "past" && (
            <RosterSection title="Current executives" items={current} showPortfolio={showPortfolio} />
          )}
          {(appointment === "past" || (!appointment && past.length > 0)) && (
            <RosterSection title="Past executives" items={past} showPortfolio={showPortfolio} />
          )}
        </div>
      )}
    </div>
  );
}

function RosterSection({
  title,
  items,
  showPortfolio,
}: {
  title: string;
  items: Executive[];
  showPortfolio: boolean;
}) {
  return (
    <section className="min-w-0">
      <div className="mb-4 flex items-end justify-between border-b border-line pb-3">
        <h2 className="text-xl font-black">{title}</h2>
        <span className="text-xs text-muted">
          {items.length} appointment{items.length === 1 ? "" : "s"}
        </span>
      </div>
      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-8 text-center text-sm text-muted">
          No appointments recorded.
        </p>
      ) : (
        <div role="region" tabIndex={0} aria-label={`${title} scroll area`}
          className="dashboard-grid-scroll scrollbar-subtle rounded-lg border border-line print:rounded-none print:border-none">
          <table className="dashboard-data-grid w-full text-left text-xs">
            <thead>
              <tr>
                <DashboardRowNumberHeader className="dashboard-grid-index" />
                <th scope="col" className="dashboard-grid-record px-3 py-3">Executive</th>
                <th scope="col" className="px-4 py-3">Position</th>
                {showPortfolio && <th scope="col" className="px-4 py-3">Portfolio</th>}
                <th scope="col" className="px-3 py-3 text-right">Term</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, index) => (
                <tr key={item.id} className="break-inside-avoid">
                  <DashboardRowNumber number={index + 1} className="dashboard-grid-index" />
                  <th scope="row" className="dashboard-grid-record px-3 py-4 text-left font-normal">
                    <b>
                      {displayChoice(
                        [item.title, item.full_name].filter(Boolean).join(" "),
                        "full_name",
                      )}
                    </b>
                    {item.academic_rank ? (
                      <span className="mt-1 block text-xs text-muted">
                        {displayChoice(item.academic_rank, "academic_rank")}
                      </span>
                    ) : null}
                  </th>
                  <td className="px-4 py-4">
                    {displayChoice(item.position, "position")}
                    {item.is_acting ? " (acting)" : ""}
                  </td>
                  {showPortfolio && (
                    <td className="px-4 py-4 text-muted">{item.portfolio || "—"}</td>
                  )}
                  <td className="px-3 py-4 text-right tabular-nums">
                    <span>Term {item.term_number}</span>
                    <span className="mt-1 block text-xs text-muted">
                      {item.appointed_on || "Date not recorded"}
                      {item.ended_on ? ` – ${item.ended_on}` : ""}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
