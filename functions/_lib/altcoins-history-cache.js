// CoinGyaan · Altcoin history collector. All prices come from CoinLore's free API
// (commercial use allowed, credit requested): one year of daily prices for up to
// 20 coins per request. Rebuilt once a day, about ten requests spaced a second apart.
// altcoins-cache.js takes the published index from the view written here.

import { EXCLUDE, REFRESH } from "./altcoins-config.js";
import { HIST, BTC, dayIso, computeSeries, computeMovers, isPegged } from "./altcoins-history-engine.js";

export const RAW_KEY = "altcoins:hist:raw:v2";
export const VIEW_KEY = "altcoins:hist:v1";
const API = "https://api.coinlore.net/api/";
const UA = { "User-Agent": "CoinGyaan/1.0 (+https://coingyaan.com)" };
const CANDIDATES = 120;   // spare room for coins dropped as pegged
const PER_REQUEST = 20;
const RECENT = 3;         // days recomputed on later runs
const RETRY_MS = 3 * 3600000;

// Stablecoins, wrapped and staked assets and gold tokens. Flat prices are also
// caught from the data itself, see isPegged.
const NOT_ALTS = /usd|dai\b|tether|gold|wrapped|staked|staking|bridged|^steth|weth|wbtc|[- ]btc$|btcb|buidl|euro|eurc|frax|dollar|treasury|bfusd|xaut|paxg|^reth|^meth\b|jlp|gho\b|united stables/i;

// CoinLore name ids that CoinMarketCap spells differently (for the coin links).
const SLUG = {
  "binance-coin": "bnb", ripple: "xrp", "hedera-hashgraph": "hedera", dfinity: "internet-computer",
  "worldcoin-wld": "worldcoin-org", "bitcoin-cash-sv": "bitcoin-sv", "crypto-com-chain": "cronos",
  "xinfin-network": "xdc-network", "kucoin-shares": "kucoin-token", fetch: "artificial-superintelligence-alliance",
};

async function getJson(url, timeout = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, { headers: UA, signal: ctrl.signal });
    return res.ok ? await res.json() : null;
  } catch { return null; }
  finally { clearTimeout(timer); }
}

async function readJson(env, key) {
  try { const s = await env.OUTLOOK_KV.get(key); return s ? JSON.parse(s) : null; } catch { return null; }
}

// Top coins by market cap, stablecoins and wrapped assets removed.
async function listings(wait) {
  const all = [];
  for (const start of [0, 100]) {
    const page = await getJson(API + "tickers/?start=" + start + "&limit=100");
    if (!page || !Array.isArray(page.data)) return null;
    all.push(...page.data);
    await wait();
  }
  return all;
}

const eligible = (c) => {
  const symbol = String(c.symbol).toUpperCase();
  return symbol !== "BTC" && !EXCLUDE.has(symbol) && ![c.nameid, symbol, c.name].some((x) => NOT_ALTS.test(x));
};

// One coin in the engine's shape. Market cap is an estimate: price times today's supply.
function coin(info, prices, d0) {
  // the listings call names it csupply
  const supply = +info.csupply;
  const p = prices.map((v) => (v > 0 ? +(+v).toPrecision(7) : null));
  return {
    s: String(info.symbol).toUpperCase(), n: info.name, slug: SLUG[info.nameid] || info.nameid,
    d0, p, m: p.map((v) => (v && supply > 0 ? Math.round(v * supply) : null)),
  };
}

export async function refreshAltHistory(env, now = Date.now()) {
  const today = Math.floor(now / 86400000);
  const raw = (await readJson(env, RAW_KEY)) || { day: null, end: null, at: 0, rows: [], basket: [], dom: {} };
  // Done once a day. If CoinLore had not yet published yesterday, look again later.
  if (raw.day === today && (raw.end >= today - 1 || now - raw.at < RETRY_MS)) return { ok: true, skipped: true };

  const spacing = env.ALT_SPACING_MS != null ? +env.ALT_SPACING_MS : 1100;
  const wait = () => new Promise((r) => setTimeout(r, spacing));
  const all = await listings(wait);
  if (!all) return { ok: false, reason: "no listings" };

  const info = new Map(all.map((c) => [String(c.id), c]));
  const candidates = all.filter(eligible).slice(0, CANDIDATES).map((c) => String(c.id));
  const ids = [...new Set([BTC, ...candidates, ...raw.basket.filter((id) => info.has(id))])];

  const coins = {};
  for (let i = 0; i < ids.length; i += PER_REQUEST) {
    const batch = ids.slice(i, i + PER_REQUEST);
    const res = await getJson(API + "v2/sparklines/?ids=" + batch.join(",") + "&period=1y");
    // a missing batch would shrink the universe, so publish nothing and retry
    if (!res || !res.data || res.interval_seconds !== 86400) return { ok: false, reason: "history unavailable" };
    const d0 = Math.floor(res.start_at / 86400);
    for (const v of Object.values(res.data)) {
      const id = String(v.id);
      if (info.has(id) && Array.isArray(v.prices)) coins[id] = coin(info.get(id), v.prices, d0);
    }
    if (i + PER_REQUEST < ids.length) await wait();
  }
  if (!coins[BTC]) return { ok: false, reason: "no bitcoin history" };

  const idx = candidates.filter((id) => coins[id] && !isPegged(coins[id])).slice(0, HIST.topN);
  if (idx.length < HIST.minCoins) return { ok: false, reason: "too few coins" };
  const list = idx.slice(0, HIST.listN);

  const end = coins[BTC].d0 + coins[BTC].p.length - 1;
  const first = raw.rows.length === 0;
  // First build computes everything. Later runs only add or refresh recent days,
  // so published history does not shift when the coin list changes.
  const from = first ? null : Math.min(raw.rows[raw.rows.length - 1][0] + 1, end - RECENT + 1);
  const { rows, capIds } = computeSeries(coins, idx, first ? list : raw.basket, from);
  if (!rows.length) return { ok: false, reason: "no readings" };
  if (first) raw.basket = capIds;
  const whole = capIds.length === raw.basket.length;
  const was = new Map(raw.rows.map((r) => [r[0], r[5]]));
  for (const r of rows) {
    if (!whole) r[4] = null;
    // a row added after the first build is a reading recorded as it happened
    r[5] = was.get(r[0]) || (!first && r[0] === end ? 1 : 0);
  }
  raw.rows = raw.rows.filter((r) => r[0] < rows[0][0]).concat(rows).slice(-400);

  const cur = await readJson(env, REFRESH.kvKey);
  const dom = cur && cur.data && cur.data.dominance;
  if (dom != null) raw.dom[today] = dom;
  Object.assign(raw, { day: today, end, at: now });

  const view = {
    asOf: new Date(now).toISOString(), status: "ok", source: "coingyaan-altcoins-history-v2",
    series: raw.rows,
    dominance: Object.keys(raw.dom).map(Number).sort((a, b) => a - b).map((d) => [d, raw.dom[d]]),
    movers: computeMovers(coins, list),
    coverage: { capCoins: raw.basket.length, universe: idx.length, to: dayIso(end) },
  };
  await env.OUTLOOK_KV.put(VIEW_KEY, JSON.stringify(view));
  await env.OUTLOOK_KV.put(RAW_KEY, JSON.stringify(raw));
  return { ok: true, days: raw.rows.length, coins: idx.length, to: dayIso(end) };
}
