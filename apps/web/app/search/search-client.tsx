"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { formatExecutivePosition, type PublicExecutiveProfile } from "@/lib/leadership";
import { formatPersonName, humanize } from "@/lib/utils";

type Result = {
  id: string;
  kind: string;
  title: string;
  excerpt: string;
  url: string;
};

const publicPages = [
  { title: "About UG UTAG", excerpt: "Learn about the University of Ghana branch and its work.", url: "/about" },
  { title: "Leadership", excerpt: "Meet the Executive Officers and Local Executive Council Members.", url: "/leadership" },
  { title: "News", excerpt: "Read the latest statements and association updates.", url: "/news" },
  { title: "Events", excerpt: "See upcoming meetings, forums, and workshops.", url: "/events" },
  { title: "Contact the Secretariat", excerpt: "Find office hours, email, and telephone details.", url: "/contact" },
];

export function SearchClient({ initialQuery }: { initialQuery: string }) {
  const [query, setQuery] = useState(initialQuery);
  const term = query.trim();
  const enabled = term.length >= 2;
  const results = useQuery({
    queryKey: ["public", "search", term],
    queryFn: ({ signal }) =>
      api<Result[]>(`/api/v1/public/search?q=${encodeURIComponent(term)}`, { signal }),
    enabled,
    retry: false,
  });
  const leaders = useQuery({
    queryKey: ["public", "leadership"],
    queryFn: ({ signal }) => api<PublicExecutiveProfile[]>("/api/v1/public/leadership", { signal }),
    enabled,
    retry: false,
  });

  const matches = term.toLowerCase();
  const pages: Result[] = publicPages
    .filter(({ title }) => title.toLowerCase().includes(matches))
    .map((page) => ({ ...page, id: page.url, kind: "page" }));
  const profiles: Result[] = (leaders.data ?? [])
    .filter((leader) =>
      `${leader.full_name} ${formatExecutivePosition(leader.position)}`.toLowerCase().includes(matches),
    )
    .map((leader) => ({
      id: leader.id,
      kind: "leadership",
      title: formatPersonName(leader.full_name),
      excerpt: formatExecutivePosition(leader.position),
      url: `/leadership#${leader.id}`,
    }));
  const items = enabled ? [...pages, ...(results.data ?? []), ...profiles] : [];
  const loading = enabled && (results.isPending || leaders.isPending);
  const failed = enabled && (results.isError || leaders.isError);

  return (
    <div>
      <form action="/search" role="search" className="flex flex-wrap items-center gap-3 sm:flex-nowrap">
        <label className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-md border border-line bg-panel px-4 shadow-sm focus-within:border-coral">
          <Search aria-hidden="true" className="size-5 shrink-0 text-coral" />
          <span className="sr-only">Search the website</span>
          <input
            type="search"
            name="q"
            maxLength={120}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search news, events, and resources"
            className="w-full min-w-0 bg-transparent text-base outline-none sm:text-lg"
          />
        </label>
        <Button type="submit" disabled={!enabled} className="min-h-14 rounded-md">
          Search
        </Button>
      </form>
      {loading && <p role="status" className="mt-6 text-sm text-muted">Searching…</p>}
      {failed && (
        <p role="status" className="mt-6 text-sm text-muted">
          Some search results are unavailable. Try your search again.
        </p>
      )}
      <div className="mt-8 divide-y divide-line">
        {items.map((result) => (
          <Link
            key={`${result.kind}-${result.id}`}
            href={result.url}
            className="group grid grid-cols-[minmax(0,1fr)_auto] gap-6 py-6"
          >
            <div>
              <p className="eyebrow text-coral">{humanize(result.kind)}</p>
              <h2 className="mt-2 text-xl font-black text-[#172f4d] group-hover:text-coral">
                {result.title}
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
                {result.excerpt}
              </p>
            </div>
            <ArrowUpRight aria-hidden="true" className="mt-1 size-5 text-muted" />
          </Link>
        ))}
      </div>
      {enabled && !loading && !failed && items.length === 0 && (
        <p role="status" className="py-16 text-center text-sm text-muted">
          No results found. Try a broader search.
        </p>
      )}
    </div>
  );
}
