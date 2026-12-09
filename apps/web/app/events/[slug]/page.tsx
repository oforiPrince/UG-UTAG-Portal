import { notFound } from "next/navigation";

import { AdSlotBanner } from "@/components/public/ad-slot-banner";
import { PublicShell } from "@/components/public/public-shell";
import { publicApi } from "@/lib/api";
import { EventContent, type Event } from "@/components/public/event-content";

export default async function EventPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const event = await publicApi<Event | null>(
    `/api/v1/public/events/${encodeURIComponent(slug)}`,
    null,
    { revalidate: false },
  );
  if (!event) notFound();
  return (
    <PublicShell>
      <EventContent
        event={event}
        inlineAd={<AdSlotBanner slotKey="content-inline" context="article" />}
      />
    </PublicShell>
  );
}
