import { geocode } from "@/lib/geocode";
import { getDestinationBrief } from "@/.skills/wikivoyage-context/tools";
import { getForecast, type DailyForecast } from "@/.skills/open-meteo-weather/tools";
import { formatItinerary } from "@/.skills/itinerary-format/tools";
import { HotelFinder } from "./HotelFinder";
import { RestaurantFinder } from "./RestaurantFinder";
import { ActivityFinder } from "./ActivityFinder";
import type {
  AgentContext,
  AgentTrace,
  Pick,
  PlanResult,
  TripInput,
} from "./types";
import type { DestinationBrief } from "@/.skills/wikivoyage-context/tools";

const FALLBACK = { lat: 59.3293, lng: 18.0686 }; // Stockholm
const FALLBACK_NAME = "Stockholm";

type TraceFn = <T>(agent: string, fn: () => Promise<T>) => Promise<T>;

interface OrchestratorOptions {
  onTrace?: (trace: AgentTrace) => void;
  onContext?: (info: { weatherDays: number; contextChars: number }) => void;
}

function makeTraced(
  collected: AgentTrace[],
  onTrace?: (t: AgentTrace) => void,
): TraceFn {
  return async function traced<T>(agent: string, fn: () => Promise<T>): Promise<T> {
    const startedAt = new Date().toISOString();
    const t0 = Date.now();
    try {
      const value = await fn();
      const finishedAt = new Date().toISOString();
      const trace: AgentTrace = {
        agent,
        startedAt,
        finishedAt,
        durationMs: Math.max(1, Date.now() - t0),
        summary: summarize(agent, value),
      };
      collected.push(trace);
      onTrace?.(trace);
      return value;
    } catch (err) {
      const finishedAt = new Date().toISOString();
      const msg = err instanceof Error ? err.message : String(err);
      const trace: AgentTrace = {
        agent,
        startedAt,
        finishedAt,
        durationMs: Math.max(1, Date.now() - t0),
        error: msg,
        summary: `failed: ${msg}`,
      };
      collected.push(trace);
      onTrace?.(trace);
      throw err;
    }
  };
}

function summarize(agent: string, value: unknown): string {
  if (Array.isArray(value)) return `${value.length} items`;
  if (agent === "geocode" && value && typeof value === "object") {
    const v = value as { lat?: number; lng?: number };
    return `lat=${v.lat?.toFixed(3)} lng=${v.lng?.toFixed(3)}`;
  }
  if (agent === "wikivoyage-context" && value && typeof value === "object") {
    const v = value as DestinationBrief;
    return `${v.extract.length} chars · ${v.neighborhoods.length} neighborhoods`;
  }
  return "ok";
}

async function runSubagent(
  agent: string,
  runFn: () => Promise<{ picks: Pick[]; toolCallCount: number }>,
  collected: AgentTrace[],
  onTrace?: (t: AgentTrace) => void,
  expected?: number,
): Promise<Pick[]> {
  const startedAt = new Date().toISOString();
  const t0 = Date.now();
  try {
    const { picks, toolCallCount } = await runFn();
    const shortfall =
      typeof expected === "number" && picks.length < expected
        ? ` (expected ${expected})`
        : "";
    const trace: AgentTrace = {
      agent,
      startedAt,
      finishedAt: new Date().toISOString(),
      durationMs: Math.max(1, Date.now() - t0),
      summary: `picks=${picks.length}${shortfall} · tools=${toolCallCount}`,
    };
    collected.push(trace);
    onTrace?.(trace);
    return picks;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const trace: AgentTrace = {
      agent,
      startedAt,
      finishedAt: new Date().toISOString(),
      durationMs: Math.max(1, Date.now() - t0),
      error: msg,
      summary: `failed: ${msg}`,
    };
    collected.push(trace);
    onTrace?.(trace);
    return [];
  }
}

export class TripOrchestrator {
  async run(input: TripInput, opts: OrchestratorOptions = {}): Promise<PlanResult> {
    const traces: AgentTrace[] = [];
    const traced = makeTraced(traces, opts.onTrace);

    // --- Step A: geocode FIRST, sequentially ---
    let lat: number = NaN;
    let lng: number = NaN;
    try {
      const g = await traced("geocode", () => geocode(input.destination));
      lat = g.lat;
      lng = g.lng;
    } catch {
      // trace already captured; fall through to fallback
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      lat = FALLBACK.lat;
      lng = FALLBACK.lng;
    }

    // --- Step B: enrichment, parallel, AFTER geocode ---
    const briefP = traced("wikivoyage-context", () =>
      getDestinationBrief({ city: input.destination }),
    ).catch(() => null);
    const weatherP = traced("open-meteo-weather", () =>
      getForecast({ lat, lng, days: input.days, startDate: input.startDate }),
    ).catch((): DailyForecast[] => []);
    const [destinationBrief, weather] = await Promise.all([briefP, weatherP]);

    opts.onContext?.({
      weatherDays: weather.length,
      contextChars: destinationBrief?.extract?.length ?? 0,
    });

    // --- Step C: sub-agent fan-out, parallel ---
    const ctx: AgentContext = {
      ...input,
      destinationBrief,
      weather,
      lat,
      lng,
    };
    // Defensive: ensure spread captured all four fields
    if (!ctx.destination || !ctx.days || !ctx.vibe || !ctx.startDate) {
      throw new Error(
        `TripOrchestrator: missing field in ctx after spread: ${JSON.stringify({
          destination: ctx.destination,
          days: ctx.days,
          vibe: ctx.vibe,
          startDate: ctx.startDate,
        })}`,
      );
    }

    const [hotelPicks, restaurantPicks, activityPicks] = await Promise.all([
      runSubagent("HotelFinder", () => new HotelFinder().run(ctx), traces, opts.onTrace, 1),
      runSubagent(
        "RestaurantFinder",
        () => new RestaurantFinder().run(ctx),
        traces,
        opts.onTrace,
        input.days * 2,
      ),
      runSubagent(
        "ActivityFinder",
        () => new ActivityFinder().run(ctx),
        traces,
        opts.onTrace,
        input.days * 2,
      ),
    ]);

    // --- Step D: aggregate ---
    const picks = {
      hotel: hotelPicks ?? [],
      restaurants: restaurantPicks ?? [],
      activities: activityPicks ?? [],
    };

    const itinerary = formatItinerary({
      destination: input.destination,
      days: input.days,
      vibe: input.vibe,
      startDate: input.startDate,
      picks,
      weather,
    });

    return { itinerary, picks, traces };
  }
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}
