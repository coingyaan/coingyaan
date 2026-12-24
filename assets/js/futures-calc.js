/* CoinGyaan · Crypto futures calculator math (pure, deterministic, no I/O).
   Reuses CGCalc (tools-calc.js) for position size, funding, average entry and P&L.
   Linear (USDT/USDC) perpetuals. Educational estimates, not exchange figures. */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory(require("./tools-calc.js"));
  else root.CGFutures = factory(root.CGCalc);
})(typeof self !== "undefined" ? self : this, function (CG) {
  "use strict";
  var num = function (v) { return typeof v === "number" && isFinite(v); };
  var pos = function (v) { return num(v) && v > 0; };
  var fail = function (m) { return { ok: false, error: m }; };

  // Hyperliquid margin tiers: [lower notional bound, max leverage]. Checked 24 Dec 2026.
  var HL_TIERS = { BTC: [[0, 40], [150e6, 20]], ETH: [[0, 25], [100e6, 15]], SOL: [[0, 20], [70e6, 10]], HYPE: [[0, 10], [20e6, 5]] };
  // Fees are entry level percentages and always editable. interval = funding hours.
  var EXCHANGES = {
    binance: { name: "Binance", maker: 0.02, taker: 0.05, interval: 8, intervals: { HYPE: 4 }, feeNote: "Common base rate. Check your account." },
    okx: { name: "OKX", maker: 0.02, taker: 0.05, interval: 8, feeNote: "Base rate published by OKX. Check your account." },
    bybit: { name: "Bybit", maker: 0.02, taker: 0.055, interval: 8, feeNote: "Common base rate. Check your account." },
    mexc: { name: "MEXC", maker: 0, taker: 0.02, interval: 8, feeNote: "Estimate only. MEXC fees vary by region, pair and promotion." },
    hyperliquid: { name: "Hyperliquid", maker: 0.015, taker: 0.045, interval: 1, feeNote: "Base tier from Hyperliquid docs, before discounts.", tiers: HL_TIERS },
    txflow: { name: "TxFlow", maker: 0.015, taker: 0.045, interval: 1, mmr: { BTC: 0.6 }, feeNote: "Base tier from TxFlow. Funding interval can vary by market.",
      mmrNote: "0.6% is TxFlow's published first tier for BTC. For other assets or larger sizes check TxFlow." },
    arcus: { name: "Arcus", maker: 0.015, taker: 0.045, interval: 1, feeNote: "Base crypto perpetual tier from the Arcus help centre." },
    bulk: { name: "Bulk Trade", maker: 0, taker: 0.035, interval: 1, feeNote: "Base crypto tier in Growth Mode from Bulk docs.",
      mmrNote: "Your assumption. Bulk uses portfolio margin with a size based reserve, so treat liquidation as very rough." }
  };

  // Tiers with maintenance rate (half of initial margin at max leverage) and deduction.
  function tiers(asset) {
    var t = HL_TIERS[asset]; if (!t) return null;
    var out = [], ded = 0, prev = 0;
    t.forEach(function (row) {
      var mmr = 1 / (2 * row[1]);
      ded += row[0] * (mmr - prev); prev = mmr;
      out.push({ from: row[0], maxLev: row[1], mmr: mmr, deduction: ded });
    });
    return out;
  }

  // Isolated liquidation: margin + P&L = maintenance margin at the liquidation price.
  //   long  (entry*q - M - D) / (q*(1 - mmr))     short (entry*q + M + D) / (q*(1 + mmr))
  function liquidation(i) {
    var s = i.side === "short" ? -1 : 1, q = i.qty, p = i.entry, M = i.margin;
    if (!pos(q) || !pos(p) || !pos(M)) return fail("Liquidation needs an entry price, size and margin.");
    var list = i.tiers;
    if (!list) {
      var m = i.mmrPct / 100;
      if (!num(m) || m < 0 || m >= 1) return fail("Maintenance margin rate must be from 0 to below 100 percent.");
      list = [{ from: 0, mmr: m, deduction: 0 }];
    }
    var price, tier;
    for (var k = 0; k < list.length; k++) {
      tier = list[k];
      price = (s * p * q - M - tier.deduction) / (q * (s - tier.mmr));
      var n = q * Math.max(price, 0), next = list[k + 1];
      if (n >= tier.from && (!next || n < next.from)) break;
    }
    var immediate = s === 1 ? price >= p : price <= p;
    return { ok: true, price: price > 0 ? price : 0, none: price <= 0, immediate: immediate, mmrPct: tier.mmr * 100, distancePct: Math.abs(Math.max(price, 0) - p) / p * 100 };
  }

  function calculate(i) {
    i = i || {};
    var side = i.side === "short" ? "short" : "long", s = side === "long" ? 1 : -1;
    var entry = i.entry, lev = i.leverage;
    if (!pos(entry)) return fail("Enter an entry price above 0.");
    if (!num(lev) || lev < 1) return fail("Leverage must be at least 1.");
    var sl = i.stop, tp = i.take, qty, riskAmount = null;
    if (sl != null && !pos(sl)) return fail("Stop loss must be above 0 or left empty.");
    if (tp != null && !pos(tp)) return fail("Take profit must be above 0 or left empty.");
    if (sl != null && s * (entry - sl) <= 0) return fail("For a " + side + ", the stop loss must be " + (s === 1 ? "below" : "above") + " the entry price.");
    if (tp != null && s * (tp - entry) <= 0) return fail("For a " + side + ", the take profit must be " + (s === 1 ? "above" : "below") + " the entry price.");
    if (i.sizeMode === "qty") {
      if (!pos(i.qty)) return fail("Enter a quantity above 0.");
      qty = i.qty;
    } else if (i.sizeMode === "risk") {
      if (sl == null) return fail("Risk sizing needs a stop loss price.");
      var r = CG.positionSize({ equity: i.equity, riskPct: i.riskPct, entry: entry, stop: sl, leverage: lev });
      if (!r.ok) return fail(r.error);
      qty = r.size; riskAmount = r.riskAmount;
    } else {
      if (!pos(i.margin)) return fail("Enter a margin above 0.");
      qty = i.margin * lev / entry;
    }
    var fi = i.entryFeePct, fo = i.exitFeePct;
    if (!num(fi) || fi < 0 || !num(fo) || fo < 0 || fi >= 100 || fo >= 100) return fail("Fees must be from 0 to below 100 percent.");
    var rate = i.fundingPct, hours = i.holdHours, every = i.intervalHours;
    if (!num(rate)) return fail("Enter a funding rate. Use 0 to ignore funding.");
    if (!num(hours) || hours < 0) return fail("Holding time must be 0 or more hours.");
    if (!pos(every)) return fail("Funding interval must be above 0 hours.");
    var notional = entry * qty, margin = notional / lev;
    var periods = Math.floor(hours / every);
    var f = CG.fundingFee({ notional: notional, ratePct: rate, intervals: periods, side: side });
    if (!f.ok) return fail(f.error);
    var fundingCost = f.sideNet === 0 ? 0 : -f.sideNet; // positive = you pay
    var entryFee = notional * fi / 100;

    function at(exit) {
      var p = CG.pnl({ entry: entry, exit: exit, qty: qty, side: side, leverage: lev, feeInPct: fi, feeOutPct: fo });
      if (!p.ok) return null;
      var net = p.net - fundingCost;
      return { exit: exit, movePct: (exit - entry) / entry * 100, gross: p.gross, fees: p.fees, funding: fundingCost, net: net, roePct: net / margin * 100 };
    }
    var f1 = fi / 100, f2 = fo / 100;
    var be = s === 1 ? (notional * (1 + f1) + fundingCost) / (qty * (1 - f2)) : (notional * (1 - f1) - fundingCost) / (qty * (1 + f2));

    // Cross margin needs the account balance that backs this position.
    var cross = i.marginMode === "cross", backing = cross ? i.balance : margin, liq = null;
    if (!cross || pos(backing)) {
      liq = liquidation({ side: side, entry: entry, qty: qty, margin: backing, mmrPct: i.mmrPct, tiers: i.tiers });
      if (!liq.ok) return fail(liq.error);
    }
    var tier = i.tiers ? i.tiers.filter(function (t) { return notional >= t.from; }).pop() : null;
    var out = {
      ok: true, side: side, qty: qty, notional: notional, margin: margin, riskAmount: riskAmount,
      periods: periods, entryFee: entryFee, fundingCost: fundingCost, liq: liq,
      breakeven: be > 0 ? at(be) : null,
      take: tp != null ? at(tp) : null, stop: sl != null ? at(sl) : null,
      market: pos(i.market) ? at(i.market) : null, warnings: []
    };
    out.rr = out.take && out.stop && out.stop.net < 0 && out.take.net > 0 ? out.take.net / -out.stop.net : null;
    if (tier && lev > tier.maxLev) out.warnings.push("Hyperliquid allows up to " + tier.maxLev + "x for this asset and position size.");
    if (liq && liq.immediate) out.warnings.push("This margin is below the maintenance requirement, so the position could not be held.");
    if (liq && !liq.immediate && sl != null && s * (sl - liq.price) <= 0) out.warnings.push("Your stop loss is beyond the estimated liquidation price, so liquidation would come first.");
    if (i.sizeMode === "risk" && margin > i.equity) out.warnings.push("The required margin is larger than your account balance.");
    return out;
  }

  return { EXCHANGES: EXCHANGES, tiers: tiers, liquidation: liquidation, calculate: calculate, averageEntry: CG.averageEntry };
});
