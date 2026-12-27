/* CoinGyaan · /etf-flows/ hydration (SoSoValue-backed).
   Fills the overview cards, chart, asset and fund tables
   and CoinGyaan Intelligence. Calculations live in etf-view.js. Inline
   SVG charts. No data is fabricated: empty or missing inputs show a clear state. */
(function () {
  "use strict";
  var API = "/api/etf-flows";
  var GREEN = "#16c784", RED = "#ea3943", AMBER = "#f59e0b", GRID = "rgba(148,163,184,.18)", MUTE = "#94a3b8";
  var toneCls = { up: "st-green", down: "st-red", neutral: "st-amber" };
  var P = null;

  function q(sel) { return document.querySelector('[data-cg="' + sel + '"]'); }
  function txt(sel, v) { var el = q(sel); if (el) el.textContent = v == null ? "n/a" : v; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  function fmtM(m) { // m already in $ millions
    if (m == null || isNaN(m)) return "n/a";
    if (m === 0) return "$0";
    var s = m >= 0 ? "+" : "-", a = Math.abs(m);
    if (a >= 1000) return s + "$" + (a / 1000).toFixed(2) + "B";
    return s + "$" + a.toFixed(1) + "M";
  }
  function signColor(v) { return v == null ? MUTE : v > 0 ? GREEN : v < 0 ? RED : AMBER; }
  function setColored(sel, m) { var el = q(sel); if (el) { el.textContent = fmtM(m); el.style.color = signColor(m); } }

  function boot() {
    fetch(API).then(function (r) { return r.json(); }).then(function (p) {
      P = p;
      if (!p || p.available === false || p.status === "error" || !p.metrics) return empty(p);
      var prod = q("product"), emp = q("empty");
      if (prod) prod.hidden = false; if (emp) emp.hidden = true;
      render(p);
    }).catch(function () { empty(null); });
  }

  function empty(p) {
    var prod = q("product"), emp = q("empty");
    if (prod) prod.hidden = true;
    if (emp) { emp.hidden = false; emp.textContent = "ETF flow data is temporarily unavailable. Please check back shortly."; }
  }

  var E = window.CGEtf;
  var DASH = "\u2014";
  var NAMES = { BTC: "Bitcoin", ETH: "Ethereum", SOL: "Solana" };
  var ASSETS = ["BTC", "ETH", "SOL"];

  // Only assets with real records are returned. Nothing stands in for the others.
  function loadAssets(p) {
    var REF = window.CGEtfRef || {};
    return ASSETS.map(function (sym) {
      var a = sym === "BTC"
        ? { metrics: p.metrics, daily: p.daily, funds: p.concentration && p.concentration.funds, fetchedAt: p.asOf }
        : p.assets && p.assets[sym];
      if (!a || !a.metrics || !a.daily || !a.daily.length || a.available === false) return null;
      return {
        sym: sym, m: a.metrics, fetchedAt: a.fetchedAt,
        d7: E.windowSum(a.daily, 7), d30: E.windowSum(a.daily, 30),
        funds: (a.funds || []).map(function (f) {
          var r = REF[f.ticker] || {};
          return { ticker: f.ticker, name: f.name, asset: sym, type: "Spot", fee: has(r.fee) ? r.fee : null,
            launch: r.launch || null, price: f.price, volume: f.volume, aum: f.aum, day: f.day, cum: f.cum,
            date: snapDay(f.date) || null };
        })
      };
    }).filter(Boolean);
  }
  function missing(list) { return ASSETS.filter(function (s) { return !list.some(function (a) { return a.sym === s; }); }); }
  function joined(l) { return l.length > 1 ? l.slice(0, -1).join(", ") + " and " + l[l.length - 1] : l.join(""); }

  function has(v) { return typeof v === "number" && isFinite(v); }
  function money(m) { return has(m) ? fmtM(m) : DASH; }                // signed flow, $m
  function size(m) { return has(m) ? fmtM(m).replace(/^\+/, "") : DASH; } // level, $m
  function flowUsd(u) { return has(u) ? (u === 0 ? "$0" : money(u / 1e6)) : DASH; }
  function tone(v) { return !has(v) || v === 0 ? "" : v > 0 ? "up" : "dn"; }
  function span(v, text) { return '<span class="' + tone(v) + '">' + text + "</span>"; }
  function flow(sel, m) { var el = q(sel); if (el) { el.textContent = money(m); el.className = (el.className.replace(/ ?\b(up|dn)\b/g, "") + " " + tone(m)).trim(); } }
  // Longer windows say why they are empty and fill in once the records exist.
  function longFlow(sel, m) {
    var el = q(sel); if (!el) return;
    el.classList.toggle("etfx-building", !has(m));
    flow(sel, m);
    if (!has(m)) el.textContent = "Building history";
  }
  function shortDate(d) { return new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }); }
  function longDate(d) { return new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }); }
  function snapDay(v) { if (v == null) return null; var d = new Date(typeof v === "number" || /^\d+$/.test(v) ? Number(v) : v); return isNaN(d) ? null : d.toISOString().slice(0, 10); }

  function render(p) {
    var m = p.metrics, daily = p.daily || [];
    var funds = (p.concentration && p.concentration.funds) || [];
    var top = funds[0];
    var w = {
      d1: m.flow1dM, d7: E.windowSum(daily, 7), d30: E.windowSum(daily, 30),
      d90: E.windowSum(daily, 90), d200: E.windowSum(daily, 200),
      prev7: E.windowSum(daily, 7, 1)
    };
    var reading = E.demandReading(w.d1, w.d7, w.d30);

    var stamp = q("stamp");
    if (stamp) stamp.innerHTML = '<i class="dot"></i>' + (p.status === "stale" ? "Delayed" : "Live") + " \u00b7 updated " + age(p.ageSeconds);

    // Latest net flow card
    flow("m-latest", m.latestNetFlowM);
    txt("m-latest-date", longDate(m.lastDate));
    ["1d", "7d", "30d"].forEach(function (k) { flow("m-" + k, w["d" + k.replace("d", "")]); });
    ["90d", "200d"].forEach(function (k) { longFlow("m-" + k, w["d" + k.replace("d", "")]); });
    flow("m-cum", m.cumNetInflowM);
    txt("m-aum", size(m.totalNetAssetsM));
    var held = daily.length + " trading days of history, " + shortDate(daily[0].date) + " to " + longDate(m.lastDate);
    txt("flow-foot", (w.d90 == null || w.d200 == null ? "Building history means there are not yet enough daily records: " + held + ". " : "") +
      "Fetched " + new Date(p.asOf).toISOString().slice(0, 16).replace("T", " ") + " UTC.");

    // Institutional demand card
    var dr = q("dem-read");
    if (dr) { dr.textContent = reading; dr.className = "etfx-r-" + reading.split(" ")[0].toLowerCase(); }
    flow("dem-cum", m.cumNetInflowM);
    txt("dem-aum", size(m.totalNetAssetsM));
    txt("dem-top", top && has(top.aumSharePct) ? top.ticker + " \u00b7 " + top.aumSharePct + "% of assets" : DASH);
    var obs = [];
    if (has(w.d30)) obs.push("Over 30 days, funds saw a net " + (w.d30 < 0 ? "outflow" : "inflow") + " of " + size(Math.abs(w.d30)) + ".");
    if (has(w.d7) && has(w.prev7)) obs.push("The last 7 days netted " + money(w.d7) + " against " + money(w.prev7) + " in the 7 days before.");
    if (has(w.d1)) obs.push("The latest reported day was a net " + (w.d1 < 0 ? "outflow" : w.d1 > 0 ? "inflow" : "change") + " of " + size(Math.abs(w.d1)) + ".");
    var ob = q("dem-obs");
    if (ob) ob.innerHTML = obs.length ? obs.map(function (o) { return "<li>" + esc(o) + "</li>"; }).join("") : "<li>Insufficient Data</li>";

    var assets = loadAssets(p);
    renderAsset(p, assets);
    renderFunds(assets);
    renderChart(daily);
    renderIntel(w, funds);

    // Price overlay is shown only when the price series actually arrived.
    var sec = q("cmp-sec");
    if (sec && p.price && p.price.length) {
      sec.hidden = false;
      // The overlay is optional, so a fault here must never blank the page.
      try { initRange("range-cmp", "chart-cmp", 90, function (n) { dualChart(q("chart-cmp"), sliceN(daily, n), sliceN(p.price, n)); }); }
      catch (e) { sec.hidden = true; }
    }
  }

  function sliceN(arr, n) { if (!arr || !arr.length) return []; if (n === "all" || n >= arr.length) return arr.slice(); return arr.slice(arr.length - n); }

  function initRange(rangeSel, chartSel, def, draw) {
    var wrap = q(rangeSel); if (!wrap) { draw(def); return; }
    function pick(n, btn) {
      var kids = wrap.querySelectorAll("button");
      for (var i = 0; i < kids.length; i++) kids[i].classList.remove("on");
      if (btn) btn.classList.add("on");
      draw(n === "all" ? "all" : parseInt(n, 10));
    }
    wrap.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      pick(b.getAttribute("data-range"), b);
    });
    draw(def);
  }

  function bar(v, max) {
    var pct = max ? Math.min(50, Math.abs(v) / max * 50) : 0;
    return '<i class="etfx-axis"><i class="' + tone(v) + '" style="width:' + pct.toFixed(1) + "%;" + (v < 0 ? "right:50%" : "left:50%") + '"></i></i>';
  }

  function renderAsset(p, assets) {
    var date = p.metrics.lastDate, gone = missing(assets);
    txt("asset-date", "Report date " + longDate(date));
    var af = q("asset-flows");
    if (af) af.innerHTML = assets.map(function (a) {
      var d1 = a.m.flow1dM;
      return '<div class="etfx-row"><b class="etfx-tk">' + a.sym + '</b><span class="etfx-mid">7 days ' + span(a.d7, money(a.d7)) +
        (a.m.lastDate === date ? "" : " \u00b7 " + shortDate(a.m.lastDate)) + "</span>" +
        '<b class="' + tone(d1) + '">' + money(d1) + "</b>" + bar(d1 || 0, Math.max(Math.abs(d1 || 0), Math.abs(a.d7 || 0))) + "</div>";
    }).join("");
    txt("asset-missing", gone.length ? "No verified records yet for " + joined(gone) + "." : "");

    // Movers only compare funds reporting for the same day.
    var same = [];
    assets.forEach(function (a) { if (a.m.lastDate === date) same = same.concat(a.funds); });
    var mv = E.dayMovers(same).movers.slice(0, 6), mx = mv.length ? Math.abs(mv[0].day) : 0;
    var el = q("movers");
    if (el) el.innerHTML = mv.length ? mv.map(function (f) {
      return '<div class="etfx-row"><b class="etfx-tk">' + esc(f.ticker) + '</b><span class="etfx-mid">' + esc(f.name) + " \u00b7 " + f.asset + "</span>" +
        '<b class="' + tone(f.day) + '">' + flowUsd(f.day) + "</b>" + bar(f.day, mx) + "</div>";
    }).join("") : '<p class="etf-na">No fund reported a flow for this day.</p>';

    // Share of assets is only meaningful across two or more assets on one date.
    var comparable = assets.filter(function (a) { return a.m.lastDate === date && has(a.m.totalNetAssetsM); });
    var total = comparable.reduce(function (s, a) { return s + a.m.totalNetAssetsM; }, 0);
    var ab = q("asset-body");
    if (ab) ab.innerHTML = ASSETS.map(function (sym) {
      var a = assets.filter(function (x) { return x.sym === sym; })[0];
      var label = "<tr><td><b>" + NAMES[sym] + '</b> <span class="etfx-dim">' + sym + "</span></td>";
      if (!a) return label + '<td colspan="12" class="etfx-dim">No verified records yet</td></tr>';
      var lead = a.funds.slice().sort(function (x, y) { return (y.aum || 0) - (x.aum || 0); })[0];
      var share = comparable.length > 1 && comparable.indexOf(a) >= 0 && total ? (a.m.totalNetAssetsM / total * 100).toFixed(1) + "%" : DASH;
      return label + "<td>" + shortDate(a.m.lastDate) + "</td>" + td(a.funds.length || DASH) + td(span(a.m.flow1dM, money(a.m.flow1dM))) +
        td(span(a.d7, money(a.d7))) + td(span(a.d30, money(a.d30))) + td(span(a.m.cumNetInflowM, money(a.m.cumNetInflowM))) +
        td(size(a.m.totalNetAssetsM)) + td(share) + td(DASH) + td(DASH) + "<td>" + (lead ? esc(lead.ticker) : DASH) + "</td></tr>";
    }).join("");
    txt("share-note", comparable.length > 1
      ? "Share is of the combined assets of " + joined(comparable.map(function (a) { return a.sym; })) + "."
      : "Share needs at least two assets with records for the same date.");
  }
  function td(v) { return '<td class="r">' + v + "</td>"; }

  // Fund table: sortable and searchable. Missing fields show a dash.
  var COLS = [
    ["ticker", "Ticker"], ["name", "Fund name / issuer"], ["asset", "Asset"], ["type", "Type"],
    ["fee", "Expense ratio", 1], ["price", "ETF price", 1], ["volume", "Daily volume", 1], ["aum", "AUM", 1],
    ["day", "Latest daily flow", 1], ["cum", "Cumulative flow", 1], ["launch", "Launch date"]
  ];
  function renderFunds(assets) {
    var rows = [];
    assets.forEach(function (a) { rows = rows.concat(a.funds); });
    var gone = missing(assets);
    var state = { key: "aum", dir: -1, asset: "All", q: "" };
    var head = q("fund-head"), body = q("lb-body"), note = q("fund-note");
    function cell(r, k) {
      var v = r[k];
      if (k === "fee") return has(v) ? (v * 100).toFixed(2) + "%" : DASH;
      if (k === "price") return has(v) ? "$" + v.toFixed(2) : DASH;
      if (k === "volume" || k === "aum") return has(v) ? size(v / 1e6) : DASH;
      if (k === "day" || k === "cum") return span(v, flowUsd(v));
      if (k === "launch") return v ? longDate(v) : DASH;
      return v == null ? DASH : esc(v);
    }
    function draw() {
      var list = rows.filter(function (r) {
        return (state.asset === "All" || r.asset === state.asset) &&
          (!state.q || (r.ticker + " " + r.name).toLowerCase().indexOf(state.q) >= 0);
      }).sort(function (a, b) {
        var x = a[state.key], y = b[state.key];
        if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1; // missing values last
        return (typeof x === "string" ? x.localeCompare(y) : x - y) * state.dir;
      });
      head.innerHTML = COLS.map(function (c) {
        var on = c[0] === state.key;
        return "<th" + (c[2] ? ' class="r"' : "") + (on ? ' aria-sort="' + (state.dir > 0 ? "ascending" : "descending") + '"' : "") +
          '><button type="button" data-sort="' + c[0] + '">' + c[1] + (on ? (state.dir > 0 ? " \u2191" : " \u2193") : "") + "</button></th>";
      }).join("");
      var empty = gone.indexOf(state.asset) >= 0 ? "No verified " + state.asset + " fund records yet."
        : rows.length ? "No fund matches that search." : "Per fund data unavailable right now.";
      body.innerHTML = list.length ? list.map(function (r) {
        return "<tr>" + COLS.map(function (c) { return "<td" + (c[2] ? ' class="r"' : "") + ">" + cell(r, c[0]) + "</td>"; }).join("") + "</tr>";
      }).join("") : '<tr><td colspan="11" class="etf-na">' + empty + "</td></tr>";
    }
    if (!head || !body) return;
    head.onclick = function (e) {
      var b = e.target.closest("button"); if (!b) return;
      var k = b.getAttribute("data-sort");
      if (k === state.key) state.dir = -state.dir; else { state.key = k; state.dir = /ticker|name|asset|type/.test(k) ? 1 : -1; }
      draw();
    };
    var sb = q("search");
    if (sb) sb.oninput = function () { state.q = sb.value.trim().toLowerCase(); draw(); };
    var fl = q("filters");
    if (fl) fl.onclick = function (e) {
      var b = e.target.closest("button"); if (!b) return;
      state.asset = b.getAttribute("data-asset");
      [].forEach.call(fl.children, function (c) { c.classList.toggle("on", c === b); });
      draw();
    };
    var parts = [rows.length + " funds."];
    assets.forEach(function (a) {
      parts.push(a.sym + ": report date " + longDate(a.m.lastDate) + (a.fetchedAt ? ", fetched " + new Date(a.fetchedAt).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "") + ".");
      var odd = a.funds.filter(function (f) { return f.date && f.date !== a.m.lastDate; });
      if (odd.length) parts.push("Different report date: " + odd.map(function (f) { return f.ticker + " (" + f.date + ")"; }).join(", ") + ".");
    });
    if (gone.length) parts.push("No verified records yet for " + joined(gone) + ".");
    var bare = assets.filter(function (a) { return a.funds.length && !a.funds.some(function (f) { return has(f.price) || has(f.volume); }); })
      .map(function (a) { return a.sym; });
    if (bare.length) parts.push("ETF price and daily volume for " + joined(bare) + " funds are not in the stored data yet.");
    if (note) note.textContent = parts.join(" ");
    txt("scope", "US spot " + joined(assets.map(function (a) { return NAMES[a.sym]; })) + " ETFs.");
    draw();
  }

  // Main chart, drawn at the real pixel width so labels stay readable on phones.
  var view = "daily", range = "1M", chartDaily = [];
  var VIEWS = {
    daily: function () { return true; },
    asset: function () { return false; }, // needs a second asset
    cum: function (d) { return d.filter(function (r) { return has(r.cumM); }).length > 1; },
    aum: function (d) { return d.filter(function (r) { return has(r.aumM); }).length > 1; }
  };
  var WHY = { asset: "This chart shows Bitcoin only", cum: "No cumulative series", aum: "Daily asset values are not in the stored data yet" };

  var SPAN = { "1M": "1 month", "3M": "3 months", "6M": "6 months", "1Y": "1 year" };
  function whyOff(k, daily) {
    return (k === "All" ? "Needs records back to the ETF launch." : "Needs " + SPAN[k] + " of daily records.") +
      " Records held start " + longDate(daily[0].date) + ".";
  }

  function renderChart(daily) {
    chartDaily = daily;
    var vw = q("views"), rg = q("ranges");
    function sync() {
      [].forEach.call(vw.children, function (b) {
        var k = b.getAttribute("data-view"), ok = VIEWS[k](daily);
        b.disabled = !ok; b.title = ok ? "" : WHY[k]; b.classList.toggle("on", k === view);
      });
      [].forEach.call(rg.children, function (b) {
        var k = b.getAttribute("data-range"), ok = E.rangeAvailable(daily, k);
        b.disabled = !ok; b.title = ok ? "" : whyOff(k, daily); b.classList.toggle("on", ok && k === range);
      });
      drawMain();
    }
    vw.onclick = function (e) { var b = e.target.closest("button"); if (!b || b.disabled) return; view = b.getAttribute("data-view"); sync(); };
    rg.onclick = function (e) { var b = e.target.closest("button"); if (!b || b.disabled) return; range = b.getAttribute("data-range"); sync(); };
    var t; window.addEventListener("resize", function () { clearTimeout(t); t = setTimeout(drawMain, 150); });
    sync();
    var off = ["1M", "3M", "6M", "1Y"].filter(function (k) { return !E.rangeAvailable(daily, k); });
    txt("coverage", "History available: " + daily.length + " trading days, " + longDate(daily[0].date) + " to " + longDate(daily[daily.length - 1].date) + "." +
      (off.length ? " Greyed periods (" + off.join(", ") + ") switch on once enough daily records have built up." : "") +
      (E.rangeAvailable(daily, "All") ? "" : " All stays off until records reach back to the ETF launch.") + " Nothing is filled in.");
  }

  function nice(max) { var p = Math.pow(10, Math.floor(Math.log(max) / Math.LN10)), n = max / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 4 ? 4 : 10) * p; }
  function axisLabel(v) { var a = Math.abs(v); return (v < 0 ? "-" : "") + "$" + (a >= 1000 ? +(a / 1000).toFixed(1) + "B" : Math.round(a) + "M"); }

  function drawMain() {
    var host = q("chart-main"); if (!host || !host.clientWidth) return;
    // If the range in use is not covered, show every record held and say so.
    var rows = E.rangeAvailable(chartDaily, range) ? E.rangeRows(chartDaily, range) : chartDaily.slice();
    var key = view === "cum" ? "cumM" : view === "aum" ? "aumM" : "netM";
    var vals = rows.map(function (r) { return r[key]; }).filter(has);
    if (!vals.length) { host.innerHTML = na(); return; }
    var W = host.clientWidth, H = W < 480 ? 240 : 330, L = 4, R = 52, T = 10, B = 24, pw = W - L - R, ph = H - T - B;
    var lo, hi, ticks;
    if (view === "daily") {
      hi = nice(Math.max.apply(null, vals.map(Math.abs)) || 1); lo = -hi; ticks = [hi, hi / 2, 0, -hi / 2, lo];
    } else {
      var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals), pad = (max - min) * 0.1 || 1;
      lo = min - pad; hi = max + pad; ticks = [0, 1, 2, 3, 4].map(function (i) { return lo + (hi - lo) * i / 4; });
    }
    function y(v) { return T + (hi - v) / (hi - lo) * ph; }
    var slot = pw / rows.length, bw = Math.max(1, Math.min(28, slot * 0.66));
    var out = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Bitcoin ETF ' + (view === "daily" ? "daily net flows" : view === "cum" ? "cumulative net flows" : "total net assets") + '">';
    ticks.forEach(function (v) {
      out += '<line x1="' + L + '" x2="' + (L + pw) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '" class="' + (view === "daily" && v === 0 ? "etfx-zero" : "etfx-grid") + '"/>' +
        '<text x="' + (W - 2) + '" y="' + (y(v) + 3.5).toFixed(1) + '" text-anchor="end">' + axisLabel(v) + "</text>";
    });
    if (view === "daily") {
      rows.forEach(function (r, i) {
        if (!has(r.netM)) return; // a gap stays a gap
        var h = Math.max(1, Math.abs(y(r.netM) - y(0)));
        out += '<rect x="' + (L + i * slot + (slot - bw) / 2).toFixed(1) + '" y="' + (r.netM >= 0 ? y(0) - h : y(0)).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" class="' + (r.netM >= 0 ? "up" : "dn") + '"/>';
      });
    } else {
      var seg = "", path = "";
      rows.forEach(function (r, i) {
        if (!has(r[key])) { seg = ""; return; }
        seg = seg ? "L" : "M";
        path += seg + (L + i * slot + slot / 2).toFixed(1) + " " + y(r[key]).toFixed(1);
      });
      out += '<path d="' + path + '" class="etfx-line"/>';
    }
    var step = Math.ceil(rows.length / Math.max(2, Math.floor(pw / 76)));
    for (var i = 0; i < rows.length; i += step) out += '<text x="' + (i ? L + i * slot + slot / 2 : L).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="' + (i ? "middle" : "start") + '">' + shortDate(rows[i].date) + "</text>";
    rows.forEach(function (r, i) { out += '<rect class="etfx-hit" data-i="' + i + '" x="' + (L + i * slot).toFixed(1) + '" y="' + T + '" width="' + slot.toFixed(1) + '" height="' + ph + '"/>'; });
    host.innerHTML = out + "</svg>";

    function read(r) {
      var el = q("readout"); if (!el) return;
      el.innerHTML = longDate(r.date) + " \u00b7 " + (view === "daily" ? "net flow " + span(r.netM, money(r.netM)) : view === "cum" ? "cumulative " + money(r.cumM) : "total assets " + size(r.aumM));
    }
    read(rows[rows.length - 1]);
    host.onpointermove = host.onclick = function (e) { var i = e.target.getAttribute && e.target.getAttribute("data-i"); if (i != null) read(rows[+i]); };

    var s = E.rangeStats(rows), st = q("stats");
    if (st && s) st.innerHTML = [
      ["Net flow, shown period", span(s.total, money(s.total))],
      ["Inflow / outflow days", '<span class="up">' + s.up + '</span> / <span class="dn">' + s.down + "</span>"],
      [s.high ? "Biggest inflow, " + shortDate(s.high.date) : "Biggest inflow", s.high ? span(1, money(s.high.netM)) : "None"],
      [s.low ? "Biggest outflow, " + shortDate(s.low.date) : "Biggest outflow", s.low ? span(-1, money(s.low.netM)) : "None"],
      ["Average day", span(s.average, money(s.average))]
    ].map(function (x) { return "<div><span>" + x[0] + "</span><b>" + x[1] + "</b></div>"; }).join("");
  }

  // Short answers in words. The figures themselves are in the cards and tables.
  function renderIntel(w, funds) {
    var c = E.dayMovers(funds), none = "Insufficient Data";
    function dir(v) { return v > 0 ? "inflows" : v < 0 ? "outflows" : "flat"; }
    function block(title, observed, reading) {
      return '<article><h3>' + title + '</h3><p><span>Observed</span>' + observed + "</p><p><span>Interpretation</span>" + reading + "</p></article>";
    }
    var trend = [none, none];
    if (has(w.d7) && has(w.d30)) {
      trend[0] = "Net " + dir(w.d7) + " over 7 days and net " + dir(w.d30) + " over 30 days.";
      trend[1] = w.d7 < 0 && w.d30 < 0 ? "Money has been leaving on both time frames." + (w.d1 > 0 ? " One positive day has not changed that." : "")
        : w.d7 > 0 && w.d30 > 0 ? "Money has been arriving on both time frames."
        : "The short and longer term disagree, so the trend is not settled.";
    }
    var force = [none, none];
    if (has(w.d7) && has(w.prev7)) {
      var up = w.d7 > w.prev7, same = w.d7 === w.prev7;
      force[0] = same ? "The last 7 days match the 7 before." : "The last 7 days were " + (up ? "stronger" : "weaker") + " than the 7 before.";
      force[1] = same ? "Demand is unchanged." : up
        ? (w.d7 < 0 ? "Selling has eased, but demand has not turned positive." : "Demand is strengthening.")
        : (w.d7 > 0 ? "Demand is still positive but cooling." : "Demand is weakening.");
    }
    var conc = [none, none];
    if (c.gross && c.movers.length) {
      var few = c.movers.length <= 3;
      conc[0] = few ? "Only " + c.movers.length + " of " + funds.length + " funds moved money on the latest day."
        : "The three largest moves were " + Math.round(c.top3SharePct) + "% of all money moved on the latest day.";
      conc[1] = few || c.top3SharePct > 50 ? "A few funds are driving the daily number, so it says less about broad demand." : "Activity was spread across funds.";
    }
    var big = [none, none];
    if (has(w.d30) && has(w.d7)) {
      var cumPositive = P.metrics.cumNetInflowM > 0;
      big[0] = "Cumulative flows since launch are " + (cumPositive ? "still positive" : "negative") + " while the last 30 days show net " + dir(w.d30) + ".";
      big[1] = w.d30 < 0 && cumPositive
        ? "This looks like a pullback within a larger record of net buying. A positive 7 day total would be the first sign of recovery."
        : w.d30 > 0 ? "Recent activity is adding to the longer record. A negative 7 day total would be the first sign of cooling." : "The data does not point clearly either way.";
    }
    var el = q("intel");
    if (el) el.innerHTML = block("Recent trend", trend[0], trend[1]) + block("Strengthening or weakening", force[0], force[1]) +
      block("Concentration", conc[0], conc[1]) + block("What the data suggests", big[0], big[1]) +
      '<p class="etf-note etfx-wide">Bitcoin ETF flows only. They do not on their own determine where the price goes.</p>';
  }

  function svgEl(w, h) { return '<svg viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" role="img">'; }

  function dualChart(host, daily, price) {
    if (!host) return;
    if (!daily.length) { host.innerHTML = na(); return; }
    var W = 760, H = 240, padX = 10;
    var priceBandT = 12, priceBandH = 110, flowTop = 140, flowH = 74, flowMid = flowTop + flowH / 2, padB = 24;
    // price line
    var pv = price.filter(function (p) { return p.close != null; });
    var priceLine = "", priceLbl = "";
    if (pv.length >= 2) {
      var vals = pv.map(function (p) { return p.close; });
      var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals), span = (max - min) || 1;
      priceLine = '<polyline fill="none" stroke="' + AMBER + '" stroke-width="2" points="' + pv.map(function (p, i) {
        var x = padX + (i / (pv.length - 1)) * (W - 2 * padX);
        var y = priceBandT + (1 - (p.close - min) / span) * priceBandH;
        return x.toFixed(1) + "," + y.toFixed(1);
      }).join(" ") + '"/>';
      priceLbl = '<text x="' + padX + '" y="' + (priceBandT + 10) + '" fill="' + MUTE + '" font-size="11">Price $' + Math.round(max).toLocaleString() + '</text>';
    }
    // flow bars
    var maxAbs = 1; daily.forEach(function (p) { maxAbs = Math.max(maxAbs, Math.abs(p.netM || 0)); });
    var slot = (W - 2 * padX) / daily.length, bw = Math.max(1, slot * 0.6);
    var bars = daily.map(function (p, i) {
      var v = p.netM || 0, h = Math.abs(v) / maxAbs * (flowH / 2);
      var x = padX + i * slot + (slot - bw) / 2, y = v >= 0 ? flowMid - h : flowMid;
      return '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(0.6, h).toFixed(1) + '" fill="' + (v >= 0 ? GREEN : RED) + '"><title>' + p.date + ": " + fmtM(v) + '</title></rect>';
    }).join("");
    host.innerHTML = svgEl(W, H) + priceLine + priceLbl +
      '<line x1="' + padX + '" y1="' + flowMid + '" x2="' + (W - padX) + '" y2="' + flowMid + '" stroke="' + GRID + '" stroke-width="1"/>' +
      '<text x="' + padX + '" y="' + (flowTop - 4) + '" fill="' + MUTE + '" font-size="11">Daily net flow</text>' +
      bars + axis(daily, W, H, padX, padB) + '</svg>';
  }

  function axis(pts, W, H, padX, padB) {
    if (!pts.length) return "";
    var first = pts[0].date, last = pts[pts.length - 1].date;
    return '<text x="' + padX + '" y="' + (H - 6) + '" fill="' + MUTE + '" font-size="10">' + first + '</text>' +
      '<text x="' + (W - padX) + '" y="' + (H - 6) + '" text-anchor="end" fill="' + MUTE + '" font-size="10">' + last + '</text>';
  }

  /* ---- chart snapshot: reads what each chart is showing ---- */
  function fetched() { var t = Date.parse(P.asOf); return isFinite(t) ? " · fetched " + new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC" : ""; }
  // Legend colours are read from the bars as drawn, so they always match the chart.
  function barColor(cls, other) { var r = document.querySelector('[data-cg="chart-main"] rect.' + cls); return r ? window.getComputedStyle(r).fill : other; }
  function snapMain() {
    if (!P || !chartDaily.length) return null;
    var ok = E.rangeAvailable(chartDaily, range), rows = ok ? E.rangeRows(chartDaily, range) : chartDaily;
    var title = view === "cum" ? "Bitcoin ETF Cumulative Net Flows" : view === "aum" ? "Bitcoin ETF Total Net Assets" : "Bitcoin ETF Daily Net Flows";
    var label = ok ? (range === "All" ? "All history" : range + " view") : "All records held";
    return {
      title: title,
      timeframe: label + ", " + longDate(rows[0].date) + " to " + longDate(rows[rows.length - 1].date),
      stamp: "Report date " + longDate(rows[rows.length - 1].date) + fetched(),
      source: "US spot Bitcoin ETFs by reporting day. " + rows.length + " trading days shown. Nothing is filled in.",
      legend: view === "daily" ? [{ label: "Net inflow", color: barColor("up", GREEN) }, { label: "Net outflow", color: barColor("dn", RED) }] : [{ label: view === "cum" ? "Cumulative net flow" : "Total net assets", color: "#60a5fa" }],
      file: "bitcoin-etf-" + (view === "daily" ? "net-flows" : view === "cum" ? "cumulative-flows" : "net-assets") + "-" + (ok ? range.toLowerCase() : "all"),
      share: title + " (" + label + ") on CoinGyaan",
      chart: window.CGSnap.grab(q("chart-main"), drawMain, mainAxis(rows))
    };
  }
  // Chart labels are short dates of rows, in order. Each is rewritten from the row it names.
  function mainAxis(rows) {
    var from = Date.parse(rows[0].date), to = Date.parse(rows[rows.length - 1].date), next = 0;
    return function (i, n, text) {
      for (var k = next; k < rows.length; k++) if (shortDate(rows[k].date) === text) { next = k + 1; return window.CGSnap.axisDate(Date.parse(rows[k].date), from, to); }
      return text;
    };
  }
  function snapCompare() {
    var btn = q("range-cmp") && q("range-cmp").querySelector("button.on");
    if (!P || !btn || !P.price || !P.price.length) return null;
    var key = btn.getAttribute("data-range"), n = key === "all" ? "all" : parseInt(key, 10);
    var rows = sliceN(P.daily || [], n);
    // Exported only when a genuine price series covers the period on screen.
    var priced = sliceN(P.price, n).filter(function (x) { return has(x.close); });
    if (!rows.length || priced.length < 2) return null;
    var label = btn.textContent.trim() + " view";
    return {
      title: "Bitcoin ETF Flows vs Bitcoin Price",
      timeframe: label + ", " + longDate(rows[0].date) + " to " + longDate(rows[rows.length - 1].date),
      stamp: "Report date " + longDate(rows[rows.length - 1].date) + fetched(),
      source: "US spot Bitcoin ETFs by reporting day. " + rows.length + " trading days of flows and " + priced.length + " price readings. Price sits above, daily flows below. Shown together for context. Correlation is not causation.",
      legend: [{ label: "Bitcoin price", color: AMBER }, { label: "Net inflow", color: GREEN }, { label: "Net outflow", color: RED }],
      file: "bitcoin-etf-flows-vs-price-" + key, share: "Bitcoin ETF flows vs Bitcoin price on CoinGyaan",
      chart: window.CGSnap.grab(q("chart-cmp"), null, function (i) { return longDate(rows[i ? rows.length - 1 : 0].date); })
    };
  }
  if (window.CGSnap) {
    window.CGSnap.attach(q("ranges"), snapMain, true);
    window.CGSnap.attach(q("range-cmp"), snapCompare, true);
  }

  function na() { return '<div class="etf-na">Chart data unavailable for this range.</div>'; }

  function age(s) {
    if (s == null) return "just now";
    if (s < 60) return "just now";
    var m = Math.round(s / 60); if (m < 60) return m + "m ago";
    var h = Math.round(m / 60); if (h < 24) return h + "h ago";
    return Math.round(h / 24) + "d ago";
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
