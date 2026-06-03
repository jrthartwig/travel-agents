## 1. Scaffold the app
**Send to:** default GHCP agent

I'm building a multi-agent travel itinerary app for a live demo. Help me scaffold it.

**Stack:** TypeScript, Next.js 15 (App Router), Tailwind, ESLint, npm. Local on port 3000. Bootstrap with:
`npx create-next-app@latest . --typescript --app --tailwind --eslint --src-dir=false --import-alias="@/*" --use-npm --no-turbopack --yes`

**LLM backend:** Azure AI Foundry / Azure OpenAI -- read `FOUNDRY_ENDPOINT`, `FOUNDRY_API_KEY`, `FOUNDRY_DEPLOYMENT`, and optional `FOUNDRY_API_VERSION` (default "2024-10-21") from `.env`. The client must POST to `${FOUNDRY_ENDPOINT}/openai/deployments/${FOUNDRY_DEPLOYMENT}/chat/completions?api-version=${FOUNDRY_API_VERSION}` with header `api-key: ${FOUNDRY_API_KEY}` (NOT `Authorization: Bearer`). OpenAI-compatible chat completions request shape. Wrap with a dev-mode response cache keyed on SHA-256 of `(deployment + JSON.stringify(request))`, persisted under `data/cache/foundry/`.

**Architecture:** runtime multi-agent system inside the app.
- `TripOrchestrator` takes a NL travel request and fans out to specialists in parallel, then aggregates into one itinerary with booking/reservation links.
- `HotelFinder`, `RestaurantFinder`, `ActivityFinder` -- each exposes a typed `run(input) -> structured output` contract.
- Shared `app/agents/types.ts` defines `TripInput`, `Pick`, `AgentTrace`, `AgentResult`, `PlanResult`.

**Repo layout:**
```
app/                 # Next.js routes + UI
app/agents/          # runtime agent classes + types.ts
app/agents/skills/   # loader for .skills/*/SKILL.md
app/api/plan/        # POST route
lib/foundry.ts       # Foundry client wrapper (dev cache keyed on prompt hash)
lib/http.ts          # fetch wrapper: 8s timeout, 2 retries w/ exponential backoff, JSON disk cache at data/cache/http/ keyed on SHA-256 of (method + url + headers + body)
.skills/             # shared skill packs (created in Prompt 2)
.github/agents/      # build-time custom agents (created in Prompt 3)
data/cache/          # cached responses for demo reliability (gitignored)
```

**Scaffold these files:**
- `lib/foundry.ts`, `lib/http.ts` per above
- `app/agents/types.ts` with the shared types
- `app/agents/{TripOrchestrator,HotelFinder,RestaurantFinder,ActivityFinder}.ts` as STUBS -- each exports a class with a `run(input)` method returning the right shape, with a `// STUB -- implemented in Prompt N` comment
- `app/agents/skills/loader.ts` as a stub returning `[]`
- `app/api/plan/route.ts` -- `export const dynamic = "force-dynamic"`. POST handler validates `{destination, days, vibe}` (400 on missing fields), returns a hardcoded `PlanResult` echoing the destination + days + vibe in the markdown itinerary, with one stub trace entry. Does NOT call the orchestrator yet -- Prompt 4 wires that.
- `.env.example` with placeholders for all env vars
- Append `.env`, `.env.local`, `data/cache/` to `.gitignore`

**Validation gates** -- don't declare done until:
- `./node_modules/.bin/tsc --noEmit` exits 0
- `npm run dev` starts on port 3000 within 15s
- `curl -X POST http://localhost:3000/api/plan -H 'Content-Type: application/json' -d '{"destination":"Stockholm","days":3,"vibe":"Foodie"}'` returns HTTP 200 with valid JSON containing the stub itinerary
- Same `curl` with `-d '{"destination":"Stockholm"}'` returns HTTP 400

Do NOT implement agent logic, skills, custom agents, or UI yet -- those come in later prompts.
