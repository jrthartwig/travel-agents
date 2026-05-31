import { tools as foursquareTools } from "@/.skills/foursquare-places/tools";
import { tools as ticketmasterTools } from "@/.skills/ticketmaster-events/tools";
import { tools as openMeteoTools } from "@/.skills/open-meteo-weather/tools";
import { tools as wikivoyageTools } from "@/.skills/wikivoyage-context/tools";
import { tools as itineraryFormatTools } from "@/.skills/itinerary-format/tools";
import type { ToolDef } from "./types";

// Maps skill folder name -> runtime tool exports.
// Reference skills and guidance-only skills (e.g. agent-orchestration) are absent here.
export const runtimeToolRegistry: Record<string, ToolDef[]> = {
  "foursquare-places": foursquareTools,
  "ticketmaster-events": ticketmasterTools,
  "open-meteo-weather": openMeteoTools,
  "wikivoyage-context": wikivoyageTools,
  "itinerary-format": itineraryFormatTools,
};
