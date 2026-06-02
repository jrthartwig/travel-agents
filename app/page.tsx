"use client";

import {
  useCallback,
  useReducer,
  useState,
  type FormEvent,
} from "react";
import type { Pick, PlanResult, SseEvent } from "@/app/agents/types";

// ---------- State ----------

type AgentName = "HotelFinder" | "RestaurantFinder" | "ActivityFinder";
type AgentStatus = "idle" | "running" | "done" | "error";

interface AgentState {
  status: AgentStatus;
  summary?: string;
  error?: string;
}

interface UiState {
  inFlight: boolean;
  agents: Record<AgentName, AgentState>;
  context?: { weatherDays: number; contextChars: number };
  result?: PlanResult;
  transportError?: string;
}

type Action =
  | { type: "submit" }
  | { type: "sse"; event: SseEvent }
  | { type: "transport-error"; message: string }
  | { type: "finish" };

const AGENT_NAMES: AgentName[] = ["HotelFinder", "RestaurantFinder", "ActivityFinder"];

function freshAgents(status: AgentStatus): Record<AgentName, AgentState> {
  return {
    HotelFinder: { status },
    RestaurantFinder: { status },
    ActivityFinder: { status },
  };
}

const INITIAL: UiState = {
  inFlight: false,
  agents: freshAgents("idle"),
};

function reducer(state: UiState, action: Action): UiState {
  switch (action.type) {
    case "submit":
      return {
        inFlight: true,
        agents: freshAgents("running"),
        context: undefined,
        result: undefined,
        transportError: undefined,
      };
    case "sse": {
      const ev = action.event;
      if (ev.type === "trace") {
        const name = ev.trace.agent as AgentName;
        if (!AGENT_NAMES.includes(name)) return state;
        const next: AgentState = ev.trace.error
          ? { status: "error", error: ev.trace.error, summary: ev.trace.summary }
          : { status: "done", summary: ev.trace.summary };
        return { ...state, agents: { ...state.agents, [name]: next } };
      }
      if (ev.type === "context") {
        return {
          ...state,
          context: { weatherDays: ev.weatherDays, contextChars: ev.contextChars },
        };
      }
      if (ev.type === "done") {
        return { ...state, result: ev.result, inFlight: false };
      }
      return state;
    }
    case "transport-error":
      return { ...state, inFlight: false, transportError: action.message };
    case "finish":
      return { ...state, inFlight: false };
    default:
      return state;
  }
}

// ---------- SSE consumer ----------

async function streamPlan(
  payload: { destination: string; days: number; vibe: string; startDate?: string },
  onEvent: (ev: SseEvent) => void,
): Promise<void> {
  const res = await fetch("/api/plan", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "text/event-stream" },
    body: JSON.stringify(payload),
  });
  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status}${text ? `: ${text.slice(0, 200)}` : ""}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const parts = buf.split("\n\n");
    buf = parts.pop() ?? "";
    for (const chunk of parts) {
      const line = chunk.split("\n").find((l) => l.startsWith("data:"));
      if (!line) continue;
      const data = line.slice(5).trim();
      if (!data) continue;
      try {
        const ev = JSON.parse(data) as SseEvent;
        onEvent(ev);
      } catch {
        // Skip malformed events rather than crashing the stream.
      }
    }
  }
}

// ---------- Helpers ----------

const VIBES = ["Foodie", "Culture", "Outdoorsy", "Chill"] as const;

const AGENT_LABEL: Record<AgentName, string> = {
  HotelFinder: "Hotel",
  RestaurantFinder: "Restaurants",
  ActivityFinder: "Activities",
};

// Parse itinerary markdown headers like:
// `## Day 1 — 2026-05-31 · Overcast · 23–14°C · 💧 0%`
// We strip the droplet emoji and label the precipitation textually for the UI.
function parseDayHeader(itinerary: string, day: number): string | undefined {
  const re = new RegExp(`^##\\s+Day\\s+${day}\\s+—\\s+(.+)$`, "m");
  const m = itinerary.match(re);
  if (!m?.[1]) return undefined;
  return m[1].replace(/💧\s*/g, "rain ").trim();
}

