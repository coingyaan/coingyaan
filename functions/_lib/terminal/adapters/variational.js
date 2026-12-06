// Variational Omni adapter. Official docs: https://docs.variational.io/technical-documentation/api
// GET /metadata/v2/stats (public, no key; 10 requests / 10 s per IP). Per listing:
// mark_price (USDC), volume_24h (USDC), open_interest.long_open_interest and
// short_open_interest (USDC, single-sided, trader positions only) and funding.last.interval_rate
// with funding.interval_seconds. Because per-listing OI is trader-only long + short it is NOT the
// same basis as order book open interest, so it is shown with basis "two-sided-trader" and
// excluded from aggregate open interest.
import { getJson } from "../http.js";
import { makeRow, funding, num } from "../normalize.js";

export const URL = "https://omni-client-api.prod.ap-northeast-1.variational.io/metadata/v2/stats";

export async function fetchVenue(venue, assets) {
  const d = await getJson(URL);
  const list = d?.listings;
  if (!Array.isArray(list)) throw new Error("unexpected response shape");
  const out = {};
  for (const a of assets) {
    const sym = venue.symbols[a];
    const m = list.find((x) => x && x.ticker === sym && x.contract_type === "perpetual");
    if (!m) { out[a] = null; continue; }
    const f = m.funding;
    const fund = f && f.last && num(f.interval_seconds) ? funding(f.last.interval_rate, num(f.interval_seconds) / 3600, f.next_timestamp ? num(f.next_timestamp) * 1000 : null) : null;
    const lo = num(m.open_interest?.long_open_interest), so = num(m.open_interest?.short_open_interest);
    out[a] = makeRow(venue, a, {
      symbol: sym,
      mark: m.mark_price, index: null, last: null,
      funding: fund, fundingReason: f === null ? "no funding data from venue" : undefined,
      oi: lo !== null && so !== null ? { usd: lo + so, basis: "two-sided-trader" } : null,
      volumeUsd: m.volume_24h,
    });
  }
  return out;
}
