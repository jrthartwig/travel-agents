---
name: foursquare-places
description: Search hotels, restaurants, and sights via the new Foursquare Places API
when_to_use: When you need real venues with names, addresses, coordinates, and links — for HotelFinder, RestaurantFinder, and the sight-based portion of ActivityFinder.
requires_env: [FOURSQUARE_API_KEY]
kind: runtime
---

# Foursquare Places (search)

Search for venues by city + category. Wraps the **new** Foursquare Places API at
`https://places-api.foursquare.com/places/search`.

## Critical migration notes

- The legacy host `api.foursquare.com/v3/...` returns **HTTP 410 Gone**. Do NOT use it.
- Auth header: `Authorization: Bearer ${FOURSQUARE_API_KEY}` (NOT `X-Apikey`, NOT `apikey=`).
- Required header: `X-Places-Api-Version: 2025-06-17`.

## Free vs premium fields

The free tier returns: `fsq_place_id`, `name`, `latitude`, `longitude`,
`location.formatted_address`, `categories[]`, `link`.

Do **NOT** pass a `fields=` query that requests `rating`, `price`, `website`, `hours`,
`tel`, `description`, `photos`, etc. — these are **premium** fields that either consume
credits or 402 on the free tier. Stick to the default response shape.

## Categories used

| Logical | Foundation IDs |
|---|---|
| `hotel` | `4bf58dd8d48988d1fa931735` |
| `restaurant` | `4d4b7105d754a06374d81259` (Dining and Drinking, broad) |
| `sight` | `4bf58dd8d48988d181941735,4bf58dd8d48988d12d941735,4deefb944765f83613cdba6e,4bf58dd8d48988d1e2931735` (museums, monuments/landmarks, historic sites, art galleries) |

## Inputs / outputs

`searchPlaces({ city: string, category: 'hotel'|'restaurant'|'sight', limit?: number }) -> Place[]`

```ts
interface Place {
  fsq_id: string;
  name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  categories: string[];
  url: string | null; // `https://foursquare.com${link}` if link returned
}
```

## Gotchas

- `near` accepts a free-text city name (e.g. `"Stockholm"`).
- `limit` max is 50 per request on the free tier.
- Coordinates may be `null` for some entries — downstream code must handle.
- The `link` field is a path beginning with `/`. Prepend `https://foursquare.com`.
