// CoinGyaan · Stablecoins cache + refresh from DefiLlama (free, no key).
// Total supply history: stablecoincharts/all. Per-coin circulating: stablecoins.
// Reuses OUTLOOK_KV.

import { computeStablecoins } from "./stablecoins-engine.js";
import { REFRESH } from "./stablecoins-config.js";
import { putIfChanged, staleEnough } from "./kv-write.js";

const UA = { "User-Agent": "CoinGyaan/1.0 (+https://coingyaan.com)" };

async function getJson(url, timeout = 7000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, { headers: UA, signal: ctrl.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
  finally { clearTimeout(timer); }
}

function peggedUsd(v) {
  // DefiLlama returns either a number or an object like { peggedUSD: n }
  if (v == null) return null;
  if (typeof v === "number") return v;
  if (typeof v === "object" && Number.isFinite(v.peggedUSD)) return v.peggedUSD;
  return null;
}

// Supply history, ascending [{ ts, totalUsd }]. No id means all stablecoins; 1 is USDT, 2 is USDC.
async function history(id) {
  const rows = await getJson("https://stablecoins.llama.fi/stablecoincharts/all" + (id ? "?stablecoin=" + id : ""), 9000);
  if (!Array.isArray(rows) || !rows.length) return [];
  return rows
    .map((r) => ({ ts: parseInt(r.date, 10), totalUsd: peggedUsd(r.totalCirculatingUSD) }))
    .filter((r) => Number.isFinite(r.totalUsd))
    .sort((a, b) => a.ts - b.ts);
}

// Per-coin circulating [{ symbol, name, circulating }]
async function assets() {
  const j = await getJson("https://stablecoins.llama.fi/stablecoins?includePrices=false", 8000);
  const list = j?.peggedAssets;
  if (!Array.isArray(list)) return [];
  return list
    .map((a) => ({ symbol: (a.symbol || "").toUpperCase(), name: a.name || a.symbol, circulating: peggedUsd(a.circulating) }))
    .filter((a) => a.symbol && Number.isFinite(a.circulating) && a.circulating > 0);
}

// Chart series for the hub page, in millions of USD, one row per day.
// The USDT and USDC files are large, so they are refetched only every 12 hours. In between,
// earlier days are carried over and the newest day comes from the asset list.
const COINS = { usdt: { id: 1, symbol: "USDT" }, usdc: { id: 2, symbol: "USDC" } };
const COIN_HISTORY_SECONDS = 12 * 3600;
const day = (ts) => Math.floor(ts / 86400);
const millions = (n) => Math.round(n / 1e6);

export async function chartHistory(hist, ass, prev, now = Date.now()) {
  if (!hist.length) return prev || null;
  const d = hist.map((r) => day(r.ts));
  const out = { d, total: hist.map((r) => millions(r.totalUsd)), coinsAt: prev?.coinsAt || null };
  const due = !prev?.coinsAt || now - Date.parse(prev.coinsAt) > COIN_HISTORY_SECONDS * 1000;
  let fetched = 0;
  await Promise.all(Object.entries(COINS).map(async ([key, coin]) => {
    const rows = due || !prev?.[key] ? await history(coin.id) : [];
    if (rows.length) fetched++;
    const known = new Map();
    if (prev?.[key]) prev.d.forEach((x, i) => known.set(x, prev[key][i]));
    rows.forEach((r) => known.set(day(r.ts), millions(r.totalUsd)));
    if (!known.size) { out[key] = null; return; }
    const current = ass.find((a) => a.symbol === coin.symbol);
    if (current) known.set(d[d.length - 1], millions(current.circulating));
    out[key] = d.map((x) => (known.has(x) ? known.get(x) : null));
  }));
  if (fetched === 2) out.coinsAt = new Date(now).toISOString();
  return out;
}

// Daily Bitcoin price (whole dollars) on the same days as the supply history, for the
// chart overlay. Same provider as the supply data. Kept in KV and topped up every 12
// hours; a day with no price stays null, nothing is estimated.
export async function btcHistory(days, prev, now) {
  const have = new Map();
  if (prev && prev.btc) prev.d.forEach((d, i) => { if (prev.btc[i] != null) have.set(d, prev.btc[i]); });
  let at = (prev && prev.btcAt) || null;
  if (!at || now - Date.parse(at) >= 12 * 3600e3) {
    // 500 days per request: the first run fills everything, later runs only the recent days
    const from = at ? Math.max(days[0], Math.floor(Date.parse(at) / 864e5) - 5) : days[0];
    let ok = true;
    for (let start = from - 1; start <= days[days.length - 1]; start += 500) {
      const j = await getJson("https://coins.llama.fi/chart/coingecko:bitcoin?start=" + start * 86400 + "&span=500&period=1d", 9000);
      const rows = j && j.coins && j.coins["coingecko:bitcoin"] && j.coins["coingecko:bitcoin"].prices;
      if (!Array.isArray(rows) || !rows.length) { ok = false; break; }
      for (const r of rows) if (r.price > 0) have.set(Math.round(r.timestamp / 86400), Math.round(r.price));
    }
    if (ok) at = new Date(now).toISOString();
  }
  return { btc: have.size ? days.map((d) => have.get(d) ?? null) : null, btcAt: at };
}

export async function refreshStablecoins(env) {
  if (!(await staleEnough(env, REFRESH.kvKey, REFRESH.refetchSeconds))) return { ok: true, skipped: true };
  const [hist, ass] = await Promise.all([history(), assets()]);
  if ((!hist || !hist.length) && (!ass || !ass.length)) return { ok: false, reason: "no stablecoin data" };
  const out = computeStablecoins({ history: hist, assets: ass });
  let prev = null;
  try { const s = await env.OUTLOOK_KV.get(REFRESH.kvKey); if (s) prev = JSON.parse(s).history || null; } catch { /* ignore */ }
  out.history = await chartHistory(hist, ass, prev);
  if (hist.length && out.history) Object.assign(out.history, await btcHistory(out.history.d, prev, Date.now()));
  await putIfChanged(env, REFRESH.kvKey, out);
  return { ok: true, stablecoins: out };
}

export async function readStablecoins(env, ctx) {
  let cached = null;
  try { const s = await env.OUTLOOK_KV.get(REFRESH.kvKey); if (s) cached = JSON.parse(s); } catch { /* ignore */ }
  const ageSec = cached ? (Date.now() - Date.parse(cached.asOf)) / 1000 : Infinity;
  if (cached && ageSec <= REFRESH.ttlSeconds) return meta(cached, "ok", ageSec);
  if (cached && ageSec <= REFRESH.staleSeconds) { if (ctx && ctx.waitUntil) ctx.waitUntil(guarded(env)); return meta(cached, "stale", ageSec); }
  const r = await guarded(env);
  if (r.ok) return meta(r.stablecoins, "ok", 0);
  if (cached) return meta(cached, "stale", ageSec);
  return { asOf: new Date().toISOString(), status: "error", source: "coingyaan-stablecoins-v1", data: null, error: "no data available" };
}

async function guarded(env) {
  try {
    if (await env.OUTLOOK_KV.get(REFRESH.lockKey)) return { ok: false, reason: "locked" };
    await env.OUTLOOK_KV.put(REFRESH.lockKey, "1", { expirationTtl: REFRESH.lockSeconds });
  } catch { /* proceed */ }
  try { return await refreshStablecoins(env); }
  finally { try { await env.OUTLOOK_KV.delete(REFRESH.lockKey); } catch { /* ignore */ } }
}

function meta(o, status, ageSec) { return { ...o, status, ageSeconds: Math.max(0, Math.round(ageSec)) }; }
