import { searchPlaces } from "@/.skills/foursquare-places/tools";
import { searchEvents } from "@/.skills/ticketmaster-events/tools";
import type { AgentContext, Pick } from "./types";

function addDays(yyyymmdd: string, n: number): string {
  const d = new Date(`${yyyymmdd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export class ActivityFinder {
  async run(ctx: AgentContext): Promise<Pick[]> {
    const startDate = ctx.startDate;
    const endDate = addDays(startDate, Math.max(ctx.days - 1, 0));

    const [sightsRes, eventsRes] = await Promise.allSettled([
      searchPlaces({
        city: ctx.destination,
        category: "sight",
        limit: Math.max(ctx.days * 2, 4),
      }),
      searchEvents({ city: ctx.destination, startDate, endDate, size: ctx.days }),
    ]);

    const picks: Pick[] = [];

    if (sightsRes.status === "fulfilled") {
      for (const p of sightsRes.value.slice(0, ctx.days * 2)) {
        picks.push({
          name: p.name,
          why: p.categories[0] ?? "Sight",
          url: p.url ?? undefined,
          address: p.address ?? undefined,
          kind: "sight",
        });
      }
    }

    if (eventsRes.status === "fulfilled") {
      for (const e of eventsRes.value.slice(0, ctx.days)) {
        const when = e.startDateTime ? e.startDateTime.replace("T", " ").slice(0, 16) : "";
        const price = e.priceRange
          ? ` · ${e.priceRange.min}–${e.priceRange.max} ${e.priceRange.currency}`
          : "";
        const why = ([e.venue, when].filter(Boolean).join(" · ") + price).trim();
        picks.push({
          name: e.name,
          why: why || "Live event",
          url: e.url || undefined,
          kind: "event",
        });
      }
    }

    return picks;
  }
}
