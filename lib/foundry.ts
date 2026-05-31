import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

const DEFAULT_API_VERSION = "2024-10-21";
const CACHE_DIR = path.join(process.cwd(), "data", "cache", "foundry");

export interface ToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  name?: string;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
}

export interface ToolSpec {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  handler: (input: unknown) => Promise<unknown>;
}

export interface ChatCompletionRequest {
  messages: ChatMessage[];
  temperature?: number;
  top_p?: number;
  max_tokens?: number;
  response_format?: { type: "text" | "json_object" };
  [key: string]: unknown;
}

export interface ChatCompletionResponse {
  id?: string;
  choices: Array<{
    index: number;
    finish_reason: string;
    message: {
      role: string;
      content: string | null;
      tool_calls?: ToolCall[];
    };
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
  [key: string]: unknown;
}

interface FoundryConfig {
  endpoint: string;
  apiKey: string;
  deployment: string;
  apiVersion: string;
}

function getConfig(): FoundryConfig {
  const endpoint = process.env.FOUNDRY_ENDPOINT;
  const apiKey = process.env.FOUNDRY_API_KEY;
  const deployment = process.env.FOUNDRY_DEPLOYMENT;
  const apiVersion = process.env.FOUNDRY_API_VERSION ?? DEFAULT_API_VERSION;
  if (!endpoint) throw new Error("FOUNDRY_ENDPOINT is not set");
  if (!apiKey) throw new Error("FOUNDRY_API_KEY is not set");
  if (!deployment) throw new Error("FOUNDRY_DEPLOYMENT is not set");
  return {
    endpoint: endpoint.replace(/\/+$/, ""),
    apiKey,
    deployment,
    apiVersion,
  };
}

function hashPrompt(deployment: string, request: ChatCompletionRequest): string {
  return createHash("sha256")
    .update(deployment)
    .update("\n")
    .update(JSON.stringify(request))
    .digest("hex");
}

async function readCache(key: string): Promise<ChatCompletionResponse | null> {
  try {
    const raw = await fs.readFile(path.join(CACHE_DIR, `${key}.json`), "utf8");
    return JSON.parse(raw) as ChatCompletionResponse;
  } catch {
    return null;
  }
}

async function writeCache(key: string, value: ChatCompletionResponse): Promise<void> {
  try {
    await fs.mkdir(CACHE_DIR, { recursive: true });
    await fs.writeFile(
      path.join(CACHE_DIR, `${key}.json`),
      JSON.stringify(value, null, 2),
      "utf8",
    );
  } catch {
    // ignore cache write failures
  }
}

export async function chatCompletion(
  request: ChatCompletionRequest,
): Promise<ChatCompletionResponse> {
  const cfg = getConfig();
  const devMode = process.env.NODE_ENV !== "production";
  const key = hashPrompt(cfg.deployment, request);

  if (devMode) {
    const cached = await readCache(key);
    if (cached) return cached;
  }

  const url = `${cfg.endpoint}/openai/deployments/${cfg.deployment}/chat/completions?api-version=${cfg.apiVersion}`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-key": cfg.apiKey,
    },
    body: JSON.stringify(request),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Foundry chat completion failed: ${res.status} ${text}`);
  }
  const data = JSON.parse(text) as ChatCompletionResponse;

  if (devMode) {
    await writeCache(key, data);
  }

  return data;
}

// ---------------------------------------------------------------------------
// Tool-calling loop
// ---------------------------------------------------------------------------

export interface ToolLoopInput {
  agent: string;
  systemPrompt: string;
  userPrompt: string;
  tools: ToolSpec[];
  maxToolCalls: number;
  temperature?: number;
  maxRounds?: number;
}

export interface ToolLoopResult {
  finalAnswer: string;
  toolCallCount: number;
}

function stripJsonFences(s: string): string {
  let out = s.trim();
  if (out.startsWith("```")) {
    out = out.replace(/^```(?:json|JSON)?\s*\n?/, "").replace(/\n?```\s*$/, "");
  }
  return out.trim();
}

export async function toolLoop(input: ToolLoopInput): Promise<ToolLoopResult> {
  const { agent, systemPrompt, userPrompt, tools, maxToolCalls } = input;
  const temperature = input.temperature ?? 0.3;
  const maxRounds = input.maxRounds ?? maxToolCalls + 2;

  const toolImpls = new Map<string, ToolSpec["handler"]>();
  for (const t of tools) toolImpls.set(t.name, t.handler);

  const toolSchemas = tools.map((t) => ({
    type: "function" as const,
    function: { name: t.name, description: t.description, parameters: t.parameters },
  }));

  const messages: ChatMessage[] = [
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ];

  let toolCallCount = 0;

  for (let round = 0; round < maxRounds; round++) {
    const res = await chatCompletion({
      messages,
      temperature,
      tools: toolSchemas,
      tool_choice: "auto",
    } as ChatCompletionRequest);

    const msg = res.choices?.[0]?.message;
    if (!msg) throw new Error(`${agent}: empty choices from Foundry`);

    if (msg.tool_calls && msg.tool_calls.length > 0) {
      messages.push({
        role: "assistant",
        content: msg.content ?? "",
        tool_calls: msg.tool_calls,
      });

      for (const call of msg.tool_calls) {
        if (toolCallCount >= maxToolCalls) {
          throw new Error(`Tool call budget exceeded for ${agent}: max ${maxToolCalls}`);
        }
        toolCallCount++;

        const impl = toolImpls.get(call.function.name);
        let result: unknown;
        if (!impl) {
          result = { error: `unknown tool: ${call.function.name}` };
        } else {
          try {
            const args = call.function.arguments ? JSON.parse(call.function.arguments) : {};
            result = await impl(args);
          } catch (err) {
            result = { error: err instanceof Error ? err.message : String(err) };
          }
        }

        messages.push({
          role: "tool",
          tool_call_id: call.id,
          content: JSON.stringify(result),
        });
      }
      continue;
    }

    // Final answer
    const raw = typeof msg.content === "string" ? msg.content : "";
    if (!raw.trim()) {
      throw new Error(`${agent}: empty final answer from Foundry`);
    }
    return { finalAnswer: stripJsonFences(raw), toolCallCount };
  }

  throw new Error(`${agent}: tool loop exceeded ${maxRounds} rounds without final answer`);
}

export function parseStrictJson<T>(agent: string, raw: string): T {
  const cleaned = stripJsonFences(raw);
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const preview = cleaned.slice(0, 200);
    throw new Error(`${agent} returned non-JSON final answer: ${preview}`);
  }
}

