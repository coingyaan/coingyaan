// CoinGyaan Terminal backend tests. Run: node --test tests/terminal/
// Exercises the real production modules with a mocked fetch.
import test from "node:test";
import assert from "node:assert/strict";
import { makeFetch, json, FX } from "./fixtures.mjs";
import { TERMINAL, VENUES } from "../../functions/_lib/terminal/config.js";
import { getJson, clearMetaCache } from "../../functions/_lib/terminal/http.js";
import { funding, summarize, flagOutliers, STATUS } from "../../functions/_lib/terminal/normalize.js";
import { buildSnapshot, runVenue } from "../../functions/_lib/terminal/engine.js";
import { selectContracts } from "../../functions/_lib/terminal/adapters/coinbase.js";
import { readTerminal, _resetForTests } from "../../functions/_lib/terminal/cache.js";
import { onRequestGet } from "../../functions/api/terminal.js";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} != ${b}`);
const V = (id) => ({ ...VENUES.find((v) => v.id === id), verified: true });
const ASSETS = TERMINAL.assets;
const reset = () => { clearMetaCache(); _resetForTests(); };

// ---------------- normalization ----------------
test("funding: 8h equivalent scales linearly with the native interval", () => {
  close(funding(0.0000125, 1).rate8h, 0.0001);
  close(funding(0.0001, 8).rate8h, 0.0001);
  close(funding(0.0001, 4).rate8h, 0.0002);
  assert.equal(funding(0.0001, 0), null);
  assert.equal(funding("abc", 8), null);
  assert.equal(funding(0.2, 8), null, "implausible single settlement rejected");
});

// ---------------- adapters ----------------
test("hyperliquid: hourly funding, OI = base * mark, notional volume", async () => {
  reset(); globalThis.fetch = makeFetch();
  const { rows, meta } = await runVenue(V("hyperliquid"), ASSETS);
  assert.equal(meta.status, "ok");
  const b = rows.BTC;
  assert.equal(b.price.type, "mark"); assert.equal(b.price.value, 60000);
  close(b.funding.rate8h, 0.0001); assert.equal(b.funding.intervalHours, 1);
  assert.equal(b.oi.usd, 6000000); assert.equal(b.volume.usd, 1e9);
});

test("lighter: price and quote volume; funding and OI withheld (open_interest_usd counts both sides)", async () => {
  reset(); globalThis.fetch = makeFetch();
  const { rows } = await runVenue(V("lighter"), ASSETS);
  assert.equal(rows.BTC.price.value, 60005);
  assert.equal(rows.BTC.oi, null); assert.equal(rows.BTC.reasons.oi, "unit not yet verified");
  assert.equal(rows.BTC.volume.usd, 2e9);
  // once confirmed, the one-sided value is open_interest x mark, not open_interest_usd
  const un = await runVenue({ ...V("lighter"), withhold: ["funding"] }, ["BTC"]);
  assert.ok(Math.abs(un.rows.BTC.oi.usd - 4166.32 * 60005) < 1);
  assert.equal(rows.BTC.funding, null); assert.equal(rows.BTC.reasons.funding, "unit not yet verified");
  assert.equal(rows.SOL.status, STATUS.UNSUPPORTED);
});

test("variational: interval_rate per interval_seconds; OI is two-sided trader basis", async () => {
  reset(); globalThis.fetch = makeFetch();
  const { rows } = await runVenue(V("variational"), ASSETS);
  const b = rows.BTC;
  assert.equal(b.funding.intervalHours, 8); close(b.funding.rate8h, 0.0001);
  assert.equal(b.oi.basis, "two-sided-trader"); assert.equal(b.oi.usd, 3.5e8);
  assert.equal(rows.ETH.status, STATUS.UNSUPPORTED);
});

test("txflow: fundingRate is percent per settlementIntervalMs", async () => {
  reset(); globalThis.fetch = makeFetch();
  const { rows } = await runVenue(V("txflow"), ASSETS);
  close(rows.BTC.funding.rate, 0.0000125); assert.equal(rows.BTC.funding.intervalHours, 1); close(rows.BTC.funding.rate8h, 0.0001);
  close(rows.ETH.funding.rate, 0.0001); assert.equal(rows.ETH.funding.intervalHours, 8);
  assert.equal(rows.BTC.oi.usd, 50 * 60002);
  assert.equal(rows.SOL.status, STATUS.UNSUPPORTED);
});

test("arcus: OI base * mark, notional volume, funding withheld, offline market unavailable", async () => {
  reset(); globalThis.fetch = makeFetch();
  const { rows } = await runVenue(V("arcus"), ASSETS);
  assert.equal(rows.BTC.oi.usd, 20 * 60003); assert.equal(rows.BTC.volume.usd, 3e7); assert.equal(rows.BTC.funding, null);
  assert.equal(rows.SOL.status, STATUS.UNAVAILABLE);
  assert.equal(rows.ETH.status, STATUS.UNSUPPORTED);
});

test("binance: fundingInfo interval override (SOL 4h), default 8h, OI base * mark, quote volume", async () => {
  reset(); globalThis.fetch = makeFetch();
  const { rows } = await runVenue(V("binance"), ASSETS);
  assert.equal(rows.BTC.funding.intervalHours, 8); close(rows.BTC.funding.rate8h, 0.0001);
  assert.equal(rows.SOL.funding.intervalHours, 4); close(rows.SOL.funding.rate8h, 0.0002);
  close(rows.BTC.oi.usd, 80000 * 60000.5); assert.equal(rows.BTC.volume.usd, 1.5e10);
});

test("binance: region refusal (451) marks the whole venue unavailable, not stale numbers", async () => {
  reset(); globalThis.fetch = makeFetch({ "fapi.binance.com": () => json({}, 451) });
  const { rows, meta } = await runVenue(V("binance"), ASSETS);
  assert.equal(meta.status, "error"); assert.match(meta.error, /region/);
  for (const a of ASSETS) { assert.equal(rows[a].status, STATUS.UNAVAILABLE); assert.equal(rows[a].price, null); }
});

test("bybit: single-side OI, interval from instruments-info minutes", async () => {
  reset(); globalThis.fetch = makeFetch();
  const { rows } = await runVenue(V("bybit"), ASSETS);
  assert.equal(rows.BTC.oi.usd, 5e9); assert.equal(rows.BTC.funding.intervalHours, 8);
  assert.equal(rows.SOL.funding.intervalHours, 4); assert.equal(rows.BTC.volume.usd, 9e9);
});

test("okx: interval derived from fundingTime gap; volume approximated base * last and labelled", async () => {
  reset(); globalThis.fetch = makeFetch();
  const { rows } = await runVenue(V("okx"), ASSETS);
  assert.equal(rows.BTC.funding.intervalHours, 8); assert.equal(rows.BTC.oi.usd, 3e9);
  assert.equal(rows.BTC.volume.usd, 100 * 60000); assert.equal(rows.BTC.volume.basis, "base-x-last");
});

test("kucoin: OI = lots * multiplier * mark, granularity ms -> hours", async () => {
  reset(); globalThis.fetch = makeFetch();
  const { rows } = await runVenue(V("kucoin"), ASSETS);
  close(rows.BTC.oi.usd, 5000000 * 0.001 * 60002); assert.equal(rows.BTC.funding.intervalHours, 8); assert.equal(rows.BTC.volume.usd, 1.5e9);
});

test("coinbase: only US perp-style CDE contracts; INTX, Deribit and dated futures excluded; metrics withheld", async () => {
  const picks = selectContracts(FX.coinbase.products, ASSETS);
  assert.equal(picks.BTC.product_id, "BIP-20DEC30-CDE");
  assert.equal(picks.ETH.product_id, "ETP-20DEC30-CDE");
  assert.equal(picks.SOL, null);
  reset(); globalThis.fetch = makeFetch();
  const { rows } = await runVenue(V("coinbase"), ASSETS);
  assert.equal(rows.BTC.symbol, "BIP-20DEC30-CDE");
  assert.equal(rows.BTC.price.type, "index"); assert.equal(rows.BTC.price.value, 60005);
  assert.equal(rows.BTC.funding, null); assert.equal(rows.BTC.oi, null); assert.equal(rows.BTC.volume, null);
  assert.equal(rows.BTC.reasons.oi, "unit not yet verified");
  assert.equal(rows.SOL.status, STATUS.UNSUPPORTED);
  const dup = selectContracts([...FX.coinbase.products, { ...FX.coinbase.products[2], product_id: "BIP-OTHER-CDE" }], ["BTC"]);
  assert.ok(dup.BTC.ambiguous, "two matching contracts are reported, not guessed");
  // conversions used once the units are confirmed: contracts x contract_size x index
  const un = await runVenue({ ...V("coinbase"), withhold: [] }, ["BTC"]);
  assert.ok(Math.abs(un.rows.BTC.oi.usd - 12345 * 0.01 * 60005) < 1e-6);
  assert.ok(Math.abs(un.rows.BTC.volume.usd - 54321 * 0.01 * 60005) < 1e-6);
  assert.equal(un.rows.BTC.funding.intervalHours, 1);
  assert.ok(Math.abs(un.rows.BTC.funding.rate8h - 0.000088) < 1e-12);
});

// ---------------- http ----------------
test("http: timeout, retry on 5xx, no retry on 429", async () => {
  let n = 0;
  globalThis.fetch = async () => { n++; return n === 1 ? json({}, 502) : json({ ok: 1 }); };
  assert.deepEqual(await getJson("https://x.test/a", { retries: 1 }), { ok: 1 }); assert.equal(n, 2);
  n = 0; globalThis.fetch = async () => { n++; return json({}, 429); };
  await assert.rejects(getJson("https://x.test/b", { retries: 2 }), (e) => e.kind === "ratelimit"); assert.equal(n, 1);
  globalThis.fetch = (url, init) => new Promise((_, rej) => init.signal.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" }))));
  await assert.rejects(getJson("https://x.test/c", { retries: 0, timeout: 50 }), (e) => e.kind === "timeout");
  globalThis.fetch = async () => new Response("<html>", { status: 200 });
  await assert.rejects(getJson("https://x.test/d", { retries: 0 }), (e) => e.kind === "parse");
});

// ---------------- engine ----------------
test("engine: unverified venues are pending and never fetched in production mode", async () => {
  reset(); const f = makeFetch(); globalThis.fetch = f;
  const s = await buildSnapshot({ preview: false });
  assert.equal(f.calls.length, 0);
  assert.equal(s.status, "pending");
  for (const a of ASSETS) for (const r of s.markets[a].rows) { assert.equal(r.status, STATUS.PENDING); assert.equal(r.price, null); }
  assert.equal(s.markets.BTC.summary.oiUsd, null);
});

test("engine: one failing venue is isolated; aggregates count only contributing, compatible venues", async () => {
  reset(); globalThis.fetch = makeFetch({ "api.hyperliquid.xyz": () => json({}, 500) });
  const s = await buildSnapshot({ preview: true });
  const rows = s.markets.BTC.rows;
  assert.equal(rows.find((r) => r.venue === "hyperliquid").status, STATUS.UNAVAILABLE);
  assert.equal(s.status, "partial");
  const sum = s.markets.BTC.summary;
  // OI: txflow, arcus, binance, bybit, okx, kucoin are single-sided; variational excluded (two-sided trader); lighter and coinbase withheld
  assert.equal(sum.oiUsd.n, 6);
  assert.ok(sum.excluded.oiDifferentBasis.includes("variational"));
  assert.ok(sum.excluded.nonMarkPrice.includes("coinbase"));
  assert.ok(!Number.isNaN(sum.avgFunding8h.value));
  assert.equal(sum.spread.priceType, "mark");
});

test("engine: failed venue carries last good values as STALE within the window, never as live", async () => {
  reset(); globalThis.fetch = makeFetch();
  const t0 = Date.now();
  const first = await buildSnapshot({ preview: true, now: t0 });
  globalThis.fetch = makeFetch({ "api-futures.kucoin.com": () => json({}, 503) });
  const second = await buildSnapshot({ preview: true, previous: first, now: t0 + 120000 });
  const k = second.markets.BTC.rows.find((r) => r.venue === "kucoin");
  assert.equal(k.status, STATUS.STALE); assert.ok(k.price); assert.match(k.reason, /latest fetch failed/);
  assert.ok(!second.markets.BTC.summary.oiUsd || second.markets.BTC.summary.excluded.stale.includes("kucoin"));
  const third = await buildSnapshot({ preview: true, previous: first, now: t0 + (TERMINAL.staleMaxSeconds + 5) * 1000 });
  assert.equal(third.markets.BTC.rows.find((r) => r.venue === "kucoin").status, STATUS.UNAVAILABLE);
});

test("normalize: price outlier is flagged and excluded from aggregates", () => {
  const mk = (venue, p) => ({ venue, status: "live", price: { value: p, type: "mark" }, funding: null, oi: { usd: 1, basis: "single-sided" }, volume: null, flags: [] });
  const rows = flagOutliers([mk("a", 100), mk("b", 100.1), mk("c", 99.9), mk("d", 120)], 2);
  assert.deepEqual(rows.find((r) => r.venue === "d").flags, ["price-outlier"]);
  const s = summarize(rows);
  assert.equal(s.oiUsd.n, 3); assert.deepEqual(s.excluded.outliers, ["d"]);
});

// ---------------- cache + API route ----------------
function fakeCaches() {
  const store = new Map();
  return { default: { match: async (req) => { const v = store.get(req.url); return v ? new Response(v) : undefined; }, put: async (req, res) => { store.set(req.url, await res.text()); } } };
}

test("api: production response has pending venues and the right headers", async () => {
  reset(); globalThis.caches = fakeCaches(); const f = makeFetch(); globalThis.fetch = f;
  const res = await onRequestGet({ env: {}, waitUntil: () => {} });
  assert.equal(res.headers.get("cache-control"), "public, max-age=15");
  const body = await res.json();
  assert.equal(body.status, "pending"); assert.equal(body.venues.length, 10); assert.equal(f.calls.length, 0);
});

test("cache: second request is served from cache with no new exchange calls; aging rows downgraded at serve time", async () => {
  reset(); globalThis.caches = fakeCaches(); const f = makeFetch(); globalThis.fetch = f;
  const a = await readTerminal({}, null, { preview: true });
  const n = f.calls.length; assert.ok(n > 0 && n <= 50, `subrequests per refresh = ${n}`);
  const b = await readTerminal({}, null, { preview: true });
  assert.equal(f.calls.length, n); assert.equal(b.servedFrom, "cache");
  assert.equal(a.markets.BTC.rows.find((r) => r.venue === "binance").status, "live");
});

test("cache: a cached snapshot older than currentSeconds is re-labelled stale at serve time", async () => {
  reset(); const caches = fakeCaches(); globalThis.caches = caches; globalThis.fetch = makeFetch();
  const old = await buildSnapshot({ preview: true, now: Date.now() - (TERMINAL.currentSeconds + 30) * 1000 });
  await caches.default.put(new Request(TERMINAL.cacheKey + "?preview=1"), new Response(JSON.stringify(old)));
  // background refresh is deferred via waitUntil, so the served payload is the aged snapshot
  const served = await readTerminal({}, { waitUntil: () => {} }, { preview: true });
  const b = served.markets.BTC.rows.find((r) => r.venue === "bybit");
  assert.equal(served.servedFrom, "cache-refreshing");
  assert.equal(b.status, "stale"); assert.match(b.reason, /s old/);
  assert.equal(served.markets.BTC.summary.excluded.stale.includes("bybit"), true);
});

test("subrequest budget: one cold refresh of all 10 venues stays under the Workers limit of 50", async () => {
  reset(); const f = makeFetch(); globalThis.fetch = f;
  await buildSnapshot({ preview: true });
  const perHost = {};
  for (const u of f.calls) { const h = new URL(u).host; perHost[h] = (perHost[h] || 0) + 1; }
  console.log("# cold refresh subrequests:", f.calls.length, JSON.stringify(perHost));
  assert.ok(f.calls.length <= 50);
  f.calls.length = 0;
  await buildSnapshot({ preview: true });
  console.log("# warm refresh subrequests (metadata cached):", f.calls.length);
});

// ---------------- activation (phased launch) ----------------
import { isPreviewHost } from "../../functions/api/terminal.js";
import { countActivation } from "../../functions/_lib/terminal/engine.js";

test("activation: production fetches only verified venues; live, partial, pending, unavailable counted separately", async () => {
  reset();
  globalThis.fetch = makeFetch({ "fapi.binance.com": () => new Response("restricted", { status: 451 }) });
  const venues = VENUES.map((v) =>
    v.id === "hyperliquid" || v.id === "okx" || v.id === "binance" ? { ...v, verified: true }
    : v.id === "kucoin" ? { ...v, verified: true, assets: ["BTC", "ETH"] }
    : v.id === "coinbase" ? { ...v, verified: true }
    : v);
  const before = globalThis.fetch.calls.length;
  const s = await buildSnapshot({ preview: false, venues });
  const hosts = new Set(globalThis.fetch.calls.slice(before).map((c) => new URL(String(c)).hostname));
  for (const h of hosts) assert.ok(/hyperliquid|okx|binance|kucoin|coinbase/.test(h), "unverified venue fetched: " + h);
  const m = Object.fromEntries(s.venues.map((v) => [v.id, v.activation]));
  assert.equal(m.hyperliquid, "live");
  assert.equal(m.okx, "live");
  assert.equal(m.binance, "unavailable");
  assert.equal(m.kucoin, "partial", "asset-limited venue is partial");
  assert.equal(m.coinbase, "partial", "withheld metrics make a venue partial");
  assert.equal(m.lighter, "pending");
  assert.deepEqual({ ...s.counts }, { live: 2, partial: 2, pending: 5, unavailable: 1, total: 10, active: 4 });
  const kcSol = s.markets.SOL.rows.find((r) => r.venue === "kucoin");
  assert.equal(kcSol.status, STATUS.PENDING); assert.equal(kcSol.price, null);
  assert.equal(s.markets.BTC.rows.find((r) => r.venue === "lighter").price, null, "pending venues never show values");
  assert.equal(s.status, "partial");
  assert.equal(s.markets.BTC.summary.oiUsd.n, 3, "hyperliquid, okx, kucoin only");
});

test("activation: preview host detection never matches the production domain", () => {
  assert.equal(isPreviewHost("terminal-release.coingyaan.pages.dev"), true);
  assert.equal(isPreviewHost("3f2a9c1b.coingyaan.pages.dev"), true);
  assert.equal(isPreviewHost("coingyaan.pages.dev"), false);
  assert.equal(isPreviewHost("coingyaan.com"), false);
  assert.equal(isPreviewHost("www.coingyaan.com"), false);
  assert.equal(isPreviewHost("evil.pages.dev.example.com"), false);
});

test("activation: counts helper", () => {
  assert.deepEqual(countActivation([{ activation: "live" }, { activation: "pending" }, { activation: "partial" }]),
    { live: 1, partial: 1, pending: 1, unavailable: 0, total: 3, active: 2 });
});
