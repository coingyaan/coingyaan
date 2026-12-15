// CoinGyaan · Bitcoin network normalization (network-engine.js). Pure, no network,
// unit-testable. Turns raw mempool.space responses into display-ready metrics.
// Context only: measures network health and mining conditions, NOT accumulation or
// exchange flows. Missing inputs become Unavailable metrics, never zero.

import { MEMPOOL_BANDS, ATTRIBUTION } from "./network-config.js";

function ehs(hPerSec) {
  if (!Number.isFinite(hPerSec)) return null;
  return (hPerSec / 1e18).toFixed(0) + " EH/s";
}
function fmtPct(n, d) { if (!Number.isFinite(n)) return null; return (n >= 0 ? "+" : "") + n.toFixed(d == null ? 1 : d) + "%"; }

function mkUnavail(key, label, meaning) {
  return { key, label, value: null, change: null, dir: null, obs: null, fresh: "unavailable", source: "mempool.space", meaning: meaning || "" };
}

// hashrateObj: { currentHashrate, currentDifficulty, hashrates:[{timestamp,avgHashrate}] }
function hashrateMetric(h) {
  if (!h || !Number.isFinite(h.currentHashrate)) return mkUnavail("hashrate", "Network hashrate", "Total computing power securing the network.");
  let change = null, dir = null;
  const arr = Array.isArray(h.hashrates) ? h.hashrates : [];
  if (arr.length >= 2) {
    const last = arr[arr.length - 1].avgHashrate, first = arr[0].avgHashrate;
    if (Number.isFinite(last) && Number.isFinite(first) && first > 0) {
      const pct = (last / first - 1) * 100;
      change = fmtPct(pct) + " (period)";
      dir = pct > 0.5 ? "up" : pct < -0.5 ? "down" : "flat";
    }
  }
  return { key: "hashrate", label: "Network hashrate", value: ehs(h.currentHashrate), change, dir,
    obs: "now", fresh: "current", source: "mempool.space",
    meaning: "Total computing power securing Bitcoin. A rising trend reflects miner commitment, not investor accumulation." };
}

function difficultyMetric(h) {
  if (!h || !Number.isFinite(h.currentDifficulty)) return mkUnavail("difficulty", "Mining difficulty", "How hard it is to mine a block.");
  const t = (h.currentDifficulty / 1e12).toFixed(1) + " T";
  return { key: "difficulty", label: "Mining difficulty", value: t, change: null, dir: null,
    obs: "now", fresh: "current", source: "mempool.space",
    meaning: "How hard it is to find a block. It retargets about every two weeks to keep blocks near ten minutes." };
}

// diffAdj: { difficultyChange, estimatedRetargetDate, remainingBlocks, progressPercent }
function adjustmentMetric(a) {
  if (!a || !Number.isFinite(a.difficultyChange)) return mkUnavail("diffAdj", "Next difficulty adjustment", "Projected change at the next retarget.");
  const pct = fmtPct(a.difficultyChange);
  let when = "";
  if (Number.isFinite(a.remainingBlocks)) when = " in ~" + a.remainingBlocks + " blocks";
  return { key: "diffAdj", label: "Next difficulty adjustment", value: pct + when,
    change: null, dir: a.difficultyChange > 0 ? "up" : a.difficultyChange < 0 ? "down" : "flat",
    obs: "now", fresh: "current", source: "mempool.space",
    meaning: "The projected difficulty change at the next retarget, a read on whether mining is getting harder or easier." };
}

// pools: { pools:[{name, blockCount}], blockCount }
function poolMetric(p) {
  if (!p || !Array.isArray(p.pools) || !p.pools.length) return mkUnavail("topPool", "Top mining pool", "Largest pool by blocks mined.");
  const total = Number.isFinite(p.blockCount) ? p.blockCount : p.pools.reduce((s, x) => s + (x.blockCount || 0), 0);
  const top = p.pools.slice().sort((a, b) => (b.blockCount || 0) - (a.blockCount || 0))[0];
  const share = total > 0 ? ((top.blockCount || 0) / total * 100).toFixed(0) + "%" : null;
  return { key: "topPool", label: "Top mining pool", value: top.name + (share ? " · " + share : ""),
    change: null, dir: null, obs: "7d", fresh: "current", source: "mempool.space",
    meaning: "The largest mining pool by blocks found over the past week, a mining-centralization read." };
}

// mempoolObj: { count, vsize }
function mempoolMetric(m) {
  if (!m || !Number.isFinite(m.vsize)) return mkUnavail("mempool", "Mempool congestion", "Backlog of unconfirmed transactions.");
  const vmb = m.vsize / 1e6;
  const band = MEMPOOL_BANDS.find((b) => vmb <= b.max) || MEMPOOL_BANDS[MEMPOOL_BANDS.length - 1];
  const count = Number.isFinite(m.count) ? m.count.toLocaleString("en-US") + " txs" : "";
  return { key: "mempool", label: "Mempool congestion", value: band.label + " · " + vmb.toFixed(1) + " vMB",
    change: count ? "(" + count + ")" : null, dir: band.tone, obs: "now", fresh: "current", source: "mempool.space",
    meaning: "How backed up unconfirmed transactions are. Higher congestion means more competition for block space." };
}

// fees: { fastestFee, halfHourFee, hourFee, economyFee }
function feesMetric(f) {
  if (!f || !Number.isFinite(f.halfHourFee)) return mkUnavail("fees", "Transaction fees", "Recommended fee to confirm.");
  return { key: "fees", label: "Transaction fees", value: f.halfHourFee + " sat/vB",
    change: Number.isFinite(f.fastestFee) ? "(fast " + f.fastestFee + ")" : null,
    dir: f.halfHourFee >= 50 ? "down" : f.halfHourFee >= 15 ? "neutral" : "up",
    obs: "now", fresh: "current", source: "mempool.space",
    meaning: "The recommended fee rate to confirm within about 30 minutes. Higher fees signal stronger block-space demand." };
}

// rewardStats: { totalReward, totalFee, startBlock, endBlock } over last ~144 blocks (a day)
function minerRevenueMetric(r) {
  if (!r || !Number.isFinite(parseFloat(r.totalReward))) return mkUnavail("minerRev", "Miner revenue (24h)", "Block rewards plus fees paid to miners.");
  const reward = parseFloat(r.totalReward) / 1e8;
  const fee = parseFloat(r.totalFee) / 1e8;
  const total = reward + (Number.isFinite(fee) ? fee : 0);
  return { key: "minerRev", label: "Miner revenue (24h)", value: total.toFixed(1) + " BTC",
    change: Number.isFinite(fee) ? "(fees " + fee.toFixed(2) + ")" : null, dir: null,
    obs: "~24h", fresh: "current", source: "mempool.space",
    meaning: "Block subsidy plus transaction fees paid to miners over the last day, a supply-side pressure read." };
}

export function computeNetwork(raw) {
  raw = raw || {};
  const metrics = [
    hashrateMetric(raw.hashrate),
    difficultyMetric(raw.hashrate),
    adjustmentMetric(raw.diffAdj),
    poolMetric(raw.pools),
    mempoolMetric(raw.mempool),
    feesMetric(raw.fees),
    minerRevenueMetric(raw.rewardStats),
  ];
  return {
    status: metrics.some((m) => m.value != null) ? "ok" : "error",
    metrics,
    attribution: ATTRIBUTION,
    contextOnly: true,
    disclaimer: "Network and miner metrics measure Bitcoin network health and mining conditions. They are not measures of holder accumulation, exchange flows or investor positioning, and in this phase they do not feed the Bitcoin Outlook probability.",
  };
}
