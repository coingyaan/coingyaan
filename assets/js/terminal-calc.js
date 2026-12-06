/* CoinGyaan Terminal · trading calculators (terminal-calc.js)
   Pure functions, no DOM, no network. Shared by the Terminal page and the test suite.
   All inputs are plain numbers; percentages are passed as percent (0.05 = 0.05%).
   Every function returns { ok: true, ... } or { ok: false, error, fields: [bad input names] }.

   Audit notes (production review of the prototype formulas):
   - PnL, position size, funding and break-even formulas were correct and are unchanged.
   - Liquidation: the prototype used entry * (1 - 1/L + MMR), which applies maintenance margin
     to the ENTRY notional. Exchanges apply maintenance margin to the position value at the
     liquidation price, giving entry * (1 - 1/L) / (1 - MMR) for longs and
     entry * (1 + 1/L) / (1 + MMR) for shorts (isolated, linear, single position, no fees).
     The difference is small at low MMR but the corrected form is now used. */
(function (root) {
  'use strict';

  function bad(fields, error) { return { ok: false, error: error, fields: fields }; }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function req(obj, names, test) {
    var b = names.filter(function (n) { return !test(obj[n]); });
    return b;
  }
  var positive = function (v) { return isNum(v) && v > 0; };
  var nonNeg = function (v) { return isNum(v) && v >= 0; };
  var side = function (s) { return s === 'short' ? 'short' : 'long'; };

  /** Profit and loss. qty in base units, fee in percent per side. */
  function pnl(p) {
    var b = req(p, ['entry', 'exit', 'qty', 'leverage'], positive).concat(req(p, ['feePct'], nonNeg));
    if (b.length) return bad(b, 'Enter a positive entry, exit, size and leverage. Fees can be zero.');
    if (p.leverage < 1) return bad(['leverage'], 'Leverage must be at least 1x.');
    if (p.feePct >= 10) return bad(['feePct'], 'Fee per side should be below 10%.');
    var long = side(p.side) === 'long';
    var f = p.feePct / 100;
    var gross = long ? p.qty * (p.exit - p.entry) : p.qty * (p.entry - p.exit);
    var fees = f * p.qty * (p.entry + p.exit);
    var net = gross - fees;
    var margin = (p.qty * p.entry) / p.leverage;
    return { ok: true, gross: gross, fees: fees, net: net, margin: margin, roePct: (net / margin) * 100, movePct: ((p.exit - p.entry) / p.entry) * 100, notional: p.qty * p.entry };
  }

  /** Position size from account risk. Direction is implied by the stop. */
  function positionSize(p) {
    var b = req(p, ['balance', 'riskPct', 'entry', 'stop'], positive).concat(req(p, ['feePct'], nonNeg));
    if (b.length) return bad(b, 'Enter a positive balance, risk, entry and stop. Fees can be zero.');
    if (p.entry === p.stop) return bad(['stop'], 'The stop must differ from the entry.');
    if (p.riskPct > 100) return bad(['riskPct'], 'Risk per trade cannot exceed 100% of the balance.');
    var f = p.feePct / 100;
    var risk = p.balance * (p.riskPct / 100);
    var perUnit = Math.abs(p.entry - p.stop) + f * (p.entry + p.stop);
    var qty = risk / perUnit;
    var notional = qty * p.entry;
    return { ok: true, qty: qty, notional: notional, risk: risk, direction: p.stop < p.entry ? 'long' : 'short', stopDistPct: (Math.abs(p.entry - p.stop) / p.entry) * 100, leverageNeeded: notional / p.balance };
  }

  /** Simplified isolated-margin liquidation estimate for a linear contract. */
  function liquidation(p) {
    var b = req(p, ['entry', 'leverage'], positive).concat(req(p, ['mmrPct'], nonNeg));
    if (b.length) return bad(b, 'Enter a positive entry and leverage, and a maintenance margin rate of zero or more.');
    if (p.leverage < 1) return bad(['leverage'], 'Leverage must be at least 1x.');
    var m = p.mmrPct / 100, L = p.leverage;
    if (m >= 1 / L) return bad(['mmrPct'], 'Maintenance margin must be below the initial margin rate (1 / leverage), otherwise the position is liquidated at entry.');
    var long = side(p.side) === 'long';
    var liq = long ? (p.entry * (1 - 1 / L)) / (1 - m) : (p.entry * (1 + 1 / L)) / (1 + m);
    return { ok: true, price: liq, distPct: ((liq - p.entry) / p.entry) * 100, imrPct: 100 / L, never: long && L === 1 && liq === 0 };
  }

  /** Funding paid or received. ratePct per interval (can be negative), interval and hold in hours. */
  function fundingFee(p) {
    var b = req(p, ['notional', 'intervalHours', 'holdHours'], positive).concat(req(p, ['ratePct'], isNum));
    if (b.length) return bad(b, 'Notional, interval and holding period must be positive. The funding rate can be negative.');
    var long = side(p.side) === 'long';
    var r = p.ratePct / 100;
    var events = p.holdHours / p.intervalHours;
    var perEvent = p.notional * r; // positive => longs pay
    var paid = perEvent * events * (long ? 1 : -1); // positive => you pay
    return { ok: true, events: events, perEvent: Math.abs(perEvent), youPay: paid > 0, youReceive: paid < 0, amount: Math.abs(paid), pctOfNotional: (Math.abs(paid) / p.notional) * 100, annualizedPct: r * 100 * (24 / p.intervalHours) * 365 };
  }

  /** Break-even exit after fees on both sides and funding paid (as % of notional). */
  function breakEven(p) {
    var b = req(p, ['entry'], positive).concat(req(p, ['feePct'], nonNeg)).concat(req(p, ['fundingPct'], isNum));
    if (b.length) return bad(b, 'Enter a positive entry and a fee of zero or more. Funding can be negative if you received it.');
    if (p.feePct >= 50) return bad(['feePct'], 'Fee per side should be below 50%.');
    var f = p.feePct / 100, c = p.fundingPct / 100;
    var long = side(p.side) === 'long';
    var price = long ? (p.entry * (1 + f + c)) / (1 - f) : (p.entry * (1 - f - c)) / (1 + f);
    if (!(price > 0)) return bad(['fundingPct'], 'These costs exceed the entry value.');
    return { ok: true, price: price, movePct: ((price - p.entry) / p.entry) * 100, roundTripFeePct: f * 2 * 100, fundingPct: c * 100 };
  }

  var api = { pnl: pnl, positionSize: positionSize, liquidation: liquidation, fundingFee: fundingFee, breakEven: breakEven };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CGTerminalCalc = api;
})(typeof window !== 'undefined' ? window : globalThis);
