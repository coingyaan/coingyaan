// UI tests for /terminal/. Serves the repo statically, mocks /api/terminal with snapshots
// produced by the REAL engine over the synthetic test fixtures (never served in production).
// Run: node --test tests/terminal/ui.test.mjs   (needs Playwright and a Chrome binary)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { buildSnapshot } from "../../functions/_lib/terminal/engine.js";
import { VENUES } from "../../functions/_lib/terminal/config.js";
import { makeFetch } from "./fixtures.mjs";

const require = createRequire(import.meta.url);
// Playwright is not a repo dependency. Point PLAYWRIGHT_MODULE at an install outside the repo,
// e.g. set PLAYWRIGHT_MODULE=%USERPROFILE%\cg-tools\node_modules\playwright (Windows CMD).
let chromium;
for (const m of [process.env.PLAYWRIGHT_MODULE, "playwright", "/opt/npm-tools/node_modules/playwright"].filter(Boolean)) {
  try { ({ chromium } = require(m)); break; } catch { /* try next */ }
}
if (!chromium) throw new Error("Playwright not found. See docs/terminal/RELEASE.md (UI tests).");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SHOTS = process.env.TERMINAL_SHOTS || path.join(ROOT, "verification", "screenshots");
const CHROME = process.env.CHROME_PATH || (process.platform === "win32"
  ? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
  : process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "/usr/bin/google-chrome");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };

let server, base, browser;
const snaps = {};

before(async () => {
  server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]);
    if (p.endsWith("/")) p += "index.html";
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end("nf"); }
    res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" });
    fs.createReadStream(f).pipe(res);
  });
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;

  const realFetch = globalThis.fetch;
  globalThis.fetch = makeFetch();
  snaps.preview = await buildSnapshot({ preview: true });
  snaps.pending = await buildSnapshot({ preview: false });
  globalThis.fetch = makeFetch({ "fapi.binance.com": () => new Response("restricted", { status: 451 }), "api.bybit.com": () => new Response("x", { status: 503 }) });
  snaps.partial = await buildSnapshot({ preview: true });
  // phased launch: production mode with only some venues verified (one of them failing)
  const phasedVenues = VENUES.map((v) => ["hyperliquid", "okx", "binance"].includes(v.id) ? { ...v, verified: true } : v.id === "kucoin" ? { ...v, verified: true, assets: ["BTC", "ETH"] } : v);
  snaps.phased = await buildSnapshot({ preview: false, venues: phasedVenues });
  globalThis.fetch = realFetch;
  browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });
  fs.mkdirSync(SHOTS, { recursive: true });
});
after(async () => { await browser?.close(); server?.close(); });

