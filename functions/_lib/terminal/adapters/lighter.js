// Lighter adapter. Official docs: https://docs.lighter.xyz/api/orders/orderbookdetails.md
// GET /api/v1/orderBookDetails?filter=perp returns every perp market with mark_price,
// index_price, last_trade_price, open_interest_usd and daily_quote_token_volume.
// Funding is withheld (config): /api/v1/funding-rates does not document the unit or interval.
// Open interest is withheld (config): on the real response open_interest_usd is exactly
// 2 x open_interest x mark_price (ETH: 92.75M vs 46.37M), i.e. it counts both sides. The
// one-sided candidate below (open_interest x mark) is computed but only shown once confirmed.
import { getJson } from "../http.js";
import { makeRow, num } from "../normalize.js";

export const URL = "https://mainnet.zklighter.elliot.ai/api/v1/orderBookDetails?filter=perp";

export async function fetchVenue(venue, assets) {
  const d = await getJson(URL);
  const list = d?.order_book_details;
  if (!Array.isArray(list)) throw new Error("unexpected response shape");
  const out = {};
  for (const a of assets) {
    const sym = venue.symbols[a];
    const m = list.find((x) => x && x.symbol === sym && (x.market_type || "perp") === "perp");
    if (!m) { out[a] = null; continue; }
    if (m.status && m.status !== "active") { out[a] = { unavailable: `market status ${m.status}` }; continue; }
    out[a] = makeRow(venue, a, {
      symbol: `${sym} (market ${m.market_id})`,
      mark: m.mark_price, index: m.index_price, last: m.last_trade_price,
      funding: null, fundingReason: "unit not yet verified",
      oi: num(m.open_interest) !== null && num(m.mark_price) ? { usd: num(m.open_interest) * num(m.mark_price), basis: "single-sided" } : null,
      volumeUsd: m.daily_quote_token_volume,
    });
  }
  return out;
}
