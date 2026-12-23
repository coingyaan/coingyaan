// CoinGyaan · Derivatives historical collection cache (Stage 1). I/O layer.
// Reads the live product payloads from KV (no parallel fetch pipeline), enriches
// funding with settlement timestamps, builds one hourly observation and appends it
// to a per-UTC-day document with retention. Additive; never writes product keys.

import { buildObservation } from "./deriv-history-engine.js";
import {
  SCHEMA_VERSION, RETENTION_DAYS, KEY_PREFIX, INDEX_KEY, SRC, REDISTRIBUTION, SETTLEMENT,
} from "./deriv-history-config.js";

const UA = { "User-Agent": "CoinGyaan/1.0 (+https://coingyaan.com)" };

async function getJson(url, opts = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeout || 4000);
  try {
    const res = await fetch(url, { method: opts.method || "GET", headers: { ...UA }, signal: ctrl.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
  finally { clearTimeout(timer); }
}

async function readKV(env, key) {
  try { const s = await env.OUTLOOK_KV.get(key); return s ? JSON.parse(s) : null; }
  catch { return null; }
}

function iso(ms) {
  const n = parseInt(ms, 10);
  return Number.isFinite(n) && n > 0 ? new Date(n).toISOString() : null;
}

// Funding settlement timestamps per venue. Values come from KV; these endpoints are
// consulted ONLY for next/last funding time. Fully fail-open: any failure -> omit.
// Hyperliquid funding is hourly and has no 8h settlement window, so it is not listed.
async function fetchSettlements() {
  const out = {};
  const [bb, ok, bn] = await Promise.all([
    getJson(`https://api.bybit.com/v5/market/tickers?category=linear&symbol=${SETTLEMENT.symbol}`),
    getJson(`https://www.okx.com/api/v5/public/funding-rate?instId=${SETTLEMENT.okxInst}`),
    getJson(`https://fapi.binance.com/fapi/v1/premiumIndex?symbol=${SETTLEMENT.symbol}`),
  ]);
  const bRow = bb && bb.result && bb.result.list && bb.result.list[0];
  if (bRow && bRow.nextFundingTime) out.Bybit = { nextFundingTime: iso(bRow.nextFundingTime), lastFundingTime: null };
  const oRow = ok && ok.data && ok.data[0];
  if (oRow) out.OKX = { nextFundingTime: iso(oRow.fundingTime), lastFundingTime: iso(oRow.prevFundingTime) }; // OKX fundingTime is the upcoming settlement
  if (bn && bn.nextFundingTime) out.Binance = { nextFundingTime: iso(bn.nextFundingTime), lastFundingTime: iso(bn.time) };
  return out;
}

// KV has no atomic update. To keep runs from different hours apart, a run may only
// write inside the UTC hour it started in and before minute 55, and no run starts
// after minute 49. This separates one hour's write from the next hour's read by at
// least 5 minutes.
// RESIDUAL LIMITATION: this reduces the race, it does not remove it. KV is
// eventually consistent: a write can take 60 seconds "or more" to be visible in
// another location, with no stated upper bound. A run that reads an older copy of
// the day document would overwrite the newer records. Only atomic storage (for
// example a Durable Object) closes this.
const START_CUTOFF_MINUTE = 50;
const WRITE_CUTOFF_MINUTE = 55;
// Earlier days checked when today is added to the index (see below).
const INDEX_REPAIR_DAYS = 7;

export async function collectDerivObservation(env) {
  // Hourly gate on the UTC clock hour. Today's day document is its own gate, so
  // no separate marker or lock key is written: one KV write per collected hour.
  // Overlapping calls in the same hour each write earlier records plus one record
  // for this hour, so the last write wins and the hour is never duplicated.
  // A failed read must stop the run: writing then would replace the day's records.
  const now = new Date().toISOString();
  if (new Date(now).getUTCMinutes() >= START_CUTOFF_MINUTE) return { ok: true, skipped: "window-closed" };
  let existing;
  try {
    const raw = await env.OUTLOOK_KV.get(KEY_PREFIX + now.slice(0, 10));
    existing = raw ? JSON.parse(raw) : null;
  } catch (e) { return { ok: false, reason: "day read failed: " + String(e) }; }
  if (existing && !Array.isArray(existing.observations)) return { ok: false, reason: "day document invalid" };
  if (existing && existing.observations.some((o) => o.hour === now.slice(0, 13))) {
    return { ok: true, skipped: "not-due" };
  }

  const collectedAt = now;
  const [outlook, oi, funding] = await Promise.all([
    readKV(env, SRC.outlook), readKV(env, SRC.oi), readKV(env, SRC.funding),
  ]);
  if (!outlook && !oi && !funding) return { ok: false, reason: "no source payloads yet" };

  // Only enrich with settlement timestamps when funding data is present. If funding
  // is unavailable this cycle, skip the three settlement requests entirely.
  const settlements = funding ? await fetchSettlements() : {};
  const obs = buildObservation({ collectedAt, outlook, oi, funding, fundingSettlements: settlements });

  const date = collectedAt.slice(0, 10);
  const dayKey = KEY_PREFIX + date;
  const day = existing || { date, schemaVersion: SCHEMA_VERSION, redistribution: REDISTRIBUTION, observations: [] };

  day.observations.push(obs);
  // Checked immediately before the write. A run that is too late records nothing:
  // a visible gap is better than overwriting a later hour.
  const writeAt = new Date();
  if (writeAt.toISOString().slice(0, 13) !== obs.hour || writeAt.getUTCMinutes() >= WRITE_CUTOFF_MINUTE) {
    return { ok: false, reason: "write window closed" };
  }
  try { await env.OUTLOOK_KV.put(dayKey, JSON.stringify(day)); }
  catch (e) { return { ok: false, reason: "write failed: " + String(e) }; }

  // Index + retention prune. Write the index ONLY when the kept set actually
  // changes (a new date or a prune), so same-day hourly runs never rewrite it.
  // An index that cannot be read is left untouched: rewriting it from today alone
  // would drop every earlier day from view. The next hourly run tries again.
  let index;
  try {
    const raw = await env.OUTLOOK_KV.get(INDEX_KEY);
    index = raw ? JSON.parse(raw) : [];
  } catch { index = null; }
  // A day is normally listed by its first successful run. If the index could not be
  // read then and no later run followed that day, the day document exists but is
  // unlisted. So when today is about to be added, also look for recent unlisted
  // days. This adds reads only, never writes. A failed look leaves the index alone.
  const found = [];
  if (Array.isArray(index) && index.indexOf(date) === -1) {
    for (let i = 1; i <= INDEX_REPAIR_DAYS; i++) {
      const earlier = new Date(Date.parse(date) - i * 86400000).toISOString().slice(0, 10);
      if (index.indexOf(earlier) !== -1) continue;
      try { if (await env.OUTLOOK_KV.get(KEY_PREFIX + earlier)) found.push(earlier); }
      catch { index = null; break; }
    }
  }
  let keep = null, drop = [];
  if (Array.isArray(index)) {
    const prev = index.filter((v, i, a) => a.indexOf(v) === i).sort();
    let next = prev.concat(found);
    if (next.indexOf(date) === -1) next.push(date);
    next.sort();
    const cutoff = new Date(Date.now() - RETENTION_DAYS * 86400000).toISOString().slice(0, 10);
    keep = [];
    next.forEach((dt) => { (dt >= cutoff ? keep : drop).push(dt); });
    for (const dt of drop) { try { await env.OUTLOOK_KV.delete(KEY_PREFIX + dt); } catch { /* ignore */ } }
    if (JSON.stringify(keep) !== JSON.stringify(prev)) {
      try { await env.OUTLOOK_KV.put(INDEX_KEY, JSON.stringify(keep)); } catch { /* ignore */ }
    }
  }

  return {
    ok: true,
    hour: obs.hour,
    date,
    observationsToday: day.observations.length,
    coverage: { price: obs.price.value != null ? 1 : 0, oiVenues: obs.openInterest.coverageCount, fundingVenues: obs.funding.coverageCount },
    kept: keep ? keep.length : null,
    pruned: drop.length,
  };
}
