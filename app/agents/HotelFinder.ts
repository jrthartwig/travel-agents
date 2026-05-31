import { searchPlaces } from "@/.skills/foursquare-places/tools";
import type { AgentContext, Pick } from "./types";

export class HotelFinder {
  async run(ctx: AgentContext): Promise<Pick[]> {
    const places = await searchPlaces({ city: ctx.destination, category: "hotel", limit: 5 });
    return places.slice(0, 3).map(
      (p): Pick => ({
        name: p.name,
        why: p.categories[0] ?? "Hotel",
        url: p.url ?? undefined,
        address: p.address ?? undefined,
      }),
    );
  }
}
