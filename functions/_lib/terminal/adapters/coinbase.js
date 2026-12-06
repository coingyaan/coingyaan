// Coinbase adapter: US perpetual-style futures on Coinbase Derivatives (venue "cde") ONLY.
// Official docs: https://docs.cdp.coinbase.com/api-reference/advanced-trade-api/rest-api/public/list-public-products
//   GET /api/v3/brokerage/market/products?product_type=FUTURE&product_venue=FCM   (public, no JWT)
//
// Observed on the real response (2026-12): the US perp-style contracts are
//   BIP-20DEC30-CDE "BTC PERP"  contract_size 0.01 BTC
//   ETP-20DEC30-CDE "ETH PERP"  contract_size 0.1 ETH
//   SLP-20DEC30-CDE "SOL PERP"  contract_size 5 SOL
// They are listed with contract_expiry_type "EXPIRING" (far-dated) and carry hourly funding
// (funding_interval "3600s"). Dated futures on the same venue have no funding interval.
// `contract_expiry_type=PERPETUAL` returns only INTX international products, which are excluded
// along with anything carrying deribit_product_details, so international or Deribit liquidity is
// never counted under Coinbase.
//
// Units (inferred from the real response, not stated in the product docs, so all three are
// withheld in config.js until checked against Coinbase's own UI with scripts/terminal-verify.mjs):
//   funding_rate   fraction per funding_interval
//   open_interest  contracts  -> USD = contracts x contract_size x index price
//   volume_24h     contracts  -> USD = contracts x contract_size x index price (approximation)
import { getJson } from "../http.js";
import { makeRow, funding, num } from "../normalize.js";

export const URL = "https://api.coinbase.com/api/v3/brokerage/market/products?product_type=FUTURE&product_venue=FCM";

const isExcluded = (p) => {
  const f = p?.future_product_details || {};
  const dd = f.deribit_product_details || p?.deribit_product_details;
  if (dd && typeof dd === "object" && Object.keys(dd).length) return true;
  const venue = `${f.venue || ""} ${p?.product_venue || ""}`.toLowerCase();
  return venue.includes("deribit") || venue.includes("intx");
};
export const intervalHours = (v) => {
  const m = String(v ?? "").match(/^(\d+(?:\.\d+)?)s$/);
  const h = m ? Number(m[1]) / 3600 : null;
  return h && h > 0 ? h : null;
};
const isUsPerpStyle = (p) => {
  const f = p?.future_product_details;
  return p?.product_type === "FUTURE" && f && String(f.venue || "").toLowerCase() === "cde" && !isExcluded(p) && intervalHours(f.funding_interval) !== null;
};

export function selectContracts(products, assets) {
  const out = {};
  for (const a of assets) {
    const cands = (products || []).filter((p) => isUsPerpStyle(p) && String(p.future_product_details.contract_root_unit || "").toUpperCase() === a && !p.is_disabled && !p.trading_disabled);
    out[a] = cands.length === 1 ? cands[0] : cands.length > 1 ? { ambiguous: cands.map((c) => c.product_id) } : null;
  }
  return out;
}

export async function fetchVenue(venue, assets) {
  const d = await getJson(URL);
  if (!Array.isArray(d?.products)) throw new Error("unexpected response shape");
  const picks = selectContracts(d.products, assets);
  const out = {};
  for (const a of assets) {
    const p = picks[a];
    if (!p) { out[a] = null; continue; }
    if (p.ambiguous) { out[a] = { unavailable: `more than one US perpetual-style contract matched (${p.ambiguous.join(", ")})` }; continue; }
    const f = p.future_product_details;
    const size = num(f.contract_size), idx = num(f.index_price), h = intervalHours(f.funding_interval);
    const ref = idx || num(p.price);
    const oiC = num(f.open_interest), volC = num(p.volume_24h);
    const row = makeRow(venue, a, {
      symbol: p.product_id,
      mark: null, index: f.index_price, last: p.price,
      funding: h !== null && num(f.funding_rate) !== null ? funding(f.funding_rate, h, null) : null,
      fundingReason: "not provided",
      oi: size && ref && oiC !== null ? { usd: oiC * size * ref, basis: "single-sided" } : null,
      volumeUsd: size && ref && volC !== null ? volC * size * ref : null,
    });
    if (row.volume) row.volume.basis = "contracts-x-index";
    out[a] = row;
  }
  return out;
}
