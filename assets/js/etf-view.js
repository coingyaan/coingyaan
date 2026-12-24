/* CoinGyaan · /etf-flows/ pure calculations. No DOM, no network.
   All flow values are USD millions, as returned by /api/etf-flows.
   A window that the history does not fully cover returns null, never a partial
   total, and a missing observation is never counted as zero. */
(function (root) {
  "use strict";
  var DAY = 86400000;

  function ms(d) { return Date.parse(d + "T00:00:00Z"); }
  function iso(t) { return new Date(t).toISOString().slice(0, 10); }
  function isNum(v) { return typeof v === "number" && isFinite(v); }
  function weekday(t) { var d = new Date(t).getUTCDay(); return d !== 0 && d !== 6; }

  // True when the history reaches back to the start of a window: no weekday lies
  // between the window start and the first record held.
  function covers(daily, start) {
    if (!daily.length) return false;
    for (var t = ms(start), f = ms(daily[0].date); t < f; t += DAY) if (weekday(t)) return false;
    return true;
  }
  function startOf(end, days) { return iso(ms(end) - (days - 1) * DAY); }
  function between(daily, start, end) { return daily.filter(function (r) { return r.date >= start && r.date <= end; }); }

  function sum(rows) {
    if (!rows.length) return null;
    var s = 0;
    for (var i = 0; i < rows.length; i++) { if (!isNum(rows[i].netM)) return null; s += rows[i].netM; }
    return Math.round(s * 10) / 10;
  }

  // Net flow over the last `days` calendar days ending on the latest report date.
  // offset=1 returns the window immediately before it.
  function windowSum(daily, days, offset) {
    if (!daily.length) return null;
    var end = iso(ms(daily[daily.length - 1].date) - (offset || 0) * days * DAY);
    var start = startOf(end, days);
    return covers(daily, start) ? sum(between(daily, start, end)) : null;
  }

  // Demand reading: the direction (sign only, no size thresholds) of the latest
  // day, the 7 day total and the 30 day total.
  function demandReading(d1, d7, d30) {
    if (!isNum(d1) || !isNum(d7) || !isNum(d30)) return "Insufficient Data";
    if (d1 > 0 && d7 > 0 && d30 > 0) return "Strong";
    if (d1 < 0 && d7 < 0 && d30 < 0) return "Weak";
    return "Mixed";
  }

  var RANGE_DAYS = { "1M": 30, "3M": 91, "6M": 182, "1Y": 365 };

  // "All" means since launch: only true when the first record's cumulative total
  // equals its own day flow.
  function reachesLaunch(daily) {
    var f = daily[0];
    return !!f && isNum(f.cumM) && isNum(f.netM) && Math.abs(f.cumM - f.netM) < 0.5;
  }
  function rangeAvailable(daily, range) {
    if (!daily.length) return false;
    if (range === "All") return reachesLaunch(daily);
    return covers(daily, startOf(daily[daily.length - 1].date, RANGE_DAYS[range]));
  }
  function rangeRows(daily, range) {
    if (!daily.length || range === "All") return daily.slice();
    var end = daily[daily.length - 1].date;
    return between(daily, startOf(end, RANGE_DAYS[range]), end);
  }

  function rangeStats(rows) {
    var v = rows.filter(function (r) { return isNum(r.netM); });
    if (!v.length) return null;
    var hi = v[0], lo = v[0], up = 0, down = 0, total = 0;
    v.forEach(function (r) {
      total += r.netM;
      if (r.netM > 0) up++; else if (r.netM < 0) down++;
      if (r.netM > hi.netM) hi = r;
      if (r.netM < lo.netM) lo = r;
    });
    return { days: v.length, missing: rows.length - v.length, total: total, up: up, down: down,
      high: hi.netM > 0 ? hi : null, low: lo.netM < 0 ? lo : null, average: total / v.length };
  }

  // Latest day concentration across funds, on gross movement (in plus out).
  function dayMovers(funds) {
    var v = (funds || []).filter(function (f) { return isNum(f.day) && f.day !== 0; })
      .sort(function (a, b) { return Math.abs(b.day) - Math.abs(a.day); });
    var gross = v.reduce(function (s, f) { return s + Math.abs(f.day); }, 0);
    var top3 = v.slice(0, 3).reduce(function (s, f) { return s + Math.abs(f.day); }, 0);
    return { movers: v, gross: gross,
      topSharePct: gross ? Math.abs(v[0].day) / gross * 100 : null,
      top3SharePct: gross ? top3 / gross * 100 : null };
  }

  root.CGEtf = { covers: covers, windowSum: windowSum, demandReading: demandReading,
    rangeAvailable: rangeAvailable, rangeRows: rangeRows, rangeStats: rangeStats,
    dayMovers: dayMovers, reachesLaunch: reachesLaunch };
})(typeof window !== "undefined" ? window : globalThis);
