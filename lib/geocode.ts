import { httpFetch } from "./http";

export interface GeocodeResult {
  lat: number;
  lng: number;
}

interface NominatimResult {
  lat?: string;
  lon?: string;
}

export async function geocode(query: string): Promise<GeocodeResult> {
  const ua = process.env.NOMINATIM_USER_AGENT ?? "travel-agent-2/0.1";
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
  const res = await httpFetch(url, {
    method: "GET",
    headers: { "User-Agent": ua, Accept: "application/json" },
  });
  if (res.status !== 200) {
    throw new Error(`Nominatim geocode failed: ${res.status} ${res.body}`);
  }
  const arr = JSON.parse(res.body) as NominatimResult[];
  if (!Array.isArray(arr) || arr.length === 0) {
    throw new Error(`Nominatim geocode: no result for '${query}'`);
  }
  const lat = parseFloat(arr[0].lat ?? "");
  const lng = parseFloat(arr[0].lon ?? "");
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new Error(`Nominatim geocode: invalid lat/lng for '${query}'`);
  }
  return { lat, lng };
}
