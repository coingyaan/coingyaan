# CoinGyaan Terminal: Integration Matrix

Status as of 2026-12-04. **No venue is activated in the repository** (`functions/_lib/terminal/activation.js` is empty). Activation happens only from an edge verification on a preview deployment (see RELEASE.md and ACTIVATION.md).

## Evidence gathered so far

| Venue | From Cloudflare production edge | Real response fields and units checked | Finding |
|---|---|---|---|
| Hyperliquid | Reachable (live `coingyaan.com/api/funding-rate` and `/api/open-interest` returned Hyperliquid data on 2026-12-04 17:25 UTC) | Not readable here (POST API) | Expected LIVE |
| Bybit | Reachable (same live endpoints) | Not readable from the build workspace (regional block) | Expected LIVE |
| OKX | Reachable (same live endpoints) | Yes: funding-rate (fraction, 8h from fundingTime and nextFundingTime), mark-price, open-interest (oiCcy and oiUsd), ticker (volCcy24h in BTC) | Matches adapter; expected LIVE |
| Binance | **Failing**: the production funding code queries Binance but its live output contains only Bybit, Hyperliquid and OKX | Not readable (regional block) | Expected UNAVAILABLE from Cloudflare |
| KuCoin | Not yet tested from the edge | Yes: multiplier 0.001, openInterest in lots, fundingFeeRate fraction, fundingRateGranularity 28800000 ms, turnoverOf24h in USDT | Matches adapter |
| Lighter | Not yet tested from the edge | Yes: `open_interest_usd` is exactly 2 x `open_interest` x mark (counts both sides) | OI withheld; adapter now computes the one-sided value for later |
| Coinbase | Not yet tested from the edge | Yes: US perp-style contracts are `BIP-20DEC30-CDE`, `ETP-20DEC30-CDE` and `SLP-20DEC30-CDE` on venue `cde` (listed as EXPIRING, hourly funding); every `PERPETUAL` product is INTX | Adapter rewritten to the FCM list; INTX and Deribit excluded; funding, OI and volume still withheld |
| Variational, TxFlow, Arcus | Not yet tested | Not yet checked | Decided by the edge run |

Responses read with the web fetcher were cached copies, so they confirm field names and units only, not live values.

Legend: **Yes** = implemented from documentation · **Withheld** = the field exists but its unit is not documented clearly enough, so it is not shown until verified · **No** = not offered by the public API.

