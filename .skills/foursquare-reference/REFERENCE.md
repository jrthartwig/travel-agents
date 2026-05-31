# Foursquare Places API — distilled reference

Sources: https://docs.foursquare.com/developer/reference/place-search (Places API, June 2025)
and the deprecation notice for `api.foursquare.com/v3`.

## 1. Migration: legacy → new

| | Legacy (deprecated) | **New (use this)** |
|---|---|---|
| Base URL | `https://api.foursquare.com/v3` | `https://places-api.foursquare.com` |
| Auth | `Authorization: <APIKEY>` (no `Bearer`) | `Authorization: Bearer <token>` |
| Version header | none | **`X-Places-Api-Version: 2025-06-17`** (required) |
| Status today | **HTTP 410 Gone** on most endpoints | active |

If you see `410 Gone` or "this endpoint has been deprecated", you are hitting the legacy host.

## 2. Auth

```
Authorization: Bearer ${FOURSQUARE_API_KEY}
X-Places-Api-Version: 2025-06-17
Accept: application/json
```

The "API key" issued in the Foursquare developer console is used directly as the bearer
token — no OAuth flow.

## 3. Endpoints we use

### `GET /places/search`

Search venues by location + categories.

Query parameters used in this project:

| param | example | notes |
|---|---|---|
| `near` | `Stockholm` | free-text city |
| `fsq_category_ids` | `4bf58dd8d48988d1fa931735` | comma-separated Foundation IDs |
| `limit` | `10` | max 50 on free tier |

Other useful params: `ll` (`lat,lng`), `radius` (meters), `query` (keyword), `sort`
(`RELEVANCE` default, `DISTANCE`, `RATING`).

### Response shape (free tier)

```json
{
  "results": [
    {
      "fsq_place_id": "...",
      "name": "...",
      "latitude": 59.33,
      "longitude": 18.06,
      "location": { "formatted_address": "..." },
      "categories": [ { "name": "Hotel", "short_name": "Hotel" } ],
      "link": "/v3/places/..."
    }
  ],
  "context": { "geo_bounds": { ... } }
}
```

Build the public Foursquare URL as `https://foursquare.com${link}`.

## 4. Free vs premium fields

The default response above is **free**. Requesting any of these via `fields=...` causes
credit consumption or a **402 Payment Required** on free accounts:

- `rating`
- `price`
- `website`
- `hours`, `hours_popular`
- `tel`, `email`, `social_media`
- `description`
- `photos`
- `tips`
- `stats`

**Do not pass `fields=`** in this project — just consume the default shape.

## 5. Category taxonomy (Foundation IDs)

Foursquare uses stable hex-string category IDs (sometimes called "Foundation Category IDs").
The ones used here:

| Logical | ID | Notes |
|---|---|---|
| Hotel | `4bf58dd8d48988d1fa931735` | |
| Dining and Drinking (broad) | `4d4b7105d754a06374d81259` | parent for all restaurants/cafes/bars |
| Museum | `4bf58dd8d48988d181941735` | |
| Monument / Landmark | `4bf58dd8d48988d12d941735` | |
| Historic Site | `4deefb944765f83613cdba6e` | |
| Art Gallery | `4bf58dd8d48988d1e2931735` | |

The full taxonomy is published at the Foursquare docs site; pin specific IDs you depend on
to avoid drift.

## 6. Pagination

Use the `cursor` returned in `context.next_cursor` (when present) by passing
`?cursor=...` on the next request. We don't paginate in this project — `limit=10` is enough.

## 7. Rate limits

Free tier: documented as low single-digit RPS with a daily quota. Cache responses (this repo
uses a SHA-256 on-disk JSON cache in `data/cache/http/`).

## 8. Worked examples

### Hotel search

```bash
curl -s 'https://places-api.foursquare.com/places/search?near=Stockholm&fsq_category_ids=4bf58dd8d48988d1fa931735&limit=5' \
  -H "Authorization: Bearer $FOURSQUARE_API_KEY" \
  -H 'X-Places-Api-Version: 2025-06-17'
```

### Restaurant search

```bash
curl -s 'https://places-api.foursquare.com/places/search?near=Stockholm&fsq_category_ids=4d4b7105d754a06374d81259&limit=5' \
  -H "Authorization: Bearer $FOURSQUARE_API_KEY" \
  -H 'X-Places-Api-Version: 2025-06-17'
```

### Sights search (museums + landmarks + historic + galleries)

```bash
curl -s 'https://places-api.foursquare.com/places/search?near=Stockholm&fsq_category_ids=4bf58dd8d48988d181941735,4bf58dd8d48988d12d941735,4deefb944765f83613cdba6e,4bf58dd8d48988d1e2931735&limit=5' \
  -H "Authorization: Bearer $FOURSQUARE_API_KEY" \
  -H 'X-Places-Api-Version: 2025-06-17'
```

## 9. Gotchas

- 410 Gone → you're on the legacy host. Switch to `places-api.foursquare.com`.
- 401 → wrong auth scheme. Must be `Bearer`, NOT bare apikey, NOT `X-Apikey`.
- Missing `X-Places-Api-Version` may cause unexpected response shape.
- 402 → you requested a premium `fields=` value. Remove it.
- Some venues have `latitude/longitude: null` — guard before passing to Open-Meteo.
