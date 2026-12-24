/* CoinGyaan · Open Interest calculations. Pure: no DOM, no network.
   A missing reading stays missing. It is never zero and never estimated. */
(function (root) {
  "use strict";
  var H = 3600000;
  var HOURS = { "24H": 24, "7D": 168, "30D": 720, "90D": 2160, "1Y": 8760 };
  function has(v) { return typeof v === "number" && isFinite(v); }
  function at(o) { return Date.parse(o.t); }
  function sum(o, names) {
    var s = 0;
    for (var i = 0; i < names.length; i++) { if (!has(o.venues[names[i]])) return null; s += o.venues[names[i]]; }
    return names.length ? s : null;
  }
  function near(obs, ms, tol) {
    var best = null;
    obs.forEach(function (o) { var d = Math.abs(at(o) - ms); if (d <= tol && (!best || d < Math.abs(at(best) - ms))) best = o; });
    return best;
  }
  // Change against the reading `hours` before the latest, using only venues present at both ends.
  function change(obs, hours, only) {
    if (!obs || obs.length < 2) return null;
    var now = obs[obs.length - 1], then = near(obs, at(now) - hours * H, hours <= 24 ? H / 2 : 12 * H);
    if (!then || then === now) return null;
    var names = (only ? [only] : Object.keys(now.venues)).filter(function (n) { return has(now.venues[n]) && has(then.venues[n]); });
    if (names.length < (only ? 1 : 2)) return null;
    var a = sum(then, names), b = sum(now, names);
    return a > 0 ? { pct: (b - a) / a * 100, usd: b - a, venues: names } : null;
  }
  function windowed(obs, range) {
    if (!obs || !obs.length || range === "All") return obs || [];
    var start = at(obs[obs.length - 1]) - HOURS[range] * H;
    return obs.filter(function (o) { return at(o) >= start - H / 2; });
  }
  function covered(obs, range) {
    if (!obs || obs.length < 2) return false;
    return range === "All" || at(obs[obs.length - 1]) - at(obs[0]) >= HOURS[range] * H - H / 2;
  }
  // Venues present in at least 9 of 10 readings, so the total does not jump when one drops out.
  function comparable(obs) {
    var seen = {};
    obs.forEach(function (o) { Object.keys(o.venues).forEach(function (n) { if (has(o.venues[n])) seen[n] = (seen[n] || 0) + 1; }); });
    return Object.keys(seen).filter(function (n) { return seen[n] >= obs.length * 0.9; }).sort();
  }
  // Price change from [openTime, open, high, low, close] candles that are exactly `steps` apart.
  function priceChange(c, steps, stepMs) {
    if (!c || c.length <= steps) return null;
    var b = c[c.length - 1], a = c[c.length - 1 - steps];
    if (!a || b[0] - a[0] !== steps * stepMs || !(a[4] > 0)) return null;
    return (b[4] - a[4]) / a[4] * 100;
  }
  function reading(oi, price) {
    if (!has(oi) || !has(price)) return null;
    if (Math.abs(oi) < 1) return "Open interest is little changed";
    if (Math.abs(price) < 0.5) return "Price is little changed while positions " + (oi > 0 ? "build" : "close");
    return oi > 0 ? "Positions are building during a " + (price > 0 ? "rally" : "decline")
      : "Positions are being closed during a " + (price > 0 ? "rally" : "decline");
  }
  root.CGOi = { HOURS: HOURS, has: has, sum: sum, change: change, windowed: windowed, covered: covered,
    comparable: comparable, priceChange: priceChange, reading: reading };
})(typeof window !== "undefined" ? window : globalThis);
