// CoinGyaan Terminal · configuration (config.js)
// Single place for the venue universe, contract mapping, refresh timings and the
// verification gate. Nothing here is market data.
//
// VERIFICATION GATE
// A venue is only served publicly when `verified: true`. Adapters are written from
// each venue's official API documentation, but a venue is flipped to verified only
// after `node scripts/terminal-verify.mjs` has been run against the live endpoint and
// the output cross-checked with the venue's own website. Until then the API returns
// the venue with status "pending" and no values. Preview deployments
// (<branch>.<project>.pages.dev) fetch every venue from Cloudflare's edge, clearly marked
// unverified, so each venue can be checked from the real deployment environment.
//
// ACTIVATION (per venue) lives in activation.js, written by scripts/terminal-activate.mjs from an
// EDGE verification report:
//   verified: true                 turns the venue on in production
//   assets: ["BTC", "ETH"]         optional: only these assets are shown (others stay pending)
//   withhold: ["funding", ...]     metrics not yet confirmed; shown as unavailable, never guessed
// A verified venue with no withheld metric and every asset enabled is LIVE; otherwise it is
// PARTIALLY LIVE. See docs/terminal/ACTIVATION.md.
//
// METRIC CONFIDENCE
// Where official docs do not state a unit (fraction vs percent, base vs quote, funding
// interval), the metric is listed in `withhold` and is not shown until confirmed live.
// After confirming, remove it from `withhold` and record the evidence in
// docs/terminal/INTEGRATION-MATRIX.md.

import { ACTIVATION } from "./activation.js";

export const TERMINAL = {
  source: "coingyaan-terminal-v1",
  assets: ["BTC", "ETH", "SOL"],
  // Cache API key (per Cloudflare colo). No KV writes are used by Terminal.
  cacheKey: "https://coingyaan.com/__cg-cache/terminal/v1",
  refreshAfterSeconds: 45, // snapshot older than this is refreshed (in the background when possible)
  currentSeconds: 120, // a venue value fetched within this window is "live"
  staleMaxSeconds: 900, // last good per-venue values may be shown, marked stale, up to 15 minutes
  hardMaxSeconds: 3600, // a cached snapshot older than this is never served
  delayedSourceSeconds: 180, // a source timestamp older than this marks the value "delayed"
  venueTimeoutMs: 5000,
  retries: 1, // one retry on network error, timeout or 5xx
  metaTtlSeconds: 3600, // instrument metadata (intervals, ids, multipliers) cached in memory
  outlierPricePct: 2.0, // price further than this from the cross-venue median is flagged and excluded from aggregates
  clientRefreshSeconds: 60,
};

export const VENUE_TYPES = { DEX: "perp-dex", CEX: "perp-cex" };

