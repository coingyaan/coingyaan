// CoinGyaan · Bitcoin open interest from Coinalyze (api.coinalyze.net).
// Separate from our own collectors: its figures are never added to theirs.
// Stored under its own KV key. Each refresh is either hourly or daily so it
// stays inside the 40 calls a minute limit (one call per symbol).

import "../../assets/js/oi-view.js"; // the Open Interest page's own calculations (globalThis.CGOi)

const BASE = "https://api.coinalyze.net/v1";
export const KV_KEY = "oi:cz:v1";
const REFETCH = 1800; // seconds: at most 48 KV writes a day
const MIN_GAP = 75;
const H = 3600, D = 86400;

// BTC futures markets with open interest above $2M on 24 Dec 2026.
export const MARKETS = {
  Binance: ["BTCUSDT_PERP.A", "BTCUSDC_PERP.A", "BTCUSD_PERP.A"],
  Bybit: ["BTCUSDT.6", "BTCUSD.6", "BTCPERP.6", "BTCUSDZ26.6", "BTCUSDH27.6"],
  OKX: ["BTCUSDT_PERP.3", "BTCUSD_PERP.3"],
  Deribit: ["BTC-PERPETUAL.2", "BTC_USDC-PERPETUAL.2", "BTC_USDC-25DEC26.2", "BTC-25DEC26.2", "BTC-1JAN27.2", "BTC-8JAN27.2",
    "BTC-29JAN27.2", "BTC-26FEB27.2", "BTC-26MAR27.2", "BTC-25JUN27.2", "BTC-24SEP27.2"],
  Hyperliquid: ["BTC.H"],
  Bitfinex: ["BTCUSDT_PERP.F"],
  Kraken: ["pf_xbtusd.K"],
  HTX: ["BTCUSDT_PERP.4", "BTCUSD_PERP.4"],
  dYdX: ["BTC-USD.8"],
  "WOO X": ["PERP_BTC_USDT.W"],
};
const PRICE_SYMBOL = "BTCUSDT_PERP.A";
// A response without these is incomplete and must not overwrite stored history.
const CORE = ["BTCUSDT_PERP.A", "BTCUSDT.6", "BTCUSDT_PERP.3", "BTC.H"];
const VENUE = Object.fromEntries(Object.entries(MARKETS).flatMap(([v, list]) => list.map((s) => [s, v])));

// Sum markets into venues per time step. A market that skips a step keeps its
// last value for up to `maxFill` steps, so the total does not dip for one gap.
// Point time is the close of the step, capped at now.
export function aggregate(oi, price, step, maxFill, now) {
  const series = oi.filter((r) => VENUE[r.symbol] && r.history && r.history.length)
    .map((r) => ({ v: VENUE[r.symbol], at: new Map(r.history.map((p) => [p.t, p.c])) }));
  const px = new Map(((price && price[0] && price[0].history) || []).map((p) => [p.t, p.c]));
  const times = [...new Set(series.flatMap((s) => [...s.at.keys()]))].sort((a, b) => a - b);
  const last = series.map(() => null);
  return times.map((t) => {
    const venues = {};
    series.forEach((s, i) => {
      if (s.at.has(t)) last[i] = { t, v: s.at.get(t) };
      const l = last[i];
      if (l && t - l.t <= maxFill * step && Number.isFinite(l.v)) venues[s.v] = (venues[s.v] || 0) + l.v;
    });
    for (const k in venues) venues[k] = Math.round(venues[k]);
    return { t: Math.min(t + step, now), price: px.has(t) ? px.get(t) : null, venues };
  });
}

// New points replace stored points for the same step. Older ones are kept.
export function merge(stored, fresh, step) {
  const m = new Map();
  for (const p of [...(stored || []), ...fresh]) m.set(Math.floor((p.t - 1) / step), p);
  return [...m.keys()].sort((a, b) => a - b).map((k) => m.get(k));
}

async function get(key, route, params) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(`${BASE}${route}?${new URLSearchParams(params)}`, { headers: { api_key: key }, signal: ctrl.signal });
    if (!res.ok) throw new Error(`coinalyze ${route} ${res.status}`);
    return await res.json();
  } finally { clearTimeout(timer); }
}

