import { httpFetch } from "@/lib/http";
import type { ToolDef } from "@/app/agents/skills/types";

export interface GetDestinationBriefInput {
  city: string;
}

export interface DestinationBrief {
  title: string;
  extract: string;
  neighborhoods: string[];
  url: string;
}

interface WvSummary {
  title?: string;
  extract?: string;
  content_urls?: { desktop?: { page?: string } };
}

interface WvSection {
  line?: string;
  toclevel?: number;
}

interface WvMobileSections {
  remaining?: { sections?: WvSection[] };
}

const NEIGHBORHOOD_HINTS = ["districts", "neighborhoods", "neighbourhoods", "regions", "areas"];

export async function getDestinationBrief(
  input: GetDestinationBriefInput,
): Promise<DestinationBrief> {
  const title = encodeURIComponent(input.city.trim());
  const userAgent = process.env.NOMINATIM_USER_AGENT ?? "travel-agent-2/0.1";

  const summaryUrl = `https://en.wikivoyage.org/api/rest_v1/page/summary/${title}`;
  const sectionsUrl = `https://en.wikivoyage.org/api/rest_v1/page/mobile-sections/${title}`;
  const headers = { Accept: "application/json", "User-Agent": userAgent };

  const summaryRes = await httpFetch(summaryUrl, { method: "GET", headers });
  if (summaryRes.status === 404) {
    return {
      title: input.city,
      extract: "",
      neighborhoods: [],
      url: `https://en.wikivoyage.org/wiki/${title}`,
    };
  }
  if (summaryRes.status !== 200) {
    throw new Error(`Wikivoyage summary failed: ${summaryRes.status} ${summaryRes.body}`);
  }
  const summary = JSON.parse(summaryRes.body) as WvSummary;

  let neighborhoods: string[] = [];
  const sectionsRes = await httpFetch(sectionsUrl, { method: "GET", headers });
  if (sectionsRes.status === 200) {
    const sections = JSON.parse(sectionsRes.body) as WvMobileSections;
    const list = sections.remaining?.sections ?? [];
    const parentIdx = list.findIndex(
      (s) =>
        typeof s.line === "string" &&
        NEIGHBORHOOD_HINTS.some((h) => s.line!.toLowerCase().includes(h)),
    );
    if (parentIdx !== -1) {
      const parentLevel = list[parentIdx].toclevel ?? 1;
      for (let i = parentIdx + 1; i < list.length; i++) {
        const lvl = list[i].toclevel ?? 1;
        if (lvl <= parentLevel) break;
        if (list[i].line) neighborhoods.push(list[i].line!);
      }
    }
  }
  neighborhoods = neighborhoods.slice(0, 12);

  return {
    title: summary.title ?? input.city,
    extract: summary.extract ?? "",
    neighborhoods,
    url:
      summary.content_urls?.desktop?.page ??
      `https://en.wikivoyage.org/wiki/${title}`,
  };
}

export const tools: ToolDef[] = [
  {
    name: "getDestinationBrief",
    description:
      "Fetch a prose overview and neighborhood list for a city from Wikivoyage. No auth required.",
    parameters: {
      type: "object",
      properties: { city: { type: "string" } },
      required: ["city"],
    },
    handler: async (input) => getDestinationBrief(input as GetDestinationBriefInput),
  },
];
