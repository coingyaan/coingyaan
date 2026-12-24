// CoinGyaan · Bitcoin perpetual funding from Coinalyze (api.coinalyze.net).
// Used by the Funding Rate page only. Outlook and other pages keep their own feeds.
// Coinalyze reports percent per settlement interval. Everything stored here is
// percent per 8 hours. One Coinalyze call is counted per symbol (40 a minute).

const BASE = "https://api.coinalyze.net/v1";
export const KV_KEY = "fr:cz:v1";
const OI_KEY = "oi:cz:v1";
const H = 3600, D = 86400;
const KEEP = 31 * D;
const FUNDING_EVERY = 1800, PREDICTED_EVERY = 3600, MIN_GAP = 75;
export const ANNUAL = 1095;

// [symbol, exchange, settlement hours, has open interest]
// USDT, USDC and USD margined linear perpetuals. These are compared and averaged.
export const LINEAR = [
  ["BTCUSDT_PERP.A", "Binance", 8, true], ["BTCUSDT.6", "Bybit", 8, true], ["BTCUSDT_PERP.3", "OKX", 8, true],
  ["BTC_USDT.Y", "Gate.io", 8, false], ["BTCUSDT_PERP.4", "HTX", 8, true], ["BTCUSDT_PERP.F", "Bitfinex", 8, true],
  ["BTCUSDT.S", "Aster", 8, false], ["PERP_BTC_USDT.W", "WOO X", 8, true], ["BTC_USDC-PERPETUAL.2", "Deribit", 8, true],
  ["BTC.H", "Hyperliquid", 1, true], ["BTC-USD.8", "dYdX", 1, true], ["pf_xbtusd.K", "Kraken", 1, true],
  ["1.T", "Lighter", 1, false],
];
// Coin margined (inverse) contracts are a different product: shown apart, never averaged in.
export const COIN = [
  ["BTCUSD_PERP.A", "Binance", 8], ["BTCUSD.6", "Bybit", 8], ["BTCUSD_PERP.3", "OKX", 8], ["BTC-PERPETUAL.2", "Deribit", 8],
  ["BTCUSD_PERP.4", "HTX", 8], ["BTC_USD.Y", "Gate.io", 8], ["BTCUSD.7", "Phemex", 8],
];
const PRICE = "BTCUSDT_PERP.A";
const CORE = ["BTCUSDT_PERP.A", "BTCUSDT.6", "BTCUSDT_PERP.3"];
const num = (v) => typeof v === "number" && Number.isFinite(v);
const r6 = (v) => Math.round(v * 1e6) / 1e6;

async function get(key, route, params) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(`${BASE}${route}?${new URLSearchParams(params)}`, { headers: { api_key: key }, signal: ctrl.signal });
    if (!res.ok) throw new Error(`coinalyze ${route} ${res.status}`);
    return await res.json();
  } finally { clearTimeout(timer); }
}

// Coinalyze history rows to {time: {symbol: close}}.
function byTime(rows) {
  const out = new Map();
  for (const r of rows || []) for (const p of r.history || []) {
    if (!num(p.c)) continue;
    if (!out.has(p.t)) out.set(p.t, {});
    out.get(p.t)[r.symbol] = p.c;
  }
  return out;
}

export function rates(row, list) {
  const out = {};
  for (const [sym, name, hours] of list) if (num(row[sym])) out[name] = r6(row[sym] * 8 / hours);
  return out;
}

// Simple and open interest weighted average of one time step.
export function combine(r, o) {
  const names = Object.keys(r);
  const simple = names.length ? names.reduce((a, n) => a + r[n], 0) / names.length : null;
  let sum = 0, weight = 0, wn = 0;
  for (const n of names) if (o && o[n] > 0) { sum += r[n] * o[n]; weight += o[n]; wn++; }
  return { s: simple === null ? null : r6(simple), n: names.length, w: wn >= 2 ? r6(sum / weight) : null, wn: wn >= 2 ? wn : 0 };
}

function oiByName(row) {
  const out = {};
  for (const [sym, name, , has] of LINEAR) if (has && num(row[sym])) out[name] = Math.round(row[sym]);
  return out;
}

