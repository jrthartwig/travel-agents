// STUB — implemented in Prompt 4
import type { PlanResult, TripInput } from "./types";

export class TripOrchestrator {
  async run(input: TripInput): Promise<PlanResult> {
    const now = new Date().toISOString();
    return {
      destination: input.destination,
      days: input.days,
      vibe: input.vibe,
      itineraryMarkdown: `# Stub itinerary for ${input.destination}`,
      hotels: [],
      restaurants: [],
      activities: [],
      traces: [
        {
          agent: "TripOrchestrator",
          startedAt: now,
          finishedAt: now,
          durationMs: 0,
          notes: "stub",
        },
      ],
    };
  }
}
