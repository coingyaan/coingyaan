// CoinGyaan · Derivatives historical collection engine (Stage 1), PURE.
// No I/O. Turns the live KV payloads into one normalized hourly observation record,
// and provides a timeframe-alignment VALIDATION helper. It classifies nothing:
// interpretation (the 8-condition framework) is Stage 2 and is not produced here.
//
// Honesty rules baked in:
//  - Missing values are null, never zero.
//  - Each metric keeps its OWN source timestamp (sourceAsOf). The hourly collection
//    timestamp does NOT imply the metrics or venues are synchronized.
//  - Raw per-venue observations are preserved alongside the normalized aggregate.

import { INTERVAL_MINUTES, REDISTRIBUTION } from "./deriv-history-config.js";

function num(v) { return Number.isFinite(v) ? v : null; }

function ageSec(sourceAsOf, nowMs) {
  try { return sourceAsOf ? Math.round((nowMs - Date.parse(sourceAsOf)) / 1000) : null; }
  catch (e) { return null; }
}

// Per-venue OI in USD from the oi:v1 payload (venues: [{ name, oiUsd }]).
export function normalizeOiVenues(oi) {
  const list = oi && Array.isArray(oi.venues) ? oi.venues : [];
  return list.map((v) => ({ venue: v.name, oiUsd: num(v.oiUsd) }));
}

// Per-venue 8h funding fraction from the funding:v1 payload. The product stores
// venues as ratePct (= rate8h * 100), so we convert back to the raw fraction and
// attach any settlement timestamps we captured for that venue.
export function normalizeFundingVenues(funding, settlements) {
  const list = funding && Array.isArray(funding.venues) ? funding.venues : [];
  settlements = settlements || {};
  return list.map((v) => {
    const rate8h = Number.isFinite(v.ratePct) ? v.ratePct / 100 : null;
    const s = settlements[v.venue] || settlements[v.name] || null;
    return {
      venue: v.name,
      rate8h: num(rate8h),
      settlement: {
        nextFundingTime: (s && s.nextFundingTime) || null,
        lastFundingTime: (s && s.lastFundingTime) || null,
      },
    };
  });
}

// Build one hourly observation from the three live payloads.
export function buildObservation({ collectedAt, outlook, oi, funding, fundingSettlements }) {
  const nowMs = Date.parse(collectedAt);
  const hour = new Date(collectedAt).toISOString().slice(0, 13); // YYYY-MM-DDTHH (UTC)

  const price = {
    value: num(outlook && outlook.data ? outlook.data.price : null),
    unit: "USD",
    source: "coingyaan-outlook",
    sourceAsOf: (outlook && outlook.asOf) || null,
    ageSec: ageSec(outlook && outlook.asOf, nowMs),
  };

  const oiVenues = normalizeOiVenues(oi);
  const oiCoverage = oiVenues.filter((v) => v.oiUsd != null).map((v) => v.venue);
  const openInterest = {
    aggregateUsd: num(oi && oi.data ? oi.data.oiUsd : null),
    change24hPct: num(oi && oi.data ? oi.data.change24hPct : null),
    unit: "USD",
    source: "coingyaan-oi",
    sourceAsOf: (oi && oi.asOf) || null,
    ageSec: ageSec(oi && oi.asOf, nowMs),
    status: (oi && oi.status) || "absent",
    venues: oiVenues,
    coverage: oiCoverage,
    coverageCount: oiCoverage.length,
  };

  const fVenues = normalizeFundingVenues(funding, fundingSettlements);
  const fCoverage = fVenues.filter((v) => v.rate8h != null).map((v) => v.venue);
  const fundingObs = {
    aggregateRate8h: num(funding && funding.data ? funding.data.rate : null),
    unit: "fraction_per_8h",
    source: "coingyaan-funding",
    sourceAsOf: (funding && funding.asOf) || null,
    ageSec: ageSec(funding && funding.asOf, nowMs),
    status: (funding && funding.status) || "absent",
    venues: fVenues,
    coverage: fCoverage,
    coverageCount: fCoverage.length,
  };

  const present = [], missing = [];
  (price.value != null ? present : missing).push("price");
  (openInterest.aggregateUsd != null ? present : missing).push("openInterest");
  (fundingObs.aggregateRate8h != null ? present : missing).push("funding");

  return {
    hour,
    collectedAt,
    intervalMinutes: INTERVAL_MINUTES,
    synchronized: false,
    note: "Each metric carries its own sourceAsOf. Values are collected near the top of each UTC hour but are NOT synchronized across metrics or venues; align using per-metric sourceAsOf, not the collection time.",
    redistribution: REDISTRIBUTION,
    price,
    openInterest,
    funding: fundingObs,
    availability: { present, missing },
  };
}

// Timeframe-alignment VALIDATION (Stage 1 deliverable, section G). Given an array of
// hourly observations, it computes aligned price/OI deltas and funding over a window
// and REFUSES (inconclusive) when coverage is insufficient or a leg is missing. It
// does NOT produce an interpretation or market classification.
export function alignedWindow(observations, windowHours, opts) {
  opts = opts || {};
  const minCoverage = opts.minCoverage != null
    ? opts.minCoverage
    : Math.max(2, Math.ceil(windowHours * 0.5) + 1);

  const out = {
    window: windowHours + "h",
    priceChangePct: null,
    oiChangePct: null,
    fundingAvgRate8h: null,
    fundingCumulativeRate: null,
    hoursInWindow: 0,
    required: minCoverage,
    inconclusive: true,
    reason: "",
  };

  if (!Array.isArray(observations) || observations.length < 2) {
    out.reason = "insufficient observations";
    return out;
  }

  const asc = observations.slice().sort((a, b) => (a.hour < b.hour ? -1 : a.hour > b.hour ? 1 : 0));
  const endMs = Date.parse(asc[asc.length - 1].collectedAt);
  const startMs = endMs - windowHours * 3600 * 1000;
  // Half-hour slack so a slightly-late hourly sample still counts.
  const win = asc.filter((o) => Date.parse(o.collectedAt) >= startMs - 1800 * 1000);
  out.hoursInWindow = win.length;

  if (win.length < minCoverage) {
    out.reason = "coverage below minimum (" + win.length + "/" + minCoverage + ")";
    return out;
  }

  const priceSeries = win.map((o) => o.price && o.price.value).filter((v) => Number.isFinite(v));
  const oiSeries = win.map((o) => o.openInterest && o.openInterest.aggregateUsd).filter((v) => Number.isFinite(v));
  const fundSeries = win.map((o) => o.funding && o.funding.aggregateRate8h).filter((v) => Number.isFinite(v));

  if (priceSeries.length >= 2 && priceSeries[0] > 0) {
    out.priceChangePct = +(((priceSeries[priceSeries.length - 1] - priceSeries[0]) / priceSeries[0]) * 100).toFixed(3);
  }
  if (oiSeries.length >= 2 && oiSeries[0] > 0) {
    out.oiChangePct = +(((oiSeries[oiSeries.length - 1] - oiSeries[0]) / oiSeries[0]) * 100).toFixed(3);
  }
  if (fundSeries.length >= 1) {
    const sum = fundSeries.reduce((s, v) => s + v, 0);
    out.fundingAvgRate8h = +(sum / fundSeries.length).toFixed(8);
    out.fundingCumulativeRate = +sum.toFixed(8);
  }

  const haveAll = out.priceChangePct != null && out.oiChangePct != null && out.fundingAvgRate8h != null;
  if (!haveAll) {
    out.reason = "one or more legs missing in window";
    return out;
  }
  out.inconclusive = false;
  out.reason = "ok";
  return out;
}
