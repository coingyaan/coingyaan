// /api/refresh?key=SECRET   (POST or GET)
// Protected. Forces a recompute of every engine and writes KV. Cron calls this.
import { refreshOutlook } from "../_lib/cache.js";
import { refreshFearGreed } from "../_lib/fng-cache.js";
import { refreshMarkets } from "../_lib/markets-cache.js";
import { refreshFunding } from "../_lib/funding-cache.js";
import { refreshOpenInterest } from "../_lib/oi-cache.js";
import { refreshAltcoins } from "../_lib/altcoins-cache.js";
import { refreshAltHistory } from "../_lib/altcoins-history-cache.js";
import { refreshStablecoins } from "../_lib/stablecoins-cache.js";
import { refreshEthMetrics } from "../_lib/eth-metrics-cache.js";
import { refreshETF } from "../_lib/etf-cache.js";
import { refreshMovement } from "../_lib/movement-cache.js";
import { refreshCandles } from "../_lib/candles-cache.js";
import { refreshMacro } from "../_lib/macro-cache.js";
import { refreshDominance } from "../_lib/dominance-cache.js";
import { refreshNetwork } from "../_lib/network-cache.js";
import { writeDailySnapshot } from "../_lib/snapshot.js";
import { refreshCoinalyze } from "../_lib/coinalyze-cron.js";

const ENGINES = {
  outlook: (env) => refreshOutlook(env),
  ethOutlook: (env) => refreshOutlook(env, "eth"),
  solOutlook: (env) => refreshOutlook(env, "sol"),
  fng: refreshFearGreed,
  markets: refreshMarkets,
  funding: refreshFunding,
  oi: refreshOpenInterest,
  altcoins: refreshAltcoins,
  altHistory: (env) => refreshAltHistory(env),
  stablecoins: refreshStablecoins,
  ethMetrics: refreshEthMetrics,
  etf: (env) => refreshETF(env),
  movement: refreshMovement,
  candles: refreshCandles,
  macro: refreshMacro,
  network: refreshNetwork,
  dominance: (env) => refreshDominance(env),
  coinalyze: (env) => refreshCoinalyze(env),
};

// Sized by worst-case external requests, each group well under 50.
export const GROUPS = {
  btc: ["outlook", "etf"],
  alts: ["ethOutlook", "solOutlook", "markets"],
  market: ["funding", "oi", "movement", "candles", "fng", "coinalyze"],
  context: ["altcoins", "altHistory", "stablecoins", "ethMetrics", "network", "macro", "dominance"],
};

export async function onRequest(context) {
  const { env, request } = context;
  const url = new URL(request.url);
  const key = url.searchParams.get("key") || request.headers.get("x-refresh-key");

  if (!env.REFRESH_KEY || key !== env.REFRESH_KEY) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }

  // ?group=<name> refreshes one slice so it stays inside the per-invocation limit
  // of 50 external requests. The cron worker calls every group, then "snapshot".
  // Without ?group the behaviour is unchanged: all engines, then the snapshot.
  const group = url.searchParams.get("group");
  if (group && group !== "snapshot" && !Object.prototype.hasOwnProperty.call(GROUPS, group)) {
    return json({ ok: false, error: "unknown group" }, 400);
  }
  const names = !group ? Object.keys(ENGINES) : group === "snapshot" ? [] : GROUPS[group];

  // Refresh each engine independently so one failing does not block the others.
  const results = await Promise.allSettled(names.map((n) => ENGINES[n](env)));
  const unwrap = (r) => (r.status === "fulfilled" ? r.value : { ok: false, error: String(r.reason) });
  const body = { ok: true };
  names.forEach((n, i) => { body[n] = unwrap(results[i]); });

  // Daily snapshot runs after the engines refresh so it reads fresh values. It is
  // date-guarded, so it writes at most once per UTC day and no-ops on every other ping.
  if (!group || group === "snapshot") {
    try { body.snapshot = await writeDailySnapshot(env); }
    catch (e) { body.snapshot = { ok: false, error: String(e) }; }
  }
  // Always 200 so the diagnostic body is visible; cron treats any 2xx as success.
  return json(body, 200);
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}
