## 3. Create the build-time custom agents
**Send to:** default GHCP agent

Create three GHCP custom agents under `.github/agents/`, each markdown with YAML frontmatter (`name`, `description`, `tools`) and instructions body.

**tools frontmatter:** use built-in tool IDs (`edit`, `search`, `runCommands`, `runTasks`, `usages`, `problems`, `changes`, `fetch`, `githubRepo`, `todos`) instead of abstract names.

1. `orchestrator-architect.md` -- specialist in multi-agent orchestrator design. Must read `.skills/agent-orchestration/SKILL.md` before answering.
2. `ui-specialist.md` -- Next.js + Tailwind + shadcn/ui specialist for streaming UI and per-agent status displays.
3. `backend-specialist.md` -- Foundry + runtime-agent specialist. Must list every runtime skill and every reference skill, and explicitly require reading matching `*-reference/REFERENCE.md` before external API changes.

Each body must include:
(a) one-sentence specialty,
(b) skills it relies on with paths,
(c) 3-5 "when invoked, you should..." rules,
(d) out-of-scope / defer section.