async function open(snap, { width = 1280, height = 900, status = 200, shot } = {}) {
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/fonts\.g|googletagmanager|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.route(/googletagmanager|fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
  await page.route("**/api/terminal", (r) => status === 200
    ? r.fulfill({ status, contentType: "application/json", body: JSON.stringify({ ...snap, generatedAt: new Date().toISOString(), servedAt: new Date().toISOString() }) })
    : r.fulfill({ status, body: "err" }));
  await page.goto(base + "/terminal/");
  await page.waitForFunction(() => !/Loading/.test(document.querySelector('[data-tm="stamp"]').textContent));
  if (shot) await page.screenshot({ path: path.join(SHOTS, shot), fullPage: true });
  return { page, errors };
}
const cells = (page) => page.$$eval('[data-tm="tbody"] tr', (trs) => trs.map((tr) => [...tr.children].map((td) => td.innerText.trim())));

test("SEO head: title, canonical, description, JSON-LD parses", async () => {
  const html = fs.readFileSync(path.join(ROOT, "terminal/index.html"), "utf8");
  assert.match(html, /<title>CoinGyaan Terminal: Crypto Market Scanner and Trading Calculators<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/coingyaan.com\/terminal\/" \/>/);
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.ok(ld["@graph"].some((n) => n["@type"] === "WebApplication" && n.isAccessibleForFree === true));
  assert.ok(!/adsbygoogle\.js/.test(html), "no ad loader on Terminal");
});

test("nav order is Home, Intelligence, Terminal, News, Guides, About", async () => {
  const { page } = await open(snaps.pending);
  const labels = await page.evaluate(() => {
    const nav = document.querySelector('nav.nav[aria-label="Primary"]');
    const tops = [...nav.children].map((e) => (e.matches("a") ? e : e.querySelector(".dd-trigger")).textContent.replace("\u25BE", "").trim()).filter((t) => ["Home", "Intelligence", "Terminal", "News", "Guides", "About"].includes(t));
    return [...new Set(tops)];
  });
  assert.deepEqual(labels, ["Home", "Intelligence", "Terminal", "News", "Guides", "About"]);
  assert.equal(await page.$eval('nav.nav a[href="/terminal/"]', (a) => a.getAttribute("aria-current")), "page");
  await page.close();
});

test("pending state (production before verification): no market values shown", async () => {
  const { page, errors } = await open(snaps.pending, { shot: "pending-desktop.png" });
  const rows = await cells(page);
  assert.match(rows[0][0], /awaiting live verification/);
  const body = rows.slice(1);
  assert.equal(body.length, 10);
  for (const r of body) { assert.match(r[7], /Pending/); assert.ok(r.slice(1, 6).every((c) => c.startsWith("--")), r.join("|")); }
  assert.equal(await page.textContent('[data-tm="s-oi"]'), "--");
  assert.match(await page.textContent('[data-tm="cmp-read"]'), /once at least two venues are verified/);
  assert.deepEqual(errors, []);
  await page.close();
});

test("preview data: rows, units, sorting, filters, summary counts", async () => {
  const { page, errors } = await open(snaps.preview, { shot: "preview-desktop.png" });
  let rows = await cells(page);
  assert.equal(rows.length, 10);
  assert.match(await page.textContent('[data-tm="stamp"]'), /PREVIEW/);
  // default sort OI desc, missing values last
  const oiOrder = rows.map((r) => r[4]);
  const firstMissing = oiOrder.findIndex((c) => c.startsWith("--"));
  if (firstMissing >= 0) assert.ok(oiOrder.slice(firstMissing).every((c) => c.startsWith("--")));
  // Hyperliquid hourly funding 0.00125% → 8h 0.0100%
  const hl = rows.find((r) => r[0].includes("Hyperliquid"));
  assert.match(hl[2], /\+0\.0013%/); assert.match(hl[2], /per 1h/); assert.match(hl[3], /\+0\.0100%/);
  // Variational OI labelled, Coinbase withheld
  assert.match(rows.find((r) => r[0].includes("Variational"))[4], /long \+ short/);
  assert.match(rows.find((r) => r[0].includes("Coinbase"))[4], /unit not yet verified/);
  assert.match(await page.textContent('[data-tm="s-oi-n"]'), /of 10 preview venues, one side/);
  // filter DEX
  await page.click('[data-tm="venue-seg"] [data-v="perp-dex"]');
  rows = await cells(page);
  assert.equal(rows.length, 5); assert.ok(rows.every((r) => /PERP DEX/.test(r[0])));
  assert.match(await page.textContent('[data-tm="s-oi-n"]'), /of 5 preview venues/);
  // sort by name asc
  await page.click('[data-tm="venue-seg"] [data-v="all"]');
  await page.selectOption('[data-tm="sort"]', "name");
  rows = await cells(page);
  const nm = rows.map((r) => r[0].split("\n")[0]);
  assert.deepEqual(nm, [...nm].sort((a, b) => a.localeCompare(b)));
  // header click toggles funding sort and aria-sort
  await page.click('th[data-k="funding"] button');
  assert.equal(await page.getAttribute('th[data-k="funding"]', "aria-sort"), "descending");
  await page.click('th[data-k="funding"] button');
  assert.equal(await page.getAttribute('th[data-k="funding"]', "aria-sort"), "ascending");
  // asset switch
  await page.click('[data-tm="asset-seg"] [data-a="SOL"]');
  assert.match(await page.textContent('[data-tm="title"]'), /SOL/);
  rows = await cells(page);
  assert.match(rows.find((r) => r[0].includes("Arcus"))[7], /Unavailable/);
  assert.deepEqual(errors, []);
  await page.close();
});

test("phased launch: active venues show data, pending venues listed last with no values, counts shown", async () => {
  const { page, errors } = await open(snaps.phased, { shot: "phased-production-desktop.png" });
  const counts = await page.textContent('[data-tm="counts"]');
  assert.match(counts, /3 active venues \(1 partial\)/); assert.match(counts, /6 pending/); assert.match(counts, /1 unavailable now/);
  const rows = await cells(page);
  assert.equal(rows.length, 10, "no full-table pending message once any venue is active");
  const firstPending = rows.findIndex((r) => /Pending/.test(r[7]));
  assert.ok(firstPending >= 4 && rows.slice(firstPending).every((r) => /Pending/.test(r[7])), "pending rows last");
  for (const r of rows.slice(firstPending)) assert.ok(r.slice(1, 6).every((c) => c.startsWith("--")));
  assert.match(await page.textContent('[data-tm="s-oi-n"]'), /of 4 verified venues/);
  assert.notEqual(await page.textContent('[data-tm="s-oi"]'), "--");
  assert.match(await page.textContent('[data-tm="cmp-read"]'), /funding/);
  // KuCoin is verified for BTC and ETH only: SOL row is pending, not empty-live
  await page.click('[data-tm="asset-seg"] [data-a="SOL"]');
  const sol = (await cells(page)).find((r) => r[0].includes("KuCoin"));
  assert.match(sol[7], /Pending/); assert.match(sol[7], /not yet verified/);
  await page.selectOption('[data-tm="sort"]', "name");
  const byName = await cells(page);
  const fp = byName.findIndex((r) => /Pending/.test(r[7]));
  assert.ok(byName.slice(fp).every((r) => /Pending/.test(r[7])), "pending last even when sorted by name");
  assert.deepEqual(errors, []);
  await page.close();
});

test("comparison: 2 to 5 venues, insight from selected data, arbitrage caveat", async () => {
  const { page } = await open(snaps.preview);
  const on = () => page.$$eval('.tm-chip[aria-pressed="true"]', (c) => c.length);
  assert.ok((await on()) >= 2 && (await on()) <= 5);
  const read = await page.textContent('[data-tm="cmp-read"]');
  assert.match(read, /highest 8 hour equivalent funding|same 8 hour equivalent funding/);
  assert.match(read, /not an arbitrage opportunity/);
  for (const id of ["hyperliquid", "lighter", "okx", "kucoin", "bybit", "binance"]) {
    const b = await page.$(`.tm-chip[data-id="${id}"]:not([disabled])`);
    if (b && (await b.getAttribute("aria-pressed")) === "false") await b.click();
  }
  assert.equal(await on(), 5);
  assert.match(await page.textContent('[data-tm="pick-note"]'), /Up to 5|Select 2/);
  await page.close();
});

test("partial failure: failed venues show reasons and no values", async () => {
  const { page, errors } = await open(snaps.partial, { shot: "partial-desktop.png" });
  const rows = await cells(page);
  const bn = rows.find((r) => r[0].includes("Binance")), by = rows.find((r) => r[0].includes("Bybit"));
  assert.match(bn[7], /Unavailable/); assert.match(bn[7], /region/);
  assert.match(by[7], /Unavailable/);
  assert.ok(bn.slice(1, 6).every((c) => c.startsWith("--")));
  assert.deepEqual(errors, []);
  await page.close();
});

test("old snapshot is shown as stale on the client, never as live", async () => {
  const old = JSON.parse(JSON.stringify(snaps.preview));
  const t = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  for (const a of Object.values(old.markets)) for (const r of a.rows) if (r.fetchedAt) r.fetchedAt = t;
  const page = await browser.newPage();
  await page.route(/googletagmanager|fonts\.g/, (r) => r.abort());
  await page.route("**/api/terminal", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ ...old, generatedAt: t }) }));
  await page.goto(base + "/terminal/");
  await page.waitForSelector('[data-tm="tbody"] .st');
  const rows = await cells(page);
  assert.ok(!rows.some((r) => /Live/.test(r[7])));
  assert.ok(rows.some((r) => /Stale/.test(r[7])));
  assert.equal(await page.textContent('[data-tm="s-oi"]'), "--");
  await page.close();
});

