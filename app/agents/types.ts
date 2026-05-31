export interface TripInput {
  destination: string;
  days: number;
  vibe: string;
}

export interface Pick {
  name: string;
  description: string;
  url?: string;
  bookingUrl?: string;
  address?: string;
  tags?: string[];
  meta?: Record<string, unknown>;
}

export interface AgentTrace {
  agent: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  notes?: string;
  error?: string;
}

export interface AgentResult<T = Pick[]> {
  agent: string;
  output: T;
  trace: AgentTrace;
}

export interface PlanResult {
  destination: string;
  days: number;
  vibe: string;
  itineraryMarkdown: string;
  hotels: Pick[];
  restaurants: Pick[];
  activities: Pick[];
  traces: AgentTrace[];
}
