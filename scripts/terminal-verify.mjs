#!/usr/bin/env node
// CoinGyaan Terminal: venue verification and classification.
//
// LOCAL mode (your machine calls each exchange through the production adapters):
//   node scripts/terminal-verify.mjs
//   node scripts/terminal-verify.mjs okx kucoin
//
// EDGE mode (reads a Cloudflare PREVIEW deployment, so every check reflects the real
// deployment environment; preview deployments fetch all venues, production never does):
//   node scripts/terminal-verify.mjs --remote https://terminal-release.coingyaan.pages.dev
//
// PRODUCTION check after release (only activated venues may show values):
//   node scripts/terminal-verify.mjs --production https://coingyaan.com
//
// Each venue is classified as LIVE, PARTIALLY LIVE, UNAVAILABLE or PENDING using objective checks
// (contract found, price type known and consistent across venues, funding interval known and
// within bounds, OI and volume present with a known basis and plausible size, source freshness).
// The script never edits config. Only EDGE results may be used to activate a venue: a venue that
// passes locally but fails on Cloudflare is not LIVE. A passing HTTP 200 alone proves nothing.
// Also compare one asset per venue with the exchange's own website before activating.
//
// Output: verification/terminal-report-<mode>-<UTC>.md and .json (plus raw calls in LOCAL mode).
// Read-only public endpoints, no API keys, nothing is written anywhere except verification/.
import fs from "node:fs";
import path from "node:path";
import { VENUES, TERMINAL } from "../functions/_lib/terminal/config.js";
import { runVenue } from "../functions/_lib/terminal/engine.js";

const argv = process.argv.slice(2);