export async function fetchPoints(key, kind, now) {
  const daily = kind === "daily";
  const step = daily ? D : H;
  const symbols = Object.keys(VENUE);
  const range = { interval: daily ? "daily" : "1hour", from: now - (daily ? 400 * D : 2 * D), to: now };
  const oi = [];
  for (let i = 0; i < symbols.length; i += 20) {
    oi.push(...await get(key, "/open-interest-history", { ...range, symbols: symbols.slice(i, i + 20).join(","), convert_to_usd: "true" }));
  }
  const price = await get(key, "/ohlcv-history", { ...range, symbols: PRICE_SYMBOL });
  const have = new Set(oi.filter((r) => r.history && r.history.length).map((r) => r.symbol));
  if (CORE.some((s) => !have.has(s))) throw new Error("coinalyze incomplete response");
  return aggregate(oi, price, step, daily ? 2 : 6, now);
}

let busyUntil = 0; // per isolate back off, also covers failed calls

export async function refresh(env, now = Math.floor(Date.now() / 1000)) {
  const key = env.COINALYZE_API_KEY;
  if (!key || now < busyUntil) return null;
  const s = (await read(env)) || { hourly: [], daily: [], hourlyAt: 0, dailyDay: null };
  const today = new Date(now * 1000).toISOString().slice(0, 10);
  const age = now - s.hourlyAt;
  let kind = null;
  if (age >= REFETCH) kind = "hourly";
  else if (s.dailyDay !== today && age >= MIN_GAP) kind = "daily";
  if (!kind) return s;
  busyUntil = now + MIN_GAP;
  const fresh = await fetchPoints(key, kind, now);
  if (kind === "hourly") { s.hourly = merge(s.hourly, fresh, H); s.hourlyAt = now; }
  else { s.daily = merge(s.daily, fresh.filter((p) => p.t < now), D); s.dailyDay = today; }
  await env.OUTLOOK_KV.put(KV_KEY, JSON.stringify(s));
  return s;
}

export async function read(env) {
  try { const s = await env.OUTLOOK_KV.get(KV_KEY); return s ? JSON.parse(s) : null; } catch { return null; }
}

// Public shape: latest figures, 35 days of hourly points and all daily points.
export function view(s, now = Math.floor(Date.now() / 1000)) {
  const latest = s && s.hourly && s.hourly[s.hourly.length - 1];
  if (!latest) return { status: "error", data: null, error: "no data available" };
  const iso = (p) => ({ t: new Date(p.t * 1000).toISOString(), price: p.price, venues: p.venues });
  const venues = Object.entries(latest.venues).map(([name, oiUsd]) => ({ name, oiUsd })).sort((a, b) => b.oiUsd - a.oiUsd);
  const day = Math.floor((latest.t - 1) / D);
  const daily = s.daily.filter((p) => Math.floor((p.t - 1) / D) < day).concat(latest);
  return {
    status: now - s.hourlyAt > 3 * H ? "stale" : "ok",
    source: "Coinalyze",
    sourceUrl: "https://coinalyze.net",
    asOf: new Date(s.hourlyAt * 1000).toISOString(),
    ageSeconds: Math.max(0, now - s.hourlyAt),
    data: { oiUsd: venues.reduce((a, v) => a + v.oiUsd, 0) },
    venues,
    hourly: s.hourly.filter((p) => p.t >= latest.t - 35 * D).map(iso),
    daily: daily.map(iso),
  };
}

// Total and 24h change exactly as the Open Interest page works them out, for the
// Bitcoin Outlook. Both are null when missing or older than three hours.
export function outlookInput(s, now = Math.floor(Date.now() / 1000)) {
  const latest = s && s.hourly && s.hourly[s.hourly.length - 1];
  if (!latest || now - s.hourlyAt > 3 * H) return { oiUsd: null, changePct: null };
  const obs = s.hourly.slice(-30).map((p) => ({ t: new Date(p.t * 1000).toISOString(), venues: p.venues }));
  const c = globalThis.CGOi.change(obs, 24);
  const oiUsd = Object.values(latest.venues).reduce((a, v) => a + v, 0);
  return { oiUsd: oiUsd > 0 ? oiUsd : null, changePct: c ? c.pct : null };
}
