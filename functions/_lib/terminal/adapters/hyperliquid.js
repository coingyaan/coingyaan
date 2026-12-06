// Hyperliquid adapter. Official docs:
// https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint/perpetuals
// One POST {type:"metaAndAssetCtxs"} returns every perp. Units follow the convention already
// used in production by CoinGyaan's funding and open interest engines (funding-cache.js,
// oi-cache.js): `funding` is the hourly rate as a fraction, `openInterest` is base units
// (USD = openInterest * markPx), `dayNtlVlm` is 24h notional in USDC.
import { getJson } from "../http.js";
import { makeRow, funding, num } from "../normalize.js";

export const URL = "https://api.hyperliquid.xyz/info";

export async function fetchVenue(venue, assets) {
  const d = await getJson(URL, { method: "POST", body: { type: "metaAndAssetCtxs" } });
  if (!Array.isArray(d) || d.length < 2 || !Array.isArray(d[0]?.universe) || !Array.isArray(d[1])) throw new Error("unexpected response shape");
  const uni = d[0].universe, ctx = d[1];
  const out = {};
  for (const a of assets) {
    const sym = venue.symbols[a];
    const i = uni.findIndex((u) => u && u.name === sym && !u.isDelisted);
    if (i < 0 || !ctx[i]) { out[a] = null; continue; }
    const c = ctx[i];
    const mark = num(c.markPx);
    const oiBase = num(c.openInterest);
    out[a] = makeRow(venue, a, {
      symbol: sym,
      mark, index: c.oraclePx, last: null,
      funding: funding(c.funding, 1),
      oi: mark && oiBase !== null ? { usd: oiBase * mark, basis: "single-sided" } : null,
      volumeUsd: c.dayNtlVlm,
    });
  }
  return out;
}
