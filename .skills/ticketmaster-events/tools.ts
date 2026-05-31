import { httpFetch } from "@/lib/http";
import type { ToolDef } from "@/app/agents/skills/types";

export interface SearchEventsInput {
  city: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  classification?: string;
  size?: number;
}

export interface EventResult {
  id: string;
  name: string;
  url: string;
  startDateTime: string;
  venue: string | null;
  priceRange: { min: number; max: number; currency: string } | null;
}

interface TmPriceRange {
  min?: number;
  max?: number;
  currency?: string;
}

interface TmVenue {
  name?: string;
}

interface TmEvent {
  id?: string;
  name?: string;
  url?: string;
  dates?: { start?: { dateTime?: string; localDate?: string } };
  priceRanges?: TmPriceRange[];
  _embedded?: { venues?: TmVenue[] };
}

interface TmResponse {
  _embedded?: { events?: TmEvent[] };
}

export async function searchEvents(input: SearchEventsInput): Promise<EventResult[]> {
  const apiKey = process.env.TICKETMASTER_API_KEY;
  if (!apiKey) throw new Error("TICKETMASTER_API_KEY is not set");

  const params = new URLSearchParams({
    apikey: apiKey,
    city: input.city,
    startDateTime: `${input.startDate}T00:00:00Z`,
    endDateTime: `${input.endDate}T23:59:59Z`,
    size: String(input.size ?? 20),
  });
  if (input.classification) params.set("classificationName", input.classification);

  const url = `https://app.ticketmaster.com/discovery/v2/events.json?${params.toString()}`;
  const res = await httpFetch(url, { method: "GET", headers: { Accept: "application/json" } });

  if (res.status !== 200) {
    throw new Error(`Ticketmaster events failed: ${res.status} ${res.body}`);
  }

  const data = JSON.parse(res.body) as TmResponse;
  const events = data._embedded?.events ?? [];

  return events.map((e): EventResult => {
    const pr = e.priceRanges?.[0];
    const venue = e._embedded?.venues?.[0]?.name ?? null;
    return {
      id: e.id ?? "",
      name: e.name ?? "",
      url: e.url ?? "",
      startDateTime: e.dates?.start?.dateTime ?? e.dates?.start?.localDate ?? "",
      venue,
      priceRange:
        pr && typeof pr.min === "number" && typeof pr.max === "number"
          ? { min: pr.min, max: pr.max, currency: pr.currency ?? "USD" }
          : null,
    };
  });
}

export const tools: ToolDef[] = [
  {
    name: "searchEvents",
    description:
      "Search Ticketmaster Discovery v2 for events in a city between two dates. Returns name, venue, datetime, price range, and ticket URL.",
    parameters: {
      type: "object",
      properties: {
        city: { type: "string" },
        startDate: { type: "string", description: "ISO date YYYY-MM-DD" },
        endDate: { type: "string", description: "ISO date YYYY-MM-DD" },
        classification: {
          type: "string",
          description: "Optional Ticketmaster classification name (music, sports, arts & theatre, etc.)",
        },
        size: { type: "integer", minimum: 1, maximum: 200 },
      },
      required: ["city", "startDate", "endDate"],
    },
    handler: async (input) => searchEvents(input as SearchEventsInput),
  },
];
