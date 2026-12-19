/* CoinGyaan · Shared calculator math (pure, deterministic, no I/O).
   UMD: attaches to window.CGCalc in the browser and module.exports in Node, so the
   exact same functions power the pages and the test suite. Every function validates
   its inputs and returns { ok:false, error } on invalid input, never throws.
   These are educational estimates, not trading advice. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CGCalc = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function isNum(v) { return typeof v === "number" && isFinite(v); }
  function err(msg) { return { ok: false, error: msg }; }

  // 1) Position Size. Risk a fixed fraction of equity on the distance to the stop.
  //    riskAmount = equity * riskPct/100
  //    size       = riskAmount / |entry - stop|
  //    notional   = size * entry ; margin = notional / leverage
  function positionSize(i) {
    i = i || {};
    var equity = i.equity, riskPct = i.riskPct, entry = i.entry, stop = i.stop;
    var leverage = isNum(i.leverage) && i.leverage > 0 ? i.leverage : 1;
    if (!isNum(equity) || equity <= 0) return err("Account equity must be greater than 0.");
    if (!isNum(riskPct) || riskPct <= 0 || riskPct > 100) return err("Risk per trade must be between 0 and 100 percent.");
    if (!isNum(entry) || entry <= 0) return err("Entry price must be greater than 0.");
    if (!isNum(stop) || stop <= 0) return err("Stop price must be greater than 0.");
    if (entry === stop) return err("Entry and stop prices must be different.");
    var riskAmount = equity * (riskPct / 100);
    var riskPerUnit = Math.abs(entry - stop);
    var size = riskAmount / riskPerUnit;
    var notional = size * entry;
    return {
      ok: true,
      riskAmount: riskAmount,
      riskPerUnit: riskPerUnit,
      size: size,
      notional: notional,
      margin: notional / leverage,
      stopDistancePct: (riskPerUnit / entry) * 100,
      leverage: leverage,
    };
  }

  // 2) Liquidation price. SIMPLIFIED isolated-margin linear (USDT) perpetual estimate.
  //    long : entry * (1 - 1/L + mmr) ; short : entry * (1 + 1/L - mmr)
  //    Excludes fees, funding, exchange maintenance-margin tiers and cross margin.
  function liquidation(i) {
    i = i || {};
    var entry = i.entry, leverage = i.leverage, side = (i.side || "long").toLowerCase();
    var mmr = isNum(i.mmrPct) ? i.mmrPct / 100 : 0.005; // maintenance margin rate, default 0.5%
    if (!isNum(entry) || entry <= 0) return err("Entry price must be greater than 0.");
    if (!isNum(leverage) || leverage < 1) return err("Leverage must be at least 1.");
    if (side !== "long" && side !== "short") return err("Side must be long or short.");
    if (mmr < 0 || mmr >= 1) return err("Maintenance margin rate must be between 0 and 100 percent.");
    var liq = side === "long"
      ? entry * (1 - 1 / leverage + mmr)
      : entry * (1 + 1 / leverage - mmr);
    if (liq < 0) liq = 0;
    return {
      ok: true,
      liqPrice: liq,
      side: side,
      distancePct: Math.abs(liq - entry) / entry * 100,
      mmrPct: mmr * 100,
      simplified: true,
    };
  }

  // 3) Funding fee over a holding period.
  //    perInterval = notional * ratePct/100 ; total = perInterval * intervals
  //    Long pays when the rate is positive; short receives. Sign flips when rate < 0.
  function fundingFee(i) {
    i = i || {};
    var notional = i.notional, ratePct = i.ratePct, intervals = i.intervals;
    var side = (i.side || "long").toLowerCase();
    if (!isNum(notional) || notional <= 0) return err("Position notional must be greater than 0.");
    if (!isNum(ratePct)) return err("Funding rate must be a number.");
    if (!isNum(intervals) || intervals < 0) return err("Number of funding intervals must be 0 or more.");
    if (side !== "long" && side !== "short") return err("Side must be long or short.");
    var perInterval = notional * (ratePct / 100);
    var total = perInterval * intervals;
    // Amount applied to the side's PnL: long pays a positive-rate fee (negative PnL).
    var sideNet = side === "long" ? -total : total;
    return {
      ok: true,
      perInterval: perInterval,
      total: total,              // signed by rate (positive rate => positive total)
      sideNet: sideNet,          // negative means the user pays, positive means receives
      pays: sideNet < 0,
      magnitude: Math.abs(total),
      side: side,
    };
  }

  // 4) Average entry across fills. entries: [{ price, qty }, ...]
  //    avg = sum(price*qty) / sum(qty)
  function averageEntry(entries) {
    if (!Array.isArray(entries) || entries.length === 0) return err("Add at least one entry with a price and quantity.");
    var totalQty = 0, totalCost = 0, counted = 0;
    for (var k = 0; k < entries.length; k++) {
      var e = entries[k] || {};
      var p = e.price, q = e.qty;
      if (p == null && q == null) continue; // allow blank rows in the UI
      if (!isNum(p) || p <= 0) return err("Each filled row needs a price greater than 0.");
      if (!isNum(q) || q <= 0) return err("Each filled row needs a quantity greater than 0.");
      totalQty += q; totalCost += p * q; counted++;
    }
    if (counted === 0 || totalQty <= 0) return err("Add at least one entry with a price and quantity.");
    return { ok: true, avg: totalCost / totalQty, totalQty: totalQty, totalCost: totalCost, fills: counted };
  }

  // 5) Profit and loss.
  //    gross long = (exit-entry)*qty ; short = (entry-exit)*qty
  //    fees = entry*qty*feeIn% + exit*qty*feeOut% ; net = gross - fees
  //    ROI measured on margin when leverage is set, otherwise on notional.
  function pnl(i) {
    i = i || {};
    var entry = i.entry, exit = i.exit, qty = i.qty, side = (i.side || "long").toLowerCase();
    var leverage = isNum(i.leverage) && i.leverage > 0 ? i.leverage : 1;
    var feeIn = isNum(i.feeInPct) ? i.feeInPct / 100 : 0;
    var feeOut = isNum(i.feeOutPct) ? i.feeOutPct / 100 : 0;
    if (!isNum(entry) || entry <= 0) return err("Entry price must be greater than 0.");
    if (!isNum(exit) || exit <= 0) return err("Exit price must be greater than 0.");
    if (!isNum(qty) || qty <= 0) return err("Quantity must be greater than 0.");
    if (side !== "long" && side !== "short") return err("Side must be long or short.");
    if (feeIn < 0 || feeOut < 0) return err("Fees cannot be negative.");
    var gross = side === "long" ? (exit - entry) * qty : (entry - exit) * qty;
    var fees = entry * qty * feeIn + exit * qty * feeOut;
    var net = gross - fees;
    var notional = entry * qty;
    var margin = notional / leverage;
    return {
      ok: true,
      gross: gross,
      fees: fees,
      net: net,
      notional: notional,
      margin: margin,
      roiPct: margin > 0 ? (net / margin) * 100 : null,
      leverage: leverage,
      side: side,
    };
  }

  return { positionSize: positionSize, liquidation: liquidation, fundingFee: fundingFee, averageEntry: averageEntry, pnl: pnl };
});
