// CoinGyaan Terminal · engine (engine.js)
// Exchange APIs -> venue adapters -> normalization -> snapshot. Each venue runs in isolation
// with its own timeout; one venue failing never blocks or zeroes the others.
import { TERMINAL, VENUES } from "./config.js";
import { STATUS, emptyRow, flagOutliers, summarize, applyFreshness } from "./normalize.js";
import * as hyperliquid from "./adapters/hyperliquid.js";
import * as lighter from "./adapters/lighter.js";
import * as variational from "./adapters/variational.js";
import * as txflow from "./adapters/txflow.js";
import * as arcus from "./adapters/arcus.js";
import * as binance from "./adapters/binance.js";
import * as bybit from "./adapters/bybit.js";
import * as okx from "./adapters/okx.js";
import * as kucoin from "./adapters/kucoin.js";
import * as coinbase from "./adapters/coinbase.js";

export const ADAPTERS = { hyperliquid, lighter, variational, txflow, arcus, binance, bybit, okx, kucoin, coinbase };

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error(`venue timed out after ${ms} ms`), { kind: "timeout" })), ms))]);

const errorText = (e) => {
  if (!e) return "unknown error";
  if (e.kind === "geo") return "not reachable from this server region";
  if (e.kind === "ratelimit") return "rate limited by venue";
  if (e.kind === "timeout") return "venue timed out";
  return String(e.message || e).slice(0, 160);
};

/** Run one venue and return { venueMeta, rows: {asset: row} }. Never throws. */
export async function runVenue(venue, assets, { now = Date.now(), adapters = ADAPTERS } = {}) {
  const t0 = Date.now();
  const meta = { id: venue.id, name: venue.name, type: venue.type, verified: !!venue.verified, docs: venue.docs, note: venue.note || null, status: "ok", error: null, latencyMs: null, fetchedAt: null };
  const rows = {};
  try {
    const res = await withTimeout(adapters[venue.id].fetchVenue(venue, assets), TERMINAL.venueTimeoutMs * 2 + 1000);
    const fetchedAt = new Date(now).toISOString();
    for (const a of assets) {
      const r = res?.[a];
      if (r === null || r === undefined) rows[a] = emptyRow(venue, a, STATUS.UNSUPPORTED, "market not listed on this venue");
      else if (r.unavailable) rows[a] = emptyRow(venue, a, STATUS.UNAVAILABLE, r.unavailable);
      else { r.fetchedAt = fetchedAt; rows[a] = applyFreshness(r, now, TERMINAL.delayedSourceSeconds); }
      rows[a].fetchedAt = rows[a].fetchedAt || fetchedAt;
    }
    meta.fetchedAt = fetchedAt;
    const allBad = assets.every((a) => rows[a].status === STATUS.UNAVAILABLE);
    meta.status = allBad ? "error" : assets.some((a) => rows[a].status === STATUS.UNAVAILABLE) ? "partial" : "ok";
    if (allBad) meta.error = rows[assets[0]].reason;
  } catch (e) {
    meta.status = "error";
    meta.error = errorText(e);
    for (const a of assets) rows[a] = emptyRow(venue, a, STATUS.UNAVAILABLE, meta.error);
  }
  meta.latencyMs = Date.now() - t0;
  return { meta, rows };
}

/**
 * Build a full snapshot. `previous` (the last snapshot) supplies last good values for venues
 * that fail now: they are carried forward ONLY within staleMaxSeconds and always marked "stale"
 * with their original fetch time, so a failed API never shows old values as current.
 */
/**
 * Activation state of one venue for this snapshot:
 *   live         verified, every enabled asset returned data and no metric is withheld
 *   partial      verified but some metrics are withheld or some assets are not enabled / not returned
 *   pending      not verified (production) - never fetched, never shows values
 *   unavailable  enabled but the venue could not be used in this refresh
 */
export function activationOf(venue, meta, rows, assets) {
  if (!meta || meta.status === "pending") return "pending";
  if (meta.status === "error") return "unavailable";
  const enabled = enabledAssets(venue, assets);
  const allRowsOk = assets.every((a) => rows[a] && (rows[a].status === STATUS.LIVE || rows[a].status === STATUS.DELAYED));
  const withheld = (venue.withhold || []).length > 0;
  return allRowsOk && enabled.length === assets.length && !withheld ? "live" : "partial";
}

/** Assets a venue is activated for. `venue.assets` limits a partially verified venue. */
export function enabledAssets(venue, assets) {
  return Array.isArray(venue.assets) && venue.assets.length ? assets.filter((a) => venue.assets.includes(a)) : assets;
}

export async function buildSnapshot({ preview = false, previous = null, now = Date.now(), adapters = ADAPTERS, venues = VENUES } = {}) {
  const assets = TERMINAL.assets;
  const active = venues.filter((v) => v.verified || preview);
  // In preview every asset is fetched; in production only the assets the venue is verified for.
  const results = await Promise.all(active.map((v) => runVenue(v, preview ? assets : enabledAssets(v, assets), { now, adapters })));
  const byVenue = Object.fromEntries(results.map((r) => [r.meta.id, r]));

  const venueMeta = venues.map((v) => {
    if (byVenue[v.id]) {
      const m = byVenue[v.id].meta;
      m.activation = activationOf(preview ? { ...v, assets: null } : v, m, byVenue[v.id].rows, assets);
      m.assets = preview ? assets : enabledAssets(v, assets);
      m.withheld = [...(v.withhold || [])];
      return m;
    }
    return { id: v.id, name: v.name, type: v.type, verified: false, docs: v.docs, note: v.note || null, status: "pending", activation: "pending", assets: [], withheld: [...(v.withhold || [])], error: null, latencyMs: null, fetchedAt: null };
  });

  const markets = {};
  for (const a of assets) {
    let rows = venues.map((v) => {
      const got = byVenue[v.id]?.rows?.[a];
      if (!got) return emptyRow(v, a, STATUS.PENDING, byVenue[v.id] ? "this asset is not yet verified on this venue" : "awaiting live verification");
      if (got.status === STATUS.UNAVAILABLE && previous) {
        const prev = previous.markets?.[a]?.rows?.find((r) => r.venue === v.id);
        if (prev && prev.price && prev.fetchedAt && (now - Date.parse(prev.fetchedAt)) / 1000 <= TERMINAL.staleMaxSeconds) {
          return { ...prev, flags: [], status: STATUS.STALE, reason: `latest fetch failed (${got.reason}); showing values from ${prev.fetchedAt}` };
        }
      }
      return got;
    });
    rows = flagOutliers(rows, TERMINAL.outlierPricePct);
    markets[a] = { rows, summary: summarize(rows) };
  }

  const okVenues = venueMeta.filter((m) => m.status === "ok" || m.status === "partial").length;
  return {
    source: TERMINAL.source,
    generatedAt: new Date(now).toISOString(),
    preview: !!preview,
    refreshSeconds: TERMINAL.clientRefreshSeconds,
    status: active.length === 0 ? "pending" : okVenues === 0 ? "error" : okVenues < active.length ? "partial" : "ok",
    counts: countActivation(venueMeta),
    venues: venueMeta,
    markets,
  };
}

export function countActivation(venueMeta) {
  const c = { live: 0, partial: 0, pending: 0, unavailable: 0, total: venueMeta.length };
  for (const m of venueMeta) c[m.activation] = (c[m.activation] || 0) + 1;
  c.active = c.live + c.partial;
  return c;
}
