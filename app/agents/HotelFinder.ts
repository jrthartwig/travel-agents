import { toolLoop, parseStrictJson } from "@/lib/foundry";
import { tools as foursquareTools } from "@/.skills/foursquare-places/tools";
import type { AgentContext, Pick, SubAgentResult } from "./types";

interface RawPick {
  name?: string;
  why?: string;
  url?: string;
  address?: string;
}

interface Response {
  picks?: RawPick[];
}

const SYSTEM = `You are HotelFinder. Pick exactly ONE hotel in the destination city.

Use the searchPlaces tool with category="hotel" to get candidates.

Pick criteria (in priority order):
1. Name recognition / reputation
2. Central location (proximity to typical tourist core)
3. Vibe match for the trip

Output schema:
{
  "picks": [
    { "name": string, "why": string, "url": string, "address": string }
  ]
}

The picks array MUST have length 1.

Respond with ONLY valid JSON matching the schema above. No prose, no markdown, no explanations. The picks array length must match exactly.`;

export class HotelFinder {
  async run(ctx: AgentContext): Promise<SubAgentResult> {
    const userPrompt =
      `Destination: ${ctx.destination}\n` +
      `Trip length: ${ctx.days} days\n` +
      `Vibe: ${ctx.vibe}\n\n` +
      `Pick the single best hotel for a ${ctx.vibe}-vibe traveler in ${ctx.destination}. ` +
      `Justify with name recognition + central location + vibe match.`;

    const { finalAnswer, toolCallCount } = await toolLoop({
      agent: "HotelFinder",
      systemPrompt: SYSTEM,
      userPrompt,
      tools: foursquareTools,
      maxToolCalls: 4,
    });

    const parsed = parseStrictJson<Response>("HotelFinder", finalAnswer);
    const raw = Array.isArray(parsed.picks) ? parsed.picks : [];
    const picks: Pick[] = raw
      .filter((p) => typeof p?.name === "string" && p.name.length > 0)
      .slice(0, 1)
      .map((p) => ({
        name: p.name!,
        why: p.why ?? "Recommended hotel",
        url: p.url,
        address: p.address,
      }));

    return { picks, toolCallCount };
  }
}
