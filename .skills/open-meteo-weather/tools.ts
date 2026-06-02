import { httpFetch } from "@/lib/http";
import type { ToolDef } from "@/app/agents/skills/types";

export interface GetForecastInput {
  lat: number;
  lng: number;
  days: number;
  startDate?: string; // YYYY-MM-DD; if provided, forecast spans [startDate, startDate+days-1]
}

export interface DailyForecast {
  date: string;
  high: number;
  low: number;
  precipitationProbability: number;
  weatherCode: number;
  condition: string;
}

interface OpenMeteoResponse {
  daily?: {
    time?: string[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    precipitation_probability_max?: number[];
    weathercode?: number[];
  };
}

const WMO: Record<number, string> = {
  0: "Clear",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Depositing rime fog",
  51: "Light drizzle",
  53: "Moderate drizzle",
  55: "Dense drizzle",
  61: "Light rain",
  63: "Moderate rain",
  65: "Heavy rain",
  71: "Light snow",
  73: "Moderate snow",
  75: "Heavy snow",
  80: "Rain showers",
  81: "Heavy rain showers",
  82: "Violent rain showers",
  95: "Thunderstorm",
};

function describe(code: number): string {
  return WMO[code] ?? `WMO ${code}`;
}

function addDays(yyyymmdd: string, n: number): string {
  const d = new Date(`${yyyymmdd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export async function getForecast(input: GetForecastInput): Promise<DailyForecast[]> {
  const { lat, lng, days, startDate } = input;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new Error(`getForecast called with invalid coords: lat=${lat} lng=${lng}`);
  }
  const forecastDays = Math.min(Math.max(days, 1), 16);

  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lng),
    daily: "temperature_2m_max,temperature_2m_min,precipitation_probability_max,weathercode",
    timezone: "auto",
  });

  if (startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
    params.set("start_date", startDate);
    params.set("end_date", addDays(startDate, forecastDays - 1));
  } else {
    params.set("forecast_days", String(forecastDays));
  }

  const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;

  const res = await httpFetch(url, { method: "GET", headers: { Accept: "application/json" } });
  if (res.status !== 200) {
    // Open-Meteo returns 400 when start_date is outside its supported range
    // (more than ~92 days in the past or beyond the forecast horizon). Treat
    // that as "no forecast available" so the itinerary still renders with
    // dates derived from startDate alone.
    if (startDate && res.status === 400) return [];
    throw new Error(`Open-Meteo forecast failed: ${res.status} ${res.body}`);
  }

  const data = JSON.parse(res.body) as OpenMeteoResponse;
  const d = data.daily;
  if (!d?.time) return [];

  return d.time.map((date, i): DailyForecast => {
    const code = d.weathercode?.[i] ?? 0;
    return {
      date,
      high: d.temperature_2m_max?.[i] ?? NaN,
      low: d.temperature_2m_min?.[i] ?? NaN,
      precipitationProbability: d.precipitation_probability_max?.[i] ?? 0,
      weatherCode: code,
      condition: describe(code),
    };
  });
}

export const tools: ToolDef[] = [
  {
    name: "getForecast",
    description:
      "Get a daily weather forecast for a lat/lng location from Open-Meteo. Returns high, low, precipitation probability, and condition per day.",
    parameters: {
      type: "object",
      properties: {
        lat: { type: "number" },
        lng: { type: "number" },
        days: { type: "integer", minimum: 1, maximum: 16 },
        startDate: {
          type: "string",
          description: "Optional ISO date YYYY-MM-DD for the first day of the forecast",
        },
      },
      required: ["lat", "lng", "days"],
    },
    handler: async (input) => getForecast(input as GetForecastInput),
  },
];
