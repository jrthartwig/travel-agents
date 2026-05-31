// STUB — implemented in Prompt 4
import type { AgentResult, Pick, TripInput } from "./types";

export class ActivityFinder {
  async run(input: TripInput): Promise<AgentResult<Pick[]>> {
    const now = new Date().toISOString();
    return {
      agent: "ActivityFinder",
      output: [],
      trace: {
        agent: "ActivityFinder",
        startedAt: now,
        finishedAt: now,
        durationMs: 0,
        notes: `stub for ${input.destination}`,
      },
    };
  }
}
