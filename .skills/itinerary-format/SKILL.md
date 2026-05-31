---
name: itinerary-format
description: Pure formatter that turns picks + weather + events into day-by-day Markdown
when_to_use: After all sub-agents have returned. Produces the final itinerary string for the UI.
requires_env: []
kind: runtime
---

# Itinerary formatter

No network. Pure function over the aggregated picks + weather + events.

## Inputs / outputs

`formatItinerary({ destination, days, vibe, picks, weather?, events? }) -> string` (Markdown)

```ts
interface FormatItineraryInput {
  destination: string;
  days: number;
  vibe: string;
  picks: {
    hotels: Pick[];        // 1–3 entries
    restaurants: Pick[];   // distributed across days
    activities: Pick[];    // distributed across days
  };
  weather?: DailyForecast[];
  events?: EventResult[];
}
```

Each `Pick` is `{ name, description, url?, bookingUrl?, address?, ... }` from
`app/agents/types.ts`.

## Output structure

```
# {days}-Day {vibe} Itinerary for {destination}

## Where to stay
- [Hotel name](bookingUrl) — address

## Day 1 — {weather header if available}
**Eat:** [restaurant](url) — address
**Do:** [activity](url) — address
**Tonight:** [event name](ticketUrl) — venue, time, price

## Cost summary
- Estimated event spend: …
```

## Distribution rule

- Round-robin restaurants and activities across days (`picks[i] -> day (i % days)`).
- One restaurant + one activity per day if available; surplus stacked into earlier days.
- Hotels rendered once in the header section.
