## 6. Build the UI
**Send to:** @ui-specialist

Build `app/page.tsx` to consume SSE from `/api/plan` (no extra dependencies).

Layout:
1. Hero input row (destination, days slider 1-7, vibe chips, optional start date, submit).
2. Three-column agent status strip appears immediately on submit.
3. Pinned hotel card gated on `inFlight || result === undefined` to avoid hotel flash.
4. Per-day itinerary cards gated on `result !== undefined` with weather header and day-specific picks.

SSE implementation:
- Use `fetch` POST + `response.body.getReader()` + `TextDecoder`.
- Parse buffered chunks by `\n\n` boundaries; process `data:` payloads.
- Guard `JSON.parse` with try/catch and skip malformed events.

State (`useReducer`):
- `inFlight`, per-agent status map, optional context, optional result.
- On submit: reset state fully and mark all three agents running immediately.
- Handle only sub-agent traces in status strip; ignore enrichment traces.
- On done: store result and stop in-flight.

Other requirements:
- Always send `vibe`.
- Disable submit when destination empty.
- Show clear transport error if server is down.
- Footer counters in SSE mode must be derived from reducer state, not `result.traces`.

Validation gates:
1. `npx tsc --noEmit`
2. `npm run build`
3. Visual checks for immediate status strip, progressive sub-agent updates, rendered hotel/day cards
4. Resubmit reset works
5. Server-down error path works
6. No hotel flash (skeleton -> hotel directly)
