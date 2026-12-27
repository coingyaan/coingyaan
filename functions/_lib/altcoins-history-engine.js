// CoinGyaan · Altcoin history engine (pure, no I/O).
// The Altcoin Season Index: share of the top 100 eligible coins that beat Bitcoin
// over 90 days, from daily prices. Stablecoins, wrapped and gold tokens are out.
// Rebuilt rows use today's eligible coins. Nothing is interpolated: a coin with no
// price on a day is left out of that day, and thin days are skipped.
//
// Coins:      { id: { s, n, slug, d0, p: [price|null], m: [estimated mcap|null] } }
// Series row: [day, index, beat, total, altCapUsd|null, recordedOnTheDay]   day = UTC day number

export const HIST = {
  lookback: 90,
  topN: 100,          // index universe
  listN: 50,          // leaders, laggards and market cap universe
  minCoins: 70,       // a day needs at least this many coins with 90 days of prices
  minCap: 40,
  pegDays: 60,        // a price that stayed inside pegRange this long is a peg
  pegRange: 1.04,
  moverDays: 30,      // leaders and laggards window
  moverCount: 10,
  bitcoinMax: 25,     // 0 to 25 Bitcoin Season
  altMin: 75,         // 75 to 100 Altcoin Season
};

export const BTC = "90";   // CoinLore id

export const dayNum = (iso) => Math.floor(Date.parse(iso) / 86400000);
export const dayIso = (d) => new Date(d * 86400000).toISOString().slice(0, 10);

const at = (c, key, day) => {
  if (!c) return null;
  const v = c[key][day - c.d0];
  return v > 0 ? v : null;
};
const lastDay = (c) => c.d0 + c.p.length - 1;

// Catches pegged tokens the name filter misses: the price barely moves.
export function isPegged(c) {
  if (!c) return false;
  const v = c.p.slice(-HIST.pegDays).filter((x) => x > 0);
  return v.length >= 30 && Math.max(...v) / Math.min(...v) < HIST.pegRange;
}

// Coins with a market cap on every day of the range. A fixed basket, so the
// market cap line never jumps because a coin entered or left the sum. Days the
// provider is missing for many coins at once are left out of this test.
function basket(coins, ids, from, to) {
  const days = [];
  for (let d = from; d <= to; d++) {
    if (ids.filter((id) => !at(coins[id], "m", d)).length <= ids.length * 0.2) days.push(d);
  }
  return ids.filter((id) => days.length > 0 && days.every((d) => at(coins[id], "m", d)));
}

export function computeSeries(coins, idxIds, capIds, from, to) {
  const btc = coins[BTC];
  if (!btc) return { rows: [], capIds: [] };
  const lo = from != null ? from : btc.d0 + HIST.lookback;
  const hi = to != null ? to : lastDay(btc);
  const use = idxIds.filter((id) => !isPegged(coins[id]));
  const cap = basket(coins, capIds, lo, hi);
  const rows = [];
  for (let d = lo; d <= hi; d++) {
    const b1 = at(btc, "p", d), b0 = at(btc, "p", d - HIST.lookback);
    if (!b1 || !b0) continue;
    const br = b1 / b0;
    let beat = 0, total = 0;
    for (const id of use) {
      const a = at(coins[id], "p", d), z = at(coins[id], "p", d - HIST.lookback);
      if (!a || !z) continue;
      total++;
      if (a / z > br) beat++;
    }
    if (total < HIST.minCoins) continue;
    let usd = null;
    if (cap.length >= HIST.minCap) {
      usd = 0;
      for (const id of cap) { const v = at(coins[id], "m", d); if (!v) { usd = null; break; } usd += v; }
    }
    rows.push([d, Math.round((beat / total) * 100), beat, total, usd, 0]);
  }
  return { rows, capIds: cap };
}

export function computeMovers(coins, listIds) {
  const btc = coins[BTC];
  if (!btc) return null;
  const end = lastDay(btc), start = end - HIST.moverDays;
  const b1 = at(btc, "p", end), b0 = at(btc, "p", start);
  if (!b1 || !b0) return null;
  const btcRet = b1 / b0 - 1;
  const all = [];
  for (const id of listIds.filter((x) => !isPegged(coins[x]))) {
    const a = at(coins[id], "p", end), z = at(coins[id], "p", start);
    if (!a || !z) continue;
    const ret = a / z - 1;
    all.push({ id, slug: coins[id].slug, name: coins[id].n, symbol: coins[id].s, rel: +(((1 + ret) / (1 + btcRet) - 1) * 100).toFixed(1), usd: +(ret * 100).toFixed(1) });
  }
  const up = all.filter((x) => x.rel > 0).sort((a, b) => b.rel - a.rel);
  const down = all.filter((x) => x.rel < 0).sort((a, b) => a.rel - b.rel);
  return {
    from: dayIso(start), to: dayIso(end), btc30d: +(btcRet * 100).toFixed(1),
    universe: listIds.length, gainers: all.filter((x) => x.usd > 0).length, measured: all.length, beating: up.length, lagging: down.length,
    top: up.slice(0, HIST.moverCount), bottom: down.slice(0, HIST.moverCount),
  };
}

export const seasonOf = (i) => (i >= HIST.altMin ? "alt" : i <= HIST.bitcoinMax ? "btc" : "neutral");