const trim = (list, now) => list.filter((p) => p.t >= now - KEEP);
function merge(old, fresh) {
  const m = new Map((old || []).map((p) => [p.t, p]));
  for (const p of fresh) m.set(p.t, p);
  return [...m.values()].sort((a, b) => a.t - b.t);
}
const rangeOf = (interval, from, now) => ({ interval, from, to: now });
const symbolsOf = (list) => list.map((x) => x[0]).join(",");
const OI_SYMBOLS = LINEAR.filter((x) => x[3]).map((x) => x[0]).join(",");

// 31 calls: hourly funding (20), hourly open interest (10) and price (1).
async function hourlyStage(key, s, now) {
  const from = now - (s.hourly.length ? Math.max(2 * D, Math.min(KEEP, now - s.at + 2 * H)) : KEEP);
  const range = rangeOf("1hour", from, now);
  const funding = await get(key, "/funding-rate-history", { ...range, symbols: symbolsOf(LINEAR.concat(COIN)) });
  const oi = byTime(await get(key, "/open-interest-history", { ...range, symbols: OI_SYMBOLS, convert_to_usd: "true" }));
  const price = byTime(await get(key, "/ohlcv-history", { ...range, symbols: PRICE }));
  const have = new Set(funding.filter((r) => r.history && r.history.length).map((r) => r.symbol));
  if (CORE.some((x) => !have.has(x))) throw new Error("coinalyze incomplete response");
  const rows = [...byTime(funding)].map(([t, row]) => ({ t, r: rates(row, LINEAR), c: rates(row, COIN),
    o: oiByName(oi.get(t) || {}), p: (price.get(t) || {})[PRICE] ?? null }));
  s.hourly = trim(merge(s.hourly, rows), now);
  // Coin margined rates are only shown as current values, so keep just the latest hours.
  for (const p of s.hourly) if (p.t < now - 6 * H) delete p.c;
  s.at = now;
}

// 13 calls.
async function predictedStage(key, s, now) {
  const rows = await get(key, "/predicted-funding-rate", { symbols: symbolsOf(LINEAR) });
  s.predicted = rates(Object.fromEntries(rows.map((r) => [r.symbol, r.value])), LINEAR);
  s.predictedAt = now;
}

// 24 calls, once a day: finished days added after the saved history file ends.
async function dailyStage(key, s, now) {
  const today = Math.floor(now / D) * D;
  const from = s.daily.length ? s.daily[s.daily.length - 1].t : today - 45 * D;
  const range = rangeOf("daily", from, now);
  const funding = byTime(await get(key, "/funding-rate-history", { ...range, symbols: symbolsOf(LINEAR) }));
  const oi = byTime(await get(key, "/open-interest-history", { ...range, symbols: OI_SYMBOLS, convert_to_usd: "true" }));
  const price = byTime(await get(key, "/ohlcv-history", { ...range, symbols: PRICE }));
  const rows = [...funding].filter(([t]) => t < today).map(([t, row]) => ({ t,
    ...combine(rates(row, LINEAR), oiByName(oi.get(t) || {})), p: (price.get(t) || {})[PRICE] ?? null })).filter((p) => p.n >= 2);
  s.daily = merge(s.daily, rows).slice(-800);
  s.dailyDay = today;
}

export async function read(env) {
  try { const s = await env.OUTLOOK_KV.get(KV_KEY); return s ? JSON.parse(s) : null; } catch { return null; }
}

let busyUntil = 0; // per isolate back off, also covers failed calls

// At most one stage per call, so funding stays inside the per minute limit.
export async function refresh(env, now = Math.floor(Date.now() / 1000)) {
  const key = env.COINALYZE_API_KEY;
  if (!key || now < busyUntil) return null;
  const s = (await read(env)) || { hourly: [], daily: [], at: 0, predicted: {}, predictedAt: 0, dailyDay: 0, stageAt: 0 };
  let stage = null;
  if (now - s.at >= FUNDING_EVERY) stage = hourlyStage;
  else if (now - s.predictedAt >= PREDICTED_EVERY) stage = predictedStage;
  else if (s.dailyDay !== Math.floor(now / D) * D) stage = dailyStage;
  if (!stage || now - s.stageAt < MIN_GAP) return s;
  // Leave room if the open interest feed has just used the same key.
  try { const oi = JSON.parse(await env.OUTLOOK_KV.get(OI_KEY)); if (oi && now - oi.hourlyAt < MIN_GAP) return s; } catch {}
  busyUntil = now + MIN_GAP;
  await stage(key, s, now);
  s.stageAt = now;
  await env.OUTLOOK_KV.put(KV_KEY, JSON.stringify(s));
  return s;
}