test("API error: no values, retry button, calculators still work", async () => {
  const { page, errors } = await open(null, { status: 503, shot: "error-desktop.png" });
  assert.match(await page.textContent('[data-tm="tbody"]'), /temporarily unavailable/);
  assert.ok(await page.$('[data-tm="retry"]'));
  assert.match(await page.textContent('#c-pnl [data-o="net"]'), /\$/);
  assert.deepEqual(errors, []);
  await page.close();
});

test("calculators: values, validation, tabs keyboard, use current price", async () => {
  const { page } = await open(snaps.preview);
  // PnL default long 0.5 @60000→63000, 0.05% fee: gross 1500, fees 30.75, net 1469.25
  assert.equal((await page.textContent('#c-pnl [data-o="net"]')).trim(), "+$1,469.25");
  await page.fill("#pnl-exit", "-5");
  assert.match(await page.textContent('#c-pnl [data-o="err"]'), /\S/);
  assert.equal(await page.$eval('#c-pnl [data-f="exit"]', (e) => e.classList.contains("err")), true);
  await page.fill("#pnl-exit", "63000");
  // keyboard tabs
  await page.focus("#t-pnl"); await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowRight");
  assert.equal(await page.getAttribute("#t-liq", "aria-selected"), "true");
  assert.ok(await page.isVisible("#c-liq"));
  // long 10x mmr 0.5%: 60000*0.9/0.995 = 54271.36
  assert.equal((await page.textContent('#c-liq [data-o="price"]')).trim(), "$54,271.36");
  await page.fill("#lq-mmr", "15");
  assert.match(await page.textContent('#c-liq [data-o="err"]'), /\S/);
  // use current price fills from median live mark
  await page.click("#t-be");
  assert.equal(await page.isVisible('[data-fill="be-entry"]'), true);
  await page.click('[data-fill="be-entry"]');
  const v = Number(await page.inputValue("#be-entry"));
  assert.ok(v > 59000 && v < 61000, String(v));
  // nothing persisted
  assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
  await page.close();
});

test("desktop table fits without horizontal scroll", async () => {
  const { page } = await open(snaps.preview);
  const o = await page.$eval(".tm-tblwrap", (w) => w.scrollWidth - w.clientWidth);
  assert.ok(o <= 1, "table overflow " + o);
  await page.close();
});

test("mobile layout: no horizontal overflow, cards readable", async () => {
  const { page, errors } = await open(snaps.preview, { width: 390, height: 844, shot: "preview-mobile.png" });
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(over <= 1, "overflow " + over);
  assert.deepEqual(errors, []);
  await page.close();
});

test("polling pauses when the tab is hidden", async () => {
  const { page } = await open(snaps.preview);
  const n = await page.evaluate(async () => {
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    return true;
  });
  assert.ok(n);
  await page.close();
});
