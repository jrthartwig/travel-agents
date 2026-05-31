import type { Pick } from "@/app/agents/types";
import type { ToolDef } from "@/app/agents/skills/types";
import type { DailyForecast } from "@/.skills/open-meteo-weather/tools";

export interface FormatItineraryInput {
  destination: string;
  days: number;
  vibe: string;
  startDate: string; // YYYY-MM-DD
  picks: {
    hotel: Pick[];
    restaurants: Pick[];
    activities: Pick[];
  };
  weather?: DailyForecast[];
}

function linkOrName(p: Pick): string {
  return p.url ? `[${p.name}](${p.url})` : p.name;
}

function pickLine(p: Pick, label?: string): string {
  const head = label ? `**${label}:** ` : "- ";
  const tail = [p.address, p.why].filter(Boolean).join(" — ");
  return `${head}${linkOrName(p)}${tail ? ` — ${tail}` : ""}`;
}

function dayHeader(i: number, startDate: string, w?: DailyForecast): string {
  const isoDate = w?.date ?? addDays(startDate, i);
  if (!w) return `## Day ${i + 1} — ${isoDate}`;
  const hi = Math.round(w.high);
  const lo = Math.round(w.low);
  return `## Day ${i + 1} — ${isoDate} · ${w.condition} · ${hi}–${lo}°C · 💧 ${w.precipitationProbability}%`;
}

function addDays(yyyymmdd: string, n: number): string {
  const d = new Date(`${yyyymmdd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function bucketByDay<T extends Pick>(items: T[], days: number): T[][] {
  const buckets: T[][] = Array.from({ length: days }, () => []);
  const leftovers: T[] = [];
  for (const it of items) {
    if (typeof it.day === "number" && it.day >= 1 && it.day <= days) {
      buckets[it.day - 1].push(it);
    } else {
      leftovers.push(it);
    }
  }
  leftovers.forEach((it, i) => buckets[i % days].push(it));
  return buckets;
}

export function formatItinerary(input: FormatItineraryInput): string {
  const { destination, days, vibe, startDate, picks, weather } = input;
  const lines: string[] = [];
  lines.push(`# ${days}-Day ${vibe} Itinerary for ${destination}`);
  lines.push("");

  if (picks.hotel.length > 0) {
    lines.push("## Where to stay");
    for (const h of picks.hotel.slice(0, 3)) lines.push(pickLine(h));
    lines.push("");
  }

  const restaurantDays = bucketByDay(picks.restaurants, days);
  const sights = picks.activities.filter((a) => a.kind !== "event");
  const events = picks.activities.filter((a) => a.kind === "event");
  const sightDays = bucketByDay(sights, days);
  const eventDays = bucketByDay(events, days);

  for (let i = 0; i < days; i++) {
    lines.push(dayHeader(i, startDate, weather?.[i]));
    for (const r of restaurantDays[i]) {
      const slot = r.mealSlot ? r.mealSlot.charAt(0).toUpperCase() + r.mealSlot.slice(1) : "Eat";
      lines.push(pickLine(r, slot));
    }
    for (const s of sightDays[i]) lines.push(pickLine(s, "Do"));
    for (const e of eventDays[i]) lines.push(pickLine(e, "Tonight"));
    lines.push("");
  }

  return lines.join("\n").trimEnd() + "\n";
}

export const tools: ToolDef[] = [
  {
    name: "formatItinerary",
    description:
      "Pure formatter: turn destination + days + vibe + startDate + picks {hotel, restaurants, activities} (+ optional weather) into day-by-day Markdown.",
    parameters: {
      type: "object",
      properties: {
        destination: { type: "string" },
        days: { type: "integer", minimum: 1 },
        vibe: { type: "string" },
        startDate: { type: "string" },
        picks: { type: "object" },
        weather: { type: "array" },
      },
      required: ["destination", "days", "vibe", "startDate", "picks"],
    },
    handler: async (input) => formatItinerary(input as FormatItineraryInput),
  },
];
