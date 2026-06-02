"use client";

import { useCallback, useMemo, useState } from "react";

// ---------- Types ----------

type Status = "idle" | "running" | "pass" | "fail";

interface Assertion {
  label: string;
  pass: boolean;
  detail?: string;
}

interface TestRun {
  status: Status;
  elapsedMs?: number;
  assertions?: Assertion[];
  raw?: unknown;
  thrown?: string;
}

interface TestSpec {
  id: string;
  name: string;
  caption: string;
  run: () => Promise<{ assertions: Assertion[]; raw: unknown }>;
}

// ---------- Helpers ----------

async function postPlan(body: Record<string, unknown>): Promise<unknown> {
  const res = await fetch("/api/plan", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Non-JSON response: ${text.slice(0, 200)}`);
  }
}

// Loose accessors so we don't have to import server types.
function getPicks(r: unknown): {
  hotel: Array<{ name?: string }>;
  restaurants: Array<{ name?: string }>;
  activities: Array<{ name?: string; kind?: string }>;
} {
  const obj = (r as { picks?: unknown })?.picks as Record<string, unknown> | undefined;
  return {
    hotel: (obj?.hotel as Array<{ name?: string }>) ?? [],
    restaurants: (obj?.restaurants as Array<{ name?: string }>) ?? [],
    activities: (obj?.activities as Array<{ name?: string; kind?: string }>) ?? [],
  };
}

function getTraces(r: unknown): Array<{ agent: string; error?: string }> {
  return (
    ((r as { traces?: unknown })?.traces as Array<{ agent: string; error?: string }>) ?? []
  );
}

function namesLower(arr: Array<{ name?: string }>): Set<string> {
  return new Set(arr.map((x) => (x.name ?? "").toLowerCase()).filter(Boolean));
}

function setDiffPct(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let only = 0;
  for (const x of a) if (!b.has(x)) only++;
  return (only / Math.max(a.size, 1)) * 100;
}

// ---------- Test specs ----------

const SPECS: TestSpec[] = [
  {
    id: "happy",
    name: "Happy path — Stockholm 2 days Foodie",
    caption: "Orchestrator + 3 sub-agents return the structured shape the UI expects.",
    run: async () => {
      const raw = await postPlan({ destination: "Stockholm", days: 2, vibe: "Foodie" });
      const picks = getPicks(raw);
      const traces = getTraces(raw);
      const kinds = new Set(picks.activities.map((a) => a.kind));
      const errs = traces.filter((t) => t.error);
      return {
        raw,
        assertions: [
          { label: "picks.hotel.length === 1", pass: picks.hotel.length === 1, detail: `got ${picks.hotel.length}` },
          { label: "picks.restaurants.length === 4", pass: picks.restaurants.length === 4, detail: `got ${picks.restaurants.length}` },
          { label: "picks.activities.length === 4", pass: picks.activities.length === 4, detail: `got ${picks.activities.length}` },
          { label: 'activities include both kind:"sight" and kind:"event"', pass: kinds.has("sight") && kinds.has("event"), detail: `kinds: ${[...kinds].join(", ") || "(none)"}` },
          { label: "no trace has error", pass: errs.length === 0, detail: errs.length ? errs.map((e) => `${e.agent}: ${e.error}`).join(" | ") : "ok" },
        ],
      };
    },
  },
  {
    id: "lisbon",
    name: "Different destination — Lisbon 3 days Foodie",
    caption: "Not hardcoded — works for any city.",
    run: async () => {
      const raw = await postPlan({ destination: "Lisbon", days: 3, vibe: "Foodie" });
      const picks = getPicks(raw);
      // Pull lat/lng out of any trace summary if exposed (best-effort, may be absent).
      const restaurantText = picks.restaurants.map((r) => (r.name ?? "").toLowerCase()).join(" | ");
      const portugueseWords = ["bacalhau", "pastel", "pastéis", "tasca", "cervejaria", "marisqueira", "fado", "lisboa", "ramiro", "belcanto", "alma", "portug", "pasteis"];
      const portugueseHit = portugueseWords.some((w) => restaurantText.includes(w));
      return {
        raw,
        assertions: [
          { label: "picks.restaurants.length === 6", pass: picks.restaurants.length === 6, detail: `got ${picks.restaurants.length}` },
          { label: "picks.activities.length === 6", pass: picks.activities.length === 6, detail: `got ${picks.activities.length}` },
          { label: "restaurant names hint at Portugal", pass: portugueseHit, detail: portugueseHit ? "Portuguese keyword matched" : `no keyword in: ${restaurantText.slice(0, 160)}` },
        ],
      };
    },
  },
  {
    id: "vibe",
    name: "Vibe actually changes picks — Stockholm Foodie vs Luxury",
    caption: "The `vibe` parameter actually wires through to the model — it's not decoration.",
    run: async () => {
      const [foodieRaw, luxuryRaw] = await Promise.all([
        postPlan({ destination: "Stockholm", days: 2, vibe: "Foodie" }),
        postPlan({ destination: "Stockholm", days: 2, vibe: "Luxury" }),
      ]);
      const fp = getPicks(foodieRaw);
      const lp = getPicks(luxuryRaw);
      const foodieHotel = fp.hotel[0]?.name?.toLowerCase() ?? "";
      const luxuryHotel = lp.hotel[0]?.name?.toLowerCase() ?? "";
      const hotelsDiffer = foodieHotel !== luxuryHotel && foodieHotel !== "" && luxuryHotel !== "";
      const foodieR = namesLower(fp.restaurants);
      const luxuryR = namesLower(lp.restaurants);
      const restDiffPct = Math.max(setDiffPct(foodieR, luxuryR), setDiffPct(luxuryR, foodieR));
      const pass = hotelsDiffer || restDiffPct >= 50;
      return {
        raw: { foodie: foodieRaw, luxury: luxuryRaw },
        assertions: [
          { label: "hotels differ", pass: hotelsDiffer, detail: `Foodie="${fp.hotel[0]?.name ?? "?"}" Luxury="${lp.hotel[0]?.name ?? "?"}"` },
          { label: "restaurant overlap < 50% (i.e. ≥50% differ)", pass: restDiffPct >= 50, detail: `${restDiffPct.toFixed(0)}% differ` },
          { label: "overall: at least one differentiator", pass, detail: pass ? "ok" : "neither hotel nor restaurants meaningfully differ" },
        ],
      };
    },
  },
  {
    id: "sse",
    name: "Streaming arrives incrementally — SSE timing",
    caption: "Events arrive as the agents finish. Prompt 6 will use this to drive the live status strip.",
    run: async () => {
      const start = performance.now();
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "text/event-stream" },
        body: JSON.stringify({ destination: "Stockholm", days: 2, vibe: "Foodie" }),
      });
      if (!res.ok || !res.body) {
        throw new Error(`HTTP ${res.status}`);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      const events: Array<{ tMs: number; type: string; raw: string }> = [];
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
          const payload = line.slice(5).trim();
          let type = "?";
          try {
            type = (JSON.parse(payload) as { type?: string }).type ?? "?";
          } catch {
            // ignore
          }
          events.push({ tMs: Math.round(performance.now() - start), type, raw: payload });
        }
      }
      const span = events.length >= 2 ? events[events.length - 1].tMs - events[0].tMs : 0;
      return {
        raw: events,
        assertions: [
          { label: "received ≥ 7 events", pass: events.length >= 7, detail: `got ${events.length}` },
          { label: "first→last gap ≥ 200ms", pass: span >= 200, detail: `${span}ms` },
        ],
      };
    },
  },
];

// ---------- UI ----------

function StatusPill({ status, passed, total }: { status: Status; passed: number; total: number }) {
  const map: Record<Status, string> = {
    idle: "bg-gray-200 text-gray-700",
    running: "bg-yellow-200 text-yellow-900",
    pass: "bg-green-200 text-green-900",
    fail: "bg-red-200 text-red-900",
  };
  const label =
    status === "idle"
      ? "idle"
      : status === "running"
        ? "running"
        : `${status} ${passed}/${total}`;
  return (
    <span className={`px-2 py-0.5 rounded text-xs font-mono ${map[status]}`}>{label}</span>
  );
}

function dotForEvent(type: string): string {
  if (type === "trace") return "bg-blue-500";
  if (type === "context") return "bg-purple-500";
  if (type === "done") return "bg-green-600";
  if (type === "error") return "bg-red-600";
  return "bg-gray-400";
}

function SseEventList({ raw }: { raw: unknown }) {
  if (!Array.isArray(raw)) return null;
  const events = raw as Array<{ tMs: number; type: string; raw: string }>;
  return (
    <div className="mt-2 space-y-1 font-mono text-xs">
      {events.map((e, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className={`inline-block w-2 h-2 rounded-full ${dotForEvent(e.type)}`} />
          <span className="text-gray-500 w-14">+{e.tMs}ms</span>
          <span className="font-semibold w-16">{e.type}</span>
          <span className="text-gray-600 truncate">{e.raw.slice(0, 120)}</span>
        </div>
      ))}
    </div>
  );
}

function VibeSideBySide({ raw }: { raw: unknown }) {
  const r = raw as { foodie?: unknown; luxury?: unknown } | undefined;
  if (!r?.foodie || !r?.luxury) return null;
  const f = getPicks(r.foodie);
  const l = getPicks(r.luxury);
  const fRest = namesLower(f.restaurants);
  const lRest = namesLower(l.restaurants);
  const hilite = (name: string, other: Set<string>) =>
    other.has(name.toLowerCase()) ? "" : "bg-green-100";
  return (
    <div className="mt-2 grid grid-cols-2 gap-3 text-xs">
      {[
        { label: "Foodie", picks: f, otherR: lRest },
        { label: "Luxury", picks: l, otherR: fRest },
      ].map(({ label, picks, otherR }) => (
        <div key={label} className="border border-gray-200 rounded p-2">
          <div className="font-semibold mb-1">{label}</div>
          <div className="text-gray-600">Hotel:</div>
          <div className="mb-2">{picks.hotel[0]?.name ?? "(none)"}</div>
          <div className="text-gray-600">Restaurants:</div>
          <ul className="list-disc pl-5">
            {picks.restaurants.map((r, i) => (
              <li key={i} className={hilite(r.name ?? "", otherR)}>
                {r.name}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function AssertionGrid({ assertions }: { assertions: Assertion[] }) {
  return (
    <div className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
      {assertions.map((a, i) => (
        <div key={i} className="contents">
          <div>{a.pass ? "✅" : "❌"}</div>
          <div>
            <span className="font-mono">{a.label}</span>
            {a.detail ? <span className="text-gray-500"> — {a.detail}</span> : null}
          </div>
        </div>
      ))}
    </div>
  );
}

function TestCard({
  spec,
  result,
  onRun,
}: {
  spec: TestSpec;
  result: TestRun;
  onRun: () => void;
}) {
  const [open, setOpen] = useState(false);
  const passed = result.assertions?.filter((a) => a.pass).length ?? 0;
  const total = result.assertions?.length ?? 0;
  const isRunning = result.status === "running";

  return (
    <div className="border border-gray-200 rounded-lg p-4 bg-white">
      <div className="flex items-center gap-3 flex-wrap">
        <button
          onClick={onRun}
          disabled={isRunning}
          className="px-3 py-1 rounded bg-black text-white text-sm disabled:opacity-50"
        >
          {isRunning ? "Running…" : "Run"}
        </button>
        <h3 className="font-semibold flex-1">{spec.name}</h3>
        <StatusPill status={result.status} passed={passed} total={total} />
        {result.elapsedMs !== undefined && (
          <span className="text-xs text-gray-500 font-mono">{result.elapsedMs}ms</span>
        )}
      </div>
      <p className="text-sm text-gray-600 mt-1">{spec.caption}</p>

      {result.thrown && (
        <div className="mt-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2">
          Assertion-phase error: {result.thrown}
        </div>
      )}

      {result.assertions && <AssertionGrid assertions={result.assertions} />}

      {spec.id === "sse" && result.raw ? <SseEventList raw={result.raw} /> : null}
      {spec.id === "vibe" && result.raw ? <VibeSideBySide raw={result.raw} /> : null}

      {result.raw !== undefined && (
        <div className="mt-2">
          <button
            onClick={() => setOpen((v) => !v)}
            className="text-xs text-gray-500 underline"
          >
            {open ? "hide" : "show"} raw response
          </button>
          {open && (
            <pre className="mt-2 text-xs bg-gray-50 border border-gray-200 rounded p-2 overflow-auto max-h-96">
              {JSON.stringify(result.raw, null, 2)}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}

// ---------- Page ----------

export default function DiagnosticsPage() {
  const [results, setResults] = useState<Record<string, TestRun>>(() =>
    Object.fromEntries(SPECS.map((s) => [s.id, { status: "idle" as Status }])),
  );
  const [runningAll, setRunningAll] = useState(false);

  const runOne = useCallback(async (spec: TestSpec) => {
    setResults((prev) => ({ ...prev, [spec.id]: { status: "running" } }));
    const t0 = performance.now();
    try {
      const { assertions, raw } = await spec.run();
      const elapsedMs = Math.round(performance.now() - t0);
      const passed = assertions.filter((a) => a.pass).length;
      const status: Status = passed === assertions.length ? "pass" : "fail";
      setResults((prev) => ({ ...prev, [spec.id]: { status, assertions, raw, elapsedMs } }));
    } catch (err) {
      const elapsedMs = Math.round(performance.now() - t0);
      const msg = err instanceof Error ? err.message : String(err);
      setResults((prev) => ({
        ...prev,
        [spec.id]: {
          status: "fail",
          assertions: [{ label: "test threw", pass: false, detail: msg }],
          elapsedMs,
          thrown: msg,
        },
      }));
    }
  }, []);

  const runAll = useCallback(async () => {
    setRunningAll(true);
    for (const spec of SPECS) {
      await runOne(spec);
    }
    setRunningAll(false);
  }, [runOne]);

  const summary = useMemo(() => {
    const counts = { pass: 0, fail: 0, idle: 0, running: 0 };
    for (const s of SPECS) counts[results[s.id].status] += 1;
    return counts;
  }, [results]);

  return (
    <main className="max-w-4xl mx-auto p-6 space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <h1 className="text-2xl font-bold">Agent diagnostics</h1>
        <span className="text-sm text-gray-500 font-mono">
          pass:{summary.pass} fail:{summary.fail} idle:{summary.idle} running:{summary.running}
        </span>
        <div className="flex-1" />
        <button
          onClick={runAll}
          disabled={runningAll}
          className="px-4 py-2 rounded bg-blue-600 text-white text-sm font-semibold disabled:opacity-50"
        >
          {runningAll ? "Running all…" : "Run all"}
        </button>
      </div>
      <p className="text-sm text-gray-600">
        Throwaway scaffolding to prove the backend works in front of a live audience. Each card
        is independent — one failure does not block the others.
      </p>
      <div className="space-y-3">
        {SPECS.map((spec) => (
          <TestCard
            key={spec.id}
            spec={spec}
            result={results[spec.id]}
            onRun={() => runOne(spec)}
          />
        ))}
      </div>
    </main>
  );
}
