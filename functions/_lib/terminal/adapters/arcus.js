// Arcus adapter. Official docs: https://docs.arcus.xyz/api-reference/public/get-markets.md
// GET https://api.arcus.xyz/v1/markets (public). markPrice and oraclePrice are USD ("0" = none
// received, do not fall back), openInterest is base units (longs = shorts), volume24hNotional
// is quote notional. Funding is withheld (config): the doc does not state whether fundingRate
// is a fraction or percent, nor its interval.
import { getJson } from "../http.js";
import { makeRow, num } from "../normalize.js";

export const URL = "https://api.arcus.xyz/v1/markets";

export async function fetchVenue(venue, assets) {
  const d = await getJson(URL);
  const list = d?.markets;
  if (!Array.isArray(list)) throw new Error("unexpected response shape");
  const out = {};
  for (const a of assets) {
    const sym = venue.symbols[a];
    const m = list.find((x) => x && String(x.marketDisplayName).toUpperCase() === sym && (x.type || "PERPETUAL") === "PERPETUAL");
    if (!m) { out[a] = null; continue; }
    if (m.status === "OFFLINE") { out[a] = { unavailable: "market offline" }; continue; }
    const mark = num(m.markPrice);
    const oiBase = num(m.openInterest);
    out[a] = makeRow(venue, a, {
      symbol: sym,
      mark: mark && mark > 0 ? mark : null, index: m.oraclePrice, last: m.lastTradePrice,
      funding: null, fundingReason: "unit not yet verified",
      oi: mark && oiBase !== null ? { usd: oiBase * mark, basis: "single-sided" } : null,
      volumeUsd: m.volume24hNotional,
    });
  }
  return out;
}
