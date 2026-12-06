// Calculator audit tests. Expected values are computed by hand from the documented formulas.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const C = require("../../assets/js/terminal-calc.js");
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} != ${b}`);

test("pnl long and short with fees", () => {
  const l = C.pnl({ side: "long", entry: 60000, exit: 63000, qty: 0.5, leverage: 5, feePct: 0.05 });
  close(l.gross, 1500); close(l.fees, 0.0005 * 0.5 * 123000); close(l.net, 1469.25); close(l.margin, 6000); close(l.roePct, 1469.25 / 6000 * 100); close(l.movePct, 5);
  const s = C.pnl({ side: "short", entry: 60000, exit: 63000, qty: 0.5, leverage: 5, feePct: 0.05 });
  close(s.gross, -1500); close(s.net, -1530.75);
  assert.equal(C.pnl({ side: "long", entry: -1, exit: 1, qty: 1, leverage: 1, feePct: 0 }).ok, false);
  assert.equal(C.pnl({ side: "long", entry: 1, exit: 1, qty: 1, leverage: 0.5, feePct: 0 }).ok, false);
  assert.equal(C.pnl({ side: "long", entry: 1, exit: 1, qty: 1, leverage: 2, feePct: NaN }).ok, false);
});

test("position size includes fees in the risk; direction from the stop", () => {
  const r = C.positionSize({ balance: 10000, riskPct: 1, entry: 60000, stop: 58500, feePct: 0.05 });
  const perUnit = 1500 + 0.0005 * 118500;
  close(r.qty, 100 / perUnit); close(r.notional, (100 / perUnit) * 60000); assert.equal(r.direction, "long"); close(r.stopDistPct, 2.5);
  // the planned loss at the stop, fees included, equals the risk amount
  close(r.qty * (60000 - 58500) + 0.0005 * r.qty * (60000 + 58500), 100);
  assert.equal(C.positionSize({ balance: 10000, riskPct: 1, entry: 60000, stop: 61500, feePct: 0 }).direction, "short");
  assert.equal(C.positionSize({ balance: 10000, riskPct: 1, entry: 60000, stop: 60000, feePct: 0 }).ok, false);
  assert.equal(C.positionSize({ balance: 10000, riskPct: 150, entry: 60000, stop: 59000, feePct: 0 }).ok, false);
});

test("liquidation: maintenance margin applied at the liquidation price (corrected formula)", () => {
  const l = C.liquidation({ side: "long", entry: 60000, leverage: 10, mmrPct: 0.5 });
  close(l.price, 60000 * 0.9 / 0.995);
  // equity at liquidation equals maintenance margin on position value at that price (qty 1)
  close(60000 / 10 - (60000 - l.price), 0.005 * l.price);
  const s = C.liquidation({ side: "short", entry: 60000, leverage: 10, mmrPct: 0.5 });
  close(s.price, 60000 * 1.1 / 1.005);
  close(60000 / 10 - (s.price - 60000), 0.005 * s.price);
  assert.equal(C.liquidation({ side: "long", entry: 60000, leverage: 10, mmrPct: 10 }).ok, false);
  assert.equal(C.liquidation({ side: "long", entry: 60000, leverage: 1, mmrPct: 0 }).price, 0);
});

test("funding fee sign conventions and annualization", () => {
  const a = C.fundingFee({ side: "long", notional: 25000, ratePct: 0.01, intervalHours: 8, holdHours: 72 });
  assert.equal(a.youPay, true); close(a.amount, 22.5); close(a.events, 9); close(a.annualizedPct, 10.95);
  const b = C.fundingFee({ side: "short", notional: 25000, ratePct: 0.01, intervalHours: 8, holdHours: 72 });
  assert.equal(b.youReceive, true); close(b.amount, 22.5);
  const c = C.fundingFee({ side: "long", notional: 25000, ratePct: -0.02, intervalHours: 1, holdHours: 3 });
  assert.equal(c.youReceive, true); close(c.amount, 15);
  close(C.fundingFee({ side: "long", notional: 100, ratePct: 0.01, intervalHours: 8, holdHours: 4 }).events, 0.5);
  assert.equal(C.fundingFee({ side: "long", notional: 0, ratePct: 0.01, intervalHours: 8, holdHours: 4 }).ok, false);
});

test("break-even long and short; funding can be negative", () => {
  const l = C.breakEven({ side: "long", entry: 60000, feePct: 0.05, fundingPct: 0.03 });
  close(l.price, 60000 * 1.0008 / 0.9995);
  // at the break-even exit, PnL net of fees and funding is zero (qty 1)
  close((l.price - 60000) - 0.0005 * (60000 + l.price) - 0.0003 * 60000, 0, 1e-6);
  const s = C.breakEven({ side: "short", entry: 60000, feePct: 0.05, fundingPct: 0.03 });
  close((60000 - s.price) - 0.0005 * (60000 + s.price) - 0.0003 * 60000, 0, 1e-6);
  const r = C.breakEven({ side: "long", entry: 60000, feePct: 0.05, fundingPct: -0.1 });
  assert.ok(r.price < 60000 * 1.0005 / 0.9995);
  assert.equal(C.breakEven({ side: "long", entry: 60000, feePct: 60, fundingPct: 0 }).ok, false);
});
