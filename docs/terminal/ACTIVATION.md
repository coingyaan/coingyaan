# CoinGyaan Terminal: activating a venue safely

The page never needs a redesign to add or activate a venue. Rows, filters, the summary, the comparison and the counts all come from the API.

## The states

| State | Meaning | What the page shows |
|---|---|---|
| LIVE | verified from Cloudflare's edge, every asset and metric passes | full row |
| PARTIALLY LIVE | verified for some assets or metrics only | verified values; the rest are empty with a reason; "partial data" under the status |
| PENDING | not activated | listed at the bottom, no numbers |
| UNAVAILABLE | activated but failing right now (or failed edge verification) | no numbers, with the reason |

Production fetches **only** activated venues. Preview deployments (`<branch>.coingyaan.pages.dev`) fetch every venue, so verification always happens in Cloudflare's real environment.

## Activate a pending venue (CMD)

1. Push a preview branch with the current code (see RELEASE.md, step 5).
2. Run the edge verification:
   ```
   node scripts\terminal-verify.mjs --remote https://terminal-release.coingyaan.pages.dev
   ```
3. Open the `.md` report it names and compare one asset per venue with the exchange's own website: price, funding, open interest and volume.
4. Activate only the venues you checked. The tool refuses local reports, reports older than 24 hours and venues that did not pass:
   ```
   dir /b /o-d verification\terminal-report-edge-*.json
   node scripts\terminal-activate.mjs verification\<newest report>.json okx bybit
   git diff functions\_lib\terminal\activation.js
   ```
5. Commit and push to the preview branch, re-run step 2, then release (RELEASE.md, steps 8 to 10).

## Switch a venue off

```
node scripts\terminal-activate.mjs --deactivate binance
```

Commit and push to `main`. The venue goes back to Pending with no numbers.

## Un-withhold a metric

`activation.js` can never un-withhold a metric that `config.js` withholds (for example Lighter funding and OI, Arcus funding, and Coinbase funding, OI and volume). That takes a deliberate code change:

1. Confirm the unit from the raw response saved by a local run (`verification\terminal-report-local-*.json`, `rawCalls`) and from the exchange's UI.
2. Remove the metric from that venue's `withhold` in `functions/_lib/terminal/config.js`.
3. Add a test for the conversion in `tests/terminal/backend.test.mjs`, then run the full test suite.
4. Edge-verify again and activate.

## Add a new exchange

1. Add `functions/_lib/terminal/adapters/<id>.js` exporting `fetchVenue(venue, assets)` that returns one row per asset via `makeRow` (or `null` for not listed, `{unavailable: reason}` for unusable).
2. Add it to `ADAPTERS` in `engine.js` and to `BASE_VENUES` in `config.js` (symbols, docs and withhold).
3. Add `IDS` in `scripts/terminal-activate.mjs` and a two-letter mark in `MONO` in `assets/js/terminal-page.js`.
4. Add documentation-shaped fixtures and tests. Check the subrequest budget test stays under 50.
5. Edge-verify, then activate.
