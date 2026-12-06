// Verification and activation tooling: classification from an edge snapshot, activation file
// generation and its safety refusals. Uses a local server that serves an engine-built snapshot.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSnapshot } from "../../functions/_lib/terminal/engine.js";
import { applyActivation, BASE_VENUES, VENUES } from "../../functions/_lib/terminal/config.js";
import { ACTIVATION } from "../../functions/_lib/terminal/activation.js";
import { makeFetch } from "./fixtures.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "cg-terminal-"));
let server, base, snapPreview, snapProd;

before(async () => {
  const real = globalThis.fetch;
  globalThis.fetch = makeFetch({ "fapi.binance.com": () => new Response("restricted", { status: 451 }) });
  snapPreview = await buildSnapshot({ preview: true });
  snapProd = await buildSnapshot({ preview: false });
  globalThis.fetch = real;
  server = http.createServer((q, s) => { s.writeHead(200, { "content-type": "application/json" }); s.end(JSON.stringify(q.url.startsWith("/prod") ? snapProd : snapPreview)); });
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server?.close(); fs.rmSync(TMP, { recursive: true, force: true }); });

// async on purpose: the mock server runs in this process and must keep answering
const node = (args) => new Promise((resolve) => {
  const c = spawn(process.execPath, args, { cwd: TMP });
  let stdout = "", stderr = "";
  c.stdout.on("data", (d) => (stdout += d)); c.stderr.on("data", (d) => (stderr += d));
  c.on("close", (status) => resolve({ status, stdout, stderr }));
});

test("repository ships with no venue activated", () => {
  assert.deepEqual(ACTIVATION, {});
  assert.ok(VENUES.every((v) => v.verified === false));
});

test("applyActivation: switches on, limits assets, can never un-withhold a base metric", () => {
  const cb = BASE_VENUES.find((v) => v.id === "coinbase");
  const v = applyActivation(cb, { verified: true, assets: ["BTC", "DOGE"], withhold: [] });
  assert.equal(v.verified, true);
  assert.deepEqual(v.assets, ["BTC"]);
  assert.deepEqual(v.withhold.sort(), ["funding", "oi", "volume"]);
  assert.equal(applyActivation(cb, { verified: "yes" }).verified, false);
  assert.equal(applyActivation(cb, undefined).verified, false);
});

test("verify --remote classifies from the edge snapshot; activate writes only what passed", async () => {
  const r = await node([path.join(ROOT, "scripts/terminal-verify.mjs"), "--remote", base]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /UNAVAILABLE\s+Binance/);
  assert.match(r.stdout, /LIVE\s+OKX/);
  const report = fs.readdirSync(path.join(TMP, "verification")).find((f) => f.endsWith(".json") && f.includes("edge"));
  const rp = path.join(TMP, "verification", report);
  const json = JSON.parse(fs.readFileSync(rp, "utf8"));
  assert.equal(json.results.find((x) => x.venue === "binance").suggested, null);

  const out = path.join(TMP, "activation.js");
  fs.writeFileSync(out, "export const ACTIVATION = {};\n");
  const a = await node([path.join(ROOT, "scripts/terminal-activate.mjs"), rp, "okx", "coinbase", "--out", out]);
  assert.equal(a.status, 0, a.stderr);
  const { ACTIVATION: act } = await import(pathToFileURL(out).href + "?1");
  assert.equal(act.okx.verified, true); assert.deepEqual(act.okx.withhold, []);
  assert.deepEqual(act.coinbase.assets, ["BTC", "ETH"]);
  assert.deepEqual(act.coinbase.withhold.sort(), ["funding", "oi", "volume"]);
  assert.equal(act.okx.evidence, report);

  const bad = await node([path.join(ROOT, "scripts/terminal-activate.mjs"), rp, "binance", "--out", out]);
  assert.notEqual(bad.status, 0); assert.match(bad.stderr, /UNAVAILABLE/);

  const d = await node([path.join(ROOT, "scripts/terminal-activate.mjs"), "--deactivate", "coinbase", "--out", out]);
  assert.equal(d.status, 0, d.stderr);
  const { ACTIVATION: act2 } = await import(pathToFileURL(out).href + "?2");
  assert.deepEqual(Object.keys(act2), ["okx"]);

  // refusals: local report, stale report
  const local = path.join(TMP, "local.json");
  fs.writeFileSync(local, JSON.stringify({ ...json, mode: "local" }));
  const l = await node([path.join(ROOT, "scripts/terminal-activate.mjs"), local, "okx", "--out", out]);
  assert.notEqual(l.status, 0); assert.match(l.stderr, /LOCAL/);
  const old = path.join(TMP, "old.json");
  fs.writeFileSync(old, JSON.stringify({ ...json, ranAt: new Date(Date.now() - 48 * 3600e3).toISOString() }));
  const o = await node([path.join(ROOT, "scripts/terminal-activate.mjs"), old, "okx", "--out", out]);
  assert.notEqual(o.status, 0); assert.match(o.stderr, /hours old/);
});

test("verify --remote refuses a production (non-preview) deployment", async () => {
  const r = await node([path.join(ROOT, "scripts/terminal-verify.mjs"), "--remote", base + "/prod"]);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /not in preview mode/);
});

test("verify --production passes for a production snapshot and fails if pending venues show values", async () => {
  const ok = await node([path.join(ROOT, "scripts/terminal-verify.mjs"), "--production", base + "/prod"]);
  assert.equal(ok.status, 0, ok.stderr); assert.match(ok.stdout, /OK: only activated venues/);
  const leak = await node([path.join(ROOT, "scripts/terminal-verify.mjs"), "--production", base]);
  assert.notEqual(leak.status, 0); assert.match(leak.stderr, /PREVIEW mode/);
});
