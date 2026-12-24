// CoinGyaan · ETF Flows cache + refresh (SoSoValue Open API).
// The SOSOVALUE_API_KEY is read from the server-side environment only and is
// never returned to the browser. Reuses the OUTLOOK_KV binding and the same
// stale-while-revalidate pattern, but on a slow cadence since ETF data updates
// about once per trading day. Any failed source yields null, never fake data.

import { computeEtf } from "./etf-engine.js";
import { SOSO, REFRESH, ALTS, ETF_NET } from "./etf-config.js";
import { putIfChanged } from "./kv-write.js";

const UA = { "User-Agent": "CoinGyaan/1.0 (+https://coingyaan.com)" };

async function getJson(url, headers, timeout) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout || 6000);
  try {
    const res = await fetch(url, { headers: { ...UA, ...(headers || {}) }, signal: ctrl.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
  finally { clearTimeout(timer); }
}

// SoSoValue responses may be a bare array/object or wrapped as {code,msg,data}.
// Accept either shape rather than assume one.
function unwrap(resp) {
  if (resp == null) return null;
  if (Array.isArray(resp)) return resp;
  if (resp.data !== undefined) return resp.data;
  return resp;
}

function sosoHeaders(env) {
  const key = env[SOSO.keyEnv];
  return key ? { "x-soso-api-key": key } : null;
}

async function fetchSummaryHistory(env, symbol = SOSO.symbol) {
  const h = sosoHeaders(env); if (!h) return null;
  const url = `${SOSO.base}/etfs/summary-history?symbol=${symbol}&country_code=${SOSO.countryCode}&limit=${SOSO.historyLimit}`;
  const data = unwrap(await getJson(url, h));
  return Array.isArray(data) && data.length ? data : null;
}

async function fetchList(env, symbol = SOSO.symbol) {
  const h = sosoHeaders(env); if (!h) return null;
  const url = `${SOSO.base}/etfs?symbol=${symbol}&country_code=${SOSO.countryCode}`;
  const data = unwrap(await getJson(url, h));
  return Array.isArray(data) ? data : null;
}

async function fetchSnapshot(env, ticker) {
  const h = sosoHeaders(env); if (!h) return null;
  const url = `${SOSO.base}/etfs/${encodeURIComponent(ticker)}/market-snapshot`;
  const data = unwrap(await getJson(url, h));
  if (!data || typeof data !== "object") return null;
  return { ticker: data.ticker || ticker, name: undefined, ...data };
}

// Per-fund snapshots, fetched in small batches to respect the 20 req/min limit.
async function fetchFunds(env, list) {
  if (!Array.isArray(list) || !list.length) return [];
  const nameByTicker = new Map(list.map((e) => [e.ticker, e.name]));
  const tickers = list.map((e) => e.ticker).filter(Boolean).slice(0, 15);
  const out = [];
  const batch = 5;
  for (let i = 0; i < tickers.length; i += batch) {
    const chunk = tickers.slice(i, i + batch);
    const res = await Promise.all(chunk.map((t) => fetchSnapshot(env, t)));
    res.forEach((s) => { if (s) { s.name = nameByTicker.get(s.ticker) || s.ticker; out.push(s); } });
  }
  return out;
}

// Daily BTC closes with dates, from Bybit (edge-friendly, no key), for the price
// vs flows overlay. Best-effort: null on failure just hides the overlay.
async function fetchDailyPrice() {
  const url = `https://api.bybit.com/v5/market/kline?category=linear&symbol=${REFRESH.priceSymbol}&interval=D&limit=${REFRESH.priceDays}`;
  const d = await getJson(url);
  const list = d?.result?.list;
  if (!Array.isArray(list) || !list.length) return null;
  return list.map((r) => ({
    date: new Date(Number(r[0])).toISOString().slice(0, 10),
    close: parseFloat(r[4]),
  })).filter((p) => Number.isFinite(p.close));
}

// The provider returns only about one month of daily history per call, so older
// days already held are kept and new ones are added. Fresh values win. Old days
// are kept only while the two ranges overlap, so the series never has a hole.
const MAX_DAYS = 800;
export function mergeHistory(fresh, held) {
  const dates = fresh.map((r) => String(r.date)).sort();
  if (!Array.isArray(held) || !held.length || !dates.length) return fresh;
  if (dates[0] > held[held.length - 1].date) return fresh;
  const usd = (m) => (typeof m === "number" ? Math.round(m * 1e6) : null);
  const older = held.filter((d) => d.date < dates[0]).map((d) => ({
    date: d.date, total_net_inflow: usd(d.netM), cum_net_inflow: usd(d.cumM), total_net_assets: usd(d.aumM),
  }));
  return older.concat(fresh).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, MAX_DAYS);
}

async function readCached(env) {
  try { const s = await env.OUTLOOK_KV.get(REFRESH.kvKey); if (s) return JSON.parse(s); } catch { /* ignore */ }
  return null;
}

export async function readAlts(env) {
  try { const s = await env.OUTLOOK_KV.get(ALTS.kvKey); if (s) return JSON.parse(s).assets || {}; } catch { /* ignore */ }
  return {};
}

// Refresh the one asset that was tried longest ago, if it is due. A failed fetch
// keeps the last good data and its own fetchedAt, so age stays visible.
export async function refreshAltAsset(env) {
  if (!sosoHeaders(env)) return null;
  const assets = await readAlts(env);
  const tried = (s) => Date.parse(assets[s]?.triedAt || 0) || 0;
  const symbol = ALTS.symbols.slice().sort((a, b) => tried(a) - tried(b))[0];
  if ((Date.now() - tried(symbol)) / 1000 < ALTS.refetchSeconds) return null;

  const now = new Date().toISOString();
  const history = await fetchSummaryHistory(env, symbol);
  let entry = { ...(assets[symbol] || { available: false }), triedAt: now };
  if (history) {
    const funds = await fetchFunds(env, (await fetchList(env, symbol)) || []);
    const c = computeEtf(history, funds, null);
    if (c.available) entry = { available: true, fetchedAt: now, triedAt: now, metrics: c.metrics, daily: c.daily, funds: c.concentration?.funds || [] };
  }
  await putIfChanged(env, ALTS.kvKey, { assets: { ...assets, [symbol]: entry } });
  return symbol;
}

export async function refreshETF(env, opts) {
  const force = opts && opts.force;
  // Slow-cadence throttle: skip refetch if the cache is younger than refetchSeconds.
  if (!force) {
    const cached = await readCached(env);
    if (cached && cached.asOf) {
      const age = (Date.now() - Date.parse(cached.asOf)) / 1000;
      if (age < REFRESH.refetchSeconds) {
        let alt = null;
        try { alt = await refreshAltAsset(env); } catch { /* never block Bitcoin */ }
        return { ok: true, skipped: true, etf: cached, alt };
      }
    }
  }
  if (!sosoHeaders(env)) return { ok: false, reason: "SOSOVALUE_API_KEY not configured" };

  const history = await fetchSummaryHistory(env);
  if (!history) return { ok: false, reason: "no ETF summary history" };

  // If the stored record cannot be read, stop rather than overwrite its history.
  let raw;
  try { raw = await env.OUTLOOK_KV.get(REFRESH.kvKey); } catch { return { ok: false, reason: "cache read failed" }; }
  let held = null;
  try { held = raw ? JSON.parse(raw).daily : null; } catch { /* unreadable record: start again */ }

  const [list, price] = await Promise.all([fetchList(env), fetchDailyPrice()]);
  const funds = await fetchFunds(env, list || []);

  const computed = computeEtf(mergeHistory(history, held), funds, price);
  if (!computed.available) return { ok: false, reason: computed.reason || "compute failed" };

  const payload = {
    asOf: new Date().toISOString(),
    source: "coingyaan-etf-v1",
    provider: "SoSoValue",
    ...computed,
  };
  await putIfChanged(env, REFRESH.kvKey, payload);
  return { ok: true, etf: payload };
}

export async function readETF(env, ctx) {
  const cached = await readCached(env);
  const ageSec = cached ? (Date.now() - Date.parse(cached.asOf)) / 1000 : Infinity;
  if (cached && ageSec <= REFRESH.ttlSeconds) return meta(cached, "ok", ageSec);
  if (cached && ageSec <= REFRESH.staleSeconds) {
    if (ctx && ctx.waitUntil) ctx.waitUntil(guarded(env));
    return meta(cached, "stale", ageSec);
  }
  const r = await guarded(env);
  if (r.ok) return meta(r.etf, r.skipped ? "ok" : "ok", r.skipped ? ageSec : 0);
  if (cached) return meta(cached, "stale", ageSec);
  return { asOf: new Date().toISOString(), status: "error", source: "coingyaan-etf-v1", available: false, error: "no data available" };
}

// 5 day average daily net flow ($m) from reported days only. A day with no figure
// is left out, never counted as zero. Null when the latest day has no figure, fewer
// than 4 of the 5 days are reported or the newest report is over 5 days old.
export function etfNetFromDaily(daily, now = Date.now()) {
  const last = Array.isArray(daily) ? daily.slice(-ETF_NET.smoothDays) : [];
  const latest = last[last.length - 1];
  if (!latest || !Number.isFinite(latest.netM)) return null;
  if (!(now - Date.parse(latest.date + "T00:00:00Z") <= 6 * 86400000)) return null;
  const got = last.filter((d) => Number.isFinite(d.netM));
  if (got.length < ETF_NET.smoothDays - 1) return null;
  return Math.round(got.reduce((a, d) => a + d.netM, 0) / got.length * 10) / 10;
}

// Small helper for the Bitcoin outlook: the current etfNet ($m) or null.
export async function readEtfNet(env) {
  const cached = await readCached(env);
  if (!cached) return null;
  const age = (Date.now() - Date.parse(cached.asOf)) / 1000;
  if (age > REFRESH.staleSeconds) return null; // too old to trust
  return etfNetFromDaily(cached.daily);
}

async function guarded(env) {
  try {
    if (await env.OUTLOOK_KV.get(REFRESH.lockKey)) return { ok: false, reason: "locked" };
    await env.OUTLOOK_KV.put(REFRESH.lockKey, "1", { expirationTtl: REFRESH.lockSeconds });
  } catch { /* proceed */ }
  try { return await refreshETF(env); }
  finally { try { await env.OUTLOOK_KV.delete(REFRESH.lockKey); } catch { /* ignore */ } }
}

function meta(o, status, ageSec) { return { ...o, status, ageSeconds: Math.max(0, Math.round(ageSec)) }; }
