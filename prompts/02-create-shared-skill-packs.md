## 2. Create the shared skill packs
**Send to:** default GHCP agent

Create skill packs under `.skills/`. Each is a folder with:
- `SKILL.md` -- YAML frontmatter (`name`, `description`, `when_to_use`, `requires_env`, `kind: 'runtime' | 'reference'`) + a body explaining intent, inputs, outputs.
- For runtime skills: `tools.ts` exporting typed tool functions the runtime can register with Foundry as tool-calls.
- For reference skills: a `REFERENCE.md` with the distilled API docs -- base URL, auth, key endpoints we actually use, request/response shapes, category IDs / magic strings, pagination, rate limits, gotchas, and 2-3 worked `curl` examples. Pulled from the official docs but trimmed to what this project needs.

Skills must be usable two ways: (1) referenced by name from `.github/agents/*.md` instructions -- build-time agents read SKILL.md + REFERENCE.md before writing code; (2) loaded at runtime by `app/agents/skills/loader.ts` which parses frontmatter, injects runtime SKILL.md body as a system-prompt fragment, and auto-registers `tools.ts` exports. The loader ignores reference skills.

**Runtime skills to create:**
1. `.skills/foursquare-places/` -- `searchPlaces({ city, category: 'hotel'|'restaurant'|'sight', filters? }) -> Place[]`. Wraps the **new** Foursquare Places API (`https://places-api.foursquare.com/places/search`). **Auth:** header `Authorization: Bearer $FOURSQUARE_API_KEY`. **Required header:** `X-Places-Api-Version: 2025-06-17`. The legacy `api.foursquare.com/v3/...` endpoint returns HTTP 410 -- do NOT use it. Query params: `near` (city), `fsq_category_ids` (comma-separated Foundation IDs), `limit`. **Do NOT pass `fields=` with `rating`/`price`/`website`** -- those are PREMIUM fields that consume credits and 402 on the free tier. Use only the basic free response: `fsq_place_id`, `name`, `latitude`, `longitude`, `location.formatted_address`, `categories[]`, `link`. Build the venue URL as `https://foursquare.com{link}`. Category IDs to use: hotel=`4bf58dd8d48988d1fa931735`, restaurant=`4d4b7105d754a06374d81259`, sight=`4bf58dd8d48988d181941735,4bf58dd8d48988d12d941735,4deefb944765f83613cdba6e,4bf58dd8d48988d1e2931735`. Return `{ fsq_id, name, address, lat, lng, categories, url }`.
2. `.skills/ticketmaster-events/` -- `searchEvents({ city, startDate, endDate, classification? })`. Wraps Ticketmaster Discovery v2 `/events.json` with `?apikey=$TICKETMASTER_API_KEY`. Returns name, venue, datetime, priceRange, ticketUrl.
3. `.skills/open-meteo-weather/` -- `getForecast({ lat, lng, days })`. Zero-auth. Returns daily high/low, precipitation %, condition code. Must validate `Number.isFinite(lat) && Number.isFinite(lng)` and throw clear errors on invalid coords and non-OK responses.
4. `.skills/wikivoyage-context/` -- `getDestinationBrief({ city })`. Zero-auth REST API. Returns prose overview + neighborhood list.
5. `.skills/itinerary-format/` -- `formatItinerary({ days, picks, weather, events })`. Pure formatter, no API.
6. `.skills/agent-orchestration/` -- guidance-only, no tools. Documents orchestrator -> sub-agent pattern.

**Reference skills to create (kind: 'reference', no tools.ts):**
7. `.skills/foursquare-reference/REFERENCE.md`
8. `.skills/ticketmaster-reference/REFERENCE.md`
9. `.skills/open-meteo-reference/REFERENCE.md`
10. `.skills/wikivoyage-reference/REFERENCE.md`

Implement `app/agents/skills/loader.ts`, `lib/http.ts` (fetch w/ 8s timeout, 2 retries, JSON disk cache), and an `npm run test:skills` script that loads each runtime skill, prints name + tool list, and runs one smoke call per API-backed skill against Stockholm. Reference skills should be listed but skipped.

**CRITICAL tsconfig fix:** add `".skills/**/*.ts"` to `include` so `tsc --noEmit` covers skill files. Verify with `npx tsc --noEmit --listFiles 2>&1 | grep "\.skills"`.
