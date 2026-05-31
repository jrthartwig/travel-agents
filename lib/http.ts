import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

const DEFAULT_TIMEOUT_MS = 8000;
const DEFAULT_RETRIES = 2;
const CACHE_DIR =
  process.env.HTTP_CACHE_DIR
    ? path.join(process.cwd(), process.env.HTTP_CACHE_DIR, "http")
    : path.join(process.cwd(), "data", "cache", "http");

export interface HttpOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  retries?: number;
  cache?: boolean;
}

export interface HttpResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

function hashKey(method: string, url: string, headers: Record<string, string>, body: string): string {
  const h = createHash("sha256");
  h.update(method);
  h.update("\n");
  h.update(url);
  h.update("\n");
  h.update(JSON.stringify(headers));
  h.update("\n");
  h.update(body);
  return h.digest("hex");
}

async function readCache(key: string): Promise<HttpResponse | null> {
  try {
    const file = path.join(CACHE_DIR, `${key}.json`);
    const raw = await fs.readFile(file, "utf8");
    return JSON.parse(raw) as HttpResponse;
  } catch {
    return null;
  }
}

async function writeCache(key: string, value: HttpResponse): Promise<void> {
  try {
    await fs.mkdir(CACHE_DIR, { recursive: true });
    const file = path.join(CACHE_DIR, `${key}.json`);
    await fs.writeFile(file, JSON.stringify(value, null, 2), "utf8");
  } catch {
    // ignore cache write failures
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function httpFetch(url: string, options: HttpOptions = {}): Promise<HttpResponse> {
  const method = (options.method ?? "GET").toUpperCase();
  const headers = options.headers ?? {};
  const body = options.body ?? "";
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const retries = options.retries ?? DEFAULT_RETRIES;
  const useCache = options.cache ?? true;

  const key = hashKey(method, url, headers, body);

  if (useCache) {
    const cached = await readCache(key);
    if (cached) return cached;
  }

  let lastErr: unknown = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method,
        headers,
        body: method === "GET" || method === "HEAD" ? undefined : body,
        signal: controller.signal,
      });
      const text = await res.text();
      const respHeaders: Record<string, string> = {};
      res.headers.forEach((v, k) => {
        respHeaders[k] = v;
      });
      const result: HttpResponse = {
        status: res.status,
        headers: respHeaders,
        body: text,
      };
      if (res.ok && useCache) {
        await writeCache(key, result);
      }
      if (!res.ok && res.status >= 500 && attempt < retries) {
        lastErr = new Error(`HTTP ${res.status}`);
      } else {
        return result;
      }
    } catch (err) {
      lastErr = err;
    } finally {
      clearTimeout(timer);
    }
    if (attempt < retries) {
      const backoff = 250 * Math.pow(2, attempt);
      await sleep(backoff);
    }
  }
  throw lastErr ?? new Error("httpFetch failed");
}
