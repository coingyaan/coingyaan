// TxFlow adapter. Official docs: https://docs.txflow.com/api (Networks: mainnet host rpc.txflow.com),
// https://docs.txflow.com/api/info/perpMeta and https://docs.txflow.com/api/info/marketTicker.
// Reads are unauthenticated POST /info. marketTicker is one instrument per call:
// fundingRate is PERCENT per settlementIntervalMs, openInterest is base units, dayNtlVlm is USDC,
// blockTime is unix ms. The API is marked Beta by TxFlow.
import { getJson, cachedMeta } from "../http.js";
import { makeRow, funding, num } from "../normalize.js";
import { TERMINAL } from "../config.js";

export const HOST = "https://rpc.txflow.com";
const HEADERS = { "x-api-version": "2026-08-16" };

async function universe() {
  return cachedMeta("txflow:perpMeta", TERMINAL.metaTtlSeconds, async () => {
    const d = await getJson(`${HOST}/info`, { method: "POST", body: { type: "perpMeta", includeDelisted: false }, headers: HEADERS });
    if (!d || d.success === false || !Array.isArray(d?.data?.universe)) throw new Error("perpMeta: unexpected response shape");
    return d.data.universe;
  });
}

export async function fetchVenue(venue, assets) {
  const uni = await universe();
  const out = {};
  await Promise.all(assets.map(async (a) => {
    const sym = venue.symbols[a];
    const inst = uni.find((u) => u && u.name === sym && !u.delisted);
    if (!inst || num(inst.index) === null) { out[a] = null; return; }
    if (inst.haltTrading) { out[a] = { unavailable: "trading halted" }; return; }
    try {
      const d = await getJson(`${HOST}/info`, { method: "POST", body: { type: "marketTicker", instrumentId: num(inst.index) }, headers: HEADERS });
      if (!d || d.success === false || d.code !== 0 || !d.data) throw new Error(d?.message || "marketTicker error");
      const t = d.data;
      const mark = num(t.markPx), oiBase = num(t.openInterest), ms = num(t.settlementIntervalMs);
      const rate = num(t.fundingRate);
      out[a] = makeRow(venue, a, {
        symbol: sym,
        mark, index: t.oraclePx, last: t.lastPrice,
        funding: rate !== null && ms ? funding(rate / 100, ms / 3600000, num(t.nextFundingTime)) : null,
        oi: mark && oiBase !== null ? { usd: oiBase * mark, basis: "single-sided" } : null,
        volumeUsd: t.dayNtlVlm,
        sourceTime: num(t.blockTime),
      });
    } catch (e) { out[a] = { unavailable: String(e.message || e) }; }
  }));
  return out;
}