| Venue | Type | Official API source | Endpoint(s) used | Symbols BTC / ETH / SOL | Price | Funding | Native interval | OI | 24h volume | Requests per refresh | Live verified |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Hyperliquid | Perp DEX | [Info endpoint, perpetuals](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint/perpetuals) | `POST api.hyperliquid.xyz/info` `{type:"metaAndAssetCtxs"}` | BTC / ETH / SOL | mark (`markPx`), index (`oraclePx`) | Yes | 1h | Yes, base × mark | Yes (`dayNtlVlm`) | 1 | Pending |
| Lighter | Perp DEX | [orderBookDetails](https://docs.lighter.xyz/api/orders/orderbookdetails.md) | `GET mainnet.zklighter.elliot.ai/api/v1/orderBookDetails?filter=perp` | BTC / ETH / SOL | mark, index, last | **Withheld** (not in this endpoint; a funding endpoint needs unit verification) | n/a | **Withheld** (`open_interest_usd` counts both sides; one-sided = `open_interest` x mark once confirmed) | Yes (`daily_quote_token_volume`) | 1 | Pending |
| Variational | Perp DEX | [Technical docs, API](https://docs.variational.io/technical-documentation/api) | `GET omni-client-api…/metadata/v2/stats` | BTC-PERP / ETH-PERP / SOL-PERP | mark | Yes (`interval_rate`) | from `interval_seconds` | Yes, **long + short trader OI** (different basis, excluded from aggregate) | Yes | 1 | Pending |
| TxFlow | Perp DEX | [perpMeta](https://docs.txflow.com/api/info/perp), [marketTicker](https://docs.txflow.com/api/info/marketTicker) | `POST rpc.txflow.com/info` (header `x-api-version: 2026-08-16`) | BTC-USDC / ETH-USDC / SOL-USDC | mark, index, last | Yes (`fundingRate` is a percent, divided by 100) | from `settlementIntervalMs` | Yes, base × mark | Yes | 1 meta (cached 1h) + 1 per asset | Pending |
| Arcus | Perp DEX | [Get markets](https://docs.arcus.xyz/api-reference/public/get-markets.md) | `GET api.arcus.xyz/v1/markets` | BTC-USD / ETH-USD / SOL-USD | mark (`"0"` treated as missing) | **Withheld** (interval and unit not documented) | n/a | Yes, base × mark | Yes (`volume24hNotional`) | 1 | Pending |
| Binance | Perp CEX | [USDⓈ-M futures market data](https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api) | `fapi/v1/fundingInfo` (cached), `premiumIndex`, `openInterest`, `ticker/24hr` | BTCUSDT / ETHUSDT / SOLUSDT | mark | Yes | `fundingInfo`, default 8h | Yes, contracts × mark | Yes (`quoteVolume`) | 1 meta + 3 per asset | Pending; **geo risk** (451/403 in restricted regions) |
| Bybit | Perp CEX | [V5 tickers](https://bybit-exchange.github.io/docs/v5/market/tickers) | `v5/market/tickers?category=linear`, `v5/market/instruments-info` (cached) | BTCUSDT / ETHUSDT / SOLUSDT | mark | Yes | `fundingInterval` minutes | Yes (`openInterestValue`, one side) | Yes (`turnover24h`) | 1 per asset + meta | Pending |
| OKX | Perp CEX | [V5 public data](https://www.okx.com/docs-v5/en/#public-data-rest-api-get-funding-rate) | `public/funding-rate`, `public/mark-price`, `public/open-interest`, `market/ticker` | BTC-USDT-SWAP / ETH-USDT-SWAP / SOL-USDT-SWAP | mark | Yes | `nextFundingTime − fundingTime`, accepted only if 1, 2, 4 or 8h | Yes (`oiUsd`) | Approx. (`volCcy24h × last`, labelled) | 4 per asset | Pending |
| KuCoin | Perp CEX | [Get symbol](https://www.kucoin.com/docs-new/rest/futures-trading/market-data/get-symbol) | `GET api-futures.kucoin.com/api/v1/contracts/{symbol}` | XBTUSDTM / ETHUSDTM / SOLUSDTM | mark | Yes | `fundingRateGranularity` ms | Yes, lots × multiplier × mark | Yes (`turnoverOf24h`) | 1 per asset | Pending |
| Coinbase | Perp CEX | [Advanced Trade public products](https://docs.cdp.coinbase.com/api-reference/advanced-trade-api/rest-api/public/list-public-products) | `GET api.coinbase.com/api/v3/brokerage/market/products?product_type=FUTURE&product_venue=FCM` | BIP-20DEC30-CDE / ETP-20DEC30-CDE / SLP-20DEC30-CDE (found by root unit, venue cde, funding interval) | **index** (labelled, excluded from spread) | **Withheld** (observed fraction per hour) | 1h | **Withheld** (observed contracts x contract_size) | **Withheld** (observed contracts) | 1 | Pending |

## Coinbase scope

Only Coinbase's US perpetual-style futures on Coinbase Derivatives (venue `cde`) are included. The real product list shows these as far-dated `EXPIRING` contracts with an hourly funding interval. Every product the API labels `PERPETUAL` is INTX (international), and those are excluded, as is anything carrying `deribit_product_details`, so international or Deribit liquidity is never counted under Coinbase. Dated futures on the same venue have no funding interval and are ignored. If more than one contract matches an asset, the row is flagged as ambiguous instead of guessed.

## Subrequest budget (Cloudflare free plan: 50 per invocation)

Measured in tests: 39 requests on a cold refresh and 34 warm (metadata cached). One refresh serves every visitor for 45 seconds.

## Verification checklist per venue

`scripts/terminal-verify.mjs` applies these checks automatically:
- the contract is found
- the price is positive, of a known type and within 2% of the cross-venue median
- the source is fresh
- funding has a 1, 2, 4 or 8 hour interval and a plausible size
- OI and volume are present with a known basis and a plausible size

You still compare one asset per venue against the exchange's website. Only an EDGE run (`--remote` against a preview) can activate a venue. See RELEASE.md.
