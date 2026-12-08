import { log, errMsg } from "./logger";

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class HttpError extends Error {
  constructor(public status: number, message: string, public body?: string, public retryAfterMs?: number) {
    super(message);
  }
}

export async function retry<T>(
  fn: (attempt: number) => Promise<T>,
  opts: { label: string; attempts?: number; baseMs?: number; shouldRetry?: (e: unknown) => boolean },
): Promise<T> {
  const attempts = opts.attempts ?? 3;
  const baseMs = opts.baseMs ?? 2000;
  let last: unknown;
  for (let i = 1; i <= attempts; i++) {
    try {
      return await fn(i);
    } catch (e) {
      last = e;
      const retriable = opts.shouldRetry ? opts.shouldRetry(e) : defaultRetriable(e);
      if (i === attempts || !retriable) break;
      const wait = e instanceof HttpError && e.retryAfterMs ? e.retryAfterMs : baseMs * 2 ** (i - 1) + Math.random() * 500;
      log.warn(`${opts.label} failed (attempt ${i}/${attempts}): ${errMsg(e)} — retrying in ${Math.round(wait / 1000)}s`);
      await sleep(wait);
    }
  }
  throw last;
}

export function defaultRetriable(e: unknown): boolean {
  if (e instanceof HttpError) return e.status === 429 || e.status >= 500 || e.status === 408;
  const m = errMsg(e).toLowerCase();
  return m.includes("fetch failed") || m.includes("timeout") || m.includes("econnreset") || m.includes("socket");
}

export async function fetchJson<T = any>(url: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
  const { timeoutMs = 60000, ...rest } = init;
  const res = await fetch(url, { ...rest, signal: AbortSignal.timeout(timeoutMs) });
  const text = await res.text();
  if (!res.ok) {
    const ra = Number(res.headers.get("retry-after"));
    throw new HttpError(res.status, `HTTP ${res.status} from ${new URL(url).host}${new URL(url).pathname}: ${text.slice(0, 500)}`, text, ra ? ra * 1000 : undefined);
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`Non-JSON response from ${new URL(url).host}: ${text.slice(0, 200)}`);
  }
}
