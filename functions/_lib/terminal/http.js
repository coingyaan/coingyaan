// CoinGyaan Terminal · HTTP helper (http.js)
// Timeout, one bounded retry and error classification. Never throws.
import { TERMINAL } from "./config.js";

const UA = { "User-Agent": "CoinGyaan-Terminal/1.0 (+https://coingyaan.com/terminal/)", Accept: "application/json" };

export class FetchError extends Error {
  constructor(kind, message, httpStatus) {
    super(message);
    this.kind = kind; // timeout | network | http | geo | ratelimit | parse | schema
    this.httpStatus = httpStatus;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Fetch JSON with a timeout and at most `retries` retries on network errors,
 * timeouts and 5xx. 4xx is not retried. 429 and 451/403 are classified so the UI
 * can say "rate limited" or "not available from this region" instead of a generic error.
 */
export async function getJson(url, opts = {}) {
  const retries = opts.retries ?? TERMINAL.retries;
  const timeout = opts.timeout ?? TERMINAL.venueTimeoutMs;
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(url, {
        method: opts.method || "GET",
        headers: { ...UA, ...(opts.body ? { "Content-Type": "application/json" } : {}), ...(opts.headers || {}) },
        body: opts.body ? JSON.stringify(opts.body) : undefined,
        signal: ctrl.signal,
      });
      if (res.status === 429) throw new FetchError("ratelimit", "rate limited (429)", 429);
      if (res.status === 451 || res.status === 403) throw new FetchError("geo", `access refused (${res.status}), possibly region restricted`, res.status);
      if (res.status >= 500) { lastErr = new FetchError("http", `upstream ${res.status}`, res.status); }
      else if (!res.ok) throw new FetchError("http", `upstream ${res.status}`, res.status);
      else {
        try { return await res.json(); }
        catch { throw new FetchError("parse", "response was not valid JSON"); }
      }
    } catch (e) {
      if (e instanceof FetchError && e.kind !== "http") throw e; // not retryable
      if (e instanceof FetchError && e.httpStatus && e.httpStatus < 500) throw e;
      lastErr = e?.name === "AbortError" ? new FetchError("timeout", `timed out after ${timeout} ms`) : (e instanceof FetchError ? e : new FetchError("network", String(e?.message || e)));
    } finally {
      clearTimeout(timer);
    }
    if (attempt < retries) await sleep(250 * (attempt + 1));
  }
  throw lastErr || new FetchError("network", "request failed");
}

/** Small per-isolate memo for slow-moving metadata (intervals, ids, multipliers). */
const memo = new Map();
export async function cachedMeta(key, ttlSeconds, loader) {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < ttlSeconds * 1000) return hit.value;
  const value = await loader();
  memo.set(key, { at: Date.now(), value });
  return value;
}
export function clearMetaCache() { memo.clear(); }
