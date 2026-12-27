/* CoinGyaan · /open-interest/ page hydration. Calculations live in oi-view.js. */
(function () {
  "use strict";
  var V = window.CGOi, has = V.has, H = 3600000;
  var MARKET = "/api/oi-market", API = "/api/open-interest", CANDLES = "/api/btc-candles";
  // There is no public history feed yet. History sections stay in their waiting state until one is set.
  var HISTORY = window.CG_OI_HISTORY_URL || null;
  var ALL = ["Bybit", "OKX", "Hyperliquid"];
  var COLOR = { Binance: "#e0b200", Bybit: "#f59e0b", OKX: "#60a5fa", Hyperliquid: "#2dd4bf", Deribit: "#a78bfa", Bitfinex: "#84cc16",
    Kraken: "#f472b6", HTX: "#fb7185", dYdX: "#818cf8", "WOO X": "#94a3b8", total: "#3b9eff", price: "#f5c542" };
  var S = { market: false, hourly: [], daily: [], oi: null, candles: null, obs: [], view: "total", unit: "USD", range: null, price: true, who: 24 };

  function q(s) { return document.querySelector('[data-cg="' + s + '"]'); }
  function set(s, v) { var el = q(s); if (el) el.textContent = v; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function usd(n) {
    if (!has(n)) return "Not available";
    var a = Math.abs(n), s = n < 0 ? "-" : "";
    if (a >= 1e9) return s + "$" + (a / 1e9).toFixed(2) + "B";
    if (a >= 1e6) return s + "$" + (a / 1e6).toFixed(1) + "M";
    return s + "$" + Math.round(a).toLocaleString("en-US");
  }
  function btc(n) { return has(n) ? (Math.abs(n) >= 1000 ? (n / 1000).toFixed(1) + "K" : n.toFixed(0)) + " BTC" : "Not available"; }
  function pct(n) { return has(n) ? (n > 0 ? "+" : "") + n.toFixed(1) + "%" : "Not available"; }
  function tone(n) { return !has(n) ? "na" : n > 0 ? "up" : n < 0 ? "down" : ""; }
  function when(ms) { return new Date(ms).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC"; }
  function ago(s) { return s < 90 ? "just now" : s < 5400 ? Math.round(s / 60) + "m ago" : Math.round(s / 3600) + "h ago"; }

  function venues() { return (S.oi && S.oi.venues) || []; }
  function total() { return S.oi && S.oi.data && has(S.oi.data.oiUsd) ? S.oi.data.oiUsd : null; }
  function tf(k) { var t = S.candles && S.candles.tf && S.candles.tf[k]; return (t && t.candles) || []; }
  // Candle sets vary with the source, so use the finest one that reaches far enough back.
  var SETS = [["1h", 1], ["4h", 4], ["1d", 24]];
  function candlesFor(hours) {
    for (var i = 0; i < SETS.length; i++) {
      var c = tf(SETS[i][0]), steps = hours / SETS[i][1];
      if (c.length > steps) return { c: c, steps: steps, ms: SETS[i][1] * H };
    }
    return null;
  }
  function refPrice() {
    for (var i = 0; i < SETS.length; i++) { var c = tf(SETS[i][0]); if (c.length) return c[c.length - 1][4]; }
    return null;
  }
  // Hourly points serve short periods, daily points the long ones.
  function series(hours) { return S.market && hours > 24 ? S.daily : S.obs; }
  function priceMove(k) {
    var s = candlesFor(V.HOURS[k]), v = s ? V.priceChange(s.c, s.steps, s.ms) : null;
    if (has(v) || !S.market) return v;
    var o = series(V.HOURS[k]), now = o[o.length - 1], want = now && Date.parse(now.t) - V.HOURS[k] * H, tol = V.HOURS[k] <= 24 ? H / 2 : 12 * H;
    var then = o.filter(function (x) { return Math.abs(Date.parse(x.t) - want) <= tol; })[0];
    return then && then.price > 0 && has(now.price) ? (now.price - then.price) / then.price * 100 : null;
  }
  function oiMove(k) {
    var c = V.change(series(V.HOURS[k]), V.HOURS[k]);
    if (c) return { pct: c.pct, note: S.market ? "Same " + c.venues.length + " exchanges at both ends" : "Same venues at both ends: " + c.venues.join(", ") };
    var d = S.oi && S.oi.data;
    if (k === "24H" && d && has(d.change24hPct)) return { pct: d.change24hPct, note: "From one venue's history, not the tracked total" };
    return null;
  }

  function kpi(key, value, note, cls) {
    var el = q("k-" + key); if (!el) return;
    el.className = "oix-kv " + (cls || ""); el.textContent = value; set("n-" + key, note);
  }
  // Coins issued: 19,687,500 at the April 2024 halving, then about 450 a day (225 after the 2028 halving).
  function supply(ms) {
    var days = (ms - Date.UTC(2024, 3, 20)) / (24 * H);
    return 19687500 + 450 * Math.min(days, 1458) + 225 * Math.max(0, days - 1458);
  }
  function renderKpis() {
    var t = total(), p = refPrice(), n = venues().length;
    kpi("total", usd(t), has(t) ? (S.market ? n + " exchanges" : n + " of 3 venues reporting") + (has(p) ? " · about " + btc(t / p) : "") : "No venue is reporting", t == null ? "na" : "");
    [["24H", "d1"], ["7D", "d7"], ["30D", "d30"], ["1Y", "y1"]].forEach(function (x) {
      var m = oiMove(x[0]);
      kpi(x[1], m ? pct(m.pct) : "Building history", m ? m.note : HISTORY ? "Needs " + x[0] + " of readings" : "No published history yet", m ? tone(m.pct) : "na");
    });
    // OI / market cap equals open BTC / BTC in circulation, so no market data provider is needed.
    var ratio = has(t) && has(p) && p > 0 ? pct(t / p / supply(Date.now()) * 100).replace("+", "") : null;
    kpi("mcap", ratio || "Not available", ratio ? "Open BTC against about " + (supply(Date.now()) / 1e6).toFixed(2) + "M BTC in circulation" : "Needs open interest and price", ratio ? "" : "na");
    set("ratio-now", ratio || "Not available");
    var rn = document.querySelector(".oix-ratio .oix-kn");
    if (rn && ratio) rn.textContent = "Estimated from the Bitcoin issuance schedule. No history of this ratio yet.";
    var st = q("oi-stamp");
    if (st) {
      var age = S.oi && has(S.oi.ageSeconds) ? S.oi.ageSeconds : null, late = S.oi && (S.oi.status === "stale" || age > 2700);
      st.className = "oix-live" + (t == null || late ? " late" : "");
      st.textContent = t == null ? "Live data unavailable" : (late ? "Delayed" : "Live") + " · updated " + (age == null ? "recently" : ago(age));
    }
  }

  function names() { return S.market ? venues().map(function (v) { return v.name; }) : ALL; }

  function renderSide() {
    var body = q("oi-venues"), t = total(); if (!body) return;
    var by = {}; venues().forEach(function (v) { by[v.name] = v.oiUsd; });
    body.innerHTML = names().slice().sort(function (a, b) { return (by[b] || 0) - (by[a] || 0); }).map(function (n) {
      if (!has(by[n])) return '<li class="off"><span>' + n + "</span><em>No reading in this update</em></li>";
      var share = by[n] / t * 100, c = V.change(S.obs, 24, n);
      return '<li><span><i style="background:' + COLOR[n] + '"></i>' + n + "</span><b>" + usd(by[n]) + "</b><em>" + share.toFixed(1) + "%</em>" +
        '<em class="' + tone(c && c.pct) + '">' + (c ? pct(c.pct) : "n/a") + '</em><u><u style="width:' + share.toFixed(1) + "%;background:" + COLOR[n] + '"></u></u></li>';
    }).join("");
    set("venue-note", "Share of tracked open interest." + (S.obs.length > 1 ? " 24h change needs a reading from both times." : " 24h change by exchange shows n/a until history is published."));
    var o = oiMove("24H"), p = priceMove("24H"), r = V.reading(o && o.pct, p);
    set("read-title", r || "Not enough data for a reading");
    set("read-body", r ? "24h open interest " + pct(o.pct) + " and Bitcoin price " + pct(p) + ". " + o.note + "."
      : "A reading needs both a 24h open interest change and a 24h price change.");
  }

  function renderVersus() {
    var body = q("vs-body"); if (!body) return;
    body.innerHTML = [["24H", "24 hours"], ["7D", "7 days"], ["30D", "30 days"], ["90D", "90 days"]].map(function (x) {
      var o = oiMove(x[0]), p = priceMove(x[0]), r = V.reading(o && o.pct, p);
      return "<tr><th>" + x[1] + '</th><td class="' + tone(o && o.pct) + '">' + (o ? pct(o.pct) : "Building history") + '</td><td class="' + tone(p) + '">' + pct(p) +
        "</td><td>" + (r || "Waiting for open interest history") + "</td></tr>";
    }).join("");
  }

  function renderWho() {
    var sec = q("who-sec"); if (!sec) return;
    var usable = [1, 4, 24].filter(function (h) { return names().some(function (n) { return V.change(S.obs, h, n); }); });
    sec.hidden = !usable.length; if (!usable.length) return;
    if (usable.indexOf(S.who) < 0) S.who = usable[usable.length - 1];
    document.querySelectorAll("[data-who]").forEach(function (b) {
      var h = +b.getAttribute("data-who"); b.disabled = usable.indexOf(h) < 0; b.classList.toggle("on", h === S.who);
    });
    var rows = [], left = [];
    names().forEach(function (n) { var c = V.change(S.obs, S.who, n); if (c) rows.push({ n: n, c: c }); else left.push(n); });
    rows.sort(function (a, b) { return Math.abs(b.c.usd) - Math.abs(a.c.usd); });
    var max = Math.max.apply(null, rows.map(function (r) { return Math.abs(r.c.usd); })) || 1;
    q("who-body").innerHTML = rows.map(function (r) {
      var w = Math.abs(r.c.usd) / max * 50;
      return "<li><span>" + r.n + '</span><i class="oix-axis"><i class="' + tone(r.c.usd) + '" style="width:' + w.toFixed(1) + "%;" + (r.c.usd < 0 ? "right" : "left") + ':50%"></i></i>' +
        '<b class="' + tone(r.c.usd) + '">' + (r.c.usd > 0 ? "+" : "") + usd(r.c.usd) + '</b><em class="' + tone(r.c.pct) + '">' + pct(r.c.pct) + "</em></li>";
    }).join("");
    set("who-note", "Sorted by size of the change in US dollars over " + S.who + "h. " + rows.length + " of " + names().length + " exchanges" +
      (left.length ? ". Left out for a missing reading: " + left.join(", ") : "") + ". Dollar changes also move with price.");
  }

  /* ---- chart ---- */
  // 7D switches to hourly once enough hourly history has been saved.
  function usesDaily(r) { return r !== "24H" && !(r === "7D" && V.covered(S.obs, "7D")); }
  function chartData() {
    var long = S.market && usesDaily(S.range), src = long ? S.daily : S.obs;
    if (src.length < 2) {
      var s = candlesFor(V.HOURS[S.range] || 24), c = s ? s.c.slice(-(s.steps + 1)) : [];
      return { priceOnly: true, lines: [{ name: "Bitcoin price", color: COLOR.price, right: false, pts: c.map(function (k) { return [k[0], k[4]]; }) }], step: s ? s.ms : H };
    }
    var w = V.windowed(src, S.range), set3 = V.comparable(w);
    function conv(v, o) { return !has(v) ? null : S.unit === "BTC" ? (o.price > 0 ? v / o.price : null) : v; }
    var lines = S.view === "total"
      ? [{ name: "Open interest (" + (S.market ? set3.length + " exchanges" : set3.join(" + ")) + ")", color: COLOR.total, area: true, pts: w.map(function (o) { return [Date.parse(o.t), conv(V.sum(o, set3), o)]; }) }]
      : names().map(function (n) { return { name: n, color: COLOR[n], pts: w.map(function (o) { return [Date.parse(o.t), conv(o.venues[n], o)]; }) }; });
    if (S.price) lines.push({ name: "Bitcoin price", color: COLOR.price, right: true, pts: w.map(function (o) { return [Date.parse(o.t), o.price]; }) });
    return { lines: lines, step: long ? 24 * H : H, set: set3, win: w, daily: long, first: src[0] };
  }

  function draw() {
    var host = q("chart"); if (!host) return;
    var waiting = S.obs.length < 2;
    function ok(r) {
      if (!waiting) return V.covered(S.market && usesDaily(r) ? S.daily : S.obs, r);
      return r !== "All" && !!candlesFor(V.HOURS[r]);
    }
    if (!S.range || !ok(S.range)) S.range = waiting ? (["90D", "30D", "7D"].filter(ok)[0] || "24H") : ok("All") ? "All" : "24H";
    document.querySelectorAll("[data-range]").forEach(function (b) {
      var r = b.getAttribute("data-range"); b.disabled = !ok(r); b.classList.toggle("on", r === S.range);
      b.title = b.disabled ? "Not enough readings yet" : "";
    });
    document.querySelectorAll("[data-view],[data-unit],[data-overlay]").forEach(function (b) {
      b.disabled = waiting;
      b.classList.toggle("on", !waiting && (b.getAttribute("data-view") === S.view || b.getAttribute("data-unit") === S.unit || (b.hasAttribute("data-overlay") && S.price)));
    });
    var d = chartData(), pts = [];
    d.lines.forEach(function (l) { l.pts.forEach(function (p) { if (has(p[1])) pts.push(p); }); });
    set("chart-title-note", d.priceOnly ? "Tracked open interest history is not published yet. The line below is Bitcoin price only."
      : (d.daily ? "Daily readings, " : "Hourly readings, ") + (S.view === "total" ? "venues that reported consistently in this period" : "each venue as reported") + ". Gaps are missing readings.");
    if (pts.length < 2) { host.innerHTML = '<div class="oix-empty">Chart data is unavailable right now.</div>'; q("legend").innerHTML = ""; set("chart-foot", ""); return; }
    var W = Math.max(300, host.clientWidth), Ht = W < 560 ? 260 : 380, L = 62, R = d.lines.some(function (l) { return l.right; }) ? 58 : 10, T = 10, B = 24;
    var xs = pts.map(function (p) { return p[0]; }), x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
    function X(t) { return L + (t - x0) / (x1 - x0 || 1) * (W - L - R); }
    function scale(right) {
      var v = []; d.lines.forEach(function (l) { if (!!l.right === right) l.pts.forEach(function (p) { if (has(p[1])) v.push(p[1]); }); });
      if (!v.length) return null;
      var lo = Math.min.apply(null, v), hi = Math.max.apply(null, v), pad = (hi - lo) * 0.12 || hi * 0.02 || 1;
      return { lo: lo - pad, hi: hi + pad, y: function (n) { return T + (1 - (n - lo + pad) / (hi - lo + 2 * pad)) * (Ht - T - B); } };
    }
    var ls = scale(false), rs = scale(true);
    function label(n, price) {
      if (price) return "$" + (n / 1000).toFixed(1) + "K";
      if (S.unit === "BTC") return (n / 1000).toFixed(1) + "K";
      return n >= 1e9 ? "$" + (n / 1e9).toFixed(2) + "B" : "$" + Math.round(n / 1e6) + "M";
    }
    var svg = '<svg width="' + W + '" height="' + Ht + '" role="img" aria-label="Bitcoin open interest and price chart">';
    for (var i = 0; i <= 4; i++) {
      var y = T + i / 4 * (Ht - T - B), lv = ls.hi - i / 4 * (ls.hi - ls.lo);
      svg += '<path class="oix-grid" d="M' + L + " " + y + "H" + (W - R) + '"/><text x="' + (L - 8) + '" y="' + (y + 3) + '" text-anchor="end">' + label(lv, d.priceOnly) + "</text>";
      if (rs) svg += '<text x="' + (W - R + 8) + '" y="' + (y + 3) + '">' + label(rs.hi - i / 4 * (rs.hi - rs.lo), true) + "</text>";
    }
    var ticks = W < 560 ? 2 : 4;
    for (var j = 0; j <= ticks; j++) {
      var tm = x0 + j / ticks * (x1 - x0), dt = new Date(tm);
      var lab = x1 - x0 <= 4 * 24 * H ? dt.getUTCDate() + " " + dt.toLocaleString("en-GB", { month: "short", timeZone: "UTC" }) + " " + ("0" + dt.getUTCHours()).slice(-2) + "h"
        : dt.toLocaleString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
      svg += '<text x="' + X(tm) + '" y="' + (Ht - 6) + '" text-anchor="' + (j === 0 ? "start" : j === ticks ? "end" : "middle") + '">' + lab + "</text>";
    }
    d.lines.forEach(function (l) {
      var sc = l.right ? rs : ls, segs = [], cur = [], prev = null;
      l.pts.forEach(function (p) {
        if (!has(p[1]) || (prev && p[0] - prev > d.step * 1.5)) { if (cur.length) segs.push(cur); cur = []; }
        if (has(p[1])) { cur.push(p); prev = p[0]; }
      });
      if (cur.length) segs.push(cur);
      segs.forEach(function (s) {
        var path = s.map(function (p, k) { return (k ? "L" : "M") + X(p[0]).toFixed(1) + " " + sc.y(p[1]).toFixed(1); }).join("");
        if (l.area && s.length > 1) svg += '<path d="' + path + "L" + X(s[s.length - 1][0]).toFixed(1) + " " + (Ht - B) + "L" + X(s[0][0]).toFixed(1) + " " + (Ht - B) + 'Z" fill="' + l.color + '" opacity=".22"/>';
        svg += s.length > 1 ? '<path d="' + path + '" fill="none" stroke="' + l.color + '" stroke-width="2"/>'
          : '<circle cx="' + X(s[0][0]) + '" cy="' + sc.y(s[0][1]) + '" r="2.5" fill="' + l.color + '"/>';
      });
    });
    host.innerHTML = svg + '<path class="oix-cross" d="" /></svg>';
    q("legend").innerHTML = d.lines.map(function (l) { return '<span><i style="background:' + l.color + '"></i>' + esc(l.name) + "</span>"; }).join("");
    function show(t) {
      var parts = [when(t)];
      d.lines.forEach(function (l) {
        var hit = l.pts.filter(function (p) { return p[0] === t && has(p[1]); })[0];
        var price = l.right || d.priceOnly;
        parts.push((price ? "Price " : (S.view === "total" ? "OI " : l.name + " ")) + (!hit ? "no reading" : price ? "$" + Math.round(hit[1]).toLocaleString("en-US") : S.unit === "BTC" ? btc(hit[1]) : usd(hit[1])));
      });
      set("hover", parts.join("  ·  "));
    }
    var times = xs.filter(function (t, k) { return xs.indexOf(t) === k; }).sort(function (a, b) { return a - b; });
    show(times[times.length - 1]);
    var el = host.firstChild;
    el.addEventListener("pointermove", function (e) {
      var px = e.clientX - el.getBoundingClientRect().left, best = times[0];
      times.forEach(function (t) { if (Math.abs(X(t) - px) < Math.abs(X(best) - px)) best = t; });
      el.querySelector(".oix-cross").setAttribute("d", "M" + X(best) + " " + T + "V" + (Ht - B)); show(best);
    });
    set("chart-foot", d.priceOnly ? "Open interest is never estimated to fill the chart."
      : (S.unit === "BTC" ? "BTC figures are the dollar value divided by the Bitcoin price recorded in the same hourly reading. " : "") +
        "History starts " + when(Date.parse(d.first.t)) + (S.market ? "." : ". Price and venue values in a reading are not captured at the same instant."));
  }

  function renderSource() {
    var el = document.querySelector(".oix-scope"); if (!el || !S.market) return;
    el.innerHTML = "Tracked means BTC futures on " + esc(names().join(", ")) + ". It is not market wide open interest. CME, Bitget, Gate, MEXC and other exchanges are not included.";
  }
  function render() { renderSource(); renderKpis(); renderSide(); renderVersus(); renderWho(); draw(); }

  function get(url) { return fetch(url, { headers: { accept: "application/json" } }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
  function sorted(list) {
    return (list || []).filter(function (o) { return o && o.venues && !isNaN(Date.parse(o.t)); })
      .sort(function (a, b) { return Date.parse(a.t) - Date.parse(b.t); });
  }
  // The wider Coinalyze feed is used when it answers. Otherwise our own feed. Never both in one figure.
  function load() {
    Promise.all([get(MARKET), get(CANDLES)]).then(function (r) {
      S.candles = r[1];
      S.market = !!(r[0] && r[0].data);
      if (S.market) {
        S.oi = r[0]; S.obs = sorted(r[0].hourly); S.daily = sorted(r[0].daily);
        render(); return;
      }
      Promise.all([get(API), HISTORY ? get(HISTORY) : Promise.resolve(null)]).then(function (o) {
        S.oi = o[0] && o[0].data ? o[0] : null;
        S.obs = sorted(o[1] && o[1].observations); S.daily = [];
        render();
      });
    });
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest(".oix-seg button"); if (!b || b.disabled) return;
    if (b.hasAttribute("data-view")) S.view = b.getAttribute("data-view");
    if (b.hasAttribute("data-unit")) S.unit = b.getAttribute("data-unit");
    if (b.hasAttribute("data-range")) S.range = b.getAttribute("data-range");
    if (b.hasAttribute("data-overlay")) S.price = !S.price;
    if (b.hasAttribute("data-who")) { S.who = +b.getAttribute("data-who"); renderWho(); return; }
    draw();
  });
  var tm; window.addEventListener("resize", function () { clearTimeout(tm); tm = setTimeout(draw, 150); });
  /* ---- chart snapshot: reads what the chart is showing ---- */
  function day(ms) { return new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }); }
  function snapshot() {
    if (!S.range) return null;
    var d = chartData(), times = [], lines = [];
    d.lines.forEach(function (l) {
      var got = l.pts.filter(function (p) { return has(p[1]); });
      if (got.length) { lines.push({ label: l.name, color: l.color }); got.forEach(function (p) { times.push(p[0]); }); }
    });
    if (times.length < 2) return null;
    var title = d.priceOnly ? "Bitcoin Price (open interest history not yet published)" : "Bitcoin Open Interest" + (S.view === "total" ? "" : " by Exchange");
    return {
      title: title,
      timeframe: (S.range === "All" ? "All history" : S.range + " view") + ", " + day(Math.min.apply(null, times)) + " to " + day(Math.max.apply(null, times)) + (d.priceOnly ? "" : ", " + (d.daily ? "daily" : "hourly") + " readings, in " + S.unit),
      stamp: "Latest reading " + new Date(Math.max.apply(null, times)).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC",
      source: d.priceOnly ? "Bitcoin price candles. No open interest is estimated." :
        "Tracked means BTC futures on " + names().join(", ") + ". It is not market wide open interest.",
      legend: lines, file: "btc-open-interest-" + S.range.toLowerCase(),
      share: (d.priceOnly ? "Bitcoin price" : "Bitcoin open interest") + " (" + S.range + ") on CoinGyaan",
      chart: window.CGSnap.grab(q("chart"), draw, function (i, n) {
        var a = Math.min.apply(null, times), b = Math.max.apply(null, times);
        return window.CGSnap.axisDate(a + i / (n - 1) * (b - a), a, b);
      })
    };
  }
  if (window.CGSnap) window.CGSnap.attach(document.querySelector(".oix-ctl"), snapshot);
  load();
  setInterval(load, 300000);
})();
