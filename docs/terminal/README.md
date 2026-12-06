# CoinGyaan Terminal (Project Bible section)

The repository had no Project Bible file when Terminal was built. This document is written as the Terminal chapter, ready to be moved into the Bible when one exists.

## Scope

- **Route:** `/terminal/`, a top-level nav item: Home · Intelligence · **Terminal** · News · Guides · About.
- **Title:** CoinGyaan Terminal: Crypto Market Scanner and Trading Calculators
- **Hero:** "CoinGyaan Terminal" / "Cross exchange market intelligence and trading tools."
- **Market scanner:** BTC, ETH and SOL perpetuals on ten venues.
  - Perp DEXs: Hyperliquid, Lighter, Variational, TxFlow, Arcus.
  - Perp CEXs: Binance, Bybit, OKX, KuCoin, Coinbase (US perp-style futures only, Deribit excluded).
- **Exchange comparison:** 2 to 5 venues, with a written read derived only from the selected data.
- **Calculators:** profit and loss, position size, liquidation estimate, funding fee and break-even. They run in the browser only and nothing typed is stored or sent.
- Free, with no ads on the page. The AdSense account meta is present but the ad loader is not.

## Architecture

```
Exchange public APIs
   │  one adapter per venue (functions/_lib/terminal/adapters/*.js)
   │  getJson(): timeout 5 s, 1 retry on network/timeout/5xx, typed errors (geo, 429, parse)
   ▼
Normalization (normalize.js)
   │  one Row shape, funding → fraction + interval + 8h equivalent, USD notionals with a basis label
   │  withheld metrics when units are undocumented, sanity bounds, outlier flag
   ▼
Engine (engine.js)
   │  runs venues in parallel, isolates failures per venue,
   │  carries last good values forward as STALE for at most 15 min, builds summaries
   ▼
Cache (cache.js), Cloudflare Cache API (caches.default) plus an in-isolate copy
   │  fresh for 45 s; then served while refreshing in the background (waitUntil);
   │  concurrent refreshes coalesced; never served past 1 h; re-aged at serve time
   ▼
GET /api/terminal (functions/api/terminal.js)
   ▼
/terminal/ page (assets/js/terminal-page.js + terminal-calc.js)
   polls every 60 s only while the tab is visible; re-ages values in the browser
```

### Why the Cache API and not KV

Terminal writes nothing to KV, so it adds no KV write usage. It does not touch `OUTLOOK_KV`, `/api/refresh`, the cron worker or any existing intelligence calculation, which are outside the approval boundary. The cost is that the first visitor after an idle period waits for one refresh of about 1 to 5 seconds. If you want a cron warm-up later, add `/api/terminal` to the cron worker. That change needs approval.

### Phased launch and venue activation

- Production fetches only venues switched on in `functions/_lib/terminal/activation.js`. The repository ships with it empty.
- Every other venue stays visible as **Pending** with no numbers.
- Preview deployments (`<branch>.coingyaan.pages.dev`, detected by hostname) fetch every venue from Cloudflare's edge and label the data PREVIEW and unverified. Verification therefore happens in the real deployment environment. `TERMINAL_PREVIEW=1` still forces preview mode but isn't needed.
- Venue states are LIVE, PARTIALLY LIVE, PENDING and UNAVAILABLE. The page shows active, partial, pending and unavailable counts. Pending rows are always listed last.
- Activation (`scripts/terminal-activate.mjs`) accepts only a fresh EDGE report from `scripts/terminal-verify.mjs --remote`.
- After release, `scripts/terminal-verify.mjs --production https://coingyaan.com` confirms no pending venue shows values.
- Step-by-step guides: [ACTIVATION.md](ACTIVATION.md) and the CMD runbook [RELEASE.md](RELEASE.md).

## Data status rules