// Contract identifiers per venue and asset. Only USD / USDT / USDC linear perpetuals.
// `verified` here stays false: production activation lives in activation.js.
export const BASE_VENUES = [
  {
    id: "hyperliquid", name: "Hyperliquid", type: VENUE_TYPES.DEX, verified: false,
    docs: "https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint/perpetuals",
    symbols: { BTC: "BTC", ETH: "ETH", SOL: "SOL" }, withhold: [],
  },
  {
    id: "lighter", name: "Lighter", type: VENUE_TYPES.DEX, verified: false,
    docs: "https://docs.lighter.xyz/api/orders/orderbookdetails.md",
    symbols: { BTC: "BTC", ETH: "ETH", SOL: "SOL" },
    // funding-rates does not document whether `rate` is hourly or 8 hourly, fraction or percent.
    withhold: ["funding", "oi"],
  },
  {
    id: "variational", name: "Variational", type: VENUE_TYPES.DEX, verified: false,
    docs: "https://docs.variational.io/technical-documentation/api",
    symbols: { BTC: "BTC-PERP", ETH: "ETH-PERP", SOL: "SOL-PERP" }, withhold: [],
  },
  {
    id: "txflow", name: "TxFlow", type: VENUE_TYPES.DEX, verified: false,
    docs: "https://docs.txflow.com/api/info/marketTicker",
    symbols: { BTC: "BTC-USDC", ETH: "ETH-USDC", SOL: "SOL-USDC" },
    // The marketTicker page documents units. The mainnet host comes from docs.txflow.com/api (Networks).
    withhold: [],
  },
  {
    id: "arcus", name: "Arcus", type: VENUE_TYPES.DEX, verified: false,
    docs: "https://docs.arcus.xyz/api-reference/public/get-markets.md",
    symbols: { BTC: "BTC-USD", ETH: "ETH-USD", SOL: "SOL-USD" },
    // GET /v1/markets does not state whether fundingRate is a fraction or percent, nor its interval.
    withhold: ["funding"],
  },
  {
    id: "binance", name: "Binance", type: VENUE_TYPES.CEX, verified: false,
    docs: "https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api",
    symbols: { BTC: "BTCUSDT", ETH: "ETHUSDT", SOL: "SOLUSDT" }, withhold: [],
  },
  {
    id: "bybit", name: "Bybit", type: VENUE_TYPES.CEX, verified: false,
    docs: "https://bybit-exchange.github.io/docs/v5/market/tickers",
    symbols: { BTC: "BTCUSDT", ETH: "ETHUSDT", SOL: "SOLUSDT" }, withhold: [],
  },
  {
    id: "okx", name: "OKX", type: VENUE_TYPES.CEX, verified: false,
    docs: "https://www.okx.com/docs-v5/en/#public-data-rest-api-get-funding-rate",
    symbols: { BTC: "BTC-USDT-SWAP", ETH: "ETH-USDT-SWAP", SOL: "SOL-USDT-SWAP" }, withhold: [],
  },
  {
    id: "kucoin", name: "KuCoin", type: VENUE_TYPES.CEX, verified: false,
    docs: "https://www.kucoin.com/docs-new/rest/futures-trading/market-data/get-symbol",
    symbols: { BTC: "XBTUSDTM", ETH: "ETHUSDTM", SOL: "SOLUSDTM" }, withhold: [],
  },
  {
    id: "coinbase", name: "Coinbase", type: VENUE_TYPES.CEX, verified: false,
    note: "US perpetual-style futures on Coinbase Derivatives only. Deribit-routed international perpetuals are excluded.",
    docs: "https://docs.cdp.coinbase.com/api-reference/advanced-trade-api/rest-api/public/list-public-products",
    // Product ids (BIP-20DEC30-CDE, ETP-20DEC30-CDE, SLP-20DEC30-CDE today) are discovered from the
    // public FCM product list: venue "cde", has a funding interval, no INTX or Deribit details,
    // matched on the contract root unit. See adapters/coinbase.js.
    symbols: { BTC: "BTC", ETH: "ETH", SOL: "SOL" },
    // Public product docs do not state units for volume_24h, open_interest or funding_rate.
    // Observed: contracts, contracts and fraction per hour. Withheld until confirmed in Coinbase's UI.
    withhold: ["funding", "oi", "volume"],
  },
];

export const venueById = (id) => VENUES.find((v) => v.id === id);

/**
 * Merge one activation entry into a base venue. Activation can switch a venue on, limit its
 * assets and add withheld metrics, but it can never un-withhold a metric that the base config
 * withholds (that needs a deliberate edit of BASE_VENUES after confirming the unit).
 */
export function applyActivation(base, act) {
  if (!act || act.verified !== true) return { ...base, verified: false };
  const assets = Array.isArray(act.assets) && act.assets.length ? act.assets.filter((a) => TERMINAL.assets.includes(a)) : null;
  const withhold = [...new Set([...(base.withhold || []), ...(Array.isArray(act.withhold) ? act.withhold : [])])];
  return { ...base, verified: true, assets, withhold, activatedAt: act.activatedAt || null, evidence: act.evidence || null };
}

export const VENUES = BASE_VENUES.map((v) => applyActivation(v, ACTIVATION[v.id]));
