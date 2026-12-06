// CoinGyaan Terminal · normalization layer (normalize.js)
// Every adapter returns the same row shape through `makeRow`. All unit handling,
// funding interval conversion, validation, outlier detection and aggregation live
// here so venues are treated identically.
//
// Conventions (documented in docs/terminal/DATA-SCHEMA.md):
//   - funding.rate         native rate per settlement interval, as a FRACTION (0.0001 = 0.01%)
//   - funding.intervalHours native settlement interval
//   - funding.rate8h       linear 8 hour equivalent = rate * 8 / intervalHours (a scaling, not a forecast)
//   - oi.usd               open interest notional in USD (USDT and USDC treated at par)
//   - oi.basis             "single-sided" (one side of the book, the standard OI convention)
//                          or "two-sided-trader" (Variational per-market long + short, trader only)
//   - volume.usd           24h traded notional in quote currency (USD, USDT, USDC at par)
//   - price.type           "mark" | "index" | "last". Spreads only compare mark with mark.

export const STATUS = {
  LIVE: "live", DELAYED: "delayed", STALE: "stale", UNAVAILABLE: "unavailable", UNSUPPORTED: "unsupported", PENDING: "pending",
};

/** Parse a finite number from string or number. Returns null for anything else. */
export function num(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).trim());
  return Number.isFinite(n) ? n : null;
}
const pos = (v) => { const n = num(v); return n !== null && n > 0 ? n : null; };

/** Funding block. `rate` must already be a fraction per native interval. */
export function funding(rate, intervalHours, nextFundingTime = null) {
  const r = num(rate);
  const h = num(intervalHours);
  if (r === null || h === null || h <= 0) return null;
  // sanity: a single settlement beyond +/-5% is not plausible for these majors; treat as bad data
  if (Math.abs(r) > 0.05) return null;
  return { rate: r, intervalHours: h, rate8h: (r * 8) / h, nextFundingTime: nextFundingTime ? new Date(nextFundingTime).toISOString() : null };
}

export function makeRow(venue, asset, fields) {
  const withhold = new Set(venue.withhold || []);
  const prices = { mark: pos(fields.mark), index: pos(fields.index), last: pos(fields.last) };
  const type = prices.mark ? "mark" : prices.index ? "index" : prices.last ? "last" : null;
  const reasons = {};
  let fund = fields.funding || null;
  if (withhold.has("funding")) { fund = null; reasons.funding = "unit not yet verified"; }
  else if (!fund) reasons.funding = fields.fundingReason || "not provided";
  let oi = fields.oi && pos(fields.oi.usd) ? { usd: pos(fields.oi.usd), basis: fields.oi.basis || "single-sided" } : null;
  if (withhold.has("oi")) { oi = null; reasons.oi = "unit not yet verified"; }
  else if (!oi) reasons.oi = fields.oiReason || "not provided";
  let vol = pos(fields.volumeUsd) ? { usd: pos(fields.volumeUsd), basis: "quote-notional" } : null;
  if (withhold.has("volume")) { vol = null; reasons.volume = "unit not yet verified"; }
  else if (!vol) reasons.volume = fields.volumeReason || "not provided";
  return {
    venue: venue.id,
    asset,
    symbol: fields.symbol || null,
    status: type ? STATUS.LIVE : STATUS.UNAVAILABLE,
    reason: type ? null : "no valid price in response",
    price: type ? { value: prices[type], type } : null,
    prices,
    funding: fund,
    oi,
    volume: vol,
    reasons,
    sourceTime: fields.sourceTime ? new Date(fields.sourceTime).toISOString() : null,
    fetchedAt: null, // set by the engine
    flags: [],
  };
}

export function emptyRow(venue, asset, status, reason) {
  return { venue: venue.id, asset, symbol: venue.symbols?.[asset] || null, status, reason, price: null, prices: {}, funding: null, oi: null, volume: null, reasons: {}, sourceTime: null, fetchedAt: null, flags: [] };
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Flag rows whose mark price deviates from the cross-venue median of mark prices. */
export function flagOutliers(rows, maxPct) {
  const marks = rows.filter((r) => r.price && r.price.type === "mark" && isServable(r)).map((r) => r.price.value);
  if (marks.length < 3) return rows; // not enough venues to judge
  const med = median(marks);
  for (const r of rows) {
    if (!r.price || !isServable(r)) continue;
    const dev = Math.abs(r.price.value - med) / med * 100;
    if (dev > maxPct) r.flags.push("price-outlier");
  }
  return rows;
}

export const isServable = (r) => r.status === STATUS.LIVE || r.status === STATUS.DELAYED || r.status === STATUS.STALE;

/**
 * Aggregates over compatible data only. Missing data is never treated as zero; each
 * figure reports how many venues contributed. Outliers and stale rows are excluded.
 */
export function summarize(rows) {
  const ok = rows.filter((r) => (r.status === STATUS.LIVE || r.status === STATUS.DELAYED) && !r.flags.includes("price-outlier"));
  const f = ok.filter((r) => r.funding && Number.isFinite(r.funding.rate8h));
  const o = ok.filter((r) => r.oi && r.oi.basis === "single-sided");
  const v = ok.filter((r) => r.volume);
  const m = ok.filter((r) => r.price && r.price.type === "mark");
  const sum = (xs) => xs.reduce((a, b) => a + b, 0);
  let spread = null;
  if (m.length >= 2) {
    const ps = m.map((r) => r.price.value);
    const hi = Math.max(...ps), lo = Math.min(...ps);
    const hiRow = m.find((r) => r.price.value === hi), loRow = m.find((r) => r.price.value === lo);
    spread = { abs: hi - lo, pct: ((hi - lo) / lo) * 100, high: { venue: hiRow.venue, value: hi }, low: { venue: loRow.venue, value: lo }, priceType: "mark", n: m.length };
  }
  return {
    avgFunding8h: f.length ? { value: sum(f.map((r) => r.funding.rate8h)) / f.length, n: f.length } : null,
    oiUsd: o.length ? { value: sum(o.map((r) => r.oi.usd)), n: o.length } : null,
    volumeUsd: v.length ? { value: sum(v.map((r) => r.volume.usd)), n: v.length } : null,
    spread,
    venuesTotal: rows.length,
    venuesReporting: ok.length,
    excluded: {
      outliers: rows.filter((r) => r.flags.includes("price-outlier")).map((r) => r.venue),
      stale: rows.filter((r) => r.status === STATUS.STALE).map((r) => r.venue),
      oiDifferentBasis: ok.filter((r) => r.oi && r.oi.basis !== "single-sided").map((r) => r.venue),
      nonMarkPrice: ok.filter((r) => r.price && r.price.type !== "mark").map((r) => r.venue),
    },
  };
}

/** Assign live / delayed from the source timestamp, relative to `now`. */
export function applyFreshness(row, now, delayedSeconds) {
  if (row.status !== STATUS.LIVE) return row;
  if (row.sourceTime) {
    const age = (now - Date.parse(row.sourceTime)) / 1000;
    if (age > delayedSeconds) { row.status = STATUS.DELAYED; row.reason = `source timestamp ${Math.round(age)} s old`; }
  }
  return row;
}
