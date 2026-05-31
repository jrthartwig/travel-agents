---
name: ticketmaster-events
description: Find live events (concerts, shows, sports) in a city via Ticketmaster Discovery v2
when_to_use: When ActivityFinder needs date-bounded events with ticket purchase URLs.
requires_env: [TICKETMASTER_API_KEY]
kind: runtime
---

# Ticketmaster Discovery v2 — events search

Wraps `https://app.ticketmaster.com/discovery/v2/events.json`.

## Auth

Query parameter `?apikey=${TICKETMASTER_API_KEY}` (NOT a header).

## Inputs / outputs

`searchEvents({ city, startDate, endDate, classification?, size? }) -> Event[]`

```ts
interface Event {
  id: string;
  name: string;
  url: string;            // ticket purchase URL
  startDateTime: string;  // ISO
  venue: string | null;
  priceRange: { min: number; max: number; currency: string } | null;
}
```

`startDate` / `endDate` are ISO date strings (`YYYY-MM-DD`). They get converted to
`startDateTime`/`endDateTime` with `T00:00:00Z` / `T23:59:59Z`.

`classification` is a free-text classification name (e.g. `"music"`, `"sports"`, `"arts & theatre"`).

## Gotchas

- Response uses `_embedded.events`. May be missing entirely if no results.
- `priceRanges` is an array; first entry is fine.
- `_embedded.venues[0].name` is the venue name; may be absent.
- `size` max is 200; default to 20 for itinerary use.
