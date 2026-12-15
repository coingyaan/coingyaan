// CoinGyaan · Bitcoin network and miner intelligence config (network-config.js).
// Phase 1 ships entirely from mempool.space, which is a free, keyless, open-source
// public API. This avoids depending on any source whose commercial redistribution
// terms are unconfirmed. Network and miner metrics are CONTEXT ONLY and do NOT feed
// the Bitcoin Outlook score. They measure network health and mining conditions, not
// holder accumulation or exchange flows.
//
// Blockchain.com is intentionally DISABLED below. It would add miner-revenue and
// transaction-count series, but its commercial redistribution clause must be
// confirmed before its data is shown on a commercial site. Until MK confirms that,
// this stays false and the section is served from mempool.space only.
export const BLOCKCHAIN_COM_ENABLED = false;
export const BLOCKCHAIN_COM_TERMS_URL = "https://www.blockchain.com/legal/terms";

export const MEMPOOL_BASE = "https://mempool.space/api";
export const ATTRIBUTION = "Data: mempool.space (open source)";

// Mempool backlog thresholds in virtual megabytes (~1 vMB clears per block).
export const MEMPOOL_BANDS = [
  { max: 3, label: "Low", tone: "up" },
  { max: 12, label: "Moderate", tone: "neutral" },
  { max: Infinity, label: "High", tone: "down" },
];

export const REFRESH = {
  refetchSeconds: 1740,   // ~29 min: hashrate/difficulty move slowly; mempool/fees are context
  ttlSeconds: 3600,       // 1h current window
  staleSeconds: 21600,    // 6h before forcing a sync
  lockSeconds: 120,
  kvKey: "network:v1",
  prevKey: "network:prev",
  lockKey: "network:lock",
};
