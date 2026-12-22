// CoinGyaan · Derivatives historical collection config (Stage 1).
// Additive and read-only against the live products: the collector reads each live
// engine's cached KV value (oi:v1, funding:v1, outlook:btc:v1 for price) and writes
// its own hourly observation archive. It never recomputes or changes any
// intelligence value, and it never touches the Bitcoin Outlook engine.
//
// Status: Stage 1 (historical collection). No interpretation is produced or
// published here. See claude/derivatives-stage1-audit-and-proposal-2026-12-15.md.

export const SCHEMA_VERSION = 1;

export const RETENTION_DAYS = 400;          // start here; monitor real KV size/writes
export const KEY_PREFIX = "obs:deriv:";      // + YYYY-MM-DD  (one document per UTC day)
export const INDEX_KEY = "obs:deriv:index";  // list of stored dates, drives retention
export const MARKER_KEY = "obs:deriv:marker"; // tiny {asOf} used for the hourly gate
export const LOCK_KEY = "obs:deriv:lock";     // short lock to avoid overlapping runs

export const REFETCH_SECONDS = 3600;         // nominal cadence; the collector gates on the UTC clock hour
export const LOCK_SECONDS = 90;
export const INTERVAL_MINUTES = 60;          // nominal interval; NOT a synchronization claim

// Source KV keys written by the live products. Read-only here.
export const SRC = {
  outlook: "outlook:btc:v1", // price lives at data.price
  oi: "oi:v1",
  funding: "funding:v1",
};

// Commercial redistribution posture for every exchange-sourced observation.
// internal_only: we may read it for our own analysis but must NOT rebroadcast raw
// values externally. Verified 2026-12-15 (Stage 1 audit, section D: Bybit forbids
// repackaging/reselling Service Data; Binance Vision is non-commercial; OKX/
// Hyperliquid grant no redistribution). Derived outputs still require a separate
// rights assessment before any widget or API distribution.
export const REDISTRIBUTION = "internal_only";

// Endpoints used ONLY to enrich funding observations with settlement timestamps
// (next/last funding time). Values themselves come from the KV payloads above.
export const SETTLEMENT = {
  symbol: "BTCUSDT",
  okxInst: "BTC-USDT-SWAP",
};

// Observation windows the Stage 2 interpretation layer will use. Declared here only
// so the timeframe-alignment VALIDATION helper can be unit-tested in Stage 1. No
// interpretation is generated or published in Stage 1.
export const WINDOWS_HOURS = [1, 4, 24];
