import { searchPlaces } from "@/.skills/foursquare-places/tools";
import type { AgentContext, Pick } from "./types";

const SLOTS = ["lunch", "dinner"];

export class RestaurantFinder {
  async run(ctx: AgentContext): Promise<Pick[]> {
    const need = Math.max(ctx.days * 2, 4);
    const places = await searchPlaces({
      city: ctx.destination,
      category: "restaurant",
      limit: Math.min(need + 2, 20),
    });
    const vibeNote = ctx.vibe ? ` (${ctx.vibe} pick)` : "";
    return places.slice(0, need).map(
      (p, i): Pick => ({
        name: p.name,
        why: `${p.categories[0] ?? "Restaurant"}${vibeNote}`,
        url: p.url ?? undefined,
        address: p.address ?? undefined,
        day: Math.floor(i / 2) + 1,
        mealSlot: SLOTS[i % 2],
      }),
    );
  }
}
