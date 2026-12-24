/* CoinGyaan · homepage Intelligence cards: Fear and Greed, Funding Rate, Open
   Interest and ETF Flows. Each reads the same API as its own page. A missing
   value stays "Unavailable", never zero. (The Outlook card is outlook-home.js.) */
(function () {
  "use strict";
  var UP = "#16c784", DOWN = "#ea3943", AMBER = "#f59e0b", DIM = "#94a3b8";
  var DAY = 86400000, NA = "Unavailable";

  function q(k) { return document.querySelector('[data-cg="' + k + '"]'); }
  function set(k, v, color) { var e = q(k); if (e) { e.textContent = v; e.style.color = color || ""; } }
  function has(v) { return typeof v === "number" && isFinite(v); }
  function tone(n) { return !has(n) || n === 0 ? "" : n > 0 ? UP : DOWN; }
  function day(d) { return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }); }
  function ago(s) { return !has(s) ? "recently" : s < 90 ? "just now" : s < 5400 ? Math.round(s / 60) + "m ago" : Math.round(s / 3600) + "h ago"; }
  function money(a) {
    a = Math.abs(a);
    return a >= 1e9 ? "$" + (a / 1e9).toFixed(2) + "B" : a >= 1e6 ? "$" + (a / 1e6).toFixed(1) + "M" : "$" + Math.round(a).toLocaleString("en-US");
  }
  function signedM(m) { return !has(m) ? NA : (m > 0 ? "+" : m < 0 ? "-" : "") + money(m * 1e6); }
  function badge(k, text, kind) {
    var e = q(k); if (!e) return;
    e.textContent = text; e.classList.toggle("is-stale", kind === "stale"); e.classList.toggle("is-down", kind === "down");
  }
  function blank(badgeKey, big, rows) {
    badge(badgeKey, "UNAVAILABLE", "down");
    set(big, "--");
    rows.forEach(function (k) { set(k, NA, DIM); });
  }

  /* ---------- Fear and Greed ---------- */
  function fng(p) {
    var d = p && p.data, h = (p && p.history) || [];
    if (!d || !has(d.value)) { set("fng-date", "No reading available"); q("fng-marker").style.display = "none"; return blank("ipc-live-fng", "fng-value", ["fng-class", "fng-trend", "fng-change"]); }
    var color = d.tone === "up" ? UP : d.tone === "down" ? DOWN : AMBER;
    var last = h.length ? Math.floor(h[h.length - 1].t / 86400) : null;
    var prev = h.filter(function (x) { return Math.floor(x.t / 86400) === last - 1; })[0];
    var current = last !== null && last >= Math.floor(Date.now() / DAY);
    q("fng-value").innerHTML = d.value + "<span> / 100</span>"; q("fng-value").style.color = color;
    var m = q("fng-marker"); m.style.display = ""; m.style.left = d.value + "%"; m.style.background = color;
    set("fng-date", last === null ? "Daily reading" : "Reading for " + day(last * DAY) + " (UTC)");
    set("fng-class", d.classification, color);
    set("fng-trend", d.trend);
    var diff = prev ? d.value - prev.v : null;
    set("fng-change", !has(diff) ? NA : diff === 0 ? "No change" : (diff > 0 ? "+" : "") + diff + (Math.abs(diff) === 1 ? " point" : " points"), has(diff) ? tone(diff) : DIM);
    if (current && p.status !== "stale") badge("ipc-live-fng", "DAILY"); else badge("ipc-live-fng", "DELAYED", "stale");
  }

  /* ---------- Funding ---------- */
  function rate(v) { var t = (v * 100).toFixed(4); return (t === "-0.0000" || t === "0.0000" ? "0.0000" : (v > 0 ? "+" : "") + t) + "%"; }
  function extreme(list, pick) {
    var v = pick.apply(null, list.map(function (e) { return e.rate8h; }));
    var names = list.filter(function (e) { return e.rate8h === v; }).map(function (e) { return e.name; });
    return { v: v, text: names[0] + (names.length > 1 ? " +" + (names.length - 1) : "") + " " + rate(v), title: names.join(", ") };
  }
  function funding(p) {
    var list = ((p && p.exchanges) || []).filter(function (e) { return has(e.rate8h); });
    var w = p && p.weighted && p.weighted.now;
    if (!list.length || !has(w)) { set("fr-note", "Weighted rate not available"); return blank("ipc-live-funding", "fr-rate", ["fr-high", "fr-low", "fr-pays"]); }
    q("fr-rate").innerHTML = rate(w) + "<span> / 8h</span>"; q("fr-rate").style.color = tone(w) || AMBER;
    set("fr-note", "Weighted over " + p.weighted.names.length + " exchanges · " + ago(p.ageSeconds));
    [["fr-high", Math.max], ["fr-low", Math.min]].forEach(function (x) {
      var e = extreme(list, x[1]); set(x[0], e.text, tone(e.v)); q(x[0]).title = e.title;
    });
    set("fr-pays", w > 0 ? "Longs pay shorts" : w < 0 ? "Shorts pay longs" : "Neither side");
    if (p.status === "stale") badge("ipc-live-funding", "DELAYED", "stale"); else badge("ipc-live-funding", "LIVE");
  }

  /* ---------- Open Interest ---------- */
  function oi(p) {
    var total = p && p.data && p.data.oiUsd;
    if (!has(total)) { set("oi-note", "No reading available"); return blank("ipc-live-oi", "oi-value", ["oi-change", "oi-activity", "oi-venues"]); }
    var c = window.CGOi.change(p.hourly, 24);
    set("oi-value", money(total));
    set("oi-note", "Updated " + ago(p.ageSeconds));
    set("oi-change", c ? (c.pct > 0 ? "+" : "") + c.pct.toFixed(1) + "%" : NA, c ? tone(c.pct) : DIM);
    // Same thresholds as the reading on the Open Interest page. It says nothing about long or short.
    set("oi-activity", !c ? NA : Math.abs(c.pct) < 1 ? "Little changed" : c.pct > 0 ? "Positions building" : "Positions closing", c ? "" : DIM);
    set("oi-venues", p.venues.length + " reporting");
    if (p.status === "stale" || p.ageSeconds > 2700) badge("ipc-live-oi", "DELAYED", "stale"); else badge("ipc-live-oi", "LIVE");
  }

  /* ---------- ETF Flows ---------- */
  function etf(p) {
    var m = p && p.available !== false && p.status !== "error" && p.metrics;
    if (!m) { set("etf-note", "No verified record available"); return blank("ipc-live-etf", "etf-flow", ["etf-dir", "etf-cum", "etf-aum"]); }
    var f = m.latestNetFlowM, reported = m.lastDate ? Date.parse(m.lastDate + "T00:00:00Z") : NaN;
    var big = q("etf-flow"); big.textContent = has(f) ? signedM(f) : "--"; big.style.color = tone(f) || AMBER;
    set("etf-note", "US spot Bitcoin ETFs · " + (isNaN(reported) ? "date unavailable" : "reported for " + day(reported)));
    set("etf-dir", !has(f) ? NA : f > 0 ? "Net inflow" : f < 0 ? "Net outflow" : "No net flow", has(f) ? tone(f) : DIM);
    set("etf-cum", signedM(m.cumNetInflowM), has(m.cumNetInflowM) ? "" : DIM);
    set("etf-aum", has(m.totalNetAssetsM) ? money(m.totalNetAssetsM * 1e6) : NA, has(m.totalNetAssetsM) ? "" : DIM);
    // A report more than 5 days old is late even allowing for weekends and holidays.
    var late = p.status === "stale" || !has(f) || !(Date.now() - reported <= 6 * DAY);
    if (late) badge("ipc-live-etf", "DELAYED", "stale"); else badge("ipc-live-etf", "DAILY");
  }

  function pull(url, fn) {
    fetch(url, { headers: { accept: "application/json" } })
      .then(function (r) { return r.json(); }).then(fn).catch(function () { fn(null); });
  }
  function load() {
    pull("/api/fear-greed", fng);
    pull("/api/funding-market", funding);
    pull("/api/oi-market", oi);
    pull("/api/etf-flows", etf);
  }
  if (document.readyState !== "loading") load();
  else document.addEventListener("DOMContentLoaded", load);
  setInterval(load, 300000);
})();
