import { promises as fs } from "node:fs";
import path from "node:path";
import { runtimeToolRegistry } from "./registry";
import type {
  LoadedSkills,
  ReferenceSkillEntry,
  RuntimeSkill,
  SkillFrontmatter,
  SkillKind,
} from "./types";

const SKILLS_DIR = path.join(process.cwd(), ".skills");

function parseFrontmatter(md: string): { data: Record<string, unknown>; body: string } {
  const match = md.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { data: {}, body: md };
  const data: Record<string, unknown> = {};
  for (const rawLine of match[1].split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    let value = line.slice(idx + 1).trim();
    if (
      (value.startsWith("'") && value.endsWith("'")) ||
      (value.startsWith('"') && value.endsWith('"'))
    ) {
      data[key] = value.slice(1, -1);
      continue;
    }
    if (value.startsWith("[") && value.endsWith("]")) {
      const inner = value.slice(1, -1).trim();
      if (!inner) {
        data[key] = [];
      } else {
        data[key] = inner
          .split(",")
          .map((s) => s.trim().replace(/^['"]|['"]$/g, ""))
          .filter(Boolean);
      }
      continue;
    }
    data[key] = value;
  }
  return { data, body: match[2].trim() };
}

function asString(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

function asStringArray(v: unknown): string[] {
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === "string");
  if (typeof v === "string" && v.length > 0) return [v];
  return [];
}

function asKind(v: unknown): SkillKind {
  return v === "reference" ? "reference" : "runtime";
}

function normalizeFrontmatter(slug: string, raw: Record<string, unknown>): SkillFrontmatter {
  return {
    name: asString(raw.name, slug),
    description: asString(raw.description),
    when_to_use: asString(raw.when_to_use),
    requires_env: asStringArray(raw.requires_env),
    kind: asKind(raw.kind),
  };
}

export async function loadSkills(): Promise<LoadedSkills> {
  const runtime: RuntimeSkill[] = [];
  const reference: ReferenceSkillEntry[] = [];

  let entries: string[];
  try {
    entries = await fs.readdir(SKILLS_DIR);
  } catch {
    return { runtime, reference };
  }

  for (const slug of entries) {
    const skillDir = path.join(SKILLS_DIR, slug);
    const stat = await fs.stat(skillDir).catch(() => null);
    if (!stat?.isDirectory()) continue;

    const skillMdPath = path.join(skillDir, "SKILL.md");
    let raw: string;
    try {
      raw = await fs.readFile(skillMdPath, "utf8");
    } catch {
      continue;
    }

    const { data, body } = parseFrontmatter(raw);
    const frontmatter = normalizeFrontmatter(slug, data);

    if (frontmatter.kind === "reference") {
      reference.push({ frontmatter, body });
      continue;
    }

    const tools = runtimeToolRegistry[slug] ?? [];
    runtime.push({
      frontmatter,
      body,
      systemPromptFragment: `# Skill: ${frontmatter.name}\n${body}`,
      tools,
    });
  }

  return { runtime, reference };
}
