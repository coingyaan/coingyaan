// CoinGyaan · daily market share record for /markets/bitcoin/.
// No free source gives past market share, so one reading is stored per UTC day
// from CoinLore. Days that were not recorded stay missing. Nothing is estimated.
// One KV write a day.
export const KEY = "dominance:hist:v1";
const API = "https://api.coinlore.net/api/";
const UA = { "User-Agent": "CoinGyaan/1.0 (+https://coingyaan.com)" };
const KEEP = 3650;

async function getJson(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch(url, { headers: UA, signal: ctrl.signal });
    return res.ok ? await res.json() : null;
  } catch { return null; }
  finally { clearTimeout(timer); }
}

export async function readDominance(env) {
  try { const v = JSON.parse(await env.OUTLOOK_KV.get(KEY)); return v && Array.isArray(v.rows) ? v : { rows: [] }; }
  catch { return { rows: [] }; }
}

// row = [utcDay, btc, eth, usdt, bnb, sol] as percent of total market cap
export async function refreshDominance(env, now = Date.now()) {
  const day = Math.floor(now / 86400000);
  let stored;
  // a failed read must never replace the history with a single row
  try { const s = await env.OUTLOOK_KV.get(KEY); stored = s ? JSON.parse(s) : { rows: [] }; }
  catch { return { ok: false, reason: "history unreadable" }; }
  if (stored.rows.length && stored.rows[stored.rows.length - 1][0] >= day) return { ok: true, skipped: true };

  const [global, top] = await Promise.all([getJson(API + "global/"), getJson(API + "tickers/?start=0&limit=50")]);
  const total = Array.isArray(global) ? Number(global[0]?.total_mcap) : NaN;
  if (!(total > 0) || !Array.isArray(top?.data)) return { ok: false, reason: "no market data" };
  const row = [day];
  for (const id of ["90", "80", "518", "2710", "48543"]) { // BTC ETH USDT BNB SOL
    const cap = Number(top.data.find((c) => c.id === id)?.market_cap_usd);
    if (!(cap > 0)) return { ok: false, reason: "coin missing " + id };
    row.push(+((cap / total) * 100).toFixed(3));
  }
  stored.rows = stored.rows.concat([row]).slice(-KEEP);
  stored.asOf = new Date(now).toISOString();
  await env.OUTLOOK_KV.put(KEY, JSON.stringify(stored));
  return { ok: true, day, rows: stored.rows.length };
}
