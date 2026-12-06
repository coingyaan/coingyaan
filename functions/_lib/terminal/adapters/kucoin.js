// KuCoin Futures adapter. Official docs:
// https://www.kucoin.com/docs-new/rest/futures-trading/market-data/get-symbol
//   GET /api/v1/contracts/{symbol} (public)  markPrice, indexPrice, lastTradePrice,
//       fundingFeeRate (fraction per interval), fundingRateGranularity (ms), openInterest (lots),
//       multiplier (base per lot, e.g. 0.001 BTC for XBTUSDTM), turnoverOf24h (quote, USDT), status
import { getJson } from "../http.js";
import { makeRow, funding, num } from "../normalize.js";

export const BASE = "https://api-futures.kucoin.com";

export async function fetchVenue(venue, assets) {
  const out = {};
  await Promise.all(assets.map(async (a) => {
    const s = venue.symbols[a];
    try {
      const d = await getJson(`${BASE}/api/v1/contracts/${s}`);
      if (d?.code !== "200000" || !d.data) throw new Error(d?.msg || "kucoin error");
      const c = d.data;
      if (c.symbol !== s) { out[a] = null; return; }
      if (c.status && c.status !== "Open") { out[a] = { unavailable: `contract status ${c.status}` }; return; }
      const mark = num(c.markPrice), lots = num(c.openInterest), mult = num(c.multiplier);
      const gran = num(c.fundingRateGranularity);
      // nextFundingRateDateTime is a timestamp; older payloads expose nextFundingRateTime as a countdown in ms.
      let next = num(c.nextFundingRateDateTime);
      if (!next && num(c.nextFundingRateTime) !== null) { const v = num(c.nextFundingRateTime); next = v > 1e12 ? v : Date.now() + v; }
      out[a] = makeRow(venue, a, {
        symbol: s,
        mark, index: c.indexPrice, last: c.lastTradePrice,
        funding: gran ? funding(c.fundingFeeRate, gran / 3600000, next) : null,
        fundingReason: gran ? undefined : "funding interval unavailable",
        oi: mark && lots !== null && mult ? { usd: lots * mult * mark, basis: "single-sided" } : null,
        volumeUsd: c.turnoverOf24h,
      });
    } catch (e) {
      if (e.kind === "geo") throw e;
      out[a] = { unavailable: String(e.message || e) };
    }
  }));
  return out;
}
