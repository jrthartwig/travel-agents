import { toolLoop, parseStrictJson } from "@/lib/foundry";
import { tools as foursquareTools } from "@/.skills/foursquare-places/tools";
import type { AgentContext, Pick, SubAgentResult } from "./types";

interface RawPick {
  name?: string;
  why?: string;
  url?: string;
  address?: string;
  mealSlot?: string;
  day?: number;
}

interface Response {
  picks?: RawPick[];
}

function buildSystem(target: number, days: number): string {
  const maxPerDay = Math.ceil(target / days);
  return `You are RestaurantFinder. Pick exactly ${target} restaurants for a ${days}-day trip.

Use the searchPlaces tool with category="restaurant" to gather candidates. You may call it more than once with different limits if needed.

Selection rules:
- Spread picks across all ${days} days. Distinct "day" values MUST be >= ${days} (i.e. every day gets at least one).
- No day may appear more than ${maxPerDay} times.
- Every pick MUST have a unique "name" (no duplicates).
- Mix mealSlot values: "lunch" and "dinner" (also "brunch" if you like).
- Mix cuisines/categories for variety.
- Vibe-aware bias:
  * "Foodie" → acclaimed / iconic / locally-loved places
  * "Budget" → casual, cheap eats, street food, fast-casual
  * "Luxury" → Michelin, fine dining, tasting menus
  * Other vibes → balanced selection that matches the mood

Output schema:
{
  "picks": [
    { "name": string, "why": string, "url": string, "address": string, "mealSlot": "lunch"|"dinner"|"brunch", "day": integer (1..${days}) }
  ]
}

The picks array MUST have length ${target}.

Respond with ONLY valid JSON matching the schema above. No prose, no markdown, no explanations. The picks array length must match exactly.`;
}

export class RestaurantFinder {
  async run(ctx: AgentContext): Promise<SubAgentResult> {
    const target = ctx.days * 2;
    const userPrompt =
      `Find ${target} ${ctx.vibe}-vibe restaurants for a ${ctx.days}-day trip to ${ctx.destination}.\n\n` +
      `Spread them across days 1 through ${ctx.days}, with a mix of lunch and dinner. ` +
      `Keep the ${ctx.vibe} vibe front-of-mind: ${vibeHint(ctx.vibe)}.`;

    const { finalAnswer, toolCallCount } = await toolLoop({
      agent: "RestaurantFinder",
      systemPrompt: buildSystem(target, ctx.days),
      userPrompt,
      tools: foursquareTools,
      maxToolCalls: 4,
    });

    const parsed = parseStrictJson<Response>("RestaurantFinder", finalAnswer);
    const raw = Array.isArray(parsed.picks) ? parsed.picks : [];

    const seen = new Set<string>();
    const dedup: RawPick[] = [];
    for (const p of raw) {
      if (typeof p?.name !== "string" || p.name.length === 0) continue;
      const key = p.name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      dedup.push(p);
    }

    const picks: Pick[] = dedup.slice(0, target).map((p, i): Pick => {
      const day =
        typeof p.day === "number" && p.day >= 1 && p.day <= ctx.days
          ? p.day
          : (i % ctx.days) + 1;
      const slot = p.mealSlot === "lunch" || p.mealSlot === "dinner" || p.mealSlot === "brunch"
        ? p.mealSlot
        : i % 2 === 0
          ? "lunch"
          : "dinner";
      return {
        name: p.name!,
        why: p.why ?? "Recommended restaurant",
        url: p.url,
        address: p.address,
        mealSlot: slot,
        day,
      };
    });

    return { picks, toolCallCount };
  }
}

function vibeHint(vibe: string): string {
  switch (vibe) {
    case "Foodie":
      return "acclaimed and iconic places locals rave about";
    case "Budget":
      return "casual, cheap eats and street food";
    case "Luxury":
      return "Michelin-starred and fine dining";
    default:
      return `places that match the ${vibe} mood`;
  }
}
