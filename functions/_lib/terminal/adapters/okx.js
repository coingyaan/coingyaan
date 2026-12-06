// OKX v5 adapter. Official docs: https://www.okx.com/docs-v5/en/
//   GET /api/v5/public/funding-rate?instId=          fundingRate (fraction), fundingTime, nextFundingTime
//       interval = nextFundingTime - fundingTime
//   GET /api/v5/public/mark-price?instType=SWAP&instId=   markPx, ts
//   GET /api/v5/public/open-interest?instType=SWAP&instId= oiUsd (fallback oiCcy * mark)
//   GET /api/v5/market/ticker?instId=                last, volCcy24h (base currency for SWAP)
// OKX does not publish 24h quote turnover for swaps, so volume = volCcy24h * last, labelled as an
// approximation (basis "base-x-last").
import { getJson } from "../http.js";
import { makeRow, funding, num } from "../normalize.js";

export const BASE = "https://www.okx.com";
const ok = (d) => d && d.code === "0" && Array.isArray(d.data) && d.data[0];

export async function fetchVenue(venue, assets) {
  const out = {};
  await Promise.all(assets.map(async (a) => {
    const id = venue.symbols[a];
    try {
      const [fr, mp, oi, tk] = await Promise.all([
        getJson(`${BASE}/api/v5/public/funding-rate?instId=${id}`),
        getJson(`${BASE}/api/v5/public/mark-price?instType=SWAP&instId=${id}`),
        getJson(`${BASE}/api/v5/public/open-interest?instType=SWAP&instId=${id}`),
        getJson(`${BASE}/api/v5/market/ticker?instId=${id}`),
      ]);
      if (!ok(mp)) { out[a] = null; return; }
      const mark = num(mp.data[0].markPx);
      const f = ok(fr) ? fr.data[0] : null;
      let h = null;
      if (f && num(f.nextFundingTime) && num(f.fundingTime)) {
        h = (num(f.nextFundingTime) - num(f.fundingTime)) / 3600000;
        if (![1, 2, 4, 8].includes(Math.round(h))) h = null; else h = Math.round(h);
      }
      const o = ok(oi) ? oi.data[0] : null;
      let oiUsd = o ? num(o.oiUsd) : null;
      if (oiUsd === null && o && num(o.oiCcy) !== null && mark) oiUsd = num(o.oiCcy) * mark;
      const t = ok(tk) ? tk.data[0] : null;
      const volBase = t ? num(t.volCcy24h) : null, last = t ? num(t.last) : null;
      const row = makeRow(venue, a, {
        symbol: id,
        mark, index: null, last,
        funding: f && h ? funding(f.fundingRate, h, num(f.fundingTime)) : null,
        fundingReason: f ? (h ? undefined : "funding interval could not be derived") : "not provided",
        oi: oiUsd !== null ? { usd: oiUsd, basis: "single-sided" } : null,
        volumeUsd: volBase !== null && last ? volBase * last : null,
        sourceTime: num(mp.data[0].ts),
      });
      if (row.volume) row.volume.basis = "base-x-last";
      out[a] = row;
    } catch (e) {
      if (e.kind === "geo") throw e;
      out[a] = { unavailable: String(e.message || e) };
    }
  }));
  return out;
}
