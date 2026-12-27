/* CoinGyaan · /markets/stablecoins/ hydration from /api/stablecoins?history=1. */
(function () {
  "use strict";
  var API = "/api/stablecoins?history=1", DAY = 86400000;
  var COLOR = { total: "#2dd4bf", usdt: "#26a17b", usdc: "#3b82f6", other: "#a78bfa", btc: "#f59e0b" };
  var view = { "hero-view": "total", "hero-range": "0", "duel-range": "365" };
  var win = null;   // [first day, last day] once the slider is used, else the range buttons decide
  var showBtc = true;
  var P = null;

  function q(sel) { return document.querySelector('[data-cg="' + sel + '"]'); }
  function txt(sel, v, cls) { var el = q(sel); if (!el || v == null) return; el.textContent = v; if (cls !== undefined) el.className = cls; }
  function has(v) { return typeof v === "number" && isFinite(v); }
  function age(s) { return s == null || s < 60 ? "just now" : Math.round(s / 60) + "m ago"; }
  function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]; }); }
  // history values are in millions of US dollars
  function usd(m) {
    if (!has(m)) return "n/a";
    var a = Math.abs(m), s = m < 0 ? "-" : "";
    return a >= 1e6 ? s + "$" + (a / 1e6).toFixed(2) + "T" : a >= 1e3 ? s + "$" + (a / 1e3).toFixed(1) + "B" : s + "$" + Math.round(a) + "M";
  }
  function signed(m) { return !has(m) ? "n/a" : (m > 0 ? "+" : "") + usd(m); }
  function pct(v) { return !has(v) ? "n/a" : (v > 0 ? "+" : "") + v.toFixed(2) + "%"; }
  function tone(v) { return !has(v) || v === 0 ? "" : v > 0 ? "sc-up" : "sc-dn"; }
  function date(d, o) { return new Date(d * DAY).toLocaleDateString("en-GB", Object.assign({ timeZone: "UTC" }, o || { day: "numeric", month: "short", year: "numeric" })); }

  /* ---------- history helpers ---------- */
  function last() { return P.history.d.length - 1; }
  // value of a series exactly n days before the newest day, or null
  function ago(key, n) {
    var h = P.history, want = h.d[last()] - n;
    if (!h[key]) return null;
    for (var i = last(); i >= 0 && h.d[i] >= want; i--) if (h.d[i] === want) return h[key][i];
    return null;
  }
  function change(key, n) {
    var h = P.history, now = h[key] && h[key][last()], then = ago(key, n);
    return has(now) && has(then) && then > 0 ? { abs: now - then, pct: (now / then - 1) * 100, then: then } : null;
  }
  function since(range) {
    var h = P.history, from = range === "0" ? h.d[0] : h.d[last()] - Number(range), out = [];
    for (var i = 0; i < h.d.length; i++) if (h.d[i] >= from) out.push(i);
    return out;
  }

  /* ---------- charts, drawn at the box's own pixel size ---------- */
  function axisDate(d, span) { return date(d, span > 300 ? { month: "short", year: "numeric" } : { day: "numeric", month: "short" }); }
  function frame(box, days, min, max, fmt) {
    var W = box.clientWidth || 320, H = box.clientHeight || 260, L = 52, R = arguments[5] || 8, T = 8, B = 22;
    var d0 = days[0], d1 = days[days.length - 1], span = d1 - d0 || 1;
    var f = {
      W: W, H: H, L: L, R: R, T: T, B: B,
      x: function (d) { return L + (d - d0) / span * (W - L - R); },
      y: function (v) { return T + (1 - (v - min) / (max - min || 1)) * (H - T - B); },
      grid: ""
    };
    for (var g = 0; g <= 4; g++) {
      var v = min + (max - min) * g / 4, y = f.y(v).toFixed(1);
      f.grid += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y + '" y2="' + y + '" stroke="#1e2d45"/><text x="' + (L - 6) + '" y="' + (+y + 3) + '" text-anchor="end">' + fmt(v) + "</text>";
    }
    var n = W < 480 ? 3 : 5;
    for (var k = 0; k < n; k++) {
      var d = Math.round(d0 + span * k / (n - 1));
      f.grid += '<text x="' + f.x(d).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="' + (k === 0 ? "start" : k === n - 1 ? "end" : "middle") + '">' + axisDate(d, span) + "</text>";
    }
    return f;
  }
  function hover(box, f, days, lines) {
    var svg = box.querySelector("svg"), tip = document.createElement("div"), cross = svg.querySelector(".sc-cross");
    tip.className = "sc-tip"; tip.hidden = true; box.appendChild(tip);
    function move(e) {
      var px = e.clientX - svg.getBoundingClientRect().left, best = 0, gap = Infinity;
      for (var i = 0; i < days.length; i++) { var g = Math.abs(f.x(days[i]) - px); if (g < gap) { gap = g; best = i; } }
      var x = f.x(days[best]);
      cross.setAttribute("x1", x); cross.setAttribute("x2", x); cross.setAttribute("opacity", "1");
      tip.innerHTML = "<b>" + date(days[best]) + "</b>" + lines(best).join("<br>");
      tip.hidden = false;
      tip.style.left = Math.max(0, Math.min(box.clientWidth - tip.offsetWidth, x > box.clientWidth / 2 ? x - tip.offsetWidth - 10 : x + 10)) + "px";
    }
    function off() { tip.hidden = true; cross.setAttribute("opacity", "0"); }
    svg.addEventListener("pointermove", move); svg.addEventListener("pointerdown", move); svg.addEventListener("pointerleave", off);
  }
  function paint(box, f, marks, label) {
    box.innerHTML = '<svg viewBox="0 0 ' + f.W + " " + f.H + '" role="img" aria-label="' + label + '">' + f.grid + marks +
      '<line class="sc-cross cx" y1="' + f.T + '" y2="' + (f.H - f.B) + '" stroke="#94a3b8" stroke-dasharray="3 3" opacity="0"/></svg>';
  }
  function empty(sel, msg) { var b = q(sel); if (b) b.innerHTML = '<p class="sc-empty">' + msg + "</p>"; }
  function path(f, days, vals) { return days.map(function (d, i) { return (i ? "L" : "M") + f.x(d).toFixed(1) + " " + f.y(vals[i]).toFixed(1); }).join(""); }

  function btcUsd(v) { return "$" + (v >= 1000 ? (v / 1000).toFixed(v >= 1e5 ? 0 : 1) + "K" : Math.round(v)); }
  function heroDays() {
    if (!win) return since(view["hero-range"]);
    var h = P.history, out = [];
    for (var i = 0; i < h.d.length; i++) if (h.d[i] >= win[0] && h.d[i] <= win[1]) out.push(i);
    return out;
  }
  var shown = [];   // days on screen, for the snapshot

  function heroChart() {
    var box = q("hero-chart"), h = P.history, idx = heroDays();
    var split = view["hero-view"] === "split" && h.usdt && h.usdc;
    // USDC has no records before it launched, so it adds nothing to those days. Days with a gap are skipped.
    var first = split ? h.usdc.findIndex(has) : 0;
    var usdcAt = function (i) { return has(h.usdc[i]) ? h.usdc[i] : i < first ? 0 : null; };
    if (split) idx = idx.filter(function (i) { return has(h.usdt[i]) && usdcAt(i) !== null; });
    if (idx.length < 2) return empty("hero-chart", "History is not available for this range.");
    var days = idx.map(function (i) { return h.d[i]; }), total = idx.map(function (i) { return h.total[i]; });
    var max = Math.max.apply(null, total) * 1.06, low = Math.min.apply(null, total);
    var min = split || low < max * 0.45 ? 0 : Math.max(0, low - (max - low) * 0.6);
    var prices = h.btc ? idx.map(function (i) { return h.btc[i]; }) : [];
    var known = prices.filter(has), btc = showBtc && known.length > 1;
    var f = frame(box, days, min, max, usd, btc ? 46 : 8), marks = "", legend;
    if (split) {
      var usdt = idx.map(function (i) { return h.usdt[i]; }), pair = idx.map(function (i) { return h.usdt[i] + usdcAt(i); });
      var base = days.map(function () { return 0; });
      var area = function (top, bottom, c) {
        var back = days.map(function (d, i) { return "L" + f.x(days[days.length - 1 - i]).toFixed(1) + " " + f.y(bottom[days.length - 1 - i]).toFixed(1); }).join("");
        return '<path d="' + path(f, days, top) + back + 'Z" fill="' + c + '" fill-opacity=".5"/><path d="' + path(f, days, top) + '" fill="none" stroke="' + c + '" stroke-width="1.4"/>';
      };
      marks = area(usdt, base, COLOR.usdt) + area(pair, usdt, COLOR.usdc) + area(total, pair, COLOR.other);
      legend = [["USDT", COLOR.usdt], ["USDC", COLOR.usdc], ["All others", COLOR.other]];
    } else {
      marks = '<path d="' + path(f, days, total) + "L" + f.x(days[days.length - 1]) + " " + f.y(min) + "L" + f.x(days[0]) + " " + f.y(min) + 'Z" fill="' + COLOR.total + '" fill-opacity=".22"/><path d="' + path(f, days, total) + '" fill="none" stroke="' + COLOR.total + '" stroke-width="1.6"/>';
      legend = [["Total market cap", COLOR.total]];
    }
    if (btc) {
      var hi = Math.max.apply(null, known), lo = Math.min.apply(null, known), pad = (hi - lo) * 0.06 || hi * 0.02;
      var bot = Math.max(0, lo - pad), top = hi + pad;
      var by = function (v) { return f.T + (1 - (v - bot) / (top - bot)) * (f.H - f.T - f.B); };
      var d = "", pen = false;   // a day without a price leaves a gap
      days.forEach(function (day, k) {
        if (!has(prices[k])) { pen = false; return; }
        d += (pen ? "L" : "M") + f.x(day).toFixed(1) + " " + by(prices[k]).toFixed(1); pen = true;
      });
      marks += '<path d="' + d + '" fill="none" stroke="' + COLOR.btc + '" stroke-width="1.6" stroke-linejoin="round"/>';
      for (var g = 0; g <= 4; g++) {
        var v = bot + (top - bot) * g / 4;
        marks += '<text x="' + (f.W - f.R + 6) + '" y="' + (by(v) + 3).toFixed(1) + '" style="fill:' + COLOR.btc + '">' + btcUsd(v) + "</text>";
      }
    }
    var keys = legend.map(function (l) { return '<span><i style="background:' + l[1] + '"></i>' + l[0] + "</span>"; }).join("");
    if (known.length > 1) keys += '<button type="button" class="sc-btc' + (showBtc ? "" : " off") + '" aria-pressed="' + showBtc + '"><i style="background:' + COLOR.btc + '"></i>BTC price</button>';
    q("hero-legend").innerHTML = keys;
    if (btc) legend.push(["BTC price", COLOR.btc]);
    shown = { days: days, legend: legend };
    paint(box, f, marks, "Stablecoin market cap" + (btc ? " and Bitcoin price" : "") + " from " + date(days[0]) + " to " + date(days[days.length - 1]));
    hover(box, f, days, function (k) {
      var i = idx[k], out = ["Total " + usd(h.total[i])];
      if (split) out.push("USDT " + usd(h.usdt[i]), "USDC " + usd(usdcAt(i)), "All others " + usd(h.total[i] - h.usdt[i] - usdcAt(i)));
      if (btc) out.push("BTC " + (has(prices[k]) ? "$" + Math.round(prices[k]).toLocaleString("en-US") : "n/a"));
      return out;
    });
  }

  /* ---------- date slider ---------- */
  function span() {
    var h = P.history;
    if (win) return win;
    var i = since(view["hero-range"]);
    return [h.d[i[0]], h.d[last()]];
  }
  function brush() {
    var el = q("brush"), h = P && P.history;
    if (!el) return;
    el.hidden = !h;
    if (!h) return;
    var d0 = h.d[0], all = h.d[last()] - d0 || 1, max = Math.max.apply(null, h.total) || 1;
    q("brush-path").setAttribute("d", "M0 40" + h.d.map(function (d, i) { return "L" + ((d - d0) / all * 1000).toFixed(1) + " " + (40 - h.total[i] / max * 36).toFixed(1); }).join("") + "L1000 40Z");
    place();
  }
  function place() {
    var h = P.history, d0 = h.d[0], all = h.d[last()] - d0 || 1, s = span(), box = q("brush").querySelector(".sc-win");
    box.style.left = (s[0] - d0) / all * 100 + "%";
    box.style.width = (s[1] - s[0]) / all * 100 + "%";
    Array.prototype.forEach.call(box.children, function (handle, k) {
      handle.setAttribute("aria-valuemin", d0); handle.setAttribute("aria-valuemax", h.d[last()]);
      handle.setAttribute("aria-valuenow", s[k]); handle.setAttribute("aria-valuetext", date(s[k]));
    });
  }
  // keep at least 14 days on screen and stay inside the history
  function setWindow(a, b) {
    var h = P.history, d0 = h.d[0], d1 = h.d[last()], least = Math.min(14, d1 - d0);
    a = Math.max(d0, Math.min(Math.round(a), d1 - least));
    b = Math.min(d1, Math.max(Math.round(b), a + least));
    win = [a, b];
    Array.prototype.forEach.call(document.querySelectorAll('[data-seg="hero-range"] button'), function (x) { x.classList.remove("on"); });
    place(); heroChart();
  }
  function initBrush() {
    var el = q("brush");
    if (!el) return;
    var drag = null;
    el.addEventListener("pointerdown", function (e) {
      if (!P || !P.history) return;
      var h = P.history, r = el.getBoundingClientRect(), per = (h.d[last()] - h.d[0]) / r.width;
      var s = span().slice(), hit = e.target.getAttribute("data-h");
      var mode = hit !== null ? Number(hit) : e.target.classList.contains("sc-win") ? "move" : null;
      if (mode === null) {   // a click on the track moves the window there
        var mid = h.d[0] + (e.clientX - r.left) * per, half = (s[1] - s[0]) / 2;
        var a = Math.max(h.d[0], Math.min(mid - half, h.d[last()] - 2 * half));
        setWindow(a, a + 2 * half); s = span().slice(); mode = "move";
      }
      drag = { mode: mode, x: e.clientX, s: s, per: per };
      el.setPointerCapture(e.pointerId); e.preventDefault();
    });
    el.addEventListener("pointermove", function (e) {
      if (!drag) return;
      var move = (e.clientX - drag.x) * drag.per, s = drag.s;
      if (drag.mode === 0) setWindow(Math.min(s[0] + move, s[1] - 14), s[1]);
      else if (drag.mode === 1) setWindow(s[0], Math.max(s[1] + move, s[0] + 14));
      else {
        var h = P.history, len = s[1] - s[0], a = Math.max(h.d[0], Math.min(s[0] + move, h.d[last()] - len));
        setWindow(a, a + len);
      }
    });
    function end() { drag = null; }
    el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
    el.addEventListener("keydown", function (e) {
      var k = e.target.getAttribute("data-h"), dir = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
      if (k === null || !dir || !P || !P.history) return;
      var s = span().slice();
      s[k] += dir * (e.shiftKey ? 90 : 7);
      e.preventDefault(); setWindow(s[0], s[1]);
    });
    q("hero-legend").addEventListener("click", function (e) { if (e.target.closest(".sc-btc")) { showBtc = !showBtc; heroChart(); } });
  }

  /* ---------- chart snapshots, using the same camera menu as the Intelligence pages ---------- */
  function snapshot(sel, draw, height, info) {
    if (!P || !P.history || !window.CGSnap) return null;
    var host = q(sel), redraw = function () {
      // while exporting, the chart is drawn wide and at one height on every screen
      if (host.style.maxWidth === "none") host.style.height = height + "px";
      draw();
    };
    var chart = window.CGSnap.grab(host, redraw);
    if (!chart) return null;
    var out = info();
    out.chart = chart; out.stamp = "Data to " + date(P.history.d[last()]); out.source = "Source: DeFiLlama";
    return out;
  }
  function range(days) { return date(days[0]) + " to " + date(days[days.length - 1]); }
  function cameras() {
    if (!window.CGSnap) return;
    window.CGSnap.attach(q("hero-cam"), function () {
      return snapshot("hero-chart", heroChart, 440, function () {
        var btc = shown.legend.some(function (l) { return l[0] === "BTC price"; });
        return {
          file: "stablecoin-market-cap", title: "Total Stablecoin Market Cap" + (btc ? " and Bitcoin Price" : ""),
          timeframe: range(shown.days), legend: shown.legend.map(function (l) { return { label: l[0], color: l[1] }; }),
          share: "Total stablecoin market cap on CoinGyaan"
        };
      });
    });
    window.CGSnap.attach(q("month-cam"), function () {
      return snapshot("month-chart", monthChart, 360, function () {
        return {
          file: "stablecoin-monthly-change", title: "Stablecoin Supply: Monthly Change", timeframe: "Month end to month end. The newest bar is the month so far.",
          legend: [{ label: "Supply rose", color: "#22c55e" }, { label: "Supply fell", color: "#ef4444" }], share: "Monthly change in stablecoin supply on CoinGyaan"
        };
      });
    });
    window.CGSnap.attach(q("pair-cam"), function () {
      return snapshot("pair-chart", pairChart, 360, function () {
        var i = since(view["duel-range"]), h = P.history;
        return {
          file: "usdt-vs-usdc", title: "USDT vs USDC: USDT Portion of the Two Combined", timeframe: date(h.d[i[0]]) + " to " + date(h.d[last()]),
          legend: [{ label: "USDT portion", color: COLOR.usdt }], share: "USDT vs USDC on CoinGyaan"
        };
      });
    });
  }

  function monthChart() {
    var box = q("month-chart"), h = P.history, ends = [];
    for (var i = 0; i < h.d.length; i++) {
      var m = new Date(h.d[i] * DAY).toISOString().slice(0, 7);
      if (ends.length && ends[ends.length - 1].m === m) ends[ends.length - 1].i = i; else ends.push({ m: m, i: i });
    }
    var rows = ends.slice(1).map(function (e, k) { return { d: h.d[e.i], v: h.total[e.i] - h.total[ends[k].i] }; }).slice(box.clientWidth < 480 ? -12 : -24);
    if (rows.length < 2) return empty("month-chart", "History is not available.");
    var vals = rows.map(function (r) { return r.v; }), top = Math.max(0, Math.max.apply(null, vals)) * 1.1, bot = Math.min(0, Math.min.apply(null, vals)) * 1.1;
    var days = rows.map(function (r) { return r.d; });
    var W = box.clientWidth || 320, H = box.clientHeight || 200, L = 52, R = 8, T = 8, B = 22, step = (W - L - R) / rows.length;
    var y = function (v) { return T + (1 - (v - bot) / (top - bot || 1)) * (H - T - B); };
    var f = { W: W, H: H, T: T, B: B, x: function (d) { return L + (days.indexOf(d) + 0.5) * step; }, grid: "" };
    [bot, 0, top].forEach(function (v) {
      f.grid += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="#1e2d45"/><text x="' + (L - 6) + '" y="' + (y(v) + 3) + '" text-anchor="end">' + usd(v) + "</text>";
    });
    var every = Math.ceil(rows.length / Math.max(2, Math.floor((W - L) / 70)));
    rows.forEach(function (r, k) { if ((rows.length - 1 - k) % every === 0) f.grid += '<text x="' + (k === rows.length - 1 ? W - R : f.x(r.d)) + '" y="' + (H - 6) + '" text-anchor="' + (k === rows.length - 1 ? "end" : "middle") + '">' + date(r.d, { month: "short", year: "2-digit" }).replace(" ", " \u2019") + "</text>"; });
    var marks = rows.map(function (r) {
      return '<rect x="' + (f.x(r.d) - step * 0.34) + '" y="' + Math.min(y(r.v), y(0)) + '" width="' + (step * 0.68) + '" height="' + Math.max(1, Math.abs(y(r.v) - y(0))) + '" rx="2" fill="' + (r.v >= 0 ? "#22c55e" : "#ef4444") + '"/>';
    }).join("");
    paint(box, f, marks, "Monthly change in stablecoin market cap");
    hover(box, f, days, function (k) { return [signed(rows[k].v)]; });
  }

  function pairChart() {
    var box = q("pair-chart"), h = P.history, read = q("pair-read");
    if (!h.usdt || !h.usdc) { read.textContent = ""; return empty("pair-chart", "USDT and USDC history is not available right now."); }
    var share = function (i) { return h.usdt[i] / (h.usdt[i] + h.usdc[i]) * 100; };
    var idx = since(view["duel-range"]).filter(function (i) { return h.usdt[i] > 0 && h.usdc[i] > 0; });
    if (idx.length < 2) return empty("pair-chart", "History is not available for this range.");
    var days = idx.map(function (i) { return h.d[i]; }), vals = idx.map(share);
    var min = Math.max(0, Math.floor(Math.min.apply(null, vals) - 2)), max = Math.min(100, Math.ceil(Math.max.apply(null, vals) + 2));
    var f = frame(box, days, min, max, function (v) { return v.toFixed(0) + "%"; });
    paint(box, f, '<path d="' + path(f, days, vals) + '" fill="none" stroke="' + COLOR.usdt + '" stroke-width="2"/>', "USDT portion of USDT plus USDC");
    hover(box, f, days, function (k) { return ["USDT " + vals[k].toFixed(1) + "%", "USDC " + (100 - vals[k]).toFixed(1) + "%"]; });
    var a = vals[0], b = vals[vals.length - 1];
    read.textContent = "USDT made up " + a.toFixed(1) + "% of the pair on " + date(days[0]) + " and " + b.toFixed(1) + "% on " + date(days[days.length - 1]) + ".";
  }

  /* ---------- figures ---------- */
  function summary() {
    var d = P.data, h = P.history;
    txt("s-total", d.totalDisplay);
    var w = d.pctChange, d30 = h ? change("total", 30) : null;
    txt("s-note", !has(w) ? "Change over 7 days is not available right now." : d.supplyTrend === "Flat" ? "Supply barely moved over the last 7 days." : "Supply " + (w > 0 ? "grew" : "shrank") + " over the last 7 days.");
    txt("s-d7", pct(w), tone(w));
    txt("s-d30", d30 ? pct(d30.pct) : "n/a", tone(d30 && d30.pct));
    txt("s-flow", d.netFlowDisplay, tone(d.netFlow));
    txt("s-trend", d.supplyTrend);
    txt("s-leader", d.leaderDisplay);
    var tb = q("s-breakdown");
    tb.innerHTML = P.breakdown && P.breakdown.length ? P.breakdown.map(function (b) {
      return "<tr><td>" + esc(b.name) + ' <span class="ol-read">' + esc(b.symbol) + "</span></td><td>" + esc(b.circulatingDisplay) + "</td><td>" + b.share + "%</td></tr>";
    }).join("") : '<tr><td colspan="3" class="ol-empty">Breakdown unavailable right now.</td></tr>';
  }

  function longView() {
    var h = P.history, at = 0;
    h.total.forEach(function (v, i) { if (v > h.total[at]) at = i; });
    var gap = (h.total[last()] / h.total[at] - 1) * 100;
    txt("t-ath", usd(h.total[at])); txt("t-ath-date", date(h.d[at]));
    txt("t-gap", at === last() ? "At the high" : pct(gap), tone(gap));
    [[90, "t-d90"], [365, "t-d365"]].forEach(function (p) {
      var c = change("total", p[0]);
      txt(p[1], c ? signed(c.abs) : "n/a", tone(c && c.abs));
      txt(p[1] + "-p", c ? pct(c.pct) + " from " + usd(c.then) : "History not available");
    });
  }

  function duel() {
    var coin = {}, h = P.history;
    (P.breakdown || []).forEach(function (b) { coin[b.symbol] = b; });
    var t = coin.USDT, c = coin.USDC;
    [["usdt", t], ["usdc", c]].forEach(function (p) {
      txt(p[0] + "-cap", p[1] ? p[1].circulatingDisplay : "n/a");
      txt(p[0] + "-share", p[1] ? p[1].share + "% of all stablecoins" : "Share unavailable");
    });
    var bar = q("pair-bar");
    if (t && c) {
      var a = t.circulating / (t.circulating + c.circulating) * 100;
      bar.innerHTML = '<span style="width:' + a + "%;background:" + COLOR.usdt + '">USDT ' + a.toFixed(1) + '%</span><span style="width:' + (100 - a) + "%;background:" + COLOR.usdc + '">USDC ' + (100 - a).toFixed(1) + "%</span>";
      bar.setAttribute("aria-label", "Of the two combined, USDT holds " + a.toFixed(1) + "% and USDC holds " + (100 - a).toFixed(1) + "%");
    } else bar.innerHTML = "";

    var tb = q("cmp");
    if (!h) { tb.innerHTML = '<tr><td colspan="3" class="ol-empty">History is not available right now.</td></tr>'; return; }
    var cell = function (v, s) { return '<span class="' + tone(v) + '">' + s + "</span>"; };
    var rows = [7, 30, 365].map(function (n) {
      return [(n === 365 ? "1 year" : n + " day") + " supply change"].concat(["usdt", "usdc"].map(function (k) {
        var x = change(k, n); return x ? cell(x.abs, signed(x.abs) + "<br><small>" + pct(x.pct) + "</small>") : "n/a";
      }));
    });
    [30, 365].forEach(function (n) {
      rows.push(["Share of all stablecoins, " + (n === 365 ? "1 year" : n + " day") + " change"].concat(["usdt", "usdc"].map(function (k) {
        var now = h[k] && h[k][last()], then = ago(k, n), tot = ago("total", n);
        if (!has(now) || !has(then) || !(tot > 0)) return "n/a";
        var v = (now / h.total[last()] - then / tot) * 100;
        return cell(v, (v > 0 ? "+" : "") + v.toFixed(1) + "\u00a0pts");
      })));
    });
    tb.innerHTML = rows.map(function (r) { return "<tr><td>" + r.join("</td><td>") + "</td></tr>"; }).join("");
  }

  /* ---------- page ---------- */
  function charts() {
    if (!P) return;
    if (!P.history) {
      ["hero-chart", "month-chart", "pair-chart"].forEach(function (s) { empty(s, "History is not available right now."); });
      return;
    }
    heroChart(); brush(); monthChart(); pairChart();
  }
  function stamp(text) { var s = q("s-stamp"); if (s) s.innerHTML = '<i class="dot"></i>' + text; }
  function apply(p) {
    if (!p || !p.data) {
      if (P) return stamp("Delayed \u00b7 update failed");
      stamp("Live data unavailable");
      ["hero-chart", "month-chart", "pair-chart"].forEach(function (s) { empty(s, "Data is unavailable right now."); });
      return;
    }
    var h = p.history;
    P = p; P.history = h && h.d && h.d.length > 1 ? h : null;
    summary(); duel();
    if (P.history) longView();
    charts();
    stamp((p.status === "stale" ? "Delayed" : "Live") + " \u00b7 updated " + age(p.ageSeconds));
  }
  function load() {
    fetch(API, { headers: { accept: "application/json" } }).then(function (r) { return r.json(); }).then(apply, function () { apply(null); });
  }
  Array.prototype.forEach.call(document.querySelectorAll("[data-seg]"), function (g) {
    g.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      Array.prototype.forEach.call(g.children, function (x) { x.classList.toggle("on", x === b); });
      view[g.getAttribute("data-seg")] = b.getAttribute("data-v");
      if (g.getAttribute("data-seg") === "hero-range") win = null;
      charts();
    });
  });
  var width = window.innerWidth, timer;
  window.addEventListener("resize", function () {
    if (window.innerWidth === width) return;
    width = window.innerWidth; clearTimeout(timer); timer = setTimeout(charts, 150);
  });
  initBrush();
  cameras();
  load();
  setInterval(load, 300000);
})();