| Status | Meaning | Values shown | In totals |
|---|---|---|---|
| Live | fetched in the latest refresh | yes | yes |
| Delayed | the venue's own timestamp is older than 3 min | yes | yes |
| Stale | the latest fetch failed; last good values are shown with their original time, for 15 min at most | yes, labelled | no |
| Unavailable | no usable data | no | no |
| Not listed (unsupported) | the venue does not list the market | no | no |
| Pending | awaiting live verification | no | no |

A failed API never shows old values as fresh. There are no demo or fallback values anywhere in production code. The only synthetic numbers are in `tests/terminal/fixtures.mjs`, which is never served.

## Refresh and cache intervals

| Setting | Value |
|---|---|
| Server snapshot fresh for | 45 s |
| Browser poll | 60 s, visible tab only (30 s retry after a failure) |
| HTTP cache on `/api/terminal` | `max-age=15` |
| Venue request timeout / retries | 5 s / 1 retry with backoff |
| Venue metadata cache (Binance funding info, Bybit intervals, TxFlow meta) | 1 h |
| Stale carry-forward limit | 15 min |
| Hard maximum snapshot age | 1 h |

## Files

| File | Role |
|---|---|
| `terminal/index.html` | page, SEO, JSON-LD (WebPage, WebApplication, Breadcrumb) |
| `assets/js/terminal-page.js` | scanner, comparison, calculator wiring, polling |
| `assets/js/terminal-calc.js` | pure calculator maths (browser and Node) |
| `assets/css/coingyaan.css` | appended `tm-` section, nothing existing changed |
| `functions/api/terminal.js` | API route |
| `functions/_lib/terminal/*` | config, http, normalize, engine, cache, adapters |
| `functions/_lib/terminal/activation.js` | which venues are on in production (generated) |
| `scripts/terminal-verify.mjs` | verification: local, edge (`--remote`) and production (`--production`) |
| `scripts/terminal-activate.mjs` | writes activation.js from an edge report |
| `tests/terminal/*.test.mjs` | backend, calculator and UI tests |

## Tests

```
node --test tests/terminal/backend.test.mjs tests/terminal/calc.test.mjs tests/terminal/tools.test.mjs tests/terminal/ui.test.mjs
```

The suite covers backend, calculator and UI tests. UI tests need Playwright and Chrome (see RELEASE.md step 3). Screenshots are written to `verification/screenshots/`, which is git-ignored.

## SEO

- The page is crawlable with a single canonical URL. Filters, asset and sort live in page state, not in URLs, so there are no indexable filter URLs.
- `/api/terminal` sends `x-robots-tag: noindex`.
- **Sitemap:** `/terminal/` is listed in `sitemap-pages.xml` as part of the release.

## Known limitations

- No venue is activated in the repository yet. Activation needs an edge run on a preview (see INTEGRATION-MATRIX.md).
- Binance is failing from Cloudflare production today (regional block) and is expected to stay pending or unavailable.
- Funding is withheld for Lighter and Arcus, Lighter OI is withheld (its USD figure counts both sides), and funding, OI and volume are withheld for Coinbase.
- Variational OI uses a different basis and is excluded from aggregates. OKX volume is an approximation and is labelled.
- Binance may be geo-blocked from some Cloudflare regions. The row then shows "not reachable from this server region".
- On the free plan, one refresh uses about 39 subrequests (the limit is 50). Adding assets or venues needs a re-count.
- The liquidation calculator is a simplified isolated-margin estimate. It does not model maintenance margin tiers.
- Existing pages using `wrap ol` (funding rate, outlook and others) have zero side padding on phones because `.ol` resets `.wrap` padding. This was fixed for Terminal only and was not changed elsewhere.

## Roadmap

1. Edge-verify on a preview and activate the passing venues (RELEASE.md).
2. Verify units, then un-withhold Lighter and Arcus funding and Coinbase metrics.
3. Optional cron warm-up of `/api/terminal` (needs approval).
4. More assets once the subrequest budget allows, for example by batching endpoints on OKX and Binance.