function picksFor<T extends Pick>(arr: T[], day: number): T[] {
  return arr.filter((p) => p.day === day);
}

function mealOrder(slot: string | undefined): number {
  switch (slot) {
    case "breakfast":
      return 0;
    case "brunch":
      return 1;
    case "lunch":
      return 2;
    case "dinner":
      return 3;
    default:
      return 4;
  }
}

function inferDays(result: PlanResult): number {
  const max = (xs: Pick[]) =>
    xs.reduce((m, p) => (typeof p.day === "number" && p.day > m ? p.day : m), 0);
  return Math.max(
    max(result.picks.restaurants),
    max(result.picks.activities),
    (result.itinerary.match(/^##\s+Day\s+\d+\s+—/gm) ?? []).length,
  );
}

// ---------- Components ----------

function HeroForm({
  inFlight,
  onSubmit,
}: {
  inFlight: boolean;
  onSubmit: (payload: {
    destination: string;
    days: number;
    vibe: string;
    startDate?: string;
  }) => void;
}) {
  const [destination, setDestination] = useState("Stockholm");
  const [days, setDays] = useState(2);
  const [vibe, setVibe] = useState<string>("Foodie");
  const [startDate, setStartDate] = useState("");

  const handle = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!destination.trim()) return;
    onSubmit({
      destination: destination.trim(),
      days,
      vibe,
      startDate: startDate || undefined,
    });
  };

  const submitDisabled = inFlight || destination.trim().length === 0;

  return (
    <form
      onSubmit={handle}
      className="rounded-2xl border border-zinc-200/70 bg-white/90 p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(15,23,42,0.12)] backdrop-blur space-y-5"
    >
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
            Destination
          </span>
          <input
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            placeholder="Stockholm"
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
            Days
          </span>
          <div className="flex items-center gap-3 pt-2">
            <input
              type="range"
              min={1}
              max={7}
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="flex-1 accent-indigo-600"
            />
            <span className="w-8 text-center font-mono text-sm text-zinc-700">{days}</span>
          </div>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
            Start date (optional)
          </span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
        </label>
      </div>

      <div className="flex flex-col gap-2">
        <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
          Vibe
        </div>
        <div className="flex flex-wrap gap-2">
          {VIBES.map((v) => {
            const selected = vibe === v;
            return (
              <button
                key={v}
                type="button"
                onClick={() => setVibe(v)}
                className={
                  "rounded-full border px-4 py-1.5 text-sm font-medium transition " +
                  (selected
                    ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                    : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-400 hover:bg-zinc-50")
                }
              >
                {v}
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="submit"
        disabled={submitDisabled}
        className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-br from-indigo-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:from-indigo-500 hover:to-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {inFlight ? (
          <>
            <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
            Planning…
          </>
        ) : (
          "Plan trip"
        )}
      </button>
    </form>
  );
}

function AgentStrip({
  visible,
  agents,
}: {
  visible: boolean;
  agents: UiState["agents"];
}) {
  if (!visible) return null;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {AGENT_NAMES.map((name) => (
        <AgentColumn key={name} name={name} state={agents[name]} />
      ))}
    </div>
  );
}

function AgentColumn({ name, state }: { name: AgentName; state: AgentState }) {
  const isRunning = state.status === "running";
  const isError = state.status === "error";
  const isDone = state.status === "done";
  const dotColor = isError
    ? "bg-red-500"
    : isDone
      ? "bg-emerald-500"
      : "bg-amber-400";
  return (
    <div className="rounded-xl border border-zinc-200/70 bg-white p-4 shadow-sm transition hover:shadow-md">
      <div className="flex items-center gap-3">
        <span className="relative inline-flex h-2.5 w-2.5">
          {isRunning && (
            <span
              className={`absolute inline-flex h-full w-full rounded-full opacity-60 ${dotColor} animate-ping`}
            />
          )}
          <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${dotColor}`} />
        </span>
        <div className="flex-1 text-sm font-semibold text-zinc-900">{AGENT_LABEL[name]}</div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">{state.status}</span>
      </div>
      <div className="mt-2 min-h-[1.25rem] text-sm">
        {isError ? (
          <span className="text-red-600">{state.error}</span>
        ) : isDone ? (
          <span className="text-zinc-600">{state.summary ?? "ok"}</span>
        ) : (
          <span className="text-zinc-400">Working…</span>
        )}
      </div>
    </div>
  );
}

function SkeletonCard({ label }: { label: string }) {
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-3">
        <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-700" />
        <span className="text-sm text-zinc-600">{label}</span>
      </div>
      <div className="mt-4 space-y-2">
        <div className="h-3 w-3/4 animate-pulse rounded bg-zinc-100" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-zinc-100" />
      </div>
    </div>
  );
}

function HotelCard({
  inFlight,
  result,
  hotelAgent,
}: {
  inFlight: boolean;
  result: PlanResult | undefined;
  hotelAgent: AgentState;
}) {
  // CRITICAL: gate on inFlight/result — NOT on hotelAgent.status — to avoid
  // the "No hotel found" flash between the HotelFinder trace and the done event.
  if (inFlight || result === undefined) {
    return <SkeletonCard label="Searching for a hotel…" />;
  }
  const hotel = result.picks.hotel[0];
  if (!hotel) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
        <div className="text-sm font-semibold text-amber-900">No hotel found</div>
        {hotelAgent.error && (
          <div className="mt-1 text-xs text-amber-800">{hotelAgent.error}</div>
        )}
      </div>
    );
  }
  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-200/70 bg-white shadow-sm">
      <div className="h-1.5 bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500" />
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-indigo-600">
              Where to stay
            </div>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-zinc-900">{hotel.name}</h2>
            {hotel.address && (
              <div className="mt-0.5 text-sm text-zinc-600">{hotel.address}</div>
            )}
          </div>
          {hotel.url && (
            <a
              href={hotel.url}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700"
            >
              Open
            </a>
          )}
        </div>
        {hotel.why && <p className="mt-3 text-sm leading-relaxed text-zinc-700">{hotel.why}</p>}
      </div>
    </div>
  );
}

function PickRow({
  pick,
  prefix,
  tone = "neutral",
}: {
  pick: Pick;
  prefix: string;
  tone?: "neutral" | "food" | "event" | "sight";
}) {
  const toneClasses: Record<typeof tone, string> = {
    neutral: "bg-zinc-100 text-zinc-600 ring-zinc-200",
    food: "bg-amber-50 text-amber-800 ring-amber-200",
    event: "bg-fuchsia-50 text-fuchsia-800 ring-fuchsia-200",
    sight: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  };
  return (
    <li className="rounded-lg border border-zinc-100 bg-white p-3 transition hover:border-zinc-200 hover:shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ring-1 ring-inset ${toneClasses[tone]}`}
          >
            {prefix}
          </span>
          <div className="mt-1.5 font-semibold text-zinc-900">{pick.name}</div>
          {pick.address && (
            <div className="text-xs text-zinc-500">{pick.address}</div>
          )}
        </div>
        {pick.url && (
          <a
            href={pick.url}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 transition hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700"
          >
            Open
          </a>
        )}
      </div>
      {pick.why && <p className="mt-2 text-sm leading-relaxed text-zinc-700">{pick.why}</p>}
    </li>
  );
}

function DayCard({ day, result }: { day: number; result: PlanResult }) {
  const header = parseDayHeader(result.itinerary, day);
  const dayRestaurants = picksFor(result.picks.restaurants, day).sort(
    (a, b) => mealOrder(a.mealSlot) - mealOrder(b.mealSlot),
  );
  const dayActivities = picksFor(result.picks.activities, day);
  const empty = dayRestaurants.length === 0 && dayActivities.length === 0;

  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-200/70 bg-white shadow-sm">
      <div className="flex items-baseline gap-3 border-b border-zinc-100 bg-gradient-to-r from-zinc-50 to-white px-5 py-4">
        <div className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-600">
          Day {day}
        </div>
        <div className="font-mono text-sm text-zinc-600">{header ?? "—"}</div>
      </div>

      <div className="p-5">
        {empty ? (
          <div className="py-6 text-sm text-zinc-500">No picks for day {day}.</div>
        ) : (
          <div className="space-y-6">
            <section>
              <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
                Eat
              </h3>
              {dayRestaurants.length === 0 ? (
                <div className="text-sm text-zinc-500">
                  No restaurants for day {day}.
                </div>
              ) : (
                <ul className="space-y-2">
                  {dayRestaurants.map((r, i) => (
                    <PickRow
                      key={i}
                      pick={r}
                      prefix={r.mealSlot ?? "meal"}
                      tone="food"
                    />
                  ))}
                </ul>
              )}
            </section>
            <section>
              <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
                Do
              </h3>
              {dayActivities.length === 0 ? (
                <div className="text-sm text-zinc-500">
                  No activities for day {day}.
                </div>
              ) : (
                <ul className="space-y-2">
                  {dayActivities.map((a, i) => (
                    <PickRow
                      key={i}
                      pick={a}
                      prefix={a.kind === "event" ? "event" : "sight"}
                      tone={a.kind === "event" ? "event" : "sight"}
                    />
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- Page ----------

export default function Home() {
  const [state, dispatch] = useReducer(reducer, INITIAL);

  const submit = useCallback(
    async (payload: {
      destination: string;
      days: number;
      vibe: string;
      startDate?: string;
    }) => {
      dispatch({ type: "submit" });
      try {
        await streamPlan(payload, (ev) => dispatch({ type: "sse", event: ev }));
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        dispatch({ type: "transport-error", message: msg });
        return;
      }
      dispatch({ type: "finish" });
    },
    [],
  );

  const stripVisible =
    state.inFlight ||
    state.result !== undefined ||
    state.transportError !== undefined;
  const days = state.result ? inferDays(state.result) : 0;

  return (
    <div className="min-h-screen bg-gradient-to-b from-indigo-50/60 via-white to-white">
      <main className="mx-auto max-w-5xl space-y-6 p-6">
        <header className="space-y-2 pt-2">
          <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-indigo-600">
            Multi-agent trip planner
          </div>
          <h1 className="bg-gradient-to-br from-zinc-900 to-zinc-600 bg-clip-text text-4xl font-bold tracking-tight text-transparent">
            Travel Agent
          </h1>
          <p className="text-sm text-zinc-600">
            Hotel, restaurants, and activities — picked by sub-agents and streamed live.
          </p>
        </header>

        <HeroForm inFlight={state.inFlight} onSubmit={submit} />

        <AgentStrip visible={stripVisible} agents={state.agents} />

        {state.transportError && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <div className="font-semibold">Request failed</div>
            <div className="mt-1 font-mono text-xs">{state.transportError}</div>
          </div>
        )}

        {stripVisible && (
          <HotelCard
            inFlight={state.inFlight}
            result={state.result}
            hotelAgent={state.agents.HotelFinder}
          />
        )}

        {state.result !== undefined && days > 0 && (
          <div className="space-y-4">
            {Array.from({ length: days }, (_, i) => i + 1).map((d) => (
              <DayCard key={d} day={d} result={state.result!} />
            ))}
          </div>
        )}

        {state.context && state.result !== undefined && (
          <div className="pb-8 text-xs text-zinc-500">
            Context: {state.context.weatherDays} weather days ·{" "}
            {state.context.contextChars} chars of destination notes ·{" "}
            {
              AGENT_NAMES.filter(
                (n) =>
                  state.agents[n].status === "done" ||
                  state.agents[n].status === "error",
              ).length
            }
            /3 sub-agents reported
          </div>
        )}
      </main>
    </div>
  );
}