const frac = (v) => (num(v) ? Math.round(v * 1e6) / 1e8 : null);

// Average over a window, only when at least 80% of its hours have a reading.
function average(points, days, now) {
  const w = points.filter((p) => p.t > now - days * D && num(p.v));
  return w.length >= days * 24 * 0.8 ? frac(w.reduce((a, p) => a + p.v, 0) / w.length) : null;
}

// Newest reading of one exchange from the last two hours.
function latest(s, field, name) {
  for (let i = s.hourly.length - 1; i >= 0 && s.hourly[i].t >= s.at - 2 * H; i--) {
    const v = (s.hourly[i][field] || {})[name];
    if (num(v)) return v;
  }
  return null;
}

// The page's current open interest weighted rate (fraction per 8 hours), for the
// Bitcoin Outlook. Null when missing or older than the page calls "stale".
export function weightedNow(s, now = Math.floor(Date.now() / 1000)) {
  if (!s || !s.hourly || !s.hourly.length || now - s.at > 3 * H) return null;
  const current = {}, oiNow = {};
  for (const [, name, , hasOi] of LINEAR) {
    const rate = latest(s, "r", name), oi = hasOi ? latest(s, "o", name) : null;
    if (num(rate)) current[name] = rate;
    if (num(oi)) oiNow[name] = oi;
  }
  return frac(combine(current, oiNow).w);
}

// Public shape. Rates are fractions per 8 hours.
export function view(s, now = Math.floor(Date.now() / 1000)) {
  if (!s || !s.hourly || !s.hourly.length) return { status: "error", error: "no data available" };
  const last = (field, name) => latest(s, field, name);
  const current = {}, oiNow = {};
  const exchanges = LINEAR.map(([, name, hours, hasOi]) => {
    const rate = last("r", name), oi = hasOi ? last("o", name) : null;
    if (num(rate)) current[name] = rate;
    if (num(oi)) oiNow[name] = oi;
    const series = s.hourly.map((p) => ({ t: p.t, v: p.r[name] }));
    const next = s.predicted && now - s.predictedAt < 3 * H ? s.predicted[name] : null;
    return { name, hours, rate8h: frac(rate), reported: num(rate) ? frac(rate * hours / 8) : null, predicted8h: frac(next),
      avg24h: average(series, 1, now), avg7d: average(series, 7, now), avg30d: average(series, 30, now), oiUsd: oi };
  });
  const coin = COIN.map(([, name, hours]) => {
    const rate = last("c", name);
    return { name, hours, rate8h: frac(rate), reported: num(rate) ? frac(rate * hours / 8) : null };
  });
  const hourly = s.hourly.map((p) => ({ t: p.t, ...combine(p.r, p.o), p: p.p }));
  const series = hourly.map((p) => ({ t: p.t, v: p.s }));
  const c = combine(current, oiNow);
  const pack = (p) => ({ t: p.t, s: frac(p.s), n: p.n, w: frac(p.w), wn: p.wn, p: p.p });
  return {
    status: now - s.at > 3 * H ? "stale" : "ok",
    source: "Coinalyze", sourceUrl: "https://coinalyze.net",
    asOf: new Date(s.at * 1000).toISOString(), ageSeconds: Math.max(0, now - s.at),
    simple: { now: frac(c.s), count: c.n, avg7d: average(series, 7, now), avg30d: average(series, 30, now) },
    weighted: { now: frac(c.w), names: c.wn ? Object.keys(current).filter((n) => oiNow[n] > 0) : [] },
    exchanges, coin, hourly: hourly.map(pack), daily: (s.daily || []).map(pack),
  };
}
