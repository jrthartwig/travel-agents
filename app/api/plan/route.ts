import { NextResponse } from "next/server";
import { TripOrchestrator, todayISO } from "@/app/agents/TripOrchestrator";
import type { AgentTrace, PlanResult, SseEvent, TripInput } from "@/app/agents/types";

export const dynamic = "force-dynamic";

interface PlanRequestBody {
  destination?: unknown;
  days?: unknown;
  vibe?: unknown;
  startDate?: unknown;
}

function validate(body: PlanRequestBody): TripInput | { error: string } {
  const destination = typeof body.destination === "string" ? body.destination.trim() : "";
  const vibe = typeof body.vibe === "string" ? body.vibe.trim() : "";
  const daysRaw = body.days;
  const days =
    typeof daysRaw === "number" && Number.isFinite(daysRaw) ? Math.floor(daysRaw) : NaN;
  const startDate =
    typeof body.startDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.startDate)
      ? body.startDate
      : todayISO();

  const missing: string[] = [];
  if (!destination) missing.push("destination");
  if (!vibe) missing.push("vibe");
  if (!Number.isFinite(days) || days < 1) missing.push("days (must be >= 1)");

  if (missing.length > 0) {
    return { error: `Missing or invalid fields: ${missing.join(", ")}` };
  }
  return { destination, days, vibe, startDate };
}

export async function POST(request: Request): Promise<Response> {
  let raw: PlanRequestBody;
  try {
    raw = (await request.json()) as PlanRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const v = validate(raw);
  if ("error" in v) {
    return NextResponse.json({ error: v.error }, { status: 400 });
  }
  const input = v;

  const accept = request.headers.get("accept") ?? "";
  const wantsSse = accept.includes("text/event-stream");
  const orchestrator = new TripOrchestrator();

  if (!wantsSse) {
    const result = await orchestrator.run(input);
    return NextResponse.json(result, { status: 200 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (ev: SseEvent) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(ev)}\n\n`));
      };

      try {
        const result: PlanResult = await orchestrator.run(input, {
          onTrace: (trace: AgentTrace) => send({ type: "trace", trace }),
          onContext: ({ weatherDays, contextChars }) =>
            send({ type: "context", weatherDays, contextChars }),
        });
        // SSE mode: traces flow through the stream; final payload has empty traces.
        const finalResult: PlanResult = { ...result, traces: [] };
        send({ type: "done", result: finalResult });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ type: "error", error: msg })}\n\n`),
        );
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
