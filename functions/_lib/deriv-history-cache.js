// CoinGyaan · Derivatives historical collection cache (Stage 1). I/O layer.
// Reads the live product payloads from KV (no parallel fetch pipeline), enriches
// funding with settlement timestamps, builds one hourly observation and appends it
// to a per-UTC-day document with retention. Additive; never writes product keys.

import { buildObservation } from "./deriv-history-engine.js";
import {
  SCHEMA_VERSION, RETENTION_DAYS, KEY_PREFIX, INDEX_KEY, MARKER_KEY, LOCK_KEY,
  LOCK_SECONDS, SRC, REDISTRIBUTION, SETTLEMENT,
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

export async function collectDerivObservation(env) {
  // Hourly gate on the UTC clock hour: skip if this hour is already collected.
  // (An elapsed-time gate drifted with cron jitter and could skip whole hours.)
  try {
    const raw = await env.OUTLOOK_KV.get(MARKER_KEY);
    if (raw && String(JSON.parse(raw).asOf).slice(0, 13) === new Date().toISOString().slice(0, 13)) {
      return { ok: true, skipped: "not-due" };
    }
  } catch { /* fail-open: proceed */ }

  // Short lock so overlapping cron pings do not double-run.
  try {
    if (await env.OUTLOOK_KV.get(LOCK_KEY)) return { ok: true, skipped: "locked" };
    await env.OUTLOOK_KV.put(LOCK_KEY, "1", { expirationTtl: LOCK_SECONDS });
  } catch { /* proceed */ }

  try {
    const collectedAt = new Date().toISOString();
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
    let day = await readKV(env, dayKey);
    if (!day || typeof day !== "object" || !Array.isArray(day.observations)) {
      day = { date, schemaVersion: SCHEMA_VERSION, redistribution: REDISTRIBUTION, observations: [] };
    }

    // Dedupe: at most one observation per UTC hour.
    if (day.observations.some((o) => o.hour === obs.hour)) {
      try { await env.OUTLOOK_KV.put(MARKER_KEY, JSON.stringify({ asOf: collectedAt })); } catch { /* ignore */ }
      return { ok: true, skipped: "hour-exists", hour: obs.hour };
    }

    day.observations.push(obs);
    try { await env.OUTLOOK_KV.put(dayKey, JSON.stringify(day)); }
    catch (e) { return { ok: false, reason: "write failed: " + String(e) }; }

    // Index + retention prune. Write the index ONLY when the kept set actually
    // changes (a new date or a prune), so same-day hourly runs never rewrite it.
    let index = (await readKV(env, INDEX_KEY)) || [];
    if (!Array.isArray(index)) index = [];
    const prev = index.filter((v, i, a) => a.indexOf(v) === i).sort();
    let next = prev.slice();
    if (next.indexOf(date) === -1) next.push(date);
    next.sort();
    const cutoff = new Date(Date.now() - RETENTION_DAYS * 86400000).toISOString().slice(0, 10);
    const keep = [], drop = [];
    next.forEach((dt) => { (dt >= cutoff ? keep : drop).push(dt); });
    for (const dt of drop) { try { await env.OUTLOOK_KV.delete(KEY_PREFIX + dt); } catch { /* ignore */ } }
    if (JSON.stringify(keep) !== JSON.stringify(prev)) {
      try { await env.OUTLOOK_KV.put(INDEX_KEY, JSON.stringify(keep)); } catch { /* ignore */ }
    }
    try { await env.OUTLOOK_KV.put(MARKER_KEY, JSON.stringify({ asOf: collectedAt })); } catch { /* ignore */ }

    return {
      ok: true,
      hour: obs.hour,
      date,
      observationsToday: day.observations.length,
      coverage: { price: obs.price.value != null ? 1 : 0, oiVenues: obs.openInterest.coverageCount, fundingVenues: obs.funding.coverageCount },
      kept: keep.length,
      pruned: drop.length,
    };
  } finally {
    try { await env.OUTLOOK_KV.delete(LOCK_KEY); } catch { /* ignore */ }
  }
}
