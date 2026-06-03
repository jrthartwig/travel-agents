## 4. Build the orchestrator
**Send to:** @orchestrator-architect

Implement `app/agents/TripOrchestrator.ts` per `.skills/agent-orchestration/SKILL.md`.

Input: `{ destination, days, vibe, startDate }` (default startDate = today).

Output types in `app/agents/types.ts`:
- `Pick` with optional `url`, `address`, `day`, `mealSlot`, `kind`
- `PlanResult` with structured `picks: { hotel, restaurants, activities }`
- `SseEvent` union: `trace` | `context` | `done`

Step A: geocode first, sequentially, in `traced("geocode", ...)`, with Stockholm fallback if invalid.
Step B: enrichment in parallel after geocode (`wikivoyage` + `open-meteo`) using captured lat/lng.
Step C: sub-agent fan-out in parallel with full ctx spread `{ ...input, destinationBrief, weather, lat, lng }`.
Step D: aggregate picks by source and format itinerary with weather headers.

Route wiring `/api/plan`:
- If `Accept` includes `text/event-stream`, stream `data: {...}\n\n` events and terminate with `type:"done"`.
- SSE final `result.traces` intentionally `[]`; non-streaming returns populated traces.
- Validate missing/invalid destination/days/vibe -> 400.

Validation gates:
1. `npx tsc --noEmit` succeeds.
2. Non-streaming curl verifies array shapes, geocode first, weather trace okay, geocode duration > 0.
3. SSE curl returns >= 7 events ending in `type:"done"`.
4. Missing-field request returns HTTP 400.
