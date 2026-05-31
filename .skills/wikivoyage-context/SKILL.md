---
name: wikivoyage-context
description: Get a prose travel brief for a city via Wikivoyage REST API
when_to_use: When the orchestrator wants a short overview + neighborhood list to seed itinerary intro text.
requires_env: []
kind: runtime
---

# Wikivoyage destination brief

Uses the public Wikivoyage REST API (no auth):

- Summary: `https://en.wikivoyage.org/api/rest_v1/page/summary/{title}`
- Mobile sections (for neighborhood extraction): `https://en.wikivoyage.org/api/rest_v1/page/mobile-sections/{title}`

## Inputs / outputs

`getDestinationBrief({ city }) -> DestinationBrief`

```ts
interface DestinationBrief {
  title: string;
  extract: string;        // plain-text overview
  neighborhoods: string[]; // best-effort
  url: string;
}
```

## Gotchas

- City names with spaces need URL-encoding.
- 404 on missing pages — return an empty/placeholder brief rather than throwing hard,
  so the orchestrator keeps going.
- Wikivoyage uses MediaWiki disambiguation — exact-match cities like `"Stockholm"` work; for
  ambiguous names the call may return a disambiguation page.
- Set a descriptive `User-Agent`; the project default is `NOMINATIM_USER_AGENT`.