// PRODUCTION check (after release): only activated venues may carry values.
//   node scripts/terminal-verify.mjs --production https://coingyaan.com
const pi = argv.indexOf("--production");
if (pi >= 0) {
  const site = (argv[pi + 1] || "").replace(/\/+$/, "");
  if (!site) { console.error("Usage: --production https://coingyaan.com"); process.exit(2); }
  let snap;
  try {
    const res = await fetch(site + "/api/terminal", { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error("HTTP " + res.status);
    snap = await res.json();
  } catch (e) { console.error(`Could not read ${site}/api/terminal: ${e.message || e}`); process.exit(2); }
  const problems = [];
  if (snap.preview) problems.push("production is in PREVIEW mode (unverified venues exposed)");
  const act = Object.fromEntries((snap.venues || []).map((v) => [v.id, v]));
  for (const [a, m] of Object.entries(snap.markets || {})) for (const r of m.rows) {
    const v = act[r.venue];
    const hasValues = r.price || r.funding || r.oi || r.volume;
    if (hasValues && (!v || v.activation === "pending" || r.status === "pending")) problems.push(`${r.venue} ${a} shows values but is pending`);
    if (hasValues && !["live", "delayed", "stale"].includes(r.status)) problems.push(`${r.venue} ${a} shows values with status ${r.status}`);
    if (r.fetchedAt && (Date.now() - Date.parse(r.fetchedAt)) / 1000 > 900 && r.price) problems.push(`${r.venue} ${a} values older than 15 minutes`);
  }
  const c = snap.counts || {};
  console.log(`Snapshot ${snap.generatedAt} · status ${snap.status} · ${c.live || 0} live, ${c.partial || 0} partial, ${c.pending || 0} pending, ${c.unavailable || 0} unavailable`);
  for (const v of snap.venues || []) console.log(`  ${String(v.activation || v.status).toUpperCase().padEnd(12)} ${v.name}${v.error ? "  (" + v.error + ")" : ""}`);
  if (problems.length) { console.error("\nPROBLEMS:\n  " + problems.join("\n  ")); process.exit(1); }
  console.log("\nOK: only activated venues show values, nothing pending shows numbers, nothing is older than the stale limit.");
  process.exit(0);
}
const ri = argv.indexOf("--remote");
const remote = ri >= 0 ? argv[ri + 1] : null;
if (ri >= 0 && !remote) { console.error("Usage: --remote https://<preview>.coingyaan.pages.dev"); process.exit(2); }
const want = argv.filter((a, i) => !a.startsWith("--") && !(ri >= 0 && i === ri + 1));
const list = want.length ? VENUES.filter((v) => want.includes(v.id)) : VENUES;
if (!list.length) { console.error("Unknown venue. Choose from: " + VENUES.map((v) => v.id).join(", ")); process.exit(2); }
const ASSETS = TERMINAL.assets;
const outDir = path.resolve("verification");
fs.mkdirSync(outDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");

// ---------------- collect rows ----------------
const data = {}; // id -> { meta, rows, calls }
if (remote) {
  const url = remote.replace(/\/+$/, "") + "/api/terminal";
  let snap;
  try {
    const res = await fetch(url, { headers: { accept: "application/json", "cache-control": "no-cache" } });
    if (!res.ok) throw new Error("HTTP " + res.status);
    snap = await res.json();
  } catch (e) { console.error(`Could not read ${url}: ${e.message || e}`); process.exit(2); }
  if (!snap.preview) {
    console.error("That deployment is not in preview mode, so it only returns verified venues.\nUse the branch preview URL (https://<branch>.coingyaan.pages.dev), not coingyaan.com.");
    process.exit(2);
  }
  console.log(`Edge snapshot ${snap.generatedAt} (served ${snap.servedFrom || "?"}, age ${snap.ageSeconds ?? "?"} s) from ${url}`);
  for (const v of list) {
    const meta = (snap.venues || []).find((m) => m.id === v.id) || { status: "error", error: "venue missing from snapshot" };
    const rows = Object.fromEntries(ASSETS.map((a) => [a, (snap.markets?.[a]?.rows || []).find((r) => r.venue === v.id) || null]));
    data[v.id] = { meta, rows, calls: null };
  }
} else {
  const realFetch = globalThis.fetch;
  let calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const t = Date.now();
    let res;
    try { res = await realFetch(url, init); }
    catch (e) { calls.push({ url: String(url), method: init.method || "GET", error: String(e?.cause?.code || e?.message || e), ms: Date.now() - t }); throw e; }
    const text = await res.clone().text();
    calls.push({ url: String(url), method: init.method || "GET", requestBody: init.body || null, status: res.status, ms: Date.now() - t, body: text.length > 200000 ? text.slice(0, 200000) + "...[truncated]" : text });
    return res;
  };
  for (const v of list) {
    calls = [];
    const { meta, rows } = await runVenue(v, ASSETS);
    data[v.id] = { meta, rows, calls };
  }
  globalThis.fetch = realFetch;
}

// ---------------- checks ----------------
const median = (xs) => { const s = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const refPrice = {};
for (const a of ASSETS) refPrice[a] = median(Object.values(data).map((d) => d.rows[a]?.price?.value));

function checkRow(v, a, r) {
  const c = { asset: a, contract: false, price: false, funding: "n/a", oi: "n/a", volume: "n/a", fresh: true, notes: [] };
  if (!r || r.status === "unsupported") { c.notes.push("contract not found"); return c; }
  if (r.status === "pending") { c.notes.push("pending (not fetched)"); return c; }
  if (!r.price) { c.notes.push(r.reason || "no price"); return c; }
  c.contract = !!r.symbol;
  const p = r.price.value, ref = refPrice[a];
  const typeOk = ["mark", "index", "last"].includes(r.price.type);
  const dev = ref ? Math.abs(p - ref) / ref * 100 : 0;
  c.price = typeOk && p > 0 && dev <= TERMINAL.outlierPricePct;
  if (!c.price) c.notes.push(`price ${p} (${r.price.type}) is ${dev.toFixed(2)}% from the cross-venue median`);
  if (r.sourceTime && r.fetchedAt && Math.abs(Date.parse(r.fetchedAt) - Date.parse(r.sourceTime)) / 1000 > 300) { c.fresh = false; c.notes.push("source timestamp older than 5 min"); }
  const w = v.withhold || [];
  const metric = (key, ok, why) => { if (w.includes(key)) return "withheld"; if (!r[key]) return "missing"; if (!ok) { c.notes.push(why); return "fail"; } return "pass"; };
  c.funding = metric("funding", r.funding && [1, 2, 4, 8].includes(Math.round(r.funding.intervalHours)) && Math.abs(r.funding.rate8h) < 0.005,
    r.funding ? `funding ${r.funding.rate} per ${r.funding.intervalHours}h outside bounds` : "");
  c.oi = metric("oi", r.oi && r.oi.usd > 1e5 && r.oi.usd < 2e11 && ["single-sided", "two-sided-trader"].includes(r.oi.basis), r.oi ? `OI ${r.oi.usd} implausible` : "");
  c.volume = metric("volume", r.volume && r.volume.usd > 1e4 && r.volume.usd < 1e12, r.volume ? `volume ${r.volume.usd} implausible` : "");
  if (r.flags?.includes("price-outlier")) { c.price = false; c.notes.push("flagged as price outlier"); }
  return c;
}

function classify(v, d) {
  if (!d || d.meta.status === "pending") return { status: "PENDING", checks: [] };
  const checks = ASSETS.map((a) => checkRow(v, a, d.rows[a]));
  if (d.meta.status === "error" || !checks.some((c) => c.price)) return { status: "UNAVAILABLE", checks, why: d.meta.error || "no asset passed the price checks" };
  const full = checks.every((c) => c.contract && c.price && c.fresh && c.funding === "pass" && c.oi === "pass" && c.volume === "pass");
  return { status: full ? "LIVE" : "PARTIALLY LIVE", checks };
}

// ---------------- report ----------------
const mode = remote ? "edge" : "local";
const results = list.map((v) => ({ v, d: data[v.id], ...classify(v, data[v.id]) }));
const lines = [];
lines.push(`# CoinGyaan Terminal verification (${mode.toUpperCase()})`, "", `Run: ${new Date().toISOString()}${remote ? ` · source: ${remote}` : " · source: this machine"}`, "");
if (!remote) lines.push("> LOCAL results only show the adapters work from this machine. Activate a venue only after an EDGE run on a preview deployment.", "");
lines.push("| Venue | Result | Assets passing price | Funding | OI | Volume | Notes |", "|---|---|---|---|---|---|---|");
const summarizeMetric = (cs, k) => [...new Set(cs.map((c) => c[k]))].join("/");
for (const r of results) {
  const passing = r.checks.filter((c) => c.price).map((c) => c.asset).join(", ") || "none";
  const notes = [r.why, ...r.checks.flatMap((c) => c.notes.map((n) => `${c.asset}: ${n}`))].filter(Boolean).join("; ");
  lines.push(`| ${r.v.name} | **${r.status}** | ${passing} | ${summarizeMetric(r.checks, "funding")} | ${summarizeMetric(r.checks, "oi")} | ${summarizeMetric(r.checks, "volume")} | ${notes.replace(/\|/g, "/") || ""} |`);
}
lines.push("", "## Values seen", "");
for (const r of results) {
  lines.push(`### ${r.v.name} (${r.status})`, "", `Docs: ${r.v.docs}`, "");
  if (r.d?.calls) lines.push(`Requests per refresh: ${r.d.calls.length} (about ${Math.ceil(r.d.calls.length * 60 / TERMINAL.refreshAfterSeconds)} per minute per Cloudflare location at most). Compare with the venue's published rate limit.`, "");
  for (const a of ASSETS) {
    const x = r.d?.rows?.[a];
    if (!x || !x.price) { lines.push(`- ${a}: ${x ? x.status : "?"} ${x?.reason || ""}`); continue; }
    lines.push(`- ${a} ${x.symbol}: ${x.price.type} ${x.price.value}` +
      ` · funding ${x.funding ? `${(x.funding.rate * 100).toFixed(5)}% per ${x.funding.intervalHours}h (8h ${(x.funding.rate8h * 100).toFixed(5)}%)` : `-- (${x.reasons?.funding || "n/a"})`}` +
      ` · OI ${x.oi ? `$${Math.round(x.oi.usd).toLocaleString("en-US")} [${x.oi.basis}]` : `-- (${x.reasons?.oi || "n/a"})`}` +
      ` · vol ${x.volume ? `$${Math.round(x.volume.usd).toLocaleString("en-US")} [${x.volume.basis}]` : `-- (${x.reasons?.volume || "n/a"})`}` +
      ` · source ${x.sourceTime || "--"} · fetched ${x.fetchedAt || "--"}`);
  }
  lines.push("");
}
// Suggested activation: only assets whose contract and price passed; any metric that did not pass
// for every such asset is withheld. Never suggested for LOCAL runs.
for (const r of results) {
  if (r.status !== "LIVE" && r.status !== "PARTIALLY LIVE") { r.suggested = null; continue; }
  const assets = r.checks.filter((c) => c.price && c.contract && c.fresh).map((c) => c.asset);
  const failed = ["funding", "oi", "volume"].filter((k) => r.checks.some((c) => assets.includes(c.asset) && c[k] !== "pass"));
  r.suggested = { verified: true, ...(assets.length < ASSETS.length ? { assets } : {}), withhold: [...new Set([...(r.v.withhold || []), ...failed])] };
}
lines.push("## Suggested activation", "");
if (!remote) lines.push("Not available for LOCAL runs. Run against a preview deployment with --remote.", "");
else {
  for (const r of results) lines.push(r.suggested ? `- ${r.v.id}: ${JSON.stringify(r.suggested)}` : `- ${r.v.id}: not activated (${r.status})`);
  lines.push("", "Apply with: node scripts/terminal-activate.mjs <this report .json> <venue ids>  (review the diff before committing)");
}
const base = path.join(outDir, `terminal-report-${mode}-${stamp}`);
fs.writeFileSync(base + ".md", lines.join("\n") + "\n");
fs.writeFileSync(base + ".json", JSON.stringify({ mode, source: remote || "local", ranAt: new Date().toISOString(), results: results.map((r) => ({ venue: r.v.id, status: r.status, why: r.why || null, suggested: r.suggested || null, checks: r.checks, meta: r.d?.meta, rows: r.d?.rows, rawCalls: r.d?.calls || undefined })) }, null, 2));

console.log("");
for (const r of results) console.log(`${r.status.padEnd(15)} ${r.v.name}${r.why ? "  (" + r.why + ")" : ""}`);
console.log(`\nReport: ${path.relative(process.cwd(), base)}.md`);
if (!remote) console.log("LOCAL run. Activate only after an EDGE run: node scripts/terminal-verify.mjs --remote https://<branch>.coingyaan.pages.dev");
