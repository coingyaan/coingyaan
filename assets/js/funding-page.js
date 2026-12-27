/* CoinGyaan · /funding-rate/ page hydration. Bitcoin only. Rates are fractions per 8 hours. */
(function () {
  "use strict";
  var H = 3600000, D = 24 * H, ANNUAL = 1095;
  var DAYS = { "24H": 1, "7D": 7, "30D": 30, "90D": 90, "1Y": 365, "3Y": 1095 };
  var S = { m: null, seed: null, own: null, range: { main: "30D", oiw: "30D" }, price: true, annual: false, book: "exchanges" };

  function has(v) { return typeof v === "number" && isFinite(v); }
  function q(s) { return document.querySelector('[data-cg="' + s + '"]'); }
  function set(s, v) { var el = q(s); if (el) el.textContent = v; }
  function html(s, v) { var el = q(s); if (el) el.innerHTML = v; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function pct(v, none) { return has(v) ? (v > 0 ? "+" : "") + (v * 100).toFixed(4) + "%" : none || "Not available"; }
  function apr(v, none) { return has(v) ? (v > 0 ? "+" : "") + (v * ANNUAL * 100).toFixed(2) + "%" : none || "Not available"; }
  function unit(v) { return S.annual ? apr(v) : pct(v); }
  function tone(v) { return !has(v) ? "na" : v > 0 ? "up" : v < 0 ? "down" : ""; }
  function pays(v) { return v > 0 ? "Longs pay shorts" : v < 0 ? "Shorts pay longs" : "Neither side pays"; }
  function usd(v) { return !has(v) ? "No data" : v >= 1e9 ? "$" + (v / 1e9).toFixed(2) + "B" : "$" + Math.round(v / 1e6) + "M"; }
  function when(ms) { return new Date(ms).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC"; }
  function date(ms, year) { var o = { day: "numeric", month: "short", timeZone: "UTC" }; if (year) o.year = "2-digit"; return new Date(ms).toLocaleDateString("en-GB", o); }
  function ago(s) { return s == null ? "recently" : s < 90 ? "just now" : s < 5400 ? Math.round(s / 60) + "m ago" : Math.round(s / 3600) + "h ago"; }

  // The wide exchange feed. When it is unavailable the page keeps our own current rates.
  function rows() {
    if (S.m) return S.m.exchanges;
    return ((S.own && S.own.venues) || []).map(function (v) {
      return { name: v.name, hours: v.name === "Hyperliquid" ? 1 : 8, rate8h: has(v.ratePct) ? v.ratePct / 100 : null, reported: has(v.ratePct) ? v.ratePct / 100 * (v.name === "Hyperliquid" ? 1 / 8 : 1) : null };
    });
  }
  function live() { return rows().filter(function (e) { return has(e.rate8h); }); }

  function card(key, value, note, cls) {
    var el = q("k-" + key); if (!el) return;
    el.className = "frx-kv " + (cls || ""); el.textContent = value; set("n-" + key, note);
  }
  function renderCards() {
    var l = live(), rate = l.length ? l.reduce(function (a, e) { return a + e.rate8h; }, 0) / l.length : null;
    if (S.m) rate = S.m.simple.now;
    card("now", pct(rate), has(rate) ? "Per 8 hours · " + pays(rate) + " · simple average of " + l.length + " exchanges" : "No exchange is reporting", tone(rate));
    card("apr", apr(rate), "Current 8 hour rate × 3 periods × 365 days", tone(rate));
    [["avg7d", "d7", 7], ["avg30d", "d30", 30]].forEach(function (x) {
      var a = S.m && S.m.simple[x[0]];
      if (has(a)) card(x[1], pct(a), "Per 8 hours · " + apr(a) + " a year · hourly simple average", tone(a));
      else card(x[1], "Not available", "Needs " + x[2] + " days of hourly readings", "na");
    });
    var meta = S.m || S.own, st = q("stamp");
    if (st) {
      var late = meta && meta.status === "stale";
      st.className = "frx-live" + (!l.length || late ? " late" : "");
      st.textContent = !l.length ? "Live data unavailable" : (late ? "Delayed" : "Live") + " · " + l.length + " exchanges · updated " + ago(meta.ageSeconds) + (S.m && meta.asOf ? " (" + when(Date.parse(meta.asOf)) + ")" : "");
    }
  }

  function renderVenues() {
    var all = rows(), l = live().sort(function (a, b) { return b.rate8h - a.rate8h; });
    var max = Math.max.apply(null, l.map(function (e) { return Math.abs(e.rate8h); }).concat([1e-9]));
    var missing = all.filter(function (e) { return !has(e.rate8h); });
    html("venues", l.map(function (e) {
      return "<li><span>" + esc(e.name) + '</span><b class="' + tone(e.rate8h) + '">' + pct(e.rate8h) + '</b><em class="' + tone(e.rate8h) + '">' + apr(e.rate8h) + "</em>" +
        '<u><u class="' + tone(e.rate8h) + '" style="width:' + (Math.abs(e.rate8h) / max * 100).toFixed(0) + '%"></u></u></li>';
    }).join("") + missing.map(function (e) { return '<li class="off"><span>' + esc(e.name) + "</span><em>No reading</em></li>"; }).join("") || '<li class="off"><span>No data</span></li>');
    set("venue-note", l.length + " of " + all.length + " exchanges reporting. A missing exchange is left out, never counted as zero.");
    renderExtremes(l);
  }

  // Signed comparison: highest is the most positive rate, lowest the most negative.
  function renderExtremes(l) {
    [["hi", l.slice()], ["lo", l.slice().reverse()]].forEach(function (x) {
      var list = x[1];
      if (!list.length) { html(x[0], '<div class="frx-kv na">Not available</div>'); return; }
      var v = list[0].rate8h, tied = list.filter(function (e) { return Math.abs(e.rate8h - v) < 1e-9; });
      var rest = list.slice(tied.length, tied.length + 3);
      html(x[0], '<div class="frx-kv ' + tone(v) + '">' + pct(v) + '</div><div class="frx-who">' + tied.map(function (e) { return esc(e.name); }).join(", ") + "</div>" +
        '<div class="frx-kn">' + apr(v) + " a year · " + pays(v) + "</div><ol>" + rest.map(function (e) { return "<li><span>" + esc(e.name) + '</span><b class="' + tone(e.rate8h) + '">' + pct(e.rate8h) + "</b></li>"; }).join("") + "</ol>");
    });
    set("spread", l.length > 1 ? "Gap between highest and lowest: " + ((l[0].rate8h - l[l.length - 1].rate8h) * 100).toFixed(4) + "% per 8 hours (" + ((l[0].rate8h - l[l.length - 1].rate8h) * ANNUAL * 100).toFixed(2) + "% a year)" : "");
  }

  function cell(v, fmt) { return '<td class="' + tone(v) + '">' + (fmt || pct)(v, "n/a") + "</td>"; }
  function renderTable() {
    var coin = S.book === "coin";
    var list = ((coin ? S.m && S.m.coin : rows()) || []).slice().sort(function (a, b) { return (has(b.rate8h) ? b.rate8h : -1e9) - (has(a.rate8h) ? a.rate8h : -1e9); });
    var head = ["Exchange", "Settles", "Reported rate", "Per 8h", "A year"].concat(coin ? [] : ["Next (predicted)", "24h average", "7d average", "30d average", "Open interest"]);
    html("table", "<thead><tr>" + head.map(function (h) { return "<th>" + h + "</th>"; }).join("") + "</tr></thead><tbody>" + (list.length ? list.map(function (e) {
      var every = e.hours === 1 ? "Hourly" : "Every " + e.hours + "h";
      return "<tr><th>" + esc(e.name) + "</th><td>" + every + "</td>" + cell(e.reported) + cell(e.rate8h) + cell(e.rate8h, apr) +
        (coin ? "" : cell(e.predicted8h) + cell(e.avg24h) + cell(e.avg7d) + cell(e.avg30d) + "<td>" + usd(e.oiUsd) + "</td>") + "</tr>";
    }).join("") : '<tr><td colspan="' + head.length + '">No data available</td></tr>') + "</tbody>");
    set("table-note", coin ? "Coin margined (inverse) perpetuals. They are a different contract type and are not part of any average or the highest and lowest panels." :
      "Linear perpetuals margined in USDT, USDC or USD. Reported is the rate for one settlement period. Per 8h puts every exchange on the same basis. n/a means no reading.");
  }

  function renderWeighted() {
    var w = S.m && S.m.weighted, v = w && w.now, el = q("oiw-now");
    if (el) { el.className = "frx-kv " + tone(v); el.textContent = pct(v); }
    set("oiw-note", has(v) ? "Per 8 hours · " + apr(v) + " a year · weighted across " + w.names.join(", ") : "Needs funding and open interest from at least two exchanges.");
  }

  // Short ranges use hourly points. Long ranges use one point a day.
  function series(kind, range) {
    var hourly = range === "24H" || range === "7D" || range === "30D", out = [];
    var k = kind === "oiw" ? "w" : "s", n = kind === "oiw" ? "wn" : "n";
    if (hourly) out = ((S.m && S.m.hourly) || []).map(function (p) { return { t: p.t * 1000, v: p[k], n: p[n], p: p.p }; });
    else {
      var days = {};
      ((S.seed && S.seed.rows) || []).forEach(function (r) { days[r[0]] = { t: r[0] * 1000, v: kind === "oiw" ? r[3] : r[1], n: kind === "oiw" ? r[4] : r[2], p: r[5] }; });
      ((S.m && S.m.daily) || []).forEach(function (p) { days[p.t] = { t: p.t * 1000, v: p[k], n: p[n], p: p.p }; });
      out = Object.keys(days).sort(function (a, b) { return a - b; }).map(function (t) { return days[t]; });
    }
    out = out.filter(function (o) { return has(o.v); });
    var from = range === "All" ? 0 : Date.now() - DAYS[range] * D;
    return { hourly: hourly, all: out, pts: out.filter(function (o) { return o.t >= from; }) };
  }
  // A range is offered only when the history really reaches back that far.
  function ok(kind, range) {
    var x = series(kind, range);
    return x.pts.length > 1 && (range === "All" || x.all[0].t <= Date.now() - (DAYS[range] - 1) * D);
  }

  function stats(p) {
    if (p.length < 2) { html("stats", ""); return; }
    var hi = p[0], lo = p[0], sum = 0, pos = 0, px = p.filter(function (o) { return has(o.p); });
    p.forEach(function (o) { sum += o.v; if (o.v > 0) pos++; if (o.v > hi.v) hi = o; if (o.v < lo.v) lo = o; });
    var move = px.length > 1 ? (px[px.length - 1].p / px[0].p - 1) * 100 : null;
    function box(k, v, n, c) { return '<div><span>' + k + '</span><b class="' + (c || "") + '">' + v + "</b><em>" + n + "</em></div>"; }
    html("stats", box("Average", unit(sum / p.length), p.length + " readings", tone(sum / p.length)) +
      box("Positive", Math.round(pos / p.length * 100) + "%", "of readings") +
      box("Highest", unit(hi.v), date(hi.t, true), tone(hi.v)) + box("Lowest", unit(lo.v), date(lo.t, true), tone(lo.v)) +
      box("BTC price", has(move) ? (move > 0 ? "+" : "") + move.toFixed(1) + "%" : "Not available", "over this range", tone(move)));
  }

  function draw(kind) {
    var host = q("chart-" + kind); if (!host) return;
    if (!ok(kind, S.range[kind])) S.range[kind] = "All";
    document.querySelectorAll('[data-chart="' + kind + '"] [data-range]').forEach(function (b) {
      var r = b.getAttribute("data-range"); b.disabled = !ok(kind, r); b.classList.toggle("on", r === S.range[kind]);
      b.title = b.disabled ? "Not enough history" : "";
    });
    var x = series(kind, S.range[kind]), p = x.pts;
    if (p.length < 2) {
      host.innerHTML = '<div class="frx-empty">Funding history is not available right now.</div>';
      set("hover-" + kind, ""); set("foot-" + kind, ""); if (kind === "main") stats([]); return;
    }
    if (kind === "main") stats(p);
    var prices = S.price ? p.map(function (o) { return o.p; }).filter(has) : [];
    var W = Math.max(280, host.clientWidth), Ht = W < 560 ? 230 : kind === "main" ? 360 : 280, L = 62, R = prices.length ? 52 : 10, T = 10, B = 24;
    var x0 = p[0].t, x1 = p[p.length - 1].t, step = x.hourly ? H : D;
    var bw = Math.max(0.6, Math.min(14, (W - L - R) / ((x1 - x0) / step + 1) * 0.85));
    function X(t) { return L + bw / 2 + (t - x0) / (x1 - x0 || 1) * (W - L - R - bw); }
    var vs = p.map(function (o) { return o.v; }), top = Math.max(0, Math.max.apply(null, vs)), bot = Math.min(0, Math.min.apply(null, vs));
    var pad = (top - bot) * 0.08 || 0.0001; top += pad; if (bot < 0) bot -= pad;
    function Y(v) { return T + (top - v) / (top - bot) * (Ht - T - B); }
    var lo = Math.min.apply(null, prices), hi = Math.max.apply(null, prices), pp = (hi - lo) * 0.1 || hi * 0.01;
    var floor = Math.max(0, lo - pp);
    function YP(v) { return T + (hi + pp - v) / (hi + pp - floor) * (Ht - T - B); }
    var svg = '<svg width="' + W + '" height="' + Ht + '" role="img" aria-label="Bitcoin funding rate history">';
    for (var i = 0; i <= 4; i++) {
      var v = top - i / 4 * (top - bot), y = Y(v);
      svg += '<path class="frx-grid" d="M' + L + " " + y + "H" + (W - R) + '"/><text x="' + (L - 7) + '" y="' + (y + 3) + '" text-anchor="end">' + (S.annual ? (v * ANNUAL * 100).toFixed(0) : (v * 100).toFixed(3)) + "%</text>";
      if (prices.length) svg += '<text x="' + (W - R + 7) + '" y="' + (y + 3) + '">$' + ((hi + pp - i / 4 * (hi + pp - floor)) / 1000).toFixed(1) + "K</text>";
    }
    // One path per colour keeps thousands of daily bars quick to draw.
    var zero = Y(0), up = "", down = "";
    p.forEach(function (o) {
      var y = Y(o.v), d = "M" + (X(o.t) - bw / 2).toFixed(1) + " " + zero.toFixed(1) + "V" + (Math.abs(zero - y) < 1 ? zero + (o.v < 0 ? 1 : -1) : y).toFixed(1) + "h" + bw.toFixed(1) + "V" + zero.toFixed(1) + "z";
      if (o.v < 0) down += d; else up += d;
    });
    svg += '<path d="' + up + '" fill="var(--green)" opacity=".9"/><path d="' + down + '" fill="var(--red)" opacity=".9"/><path class="frx-zero" d="M' + L + " " + zero + "H" + (W - R) + '"/>';
    var line = "", prev = null;
    if (prices.length) p.forEach(function (o) {
      if (!has(o.p)) { prev = null; return; }
      line += (prev === null || o.t - prev > 6 * step ? "M" : "L") + X(o.t).toFixed(1) + " " + YP(o.p).toFixed(1); prev = o.t;
    });
    if (line) svg += '<path d="' + line + '" fill="none" stroke="#f5c542" stroke-width="1.8"/>';
    var ticks = W < 560 ? 2 : 4, long = x1 - x0 > 300 * D;
    for (var j = 0; j <= ticks; j++) {
      var tm = x0 + j / ticks * (x1 - x0);
      svg += '<text x="' + X(tm) + '" y="' + (Ht - 6) + '" text-anchor="' + (j === 0 ? "start" : j === ticks ? "end" : "middle") + '">' + date(tm, long) + "</text>";
    }
    host.innerHTML = svg + '<path class="frx-cross" d=""/></svg>';
    function show(k) {
      var o = p[k];
      set("hover-" + kind, (x.hourly ? when(o.t) : date(o.t, true)) + "  ·  Funding " + unit(o.v) + " (" + o.n + " exchanges)" + (S.price && has(o.p) ? "  ·  Price $" + Math.round(o.p).toLocaleString("en-US") : ""));
    }
    show(p.length - 1);
    var el = host.firstChild;
    el.addEventListener("pointermove", function (e) {
      var px = e.clientX - el.getBoundingClientRect().left, best = 0;
      for (var k = 1; k < p.length; k++) if (Math.abs(X(p[k].t) - px) < Math.abs(X(p[best].t) - px)) best = k;
      el.querySelector(".frx-cross").setAttribute("d", "M" + X(p[best].t) + " " + T + "V" + (Ht - B)); show(best);
    });
    set("foot-" + kind, (x.hourly ? "One reading per hour." : "One reading per day, the rate at the end of each day.") + " History here starts " + date(x.all[0].t, true) + ". The number of exchanges grows over time and can differ between readings.");
  }

  function charts() { draw("main"); draw("oiw"); }
  function render() { renderCards(); renderVenues(); renderTable(); renderWeighted(); charts(); countdown(); }
  // 8 hour exchanges settle at 00:00, 08:00 and 16:00 UTC in normal conditions.
  function until(ms) { var m = Math.ceil((ms - Date.now() % ms) / 60000); return (m >= 60 ? Math.floor(m / 60) + "h " : "") + (m % 60) + "m"; }
  function countdown() { set("next", "Next settlement: 8 hour exchanges in about " + until(8 * H) + " · hourly exchanges in about " + until(H)); }

  function get(url) { return fetch(url, { headers: { accept: "application/json" } }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
  function load() {
    Promise.all([get("/api/funding-market"), S.seed || get("/assets/data/funding-daily.json")]).then(function (r) {
      S.m = r[0] && r[0].exchanges ? r[0] : null; S.seed = r[1];
      if (S.m) return render();
      return get("/api/funding-rate").then(function (own) { S.own = own; render(); });
    });
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest(".frx-seg button"); if (!b || b.disabled) return;
    if (b.hasAttribute("data-book")) {
      S.book = b.getAttribute("data-book");
      document.querySelectorAll("[data-book]").forEach(function (x) { x.classList.toggle("on", x === b); });
      renderTable(); return;
    }
    if (b.hasAttribute("data-unit")) {
      S.annual = b.getAttribute("data-unit") === "year";
      document.querySelectorAll("[data-unit]").forEach(function (x) { x.classList.toggle("on", x.getAttribute("data-unit") === (S.annual ? "year" : "8h")); });
      charts(); return;
    }
    if (b.hasAttribute("data-price")) {
      S.price = !S.price;
      document.querySelectorAll("[data-price]").forEach(function (x) { x.classList.toggle("on", S.price); });
      charts(); return;
    }
    var box = b.closest("[data-chart]");
    if (box) { S.range[box.getAttribute("data-chart")] = b.getAttribute("data-range"); draw(box.getAttribute("data-chart")); }
  });
  var tm; window.addEventListener("resize", function () { clearTimeout(tm); tm = setTimeout(charts, 150); });
  /* ---- chart snapshot: reads what the chart is showing ---- */
  function snapshot(kind) {
    var x = series(kind, S.range[kind]), p = x.pts;
    if (p.length < 2) return null;
    var last = p[p.length - 1], range = S.range[kind], weighted = kind === "oiw";
    var legend = [{ label: "Positive funding", color: "#22c55e" }, { label: "Negative funding", color: "#ef4444" }];
    if (S.price && p.some(function (o) { return has(o.p); })) legend.push({ label: "Bitcoin price (right axis)", color: "#f5c542" });
    var title = weighted ? "BTC Open Interest Weighted Funding Rate" : "Bitcoin Funding Rate History";
    var w = S.m && S.m.weighted;
    return {
      title: title,
      timeframe: (range === "All" ? "All history" : range + " view") + ", " + (S.annual ? "annualised" : "per 8 hours") + ", " + (x.hourly ? "hourly" : "daily") + " readings",
      stamp: "Latest reading " + new Date(last.t).toLocaleString("en-GB", Object.assign({ day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }, x.hourly ? { hour: "2-digit", minute: "2-digit" } : {})) + " UTC",
      source: (weighted ? "BTC perpetual funding weighted by open interest" + (w && w.names ? " across " + w.names.join(", ") : "") + "."
        : "Simple average of the exchanges reporting. Latest point covers " + last.n + " exchanges.") + " History here starts " + new Date(x.all[0].t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) + ".",
      legend: legend, file: (weighted ? "btc-oi-weighted-funding-" : "btc-funding-rate-") + range.toLowerCase(),
      share: title + " (" + range + ") on CoinGyaan",
      chart: window.CGSnap.grab(q("chart-" + kind), function () { draw(kind); }, function (i, n) {
        var x0 = p[0].t; return window.CGSnap.axisDate(x0 + i / (n - 1) * (last.t - x0), x0, last.t);
      })
    };
  }
  if (window.CGSnap) ["main", "oiw"].forEach(function (kind) {
    window.CGSnap.attach(document.querySelector('.frx-ctl[data-chart="' + kind + '"]'), function () { return snapshot(kind); });
  });
  load();
  setInterval(load, 300000);
  setInterval(countdown, 60000);
})();
