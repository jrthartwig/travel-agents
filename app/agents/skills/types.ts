export type SkillKind = "runtime" | "reference";

export interface SkillFrontmatter {
  name: string;
  description: string;
  when_to_use: string;
  requires_env: string[];
  kind: SkillKind;
}

export interface ToolDef {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  handler: (input: unknown) => Promise<unknown>;
}

export interface RuntimeSkill {
  frontmatter: SkillFrontmatter;
  body: string;
  systemPromptFragment: string;
  tools: ToolDef[];
}

export interface ReferenceSkillEntry {
  frontmatter: SkillFrontmatter;
  body: string;
}

export interface LoadedSkills {
  runtime: RuntimeSkill[];
  reference: ReferenceSkillEntry[];
}
