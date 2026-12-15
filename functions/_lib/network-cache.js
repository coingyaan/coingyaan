// CoinGyaan · Network cache + refresh (network-cache.js). mempool.space only, keyless.
// Same stale-while-revalidate pattern as the other engines. Context only; never feeds
// the Outlook score. Each upstream call is independent so one failure does not blank
// the whole section: a missing input becomes an Unavailable metric, never zero.

import { computeNetwork } from "./network-engine.js";
import { MEMPOOL_BASE, REFRESH, BLOCKCHAIN_COM_ENABLED } from "./network-config.js";
import { putIfChanged, staleEnough } from "./kv-write.js";

async function getJson(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4500);
  try {
    const res = await fetch(url, { headers: { "User-Agent": "CoinGyaan/1.0 (+https://coingyaan.com)", accept: "application/json" }, signal: ctrl.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function refreshNetwork(env) {
  if (!(await staleEnough(env, REFRESH.kvKey, REFRESH.refetchSeconds))) return { ok: true, skipped: true };

  const [hashrate, diffAdj, pools, fees, mempool, rewardStats] = await Promise.all([
    getJson(MEMPOOL_BASE + "/v1/mining/hashrate/1m"),
    getJson(MEMPOOL_BASE + "/v1/difficulty-adjustment"),
    getJson(MEMPOOL_BASE + "/v1/mining/pools/1w"),
    getJson(MEMPOOL_BASE + "/v1/fees/recommended"),
    getJson(MEMPOOL_BASE + "/mempool"),
    getJson(MEMPOOL_BASE + "/v1/mining/reward-stats/144"),
  ]);

  // Blockchain.com is intentionally not fetched until its commercial terms are confirmed.
  void BLOCKCHAIN_COM_ENABLED;

  const out = computeNetwork({ hashrate, diffAdj, pools, fees, mempool, rewardStats });
  if (out.status !== "ok") return { ok: false, reason: "no network data" };

  const payload = { asOf: new Date().toISOString(), source: "coingyaan-network-v1", data: out };
  try { const cur = await env.OUTLOOK_KV.get(REFRESH.kvKey); if (cur) await env.OUTLOOK_KV.put(REFRESH.prevKey, cur); } catch { /* ignore */ }
  await putIfChanged(env, REFRESH.kvKey, payload);
  return { ok: true, network: payload };
}

export async function readNetwork(env, ctx) {
  let cached = null;
  try { const s = await env.OUTLOOK_KV.get(REFRESH.kvKey); if (s) cached = JSON.parse(s); } catch { /* ignore */ }

  const ageSec = cached ? (Date.now() - Date.parse(cached.asOf)) / 1000 : Infinity;
  if (cached && ageSec <= REFRESH.ttlSeconds) return withMeta(cached, "ok", ageSec);
  if (cached && ageSec <= REFRESH.staleSeconds) {
    if (ctx && ctx.waitUntil) ctx.waitUntil(guardedRefresh(env));
    return withMeta(cached, "stale", ageSec);
  }
  const r = await guardedRefresh(env);
  if (r.ok && r.network) return withMeta(r.network, "ok", 0);
  if (cached) return withMeta(cached, "stale", ageSec);
  return { asOf: new Date().toISOString(), status: "unavailable", source: "coingyaan-network-v1", data: null, error: r.reason || "no data available" };
}

async function guardedRefresh(env) {
  try {
    const locked = await env.OUTLOOK_KV.get(REFRESH.lockKey);
    if (locked) return { ok: false, reason: "locked" };
    await env.OUTLOOK_KV.put(REFRESH.lockKey, "1", { expirationTtl: REFRESH.lockSeconds });
  } catch { /* proceed */ }
  try { return await refreshNetwork(env); }
  finally { try { await env.OUTLOOK_KV.delete(REFRESH.lockKey); } catch { /* ignore */ } }
}

function withMeta(o, status, ageSec) {
  return { ...o, status, ageSeconds: Math.max(0, Math.round(ageSec)) };
}
