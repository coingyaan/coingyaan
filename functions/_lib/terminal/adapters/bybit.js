// Bybit v5 adapter. Official docs: https://bybit-exchange.github.io/docs/v5/market/tickers
//   GET /v5/market/tickers?category=linear&symbol=   markPrice, indexPrice, lastPrice, fundingRate
//       (fraction per interval), nextFundingTime, singleOpenInterestValue (single side, USD),
//       turnover24h (quote, USDT); top level `time`
//   GET /v5/market/instruments-info?category=linear&symbol=   fundingInterval (minutes)
// OI uses the single side value, the same convention as CoinGyaan's production oi-cache.js.
import { getJson, cachedMeta } from "../http.js";
import { makeRow, funding, num } from "../normalize.js";
import { TERMINAL } from "../config.js";

export const BASE = "https://api.bybit.com";

async function intervalHours(symbol) {
  return cachedMeta(`bybit:interval:${symbol}`, TERMINAL.metaTtlSeconds, async () => {
    const d = await getJson(`${BASE}/v5/market/instruments-info?category=linear&symbol=${symbol}`);
    const m = num(d?.result?.list?.[0]?.fundingInterval);
    return m ? m / 60 : null;
  });
}

export async function fetchVenue(venue, assets) {
  const out = {};
  await Promise.all(assets.map(async (a) => {
    const s = venue.symbols[a];
    try {
      const [d, h] = await Promise.all([getJson(`${BASE}/v5/market/tickers?category=linear&symbol=${s}`), intervalHours(s)]);
      if (d?.retCode !== 0) throw new Error(d?.retMsg || "bybit error");
      const r = d?.result?.list?.[0];
      if (!r || r.symbol !== s) { out[a] = null; return; }
      let oiUsd = num(r.singleOpenInterestValue);
      if (oiUsd === null && num(r.openInterestValue) !== null) oiUsd = num(r.openInterestValue) / 2; // both sides value, per oi-cache.js
      out[a] = makeRow(venue, a, {
        symbol: s,
        mark: r.markPrice, index: r.indexPrice, last: r.lastPrice,
        funding: h ? funding(r.fundingRate, h, num(r.nextFundingTime)) : null,
        fundingReason: h ? undefined : "funding interval unavailable",
        oi: oiUsd !== null ? { usd: oiUsd, basis: "single-sided" } : null,
        volumeUsd: r.turnover24h,
        sourceTime: num(d.time),
      });
    } catch (e) {
      if (e.kind === "geo") throw e;
      out[a] = { unavailable: String(e.message || e) };
    }
  }));
  return out;
}
