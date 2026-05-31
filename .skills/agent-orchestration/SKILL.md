---
name: agent-orchestration
description: Guidance-only skill describing the orchestrator → sub-agent pattern used in this app
when_to_use: Read at design time (build-time agents) and loaded as system-prompt context for the runtime TripOrchestrator. No tools.
requires_env: []
kind: runtime
---

# Orchestrator → sub-agent pattern

The `TripOrchestrator` runs a fan-out / aggregate pattern:

1. **Plan.** Parse the natural-language travel request into structured `TripInput`
   (`destination`, `days`, `vibe`).
2. **Fan out in parallel.** Kick off `HotelFinder`, `RestaurantFinder`, `ActivityFinder`
   concurrently with `Promise.allSettled` — partial failures must not kill the whole run.
3. **Enrich.** Call `wikivoyage-context.getDestinationBrief` and (once the first hotel
   gives us coordinates) `open-meteo-weather.getForecast` in parallel.
4. **Aggregate.** Merge results into a single `PlanResult` and pass to
   `itinerary-format.formatItinerary` for the final Markdown.

## Partial-failure handling

- Each sub-agent's `AgentResult` carries an `AgentTrace` with optional `error`.
- If a sub-agent throws, capture the message into `trace.error`, return an empty `output`,
  and **continue** rendering the itinerary — just with a gap for that section.
- The trace array is always returned to the client so the UI can show what failed.

## Tool-call budgets

- Each sub-agent makes **at most one** outbound API call per provider per run.
- The orchestrator never calls sub-agent tools directly — it invokes the sub-agent's
  `run(input)` method, which encapsulates skill use.
- Open-Meteo and Wikivoyage requests run **after** Foursquare so coordinates / brief can
  be passed; they do not block sub-agent fan-out.

## Aggregation strategy

- `hotels`: take top 3 from `HotelFinder`.
- `restaurants`: take up to `days * 2` and let the formatter distribute.
- `activities`: merge Foursquare sights + Ticketmaster events; events get their own
  `Tonight:` line per day.
- The orchestrator does **not** re-rank or filter — sub-agents are responsible for
  returning their best picks.
