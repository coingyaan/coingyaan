// TEST FIXTURES ONLY. Shapes follow each venue's official API documentation; the numbers are
// synthetic, chosen so expected normalized values can be computed by hand. Never served.
export const FX = {
  hyperliquid: [
    { universe: [{ name: "BTC", szDecimals: 5, maxLeverage: 40 }, { name: "ETH", szDecimals: 4, maxLeverage: 25 }, { name: "SOL", szDecimals: 2, maxLeverage: 20 }] },
    [
      { markPx: "60000", oraclePx: "60010", funding: "0.0000125", openInterest: "100", dayNtlVlm: "1000000000" },
      { markPx: "2200", oraclePx: "2201", funding: "-0.00001", openInterest: "1000", dayNtlVlm: "500000000" },
      { markPx: "130", oraclePx: "130.1", funding: "0.00002", openInterest: "10000", dayNtlVlm: "100000000" },
    ],
  ],
  lighter: { code: 200, order_book_details: [
    { symbol: "ETH", market_id: 0, market_type: "perp", status: "active", mark_price: "2200.5", index_price: "2200.0", last_trade_price: 2200.4, open_interest: "68166.33", open_interest_usd: "300000000", daily_quote_token_volume: 900000000 },
    { symbol: "BTC", market_id: 1, market_type: "perp", status: "active", mark_price: "60005", index_price: "60000", last_trade_price: 60004, open_interest: "4166.32", open_interest_usd: "500000000", daily_quote_token_volume: 2000000000 },
  ] },
  variational: { listings: [
    { ticker: "BTC-PERP", contract_type: "perpetual", mark_price: "59990", volume_24h: "400000000", open_interest: { long_open_interest: "200000000", short_open_interest: "150000000" }, funding: { last: { annualized_rate: "0.1095", interval_rate: "0.0001" }, next: null, interval_seconds: 28800, next_timestamp: 1800000000 } },
    { ticker: "XAU-SWAP", contract_type: "swap", mark_price: "2400", volume_24h: "1", open_interest: { long_open_interest: "1", short_open_interest: "1" }, funding: null },
  ] },
  txflowMeta: { success: true, code: 0, data: { universe: [{ name: "BTC-USDC", baseCurrency: "BTC", quoteCurrency: "USDC", index: 1, delisted: false }, { name: "ETH-USDC", baseCurrency: "ETH", quoteCurrency: "USDC", index: 2, delisted: false }] } },
  txflowTicker: (id) => ({ success: true, code: 0, data: id === 1
    ? { coin: "BTC", instrumentId: 1, lastPrice: "60001", markPx: "60002", oraclePx: "60000", openInterest: "50", fundingRate: "0.00125000", settlementIntervalMs: 3600000, nextFundingTime: 1800000000000, blockTime: Date.now() - 2000, dayNtlVlm: "80000000" }
    : { coin: "ETH", instrumentId: 2, lastPrice: "2200", markPx: "2200", oraclePx: "2200", openInterest: "100", fundingRate: "0.01", settlementIntervalMs: 28800000, nextFundingTime: 1800000000000, blockTime: Date.now() - 2000, dayNtlVlm: "5000000" } }),
  arcus: { markets: [
    { marketDisplayName: "BTC-USD", marketId: 1, status: "ONLINE", type: "PERPETUAL", markPrice: "60003", oraclePrice: "60000", lastTradePrice: "60004", fundingRate: "0.0000125", openInterest: "20", volume24hNotional: "30000000" },
    { marketDisplayName: "SOL-USD", marketId: 3, status: "OFFLINE", type: "PERPETUAL", markPrice: "0", oraclePrice: "130" },
  ] },
  binanceFundingInfo: [{ symbol: "SOLUSDT", adjustedFundingRateCap: "0.02", adjustedFundingRateFloor: "-0.02", fundingIntervalHours: 4 }],
  binancePremium: (s) => ({ symbol: s, markPrice: { BTCUSDT: "60000.5", ETHUSDT: "2200.2", SOLUSDT: "130.01" }[s], indexPrice: "1", lastFundingRate: "0.0001", nextFundingTime: 1800000000000, time: Date.now() - 1000 }),
  binanceOI: (s) => ({ symbol: s, openInterest: { BTCUSDT: "80000", ETHUSDT: "2000000", SOLUSDT: "10000000" }[s], time: Date.now() }),
  binanceTicker: (s) => ({ symbol: s, lastPrice: "1", quoteVolume: { BTCUSDT: "15000000000", ETHUSDT: "8000000000", SOLUSDT: "2000000000" }[s] }),
  bybitTicker: (s) => ({ retCode: 0, retMsg: "OK", time: Date.now() - 500, result: { category: "linear", list: [{ symbol: s, markPrice: { BTCUSDT: "60001", ETHUSDT: "2200.1", SOLUSDT: "130" }[s], indexPrice: "1", lastPrice: "1", fundingRate: "0.0001", nextFundingTime: "1800000000000", singleOpenInterestValue: "5000000000", openInterestValue: "10000000000", turnover24h: "9000000000" }] } }),
  bybitInstr: (s) => ({ retCode: 0, result: { list: [{ symbol: s, fundingInterval: s === "SOLUSDT" ? 240 : 480 }] } }),
  okxFunding: (id) => ({ code: "0", data: [{ instId: id, fundingRate: "0.0001", fundingTime: "1800000000000", nextFundingTime: "1800028800000" }] }),
  okxMark: (id) => ({ code: "0", data: [{ instId: id, markPx: { "BTC-USDT-SWAP": "59999", "ETH-USDT-SWAP": "2199.9", "SOL-USDT-SWAP": "130" }[id], ts: String(Date.now()) }] }),
  okxOI: (id) => ({ code: "0", data: [{ instId: id, oi: "1", oiCcy: "10", oiUsd: "3000000000" }] }),
  okxTicker: (id) => ({ code: "0", data: [{ instId: id, last: "60000", volCcy24h: "100" }] }),
  kucoin: (s) => ({ code: "200000", data: { symbol: s, status: "Open", markPrice: { XBTUSDTM: 60002, ETHUSDTM: 2200, SOLUSDTM: 130 }[s], indexPrice: 1, lastTradePrice: 1, fundingFeeRate: 0.0001, fundingRateGranularity: 28800000, nextFundingRateDateTime: 1800000000000, openInterest: "5000000", multiplier: 0.001, turnoverOf24h: 1500000000 } }),
  // Shapes follow the real public FCM product list (2026-12): US perp-style contracts are far-dated
  // EXPIRING products on venue "cde" with an hourly funding interval; INTX and Deribit are excluded.
  coinbase: { products: [
    { product_id: "BTC-PERP-INTX", product_type: "FUTURE", product_venue: "INTX", price: "60000", future_product_details: { venue: "neptune", contract_root_unit: "BTC", contract_expiry_type: "PERPETUAL", funding_interval: "3600s", funding_rate: "0.00005", perpetual_details: {} } },
    { product_id: "BTC-DERIBIT-X", product_type: "FUTURE", product_venue: "FCM", price: "60000", future_product_details: { venue: "cde", contract_root_unit: "BTC", funding_interval: "3600s", deribit_product_details: { instrument_id: "BTC_USDC-PERPETUAL" } } },
    { product_id: "BIP-20DEC30-CDE", product_type: "FUTURE", product_venue: "FCM", price: "60010", volume_24h: "54321", future_product_details: { venue: "cde", contract_root_unit: "BTC", contract_expiry_type: "EXPIRING", contract_size: "0.01", index_price: "60005", funding_rate: "0.000011", open_interest: "12345", funding_interval: "3600s", perpetual_details: {} } },
    { product_id: "ETP-20DEC30-CDE", product_type: "FUTURE", product_venue: "FCM", price: "2201", volume_24h: "1000", future_product_details: { venue: "cde", contract_root_unit: "ETH", contract_expiry_type: "EXPIRING", contract_size: "0.1", index_price: "2200", funding_rate: "0.000002", open_interest: "2000", funding_interval: "3600s", perpetual_details: {} } },
    { product_id: "BIT-27DEC26-CDE", product_type: "FUTURE", product_venue: "FCM", price: "61000", future_product_details: { venue: "cde", contract_root_unit: "BTC", contract_expiry_type: "EXPIRING", contract_size: "0.01", funding_interval: null, funding_rate: "", perpetual_details: {} } },
  ] },
};

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });

