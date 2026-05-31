import type { Pick } from "@/app/agents/types";
import type { ToolDef } from "@/app/agents/skills/types";
import type { DailyForecast } from "@/.skills/open-meteo-weather/tools";
import type { EventResult } from "@/.skills/ticketmaster-events/tools";

export interface FormatItineraryInput {
  destination: string;
  days: number;
  vibe: string;
  picks: {
    hotels: Pick[];
    restaurants: Pick[];
    activities: Pick[];
  };
  weather?: DailyForecast[];
  events?: EventResult[];
}

function linkOrName(p: Pick): string {
  const href = p.bookingUrl ?? p.url;
  return href ? `[${p.name}](${href})` : p.name;
}

function pickLine(p: Pick): string {
  const link = linkOrName(p);
  const addr = p.address ? ` — ${p.address}` : "";
  return `${link}${addr}`;
}

function distribute<T>(items: T[], days: number): T[][] {
  const buckets: T[][] = Array.from({ length: days }, () => []);
  items.forEach((item, i) => buckets[i % days].push(item));
  return buckets;
}

function weatherHeader(d?: DailyForecast): string {
  if (!d) return "";
  return ` — ${d.condition}, ${Math.round(d.low)}–${Math.round(d.high)}°C, ${d.precipitationProbability}% precip`;
}

function eventLine(e: EventResult): string {
  const price = e.priceRange
    ? `, ${e.priceRange.min}–${e.priceRange.max} ${e.priceRange.currency}`
    : "";
  const venue = e.venue ? `${e.venue}, ` : "";
  const dt = e.startDateTime ? `${e.startDateTime}` : "";
  const link = e.url ? `[${e.name}](${e.url})` : e.name;
  return `${link} — ${venue}${dt}${price}`;
}

export function formatItinerary(input: FormatItineraryInput): string {
  const { destination, days, vibe, picks, weather, events } = input;
  const lines: string[] = [];
  lines.push(`# ${days}-Day ${vibe} Itinerary for ${destination}`);
  lines.push("");

  if (picks.hotels.length > 0) {
    lines.push("## Where to stay");
    for (const h of picks.hotels.slice(0, 3)) lines.push(`- ${pickLine(h)}`);
    lines.push("");
  }

  const restaurantDays = distribute(picks.restaurants, days);
  const activityDays = distribute(picks.activities, days);
  const eventDays = distribute(events ?? [], days);

  let estimatedSpend = 0;
  let spendCurrency = "USD";

  for (let i = 0; i < days; i++) {
    lines.push(`## Day ${i + 1}${weatherHeader(weather?.[i])}`);
    const eat = restaurantDays[i][0];
    const dos = activityDays[i];
    const evt = eventDays[i][0];

    if (eat) lines.push(`**Eat:** ${pickLine(eat)}`);
    for (const a of dos) lines.push(`**Do:** ${pickLine(a)}`);
    if (evt) {
      lines.push(`**Tonight:** ${eventLine(evt)}`);
      if (evt.priceRange) {
        estimatedSpend += evt.priceRange.min;
        spendCurrency = evt.priceRange.currency;
      }
    }
    lines.push("");
  }

  if (estimatedSpend > 0) {
    lines.push("## Cost summary");
    lines.push(`- Estimated event spend (min, per ticket): ${estimatedSpend.toFixed(0)} ${spendCurrency}`);
  }

  return lines.join("\n").trimEnd() + "\n";
}

export const tools: ToolDef[] = [
  {
    name: "formatItinerary",
    description:
      "Pure formatter: turn destination + days + vibe + aggregated picks (+ optional weather/events) into day-by-day Markdown with booking links.",
    parameters: {
      type: "object",
      properties: {
        destination: { type: "string" },
        days: { type: "integer", minimum: 1 },
        vibe: { type: "string" },
        picks: { type: "object" },
        weather: { type: "array" },
        events: { type: "array" },
      },
      required: ["destination", "days", "vibe", "picks"],
    },
    handler: async (input) => formatItinerary(input as FormatItineraryInput),
  },
];
