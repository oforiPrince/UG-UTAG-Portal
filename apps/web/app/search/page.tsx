import type { Metadata } from "next";

import { PageHero } from "@/components/public/page-hero";
import { PublicShell } from "@/components/public/public-shell";
import { SearchClient } from "./search-client";

export const metadata: Metadata = { title: "Search" };

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const { q } = await searchParams;
  const initialQuery = (Array.isArray(q) ? q[0] ?? "" : q ?? "").trim().slice(0, 120);

  return (
    <PublicShell>
      <PageHero
        eyebrow="Search"
        title="Search the UTAG UG website"
        intro="Find news, events, public resources, and leadership information."
      />
      <section className="mx-auto max-w-4xl px-5 py-14 sm:px-6 lg:py-18">
        <SearchClient key={initialQuery} initialQuery={initialQuery} />
      </section>
    </PublicShell>
  );
}