/** Route a request URL to its fixture. `overrides` maps a URL substring to a Response or thrower. */
export function makeFetch(overrides = {}) {
  const calls = [];
  const fn = async (url, init = {}) => {
    url = String(url);
    calls.push(url);
    for (const [k, v] of Object.entries(overrides)) if (url.includes(k)) return typeof v === "function" ? v(url, init) : v;
    const body = init.body ? JSON.parse(init.body) : null;
    const q = new URL(url).searchParams;
    if (url.includes("api.hyperliquid.xyz")) return json(FX.hyperliquid);
    if (url.includes("zklighter")) return json(FX.lighter);
    if (url.includes("variational.io")) return json(FX.variational);
    if (url.includes("rpc.txflow.com")) return json(body.type === "perpMeta" ? FX.txflowMeta : FX.txflowTicker(body.instrumentId));
    if (url.includes("api.arcus.xyz")) return json(FX.arcus);
    if (url.includes("/fapi/v1/fundingInfo")) return json(FX.binanceFundingInfo);
    if (url.includes("/fapi/v1/premiumIndex")) return json(FX.binancePremium(q.get("symbol")));
    if (url.includes("/fapi/v1/openInterest")) return json(FX.binanceOI(q.get("symbol")));
    if (url.includes("/fapi/v1/ticker/24hr")) return json(FX.binanceTicker(q.get("symbol")));
    if (url.includes("/v5/market/tickers")) return json(FX.bybitTicker(q.get("symbol")));
    if (url.includes("/v5/market/instruments-info")) return json(FX.bybitInstr(q.get("symbol")));
    if (url.includes("/public/funding-rate")) return json(FX.okxFunding(q.get("instId")));
    if (url.includes("/public/mark-price")) return json(FX.okxMark(q.get("instId")));
    if (url.includes("/public/open-interest")) return json(FX.okxOI(q.get("instId")));
    if (url.includes("/market/ticker")) return json(FX.okxTicker(q.get("instId")));
    if (url.includes("api-futures.kucoin.com")) return json(FX.kucoin(url.split("/").pop()));
    if (url.includes("api.coinbase.com")) return json(FX.coinbase);
    return json({ error: "no fixture" }, 404);
  };
  fn.calls = calls;
  return fn;
}
export { json };
