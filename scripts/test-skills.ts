/* eslint-disable @typescript-eslint/no-explicit-any */
import { config } from "dotenv";
config({ path: ".env" });

import { loadSkills } from "@/app/agents/skills/loader";

const STOCKHOLM = { lat: 59.3293, lng: 18.0686 };

interface SmokeResult {
  skill: string;
  tool: string;
  ok: boolean;
  detail: string;
}

async function smoke(skillName: string, tools: { name: string; handler: (i: unknown) => Promise<unknown> }[]): Promise<SmokeResult[]> {
  const results: SmokeResult[] = [];

  const inputs: Record<string, Record<string, unknown>> = {
    "foursquare-places": { city: "Stockholm", category: "restaurant", limit: 3 },
    "ticketmaster-events": {
      city: "Stockholm",
      startDate: new Date().toISOString().slice(0, 10),
      endDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30).toISOString().slice(0, 10),
      size: 3,
    },
    "open-meteo-weather": { lat: STOCKHOLM.lat, lng: STOCKHOLM.lng, days: 3 },
    "wikivoyage-context": { city: "Stockholm" },
  };

  const input = inputs[skillName];
  if (!input) return results; // formatter / orchestration: skip smoke

  const tool = tools[0];
  if (!tool) return results;

  try {
    const out: any = await tool.handler(input);
    const len = Array.isArray(out) ? out.length : out && typeof out === "object" ? Object.keys(out).length : 0;
    results.push({
      skill: skillName,
      tool: tool.name,
      ok: true,
      detail: Array.isArray(out) ? `returned ${len} items` : `returned object with ${len} keys`,
    });
  } catch (err) {
    results.push({
      skill: skillName,
      tool: tool.name,
      ok: false,
      detail: err instanceof Error ? err.message : String(err),
    });
  }
  return results;
}

async function main() {
  const { runtime, reference } = await loadSkills();

  console.log("=== Runtime skills ===");
  for (const s of runtime) {
    const toolNames = s.tools.map((t) => t.name).join(", ") || "(no tools)";
    console.log(`- ${s.frontmatter.name}  [${toolNames}]`);
  }

  console.log("\n=== Reference skills (skipped) ===");
  for (const r of reference) {
    console.log(`- ${r.frontmatter.name}`);
  }

  console.log("\n=== Smoke tests against Stockholm ===");
  const allResults: SmokeResult[] = [];
  for (const s of runtime) {
    if (s.tools.length === 0) continue;
    const results = await smoke(s.frontmatter.name, s.tools as never);
    allResults.push(...results);
    for (const r of results) {
      const flag = r.ok ? "OK " : "FAIL";
      console.log(`[${flag}] ${r.skill}.${r.tool} — ${r.detail}`);
    }
  }

  const failed = allResults.filter((r) => !r.ok);
  if (failed.length > 0) {
    console.error(`\n${failed.length} smoke test(s) failed`);
    process.exit(1);
  }
  console.log("\nAll smoke tests passed.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
