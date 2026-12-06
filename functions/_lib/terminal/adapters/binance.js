// Binance USDⓈ-M adapter. Official docs:
// https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api
//   GET /fapi/v1/premiumIndex?symbol=   markPrice, indexPrice, lastFundingRate (fraction), nextFundingTime, time
//   GET /fapi/v1/fundingInfo            fundingIntervalHours, only for symbols with adjusted settings (default 8h)
//   GET /fapi/v1/openInterest?symbol=   openInterest in base asset, time
//   GET /fapi/v1/ticker/24hr?symbol=    quoteVolume (USDT), lastPrice
// Binance refuses requests from some regions (HTTP 451/403). The adapter reports that as
// "unavailable from this server region" rather than an error, so the venue never shows stale
// numbers as current.
import { getJson, cachedMeta } from "../http.js";
import { makeRow, funding, num } from "../normalize.js";
import { TERMINAL } from "../config.js";

export const BASE = "https://fapi.binance.com";

async function intervals() {
  return cachedMeta("binance:fundingInfo", TERMINAL.metaTtlSeconds, async () => {
    const d = await getJson(`${BASE}/fapi/v1/fundingInfo`);
    const map = {};
    if (Array.isArray(d)) for (const x of d) if (x && x.symbol && num(x.fundingIntervalHours)) map[x.symbol] = num(x.fundingIntervalHours);
    return map;
  });
}

export async function fetchVenue(venue, assets) {
  const iv = await intervals();
  const out = {};
  await Promise.all(assets.map(async (a) => {
    const s = venue.symbols[a];
    try {
      const [p, oi, t] = await Promise.all([
        getJson(`${BASE}/fapi/v1/premiumIndex?symbol=${s}`),
        getJson(`${BASE}/fapi/v1/openInterest?symbol=${s}`),
        getJson(`${BASE}/fapi/v1/ticker/24hr?symbol=${s}`),
      ]);
      if (!p || p.symbol !== s) throw new Error("premiumIndex: unexpected response");
      const mark = num(p.markPrice), oiBase = num(oi?.openInterest);
      out[a] = makeRow(venue, a, {
        symbol: s,
        mark, index: p.indexPrice, last: t?.lastPrice,
        funding: funding(p.lastFundingRate, iv[s] || 8, num(p.nextFundingTime)),
        oi: mark && oiBase !== null ? { usd: oiBase * mark, basis: "single-sided" } : null,
        volumeUsd: t?.quoteVolume,
        sourceTime: num(p.time),
      });
    } catch (e) {
      if (e.kind === "geo") throw e; // whole venue unavailable from this region
      out[a] = { unavailable: String(e.message || e) };
    }
  }));
  return out;
}
