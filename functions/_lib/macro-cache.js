// CoinGyaan · Macro cache + refresh (macro-cache.js). Reuses the OUTLOOK_KV binding
// and the same stale-while-revalidate pattern as the other engines. FRED only.
// Requires env.FRED_API_KEY (a free credential). Without it, returns Unavailable
// rather than inventing data. Macro is context only and never feeds the Outlook score.

import { computeMacro } from "./macro-engine.js";
import { SERIES, REFRESH } from "./macro-config.js";
import { putIfChanged, staleEnough } from "./kv-write.js";

async function fetchSeries(id, key, limit) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4500);
  try {
    const url = "https://api.stlouisfed.org/fred/series/observations?series_id=" + id +
      "&api_key=" + key + "&file_type=json&sort_order=desc&limit=" + limit;
    const res = await fetch(url, { headers: { "User-Agent": "CoinGyaan/1.0 (+https://coingyaan.com)" }, signal: ctrl.signal });
    if (!res.ok) return null;
    const d = await res.json();
    return Array.isArray(d && d.observations) ? d.observations : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function refreshMacro(env) {
  if (!env || !env.FRED_API_KEY) return { ok: false, reason: "no FRED_API_KEY" };
  if (!(await staleEnough(env, REFRESH.kvKey, REFRESH.refetchSeconds))) return { ok: true, skipped: true };

  const rawByKey = {};
  // Sequential-ish fetch via Promise.all; FRED comfortably handles this at our cadence.
  await Promise.all(SERIES.map(async (def) => {
    rawByKey[def.key] = await fetchSeries(def.id, env.FRED_API_KEY, REFRESH.obsLimit);
  }));

  const out = computeMacro(rawByKey);
  if (out.status !== "ok") return { ok: false, reason: "no macro observations" };

  const payload = { asOf: new Date().toISOString(), source: "coingyaan-macro-v1", data: out };
  // Keep the previous payload for a future "what changed" diff. Best effort.
  try { const cur = await env.OUTLOOK_KV.get(REFRESH.kvKey); if (cur) await env.OUTLOOK_KV.put(REFRESH.prevKey, cur); } catch { /* ignore */ }
  await putIfChanged(env, REFRESH.kvKey, payload);
  return { ok: true, macro: payload };
}

export async function readMacro(env, ctx) {
  let cached = null;
  try { const s = await env.OUTLOOK_KV.get(REFRESH.kvKey); if (s) cached = JSON.parse(s); } catch { /* ignore */ }

  const ageSec = cached ? (Date.now() - Date.parse(cached.asOf)) / 1000 : Infinity;
  if (cached && ageSec <= REFRESH.ttlSeconds) return withMeta(cached, "ok", ageSec);
  if (cached && ageSec <= REFRESH.staleSeconds) {
    if (ctx && ctx.waitUntil) ctx.waitUntil(guardedRefresh(env));
    return withMeta(cached, "stale", ageSec);
  }
  const r = await guardedRefresh(env);
  if (r.ok && r.macro) return withMeta(r.macro, "ok", 0);
  if (cached) return withMeta(cached, "stale", ageSec);
  return { asOf: new Date().toISOString(), status: "unavailable", source: "coingyaan-macro-v1", data: null, error: r.reason || "no data available" };
}

async function guardedRefresh(env) {
  try {
    const locked = await env.OUTLOOK_KV.get(REFRESH.lockKey);
    if (locked) return { ok: false, reason: "locked" };
    await env.OUTLOOK_KV.put(REFRESH.lockKey, "1", { expirationTtl: REFRESH.lockSeconds });
  } catch { /* proceed */ }
  try { return await refreshMacro(env); }
  finally { try { await env.OUTLOOK_KV.delete(REFRESH.lockKey); } catch { /* ignore */ } }
}

function withMeta(o, status, ageSec) {
  return { ...o, status, ageSeconds: Math.max(0, Math.round(ageSec)) };
}
