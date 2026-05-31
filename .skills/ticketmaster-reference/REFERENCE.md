# Ticketmaster Discovery API v2 — distilled reference

Source: https://developer.ticketmaster.com/products-and-docs/apis/discovery-api/v2/

## 1. Base URL & auth

```
https://app.ticketmaster.com/discovery/v2
```

Auth is a query parameter, not a header:

```
?apikey=${TICKETMASTER_API_KEY}
```

(The "Consumer Key" from the developer portal.)

## 2. Endpoint we use: `GET /events.json`

### Query parameters used in this project

| param | example | notes |
|---|---|---|
| `apikey` | `xxxx` | required |
| `city` | `Stockholm` | free-text city |
| `startDateTime` | `2026-06-01T00:00:00Z` | ISO 8601 UTC, must end in `Z` |
| `endDateTime` | `2026-06-04T23:59:59Z` | ISO 8601 UTC |
| `classificationName` | `music` | optional; also `sports`, `arts & theatre`, `family`, `film` |
| `size` | `20` | default 20, max 200 |

### Other useful params

- `keyword` — free-text search
- `countryCode` — ISO 2-letter (helps disambiguate cities)
- `latlong` + `radius` + `unit=km|miles`
- `sort` — `date,asc` | `date,desc` | `relevance,desc` | `distance,asc`

## 3. Response shape

```json
{
  "_embedded": {
    "events": [
      {
        "id": "...",
        "name": "...",
        "url": "https://www.ticketmaster.com/event/...",
        "dates": {
          "start": {
            "localDate": "2026-06-02",
            "localTime": "20:00:00",
            "dateTime": "2026-06-02T18:00:00Z"
          }
        },
        "priceRanges": [
          { "type": "standard", "currency": "SEK", "min": 450.0, "max": 1200.0 }
        ],
        "_embedded": {
          "venues": [ { "name": "Avicii Arena", "city": { "name": "Stockholm" } } ]
        }
      }
    ]
  },
  "page": { "size": 20, "totalElements": 42, "totalPages": 3, "number": 0 }
}
```

**`_embedded` may be entirely absent** if no events match — always guard with optional chaining.

## 4. Pagination

`page.totalPages` + `?page=N` (0-indexed). Not used in this project.

## 5. Rate limits

5 req/sec per key, ~5000 req/day on free tier. Cache responses.

## 6. Worked examples

### Stockholm events in a date window

```bash
curl -s "https://app.ticketmaster.com/discovery/v2/events.json?apikey=$TICKETMASTER_API_KEY&city=Stockholm&startDateTime=2026-06-01T00:00:00Z&endDateTime=2026-06-04T23:59:59Z&size=10"
```

### Filter by classification

```bash
curl -s "https://app.ticketmaster.com/discovery/v2/events.json?apikey=$TICKETMASTER_API_KEY&city=Stockholm&classificationName=music&startDateTime=2026-06-01T00:00:00Z&endDateTime=2026-06-04T23:59:59Z"
```

### Keyword search

```bash
curl -s "https://app.ticketmaster.com/discovery/v2/events.json?apikey=$TICKETMASTER_API_KEY&keyword=ABBA&size=5"
```

## 7. Gotchas

- Dates **must include the `Z` suffix** (UTC) — local timezone strings 400.
- `_embedded.events` can be missing entirely → return `[]`.
- `priceRanges` is optional and per-event; for itinerary cost estimates, fall back to "TBD".
- The ticket purchase URL is `event.url`, not anything under `_embedded`.
- City matching is fuzzy; for high precision combine `city` + `countryCode`.
