import { httpFetch } from "@/lib/http";
import type { ToolDef } from "@/app/agents/skills/types";

export type Category = "hotel" | "restaurant" | "sight";

const CATEGORY_IDS: Record<Category, string> = {
  hotel: "4bf58dd8d48988d1fa931735",
  restaurant: "4d4b7105d754a06374d81259",
  sight:
    "4bf58dd8d48988d181941735,4bf58dd8d48988d12d941735,4deefb944765f83613cdba6e,4bf58dd8d48988d1e2931735",
};

export interface SearchPlacesInput {
  city: string;
  category: Category;
  limit?: number;
}

export interface Place {
  fsq_id: string;
  name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  categories: string[];
  url: string | null;
}

interface FoursquareCategory {
  name?: string;
  short_name?: string;
}

interface FoursquareLocation {
  formatted_address?: string;
}

interface FoursquarePlace {
  fsq_place_id?: string;
  fsq_id?: string;
  name?: string;
  latitude?: number;
  longitude?: number;
  location?: FoursquareLocation;
  categories?: FoursquareCategory[];
  link?: string;
}

interface FoursquareSearchResponse {
  results?: FoursquarePlace[];
}

export async function searchPlaces(input: SearchPlacesInput): Promise<Place[]> {
  const apiKey = process.env.FOURSQUARE_API_KEY;
  if (!apiKey) throw new Error("FOURSQUARE_API_KEY is not set");

  const limit = Math.min(Math.max(input.limit ?? 10, 1), 50);
  const params = new URLSearchParams({
    near: input.city,
    fsq_category_ids: CATEGORY_IDS[input.category],
    limit: String(limit),
  });
  const url = `https://places-api.foursquare.com/places/search?${params.toString()}`;

  const res = await httpFetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "X-Places-Api-Version": "2025-06-17",
      Accept: "application/json",
    },
  });

  if (res.status !== 200) {
    throw new Error(`Foursquare search failed: ${res.status} ${res.body}`);
  }

  const data = JSON.parse(res.body) as FoursquareSearchResponse;
  const results = data.results ?? [];

  return results.map((r): Place => {
    const link = typeof r.link === "string" && r.link.length > 0 ? r.link : null;
    return {
      fsq_id: r.fsq_place_id ?? r.fsq_id ?? "",
      name: r.name ?? "",
      address: r.location?.formatted_address ?? null,
      lat: typeof r.latitude === "number" ? r.latitude : null,
      lng: typeof r.longitude === "number" ? r.longitude : null,
      categories: (r.categories ?? []).map((c) => c.name ?? c.short_name ?? "").filter(Boolean),
      url: link ? `https://foursquare.com${link}` : null,
    };
  });
}

export const tools: ToolDef[] = [
  {
    name: "searchPlaces",
    description:
      "Search Foursquare Places for hotels, restaurants, or sights near a city. Returns names, addresses, coordinates, and foursquare.com URLs.",
    parameters: {
      type: "object",
      properties: {
        city: { type: "string", description: "Free-text city name, e.g. 'Stockholm'" },
        category: {
          type: "string",
          enum: ["hotel", "restaurant", "sight"],
          description: "Logical category to map to Foursquare Foundation IDs",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 50,
          description: "Max results to return (default 10)",
        },
      },
      required: ["city", "category"],
    },
    handler: async (input) => searchPlaces(input as SearchPlacesInput),
  },
];
