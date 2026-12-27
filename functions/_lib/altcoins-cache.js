// CoinGyaan · Altcoins cache + refresh. Dominance from CoinLore,
// the Altcoin Season Index from the stored 90 day history.
// Stores previous dominance to derive a trend over time. Reuses OUTLOOK_KV.

import { computeAltcoins } from "./altcoins-engine.js";
import { PARAMS, EXCLUDE, REFRESH } from "./altcoins-config.js";
import { putIfChanged, staleEnough } from "./kv-write.js";

const UA = { "User-Agent": "CoinGyaan/1.0 (+https://coingyaan.com)" };

async function getJson(url, timeout = 4500) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, { headers: UA, signal: ctrl.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
  finally { clearTimeout(timer); }
}

async function dominance() {
  const cl = await getJson("https://api.coinlore.net/api/global/");
  const d = Array.isArray(cl) ? cl[0]?.btc_d : null;
  return d != null ? parseFloat(d) : null;
}

// The 90 day index is built by altcoins-history-cache.js from daily prices.
// Until that history exists there is no reading, and nothing is substituted.
async function season(env) {
  try {
    const v = JSON.parse(await env.OUTLOOK_KV.get("altcoins:hist:v1"));
    const r = v.series[v.series.length - 1];
    // a reading more than three days old is not today's reading
    if (Date.now() / 86400000 - r[0] > 3) return null;
    return { index: r[1], outperform: r[2], total: r[3], gainers: v.movers ? v.movers.gainers : null };
  } catch { return null; }
}

async function prevDominance(env) {
  try {
    const s = await env.OUTLOOK_KV.get(REFRESH.kvKey);
    if (s) { const o = JSON.parse(s); return o?.data?.dominance ?? null; }
  } catch { /* ignore */ }
  return null;
}

export async function refreshAltcoins(env) {
  if (!(await staleEnough(env, REFRESH.kvKey, REFRESH.refetchSeconds))) return { ok: true, skipped: true };
  const [dom, alt, prev] = await Promise.all([dominance(), season(env), prevDominance(env)]);
  if (dom == null && !alt) return { ok: false, reason: "no altcoin data" };
  const out = computeAltcoins({ dominance: dom, season: alt, prevDominance: prev });
  await putIfChanged(env, REFRESH.kvKey, out);
  return { ok: true, altcoins: out };
}

// The stored reading is only rewritten every half hour, so the index is taken
// from the history at read time. Every page then shows the same number as the
// Altcoin Season chart. Dominance and its trend stay as stored.
export async function readAltcoins(env, ctx) {
  const out = await readStored(env, ctx);
  if (!out.data) return out;
  const alt = await season(env);
  if (!alt) return out;
  const { dominance: dom, domTrend, domTrendTone } = out.data;
  const fresh = computeAltcoins({ dominance: dom, season: alt, prevDominance: null }).data;
  return { ...out, data: { ...fresh, dominance: dom, domTrend, domTrendTone } };
}

async function readStored(env, ctx) {
  let cached = null;
  try { const s = await env.OUTLOOK_KV.get(REFRESH.kvKey); if (s) cached = JSON.parse(s); } catch { /* ignore */ }
  const ageSec = cached ? (Date.now() - Date.parse(cached.asOf)) / 1000 : Infinity;
  if (cached && ageSec <= REFRESH.ttlSeconds) return meta(cached, "ok", ageSec);
  if (cached && ageSec <= REFRESH.staleSeconds) { if (ctx && ctx.waitUntil) ctx.waitUntil(guarded(env)); return meta(cached, "stale", ageSec); }
  const r = await guarded(env);
  if (r.ok) return meta(r.altcoins, "ok", 0);
  if (cached) return meta(cached, "stale", ageSec);
  return { asOf: new Date().toISOString(), status: "error", source: "coingyaan-altcoins-v1", data: null, error: "no data available" };
}

async function guarded(env) {
  try {
    if (await env.OUTLOOK_KV.get(REFRESH.lockKey)) return { ok: false, reason: "locked" };
    await env.OUTLOOK_KV.put(REFRESH.lockKey, "1", { expirationTtl: REFRESH.lockSeconds });
  } catch { /* proceed */ }
  try { return await refreshAltcoins(env); }
  finally { try { await env.OUTLOOK_KV.delete(REFRESH.lockKey); } catch { /* ignore */ } }
}

function meta(o, status, ageSec) { return { ...o, status, ageSeconds: Math.max(0, Math.round(ageSec)) }; }
