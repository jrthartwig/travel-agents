# Wikivoyage REST v1 — distilled reference

Source: https://en.wikivoyage.org/api/rest_v1/ (MediaWiki/RESTBase, same shape as Wikipedia REST v1).

## 1. Base URL & auth

```
https://en.wikivoyage.org/api/rest_v1
```

No API key. Set a descriptive `User-Agent` per the Wikimedia user-agent policy
(<https://meta.wikimedia.org/wiki/User-Agent_policy>). This project uses
`NOMINATIM_USER_AGENT` from `.env`.

## 2. Endpoints we use

### `GET /page/summary/{title}`

Short prose extract + thumbnail + canonical URL. `{title}` must be URL-encoded.

```json
{
  "type": "standard",
  "title": "Stockholm",
  "extract": "Stockholm is the capital of Sweden…",
  "content_urls": {
    "desktop": { "page": "https://en.wikivoyage.org/wiki/Stockholm" }
  }
}
```

### `GET /page/mobile-sections/{title}`

Section tree of the article, used here to extract neighborhood / district lists.

Relevant shape:

```json
{
  "lead": { "sections": [ ... ] },
  "remaining": {
    "sections": [
      { "id": 1, "toclevel": 1, "line": "Districts" },
      { "id": 2, "toclevel": 2, "line": "Norrmalm" },
      { "id": 3, "toclevel": 2, "line": "Gamla stan" }
    ]
  }
}
```

To extract neighborhoods, find a top-level section whose `line` matches one of
`districts | neighborhoods | neighbourhoods | regions | areas`, then collect all
deeper-level entries until the next equal-or-shallower section.

## 3. Worked examples

### Summary

```bash
curl -s -H 'User-Agent: travel-agent-2/0.1 (you@example.com)' \
  'https://en.wikivoyage.org/api/rest_v1/page/summary/Stockholm'
```

### Mobile sections (district extraction)

```bash
curl -s -H 'User-Agent: travel-agent-2/0.1 (you@example.com)' \
  'https://en.wikivoyage.org/api/rest_v1/page/mobile-sections/Stockholm'
```

## 4. Gotchas

- 404 is common for ambiguous or non-existent city titles — handle gracefully.
- Disambiguation pages return content but no useful extract; consider checking
  `summary.type === "disambiguation"`.
- Section titles vary by article ("Districts", "Neighbourhoods", "Get around" with
  district sub-headers, etc.). The matcher is heuristic.
- Always URL-encode `{title}` — spaces and special characters break otherwise.
