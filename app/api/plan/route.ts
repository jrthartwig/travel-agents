import { NextResponse } from "next/server";
import type { PlanResult } from "@/app/agents/types";

export const dynamic = "force-dynamic";

interface PlanRequestBody {
  destination?: unknown;
  days?: unknown;
  vibe?: unknown;
}

export async function POST(request: Request): Promise<NextResponse> {
  let body: PlanRequestBody;
  try {
    body = (await request.json()) as PlanRequestBody;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400 },
    );
  }

  const destination = typeof body.destination === "string" ? body.destination.trim() : "";
  const daysRaw = body.days;
  const vibe = typeof body.vibe === "string" ? body.vibe.trim() : "";

  if (!destination || !vibe || typeof daysRaw !== "number" || !Number.isFinite(daysRaw) || daysRaw <= 0) {
    return NextResponse.json(
      { error: "Missing or invalid fields: destination (string), days (number > 0), vibe (string)" },
      { status: 400 },
    );
  }

  const days = Math.floor(daysRaw);
  const now = new Date().toISOString();

  const itineraryMarkdown = [
    `# ${days}-Day ${vibe} Itinerary for ${destination}`,
    "",
    `_Stub itinerary — orchestrator is wired in Prompt 4._`,
    "",
    ...Array.from({ length: days }, (_, i) => `## Day ${i + 1}\n- TBD ${vibe.toLowerCase()} experience in ${destination}`),
  ].join("\n");

  const result: PlanResult = {
    destination,
    days,
    vibe,
    itineraryMarkdown,
    hotels: [],
    restaurants: [],
    activities: [],
    traces: [
      {
        agent: "stub",
        startedAt: now,
        finishedAt: now,
        durationMs: 0,
        notes: "hardcoded response — orchestrator not yet wired",
      },
    ],
  };

  return NextResponse.json(result, { status: 200 });
}
