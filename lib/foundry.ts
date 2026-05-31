import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

const DEFAULT_API_VERSION = "2024-10-21";
const CACHE_DIR = path.join(process.cwd(), "data", "cache", "foundry");

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  name?: string;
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
    message: { role: string; content: string };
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
