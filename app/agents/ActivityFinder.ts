import { toolLoop, parseStrictJson } from "@/lib/foundry";
import { tools as foursquareTools } from "@/.skills/foursquare-places/tools";
import { tools as ticketmasterTools } from "@/.skills/ticketmaster-events/tools";
import type { AgentContext, Pick, SubAgentResult } from "./types";

interface RawPick {
  name?: string;
  why?: string;
  url?: string;
  day?: number;
  kind?: string;
}

interface Response {
  picks?: RawPick[];
}

function addDays(yyyymmdd: string, n: number): string {
  const d = new Date(`${yyyymmdd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function buildSystem(target: number, days: number, vibe: string): string {
  const maxPerDay = Math.ceil(target / days);
  return `You are ActivityFinder. Pick exactly ${target} activities for a ${days}-day trip.

You have TWO tools:
- searchPlaces(category="sight") for museums, monuments, landmarks, galleries, parks (Foursquare).
- searchEvents(city, startDate, endDate) for ticketed live events (Ticketmaster).

Strategy:
1. Call searchEvents ONCE for the trip date range to see what is on.
2. CRITICAL: If searchEvents returns an empty list on the FIRST call, do NOT retry it with different params. Accept that this city has no ticketed events and fill all ${target} picks from sight results instead.
3. Call searchPlaces for sights. Refine with a second searchPlaces call only if the first returns too few results or you need a different angle for the vibe.
4. The trip SHOULD include at least one event when Ticketmaster has results; it MUST NOT include events when Ticketmaster is empty.

Selection rules:
- Every activity MUST have a "day" (1..${days}). Distinct day values MUST be >= ${days}.
- No day may appear more than ${maxPerDay} times. Spread evenly.
- Every pick MUST have a unique "name" — no duplicates.
- Set "kind" to "sight" or "event" matching its source tool.
- Vibe-aware selection for vibe="${vibe}":
  * "Foodie" → food halls, market tours, cooking events alongside classic sights.
  * "Culture" → museums, galleries, theaters, opera, historic sites.
  * "Outdoorsy" → parks, trails, archipelago tours, outdoor markets, viewpoints. Skip museums and indoor sights UNLESS that day's precip > 60% (use the weather summary provided).
  * "Chill" → cafes, public baths, parks, low-key venues; avoid crowded must-see queues.
  * Other → balanced picks matching the mood.

Output schema:
{
  "picks": [
    { "name": string, "why": string, "url": string, "day": integer (1..${days}), "kind": "sight"|"event" }
  ]
}

The picks array MUST have length ${target}.

Respond with ONLY valid JSON matching the schema above. No prose, no markdown, no explanations. The picks array length must match exactly.`;
}

export class ActivityFinder {
  async run(ctx: AgentContext): Promise<SubAgentResult> {
    const target = ctx.days * 2;
    const lastDate = ctx.weather[ctx.weather.length - 1]?.date ?? addDays(ctx.startDate, ctx.days - 1);
    const weatherSummary =
      ctx.weather.length > 0
        ? ctx.weather
            .map(
              (w, i) =>
                `Day ${i + 1} (${w.date}): ${w.condition}, ${Math.round(w.high)}/${Math.round(w.low)}°C, precip ${w.precipitationProbability}%`,
            )
            .join("\n")
        : "no forecast available";

    const userPrompt =
      `Find ${target} ${ctx.vibe}-vibe activities for a ${ctx.days}-day trip to ${ctx.destination}.\n\n` +
      `Trip dates: ${ctx.startDate} to ${lastDate}. ` +
      `Use these exact dates when calling searchEvents — do not invent other dates.\n\n` +
      `Per-day weather:\n${weatherSummary}\n\n` +
      `Spread picks across days 1 through ${ctx.days}, no duplicate names, keep the ${ctx.vibe} vibe.`;

    const { finalAnswer, toolCallCount } = await toolLoop({
      agent: "ActivityFinder",
      systemPrompt: buildSystem(target, ctx.days, ctx.vibe),
      userPrompt,
      tools: [...foursquareTools, ...ticketmasterTools],
      maxToolCalls: 6,
    });

    const parsed = parseStrictJson<Response>("ActivityFinder", finalAnswer);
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
      const kind: "sight" | "event" = p.kind === "event" ? "event" : "sight";
      return {
        name: p.name!,
        why: p.why ?? (kind === "event" ? "Live event" : "Sight"),
        url: p.url,
        day,
        kind,
      };
    });

    return { picks, toolCallCount };
  }
}
