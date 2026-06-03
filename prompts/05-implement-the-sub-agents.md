## 5. Implement the three sub-agents
**Send to:** @backend-specialist

Implement `HotelFinder`, `RestaurantFinder`, and `ActivityFinder` in `app/agents/` with Foundry tool-calling loops and structured output.

Per-agent tool-call budget:
- HotelFinder: 4
- RestaurantFinder: 4
- ActivityFinder: 6

Define shared return type:
`SubAgentResult = { picks: Pick[]; toolCallCount: number }`

Foundry loop in `lib/foundry.ts`:
- Send OpenAI-compatible chat completion with tools and `tool_choice: 'auto'`.
- Execute returned `tool_calls`, append assistant + tool messages, continue until plain content.
- Enforce budget **before execution** with `toolCallCount >= maxToolCalls`.
- Strict JSON final output parsing (strip fences; throw clear parse errors).

Agent requirements:
- HotelFinder: exactly 1 hotel.
- RestaurantFinder: exactly `days*2` restaurants with day + meal distribution and vibe-aware constraints.
- ActivityFinder: exactly `days*2` picks with sight/event mix when possible, date range from `startDate` to weather end date, and robust empty-Ticketmaster fallback (do not retry events endlessly).

Hard constraints:
- unique names, day distribution across trip, vibe included in both system + user prompts,
- strict JSON-only model output,
- trim over-target picks, tolerate shortfalls,
- graceful degradation: orchestrator should convert throws into error traces + empty picks.

Validation gates include:
- typecheck,
- happy-path count/distribution/uniqueness checks,
- vibe-difference test (`Foodie` vs `Outdoorsy`),
- failure-mode test with invalid Foundry key still returning HTTP 200 and empty buckets.


---

## 5.5 Build a diagnostic dashboard
**Send to:** @ui-specialist

Build `app/diagnostics/page.tsx` as a throwaway, stage-friendly diagnostics UI (plain Tailwind, no extra deps).

Cards/tests:
1. Happy path Stockholm 2-day Foodie
2. Lisbon 3-day not-hardcoded check
3. Vibe changes picks (Foodie vs Luxury)
4. SSE timing/incremental arrival check

Behavior:
- Run button per test (with spinner), run-all sequential button,
- status pills (idle/running/pass/fail),
- expandable result panels with assertions and raw response,
- one test failure must not block others.

Validation:
- typecheck,
- run-all completes,
- page remains functional when tests fail.
