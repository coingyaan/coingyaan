# CoinGyaan Terminal: Data Schema

`GET /api/terminal` returns one JSON snapshot for all venues and assets.
Headers: `cache-control: public, max-age=15`, `x-robots-tag: noindex`.

## Snapshot

| Field | Type | Meaning |
|---|---|---|
| `source` | string | `coingyaan-terminal-v1` |
| `generatedAt` | ISO UTC | when the venues were fetched |
| `servedAt` | ISO UTC | when this response was served |
| `ageSeconds` | number | `servedAt − generatedAt` |
| `servedFrom` | string | `cache`, `cache-refreshing` or `refreshed` |
| `preview` | bool | true on preview deployments (`<branch>.coingyaan.pages.dev`) or with `TERMINAL_PREVIEW=1`; unverified venues included |
| `refreshSeconds` | number | suggested client poll interval (60) |
| `status` | string | `ok`, `partial`, `error` or `pending` (no verified venues) |
| `counts` | object | `{live, partial, pending, unavailable, active, total}` venue counts (`active` = live + partial) |
| `venues[]` | VenueMeta | one per venue, always all ten |
| `markets.{BTC,ETH,SOL}.rows[]` | Row | one per venue |
| `markets.{asset}.summary` | Summary | aggregates over compatible rows only |

## VenueMeta

`id`, `name`, `type` (`perp-dex` or `perp-cex`), `verified`, `docs`, `note`, `status` (fetch result: `ok`, `partial`, `error`, `pending`), `activation` (`live`, `partial`, `pending`, `unavailable`), `assets` (assets enabled for this venue), `withheld` (metrics not shown), `error` (readable text), `latencyMs`, `fetchedAt`.

## Row

| Field | Type | Notes |
|---|---|---|
| `venue`, `asset`, `symbol` | string | venue's own symbol |
| `status` | string | `live`, `delayed`, `stale`, `unavailable`, `unsupported`, `pending` |
| `reason` | string or null | why a row is not live |
| `price` | `{value, type}` or null | `type` is `mark`, `index` or `last`; mark preferred |
| `prices` | `{mark, index, last}` | all published prices, null when absent |
| `funding` | `{rate, intervalHours, rate8h, nextFundingTime}` or null | `rate` is a fraction (0.0001 = 0.01%) per native interval; `rate8h = rate × 8 / intervalHours`; positive means longs pay |
| `oi` | `{usd, basis}` or null | `basis`: `single-sided` (standard) or `two-sided-trader` |
| `volume` | `{usd, basis}` or null | `basis`: `quote-notional`, or the approximations `base-x-last` and `contracts-x-index` |
| `reasons` | `{funding?, oi?, volume?}` | why a metric is null, e.g. `unit not yet verified` |
| `sourceTime` | ISO UTC or null | the venue's own timestamp when provided |
| `fetchedAt` | ISO UTC | when CoinGyaan fetched it |
| `flags` | string[] | e.g. `price-outlier`, `ambiguous-contract` |

USDT and USDC are treated as 1 USD. Nulls are never zero.

## Summary

`avgFunding8h {value, n}`, `oiUsd {value, n}` (single-sided only), `volumeUsd {value, n}`, `spread {abs, pct, high, low, n}` (mark prices only, at least 2), `venuesTotal`, `venuesReporting`, `excluded {outliers, stale, oiDifferentBasis, nonMarkPrice}`.

Only `live` and `delayed` rows that are not outliers contribute. The page recomputes the same summary for the visible filter, so counts always match the rows on screen.

## Freshness rules

| Rule | Value |
|---|---|
| Background refresh after | 45 s |
| Row shown as current up to | 120 s server side, 150 s in the browser |
| `delayed` if venue timestamp older than | 180 s |
| Failed venue's last good values carried as `stale` for at most | 900 s, then `unavailable` with values removed |
| Snapshot never served past | 3600 s |
| Outlier | mark more than 2% from the median of at least 3 marks |
| Funding sanity bound | \|rate\| ≤ 5% per interval, otherwise rejected |
