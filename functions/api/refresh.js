// /api/refresh?key=SECRET   (POST or GET)
// Protected. Forces a recompute of every engine and writes KV. Cron calls this.
import { refreshOutlook } from "../_lib/cache.js";
import { refreshFearGreed } from "../_lib/fng-cache.js";
import { refreshMarkets } from "../_lib/markets-cache.js";
import { refreshFunding } from "../_lib/funding-cache.js";
import { refreshOpenInterest } from "../_lib/oi-cache.js";
import { refreshAltcoins } from "../_lib/altcoins-cache.js";
import { refreshStablecoins } from "../_lib/stablecoins-cache.js";
import { refreshEthMetrics } from "../_lib/eth-metrics-cache.js";
import { refreshETF } from "../_lib/etf-cache.js";
import { refreshMovement } from "../_lib/movement-cache.js";
import { refreshCandles } from "../_lib/candles-cache.js";
import { refreshMacro } from "../_lib/macro-cache.js";
import { refreshNetwork } from "../_lib/network-cache.js";
import { writeDailySnapshot } from "../_lib/snapshot.js";

export async function onRequest(context) {
  const { env, request } = context;
  const url = new URL(request.url);
  const key = url.searchParams.get("key") || request.headers.get("x-refresh-key");

  if (!env.REFRESH_KEY || key !== env.REFRESH_KEY) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }

  // Dispatch the derivatives history collector into its OWN invocation so it gets a
  // fresh subrequest budget and never competes with the heavy engine batch below.
  // Fire-and-forget and fully isolated: any failure here can never affect the product
  // refresh. The collector is hour-gated and locked, so firing it every 5 minutes is
  // safe. The key is passed server to server in a header and is never sent to a client.
  try {
    const collectUrl = new URL("/api/collect", url).toString();
    context.waitUntil(
      fetch(collectUrl, { headers: { "x-refresh-key": env.REFRESH_KEY } }).catch(() => {})
    );
  } catch (e) { /* ignore: collector is best-effort and isolated from the refresh */ }

  // Refresh each engine independently so one failing does not block the others.
  const [outlook, ethOutlook, solOutlook, fng, markets, funding, oi, altcoins, stablecoins, ethMetrics, etf, movement, candles, macro, network] = await Promise.allSettled([
    refreshOutlook(env),
    refreshOutlook(env, "eth"),
    refreshOutlook(env, "sol"),
    refreshFearGreed(env),
    refreshMarkets(env),
    refreshFunding(env),
    refreshOpenInterest(env),
    refreshAltcoins(env),
    refreshStablecoins(env),
    refreshEthMetrics(env),
    refreshETF(env),
    refreshMovement(env),
    refreshCandles(env),
    refreshMacro(env),
    refreshNetwork(env),
  ]);
  const unwrap = (r) => (r.status === "fulfilled" ? r.value : { ok: false, error: String(r.reason) });
  // Daily snapshot runs after the engines refresh so it reads fresh values. It is
  // date-guarded, so it writes at most once per UTC day and no-ops on every other ping.
  let snapshot;
  try { snapshot = await writeDailySnapshot(env); }
  catch (e) { snapshot = { ok: false, error: String(e) }; }
  // The derivatives history collector now runs in its own isolated invocation,
  // dispatched above via /api/collect, so it is not run inline here anymore.
  const body = { ok: true, outlook: unwrap(outlook), ethOutlook: unwrap(ethOutlook), solOutlook: unwrap(solOutlook), fng: unwrap(fng), markets: unwrap(markets), funding: unwrap(funding), oi: unwrap(oi), altcoins: unwrap(altcoins), stablecoins: unwrap(stablecoins), ethMetrics: unwrap(ethMetrics), etf: unwrap(etf), movement: unwrap(movement), candles: unwrap(candles), macro: unwrap(macro), network: unwrap(network), snapshot, derivHistory: "dispatched to /api/collect (isolated)" };
  // Always 200 so the diagnostic body is visible; cron treats any 2xx as success.
  return json(body, 200);
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}
