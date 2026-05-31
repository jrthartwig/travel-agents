export interface TripInput {
  destination: string;
  days: number;
  vibe: string;
  startDate: string; // YYYY-MM-DD
}

export interface Pick {
  name: string;
  why: string;
  url?: string;
  address?: string;
  day?: number;
  mealSlot?: string;
  kind?: "sight" | "event";
}

export interface AgentTrace {
  agent: string;
  startedAt?: string;
  finishedAt?: string;
  durationMs: number;
  summary?: string;
  error?: string;
}

export interface AgentResult {
  agent: string;
  picks: Pick[];
  trace?: AgentTrace;
}

export interface SubAgentResult {
  picks: Pick[];
  toolCallCount: number;
}

export interface PlanResult {
  itinerary: string;
  picks: {
    hotel: Pick[];
    restaurants: Pick[];
    activities: Pick[];
  };
  traces: AgentTrace[];
}

export type SseEvent =
  | { type: "trace"; trace: AgentTrace }
  | { type: "context"; weatherDays: number; contextChars: number }
  | { type: "done"; result: PlanResult };

import type { DestinationBrief } from "@/.skills/wikivoyage-context/tools";
import type { DailyForecast } from "@/.skills/open-meteo-weather/tools";

export interface AgentContext extends TripInput {
  lat: number;
  lng: number;
  destinationBrief: DestinationBrief | null;
  weather: DailyForecast[];
}
