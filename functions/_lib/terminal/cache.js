// CoinGyaan Terminal · cache layer (cache.js)
// Uses the Cloudflare Cache API (per colo) instead of KV, so Terminal adds zero KV writes and
// visitors never poll exchanges: at most one refresh per colo roughly every refreshAfterSeconds.
//   fresh  (age < refreshAfterSeconds)            serve cached
//   aging  (age < hardMaxSeconds)                 serve cached, refresh in the background (waitUntil)
//   cold / too old                                 refresh synchronously; if that fails, serve an
//                                                  error payload, never an expired snapshot as current
// Per-isolate request coalescing prevents a burst of visitors from triggering parallel refreshes.
import { TERMINAL } from "./config.js";
import { buildSnapshot } from "./engine.js";
import { summarize } from "./normalize.js";

let inflight = null;
let memSnap = null; // per-isolate copy, also used as `previous` for stale carry-forward

const ageOf = (s) => (s && s.generatedAt ? (Date.now() - Date.parse(s.generatedAt)) / 1000 : Infinity);
const keyFor = (preview) => new Request(TERMINAL.cacheKey + (preview ? "?preview=1" : ""));

async function cacheGet(preview) {
  try {
    if (typeof caches === "undefined" || !caches.default) return null;
    const res = await caches.default.match(keyFor(preview));
    return res ? await res.json() : null;
  } catch { return null; }
}
async function cachePut(snap, preview) {
  try {
    if (typeof caches === "undefined" || !caches.default) return;
    await caches.default.put(keyFor(preview), new Response(JSON.stringify(snap), {
      headers: { "content-type": "application/json", "cache-control": `public, max-age=${TERMINAL.hardMaxSeconds}` },
    }));
  } catch { /* cache is best effort */ }
}

async function refresh(preview, previous) {
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const snap = await buildSnapshot({ preview, previous });
      memSnap = snap;
      await cachePut(snap, preview);
      return snap;
    } finally { inflight = null; }
  })();
  return inflight;
}

export async function readTerminal(env, ctx, opts = {}) {
  const preview = !!opts.preview;
  let snap = memSnap && memSnap.preview === preview ? memSnap : await cacheGet(preview);
  const age = ageOf(snap);
  if (snap && age < TERMINAL.refreshAfterSeconds) return finalize(snap, "cache");
  if (snap && age < TERMINAL.hardMaxSeconds) {
    const p = refresh(preview, snap);
    if (ctx && ctx.waitUntil) { ctx.waitUntil(p.catch(() => {})); return finalize(snap, "cache-refreshing"); }
    try { return finalize(await p, "refreshed"); } catch { return finalize(snap, "cache"); }
  }
  try { return finalize(await refresh(preview, snap && age < TERMINAL.hardMaxSeconds ? snap : null), "refreshed"); }
  catch (e) {
    return { source: TERMINAL.source, generatedAt: new Date().toISOString(), status: "error", error: "market data service unavailable", venues: [], markets: {}, refreshSeconds: TERMINAL.clientRefreshSeconds };
  }
}

/** Re-evaluate row freshness at serve time so an aging snapshot is never presented as current. */
function finalize(snap, servedFrom) {
  const now = Date.now();
  const out = JSON.parse(JSON.stringify(snap));
  out.servedAt = new Date(now).toISOString();
  out.ageSeconds = Math.max(0, Math.round(ageOf(snap)));
  out.servedFrom = servedFrom;
  for (const a of Object.keys(out.markets || {})) {
    let changed = false;
    for (const r of out.markets[a].rows) {
      if (!r.fetchedAt || !r.price) continue;
      const age = (now - Date.parse(r.fetchedAt)) / 1000;
      if ((r.status === "live" || r.status === "delayed") && age > TERMINAL.currentSeconds) {
        r.status = age > TERMINAL.staleMaxSeconds ? "unavailable" : "stale";
        r.reason = `values are ${Math.round(age)} s old`;
        if (r.status === "unavailable") { r.price = null; r.funding = null; r.oi = null; r.volume = null; }
        changed = true;
      }
    }
    if (changed) out.markets[a].summary = summarize(out.markets[a].rows);
  }
  return out;
}

export function _resetForTests() { inflight = null; memSnap = null; }
