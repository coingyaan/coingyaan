/* CoinGyaan · /markets/bitcoin/. Price candles and monthly closes from Binance
   public market data (BTCUSDT). Market value, supply and market share from
   CoinLore. Past market share comes from /api/btc-dominance, which holds one
   recorded reading a day. Nothing is estimated: a missing figure says so. */
(function () {
  "use strict";
  var BN = "https://data-api.binance.vision/api/v3/", CL = "https://api.coinlore.net/api/";
  var GREEN = "#16c784", RED = "#ea3943", GOLD = "#f59e0b", MUTE = "#94a3b8", DIM = "#64748b", DAY = 86400000;
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var TF = { "1D": ["5m", 288, "5 minute candles"], "1W": ["1h", 168, "1 hour candles"], "1M": ["4h", 180, "4 hour candles"], "3M": ["1d", 90, "daily candles"], "6M": ["1d", 180, "daily candles"], "1Y": ["1d", 365, "daily candles"], ALL: ["1w", 1000, "weekly candles"] };
  var ASSETS = [["Bitcoin", "BTC", "#f59e0b", "90"], ["Ethereum", "ETH", "#627eea", "80"], ["Tether", "USDT", "#26a17b", "518"], ["BNB", "BNB", "#f3d02f", "2710"], ["Solana", "SOL", "#c084fc", "48543"], ["Other coins", "Others", "#64748b", null]];
  var S = { tf: "1Y", bars: [], month: null, months: null, share: null, records: null, chg: 1, range: 0, overlay: {}, coin: null, ticker: null };
  var px = null, dom = null;

  function q(k) { return document.querySelector('[data-cg="' + k + '"]'); }
  function txt(k, v) { var e = q(k); if (e) e.textContent = v; }
  function has(v) { return typeof v === "number" && isFinite(v); }
  function json(u) { return fetch(u, { headers: { accept: "application/json" } }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function usd(n) { return !has(n) ? "n/a" : "$" + n.toLocaleString("en-US", { maximumFractionDigits: n >= 1000 ? 0 : 2 }); }
  function big(n) { return !has(n) ? "n/a" : n >= 1e12 ? "$" + (n / 1e12).toFixed(2) + "T" : n >= 1e9 ? "$" + (n / 1e9).toFixed(2) + "B" : "$" + Math.round(n).toLocaleString("en-US"); }
  function btc(n) { return !has(n) || n <= 0 ? "n/a" : Math.round(n).toLocaleString("en-US") + " BTC"; }
  function signed(v, d) { var t = v.toFixed(d); return +t > 0 ? "+" + t : +t === 0 ? (0).toFixed(d) : t; }
  function date(ms) { return new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }); }
  function stamp(ms) { return date(ms) + ", " + new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC"; }
  function updown(el, v) { el.classList.toggle("bm-up", v > 0); el.classList.toggle("bm-dn", v < 0); }
  function seg(name, fn) {
    var all = document.querySelectorAll('[data-seg="' + name + '"] button');
    Array.prototype.forEach.call(all, function (b) {
      b.addEventListener("click", function () { Array.prototype.forEach.call(all, function (x) { x.classList.toggle("on", x === b); }); fn(b.getAttribute("data-v")); });
    });
  }
  function options(LC, extra) {
    var o = {
      layout: { background: { type: "solid", color: "transparent" }, textColor: MUTE, attributionLogo: false, fontFamily: '"JetBrains Mono", ui-monospace, monospace', fontSize: 11 },
      grid: { vertLines: { color: "rgba(148,163,184,.06)" }, horzLines: { color: "rgba(148,163,184,.10)" } },
      rightPriceScale: { borderColor: "rgba(148,163,184,.15)" }, timeScale: { borderColor: "rgba(148,163,184,.15)", minBarSpacing: 0.3 },
      crosshair: { mode: LC.CrosshairMode.Normal },
      handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { mouseWheel: false, pinch: true, axisPressedMouseMove: { time: true, price: false } }
    };
    for (var k in extra) o[k] = extra[k];
    return o;
  }

  /* ---------- price chart ---------- */
  function candleSet(LC, chart) {
    var c = chart.addCandlestickSeries({ upColor: GREEN, downColor: RED, wickUpColor: GREEN, wickDownColor: RED, borderVisible: false });
    c.priceScale().applyOptions({ scaleMargins: { top: 0.06, bottom: 0.24 } });
    var v = chart.addHistogramSeries({ priceScaleId: "vol", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false });
    chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
    return { c: c, v: v };
  }
  function fill(set) {
    set.c.setData(S.bars.map(function (b) { return { time: b.t / 1000, open: b.o, high: b.h, low: b.l, close: b.c }; }));
    set.v.setData(S.bars.map(function (b) { return { time: b.t / 1000, value: b.v, color: b.c >= b.o ? "rgba(22,199,132,.5)" : "rgba(234,57,67,.5)" }; }));
  }
  function legend(b) {
    var e = q("px-legend"); if (!e) return;
    if (!b) { e.textContent = ""; return; }
    var intraday = TF[S.tf][0] !== "1d" && TF[S.tf][0] !== "1w";
    e.innerHTML = "<b>" + (intraday ? stamp(b.t) : date(b.t)) + "</b><span>Open <b>" + usd(b.o) + "</b></span><span>High <b>" + usd(b.h) + "</b></span><span>Low <b>" + usd(b.l) + "</b></span><span>Close <b>" + usd(b.c) +
      "</b></span><span>Volume <b>" + Math.round(b.v).toLocaleString("en-US") + " BTC</b></span>";
  }
  function loadBars(fit) {
    var tf = S.tf, cfg = TF[tf];
    return json(BN + "klines?symbol=BTCUSDT&interval=" + cfg[0] + "&limit=" + cfg[1]).then(function (rows) {
      if (tf !== S.tf) return;   // a newer range was chosen while this one loaded
      if (!rows.length) throw new Error("empty");
      S.bars = rows.map(function (r) { return { t: +r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5] }; });
      S.barsAt = Date.now();
      px.chart.applyOptions({ timeScale: { timeVisible: cfg[0] !== "1d" && cfg[0] !== "1w" } });
      fill(px.set); if (fit) px.chart.timeScale().fitContent();
      legend(S.bars[S.bars.length - 1]);
      txt("px-empty", "");
      txt("px-stamp", "BTC/USDT, " + cfg[2] + ", volume in BTC. Updated " + stamp(S.barsAt) + ".");
    }).catch(function () {
      if (tf !== S.tf) return;
      if (fit || !S.bars.length) { S.bars = []; px.set.c.setData([]); px.set.v.setData([]); legend(null); txt("px-empty", "Price history is unavailable right now. Please try again shortly."); txt("px-stamp", ""); }
    });
  }

  /* ---------- converter ---------- */
  var convFrom = "btc";
  function num(v) { v = String(v).replace(/[,\s$]/g, ""); return /^(\d+\.?\d*|\.\d+)$/.test(v) ? +v : NaN; }
  function plain(v, dp) { return v.toLocaleString("en-US", { maximumFractionDigits: dp, useGrouping: false }); }
  function convert() {
    var a = q("conv-btc"), b = q("conv-usd"), p = S.price;
    if (!a || !b) return;
    if (!has(p) || p <= 0) { txt("conv-note", "The live price is unavailable right now."); return; }
    var from = convFrom === "btc" ? a : b, to = from === a ? b : a, v = num(from.value);
    to.value = has(v) ? (from === a ? plain(v * p, 2) : plain(v / p, 8)) : "";
    txt("conv-note", "1 BTC = " + usd(p) + ". Uses the live price shown at the top of this page.");
  }

  /* ---------- statistics ---------- */
  function stats() {
    var t = S.ticker, c = S.coin, m = S.months;
    var price = t ? +t.lastPrice : c ? +c.price_usd : NaN;
    txt("st-price", usd(price));
    S.price = price; convert();
    var ch = q("st-change");
    if (t) { ch.textContent = signed(+t.priceChangePercent, 2) + "% in 24h"; updown(ch, +t.priceChangePercent); } else ch.textContent = "24h change n/a";
    if (c) {
      var circ = +c.csupply, total = +c.tsupply, max = +c.msupply;
      txt("st-mcap", big(+c.market_cap_usd)); txt("st-fdv", big(price * max)); txt("st-vol", big(+c.volume24));
      txt("st-circ", btc(circ)); txt("st-total", btc(total)); txt("st-max", btc(max));
    } else ["st-mcap", "st-fdv", "st-vol", "st-circ", "st-total", "st-max"].forEach(function (k) { txt(k, "n/a"); });
    if (m && m.length) {
      // Binance history starts in August 2017. The all time high is after that date; the all time low is not.
      var hi = m.reduce(function (a, b) { return b.h > a.h ? b : a; }), lo = m.reduce(function (a, b) { return b.l < a.l ? b : a; });
      var ath = Math.max(hi.h, has(price) ? price : 0);
      q("st-ath").innerHTML = usd(ath) + "<small>" + (ath > hi.h ? "today" : MON[new Date(hi.t).getUTCMonth()] + " " + new Date(hi.t).getUTCFullYear()) + "</small>";
      q("st-low").innerHTML = usd(lo.l) + "<small>" + MON[new Date(lo.t).getUTCMonth()] + " " + new Date(lo.t).getUTCFullYear() + "</small>";
      var off = q("st-off");
      if (has(price)) { off.textContent = signed((price / ath - 1) * 100, 1) + "%"; updown(off, price - ath); } else off.textContent = "n/a";
    } else ["st-ath", "st-off", "st-low"].forEach(function (k) { txt(k, "n/a"); });
    txt("st-stamp", t || c ? "Updated " + stamp(Date.now()) + "." : "Statistics are unavailable right now.");
  }
  function loadStats() {
    return Promise.all([
      json(BN + "ticker/24hr?symbol=BTCUSDT").catch(function () { return null; }),
      json(CL + "ticker/?id=90").then(function (r) { return r[0] || null; }).catch(function () { return null; })
    ]).then(function (r) { S.ticker = r[0]; S.coin = r[1]; stats(); });
  }

  /* ---------- market share ---------- */
  function liveShare() {
    return Promise.all([json(CL + "global/"), json(CL + "tickers/?start=0&limit=50")]).then(function (r) {
      var total = +r[0][0].total_mcap, vals = [], used = 0;
      ASSETS.forEach(function (a) {
        if (!a[3]) return;
        var coin = r[1].data.filter(function (c) { return c.id === a[3]; })[0];
        var v = coin && total > 0 ? (+coin.market_cap_usd / total) * 100 : NaN;
        if (!has(v) || v <= 0) throw new Error("missing " + a[1]);
        vals.push(v); used += v;
      });
      vals.push(100 - used);
      S.share = { vals: vals, at: Date.now() };
    }).catch(function () {}).then(shareCard);
  }
  function values(row) { var used = row[1] + row[2] + row[3] + row[4] + row[5]; return [row[1], row[2], row[3], row[4], row[5], 100 - used]; }
  function changeFrom(days) {
    if (!S.share || !S.records) return null;
    var want = Math.floor(S.share.at / DAY) - days, slack = days > 7 ? 2 : 0;
    var row = S.records.filter(function (r) { return Math.abs(r[0] - want) <= slack; }).pop();
    if (!row) return null;
    var old = values(row);
    return S.share.vals.map(function (v, i) { return v - old[i]; });
  }
  function shareCard() {
    var s = S.share, body = q("sh-rows"), bar = q("sh-bar");
    if (!s) { txt("sh-btc", "n/a"); body.innerHTML = ""; bar.innerHTML = ""; txt("sh-stamp", "Market share is unavailable right now."); return; }
    var diff = changeFrom(S.chg);
    txt("sh-btc", s.vals[0].toFixed(2) + "%");
    bar.innerHTML = s.vals.map(function (v, i) { return '<i style="width:' + v + "%;background:" + ASSETS[i][2] + '" title="' + ASSETS[i][0] + " " + v.toFixed(2) + '%"></i>'; }).join("");
    body.innerHTML = ASSETS.map(function (a, i) {
      var d = diff ? '<td class="' + (diff[i] > 0 ? "bm-up" : diff[i] < 0 ? "bm-dn" : "") + '">' + signed(diff[i], 2) + "</td>" : '<td class="none">no record yet</td>';
      return '<tr><td><i style="background:' + a[2] + '"></i>' + a[0] + "</td><td>" + s.vals[i].toFixed(2) + "%</td>" + d + "</tr>";
    }).join("");
    txt("sh-stamp", "Share of total crypto market cap as of " + stamp(s.at) + ". Changes compare with the daily record from that many days back.");
  }

  /* ---------- dominance chart ---------- */
  function shown() {
    var r = S.records || [];
    if (!r.length || !S.range) return r;
    var last = r[r.length - 1][0];
    return r.filter(function (x) { return x[0] > last - S.range; });
  }
  function lines(LC, chart) {
    var rows = shown(), out = [];
    ASSETS.forEach(function (a, i) {
      if (i && !S.overlay[a[1]]) return;
      var line = chart.addLineSeries({ color: a[2], lineWidth: 2, priceLineVisible: false, pointMarkersVisible: rows.length < 40, priceFormat: { type: "custom", formatter: function (v) { return v.toFixed(1) + "%"; }, minMove: 0.01 } });
      // a day without a record stays a gap in time, never a filled value
      var data = [], prev = null;
      rows.forEach(function (row) {
        for (var d = prev === null ? row[0] : prev + 1; d < row[0]; d++) data.push({ time: d * 86400 });
        data.push({ time: row[0] * 86400, value: values(row)[i] }); prev = row[0];
      });
      line.setData(data); out.push(line);
    });
    return out;
  }
  function domChart() {
    var rows = shown(), LC = window.LightweightCharts;
    (dom.series || []).forEach(function (s) { dom.chart.removeSeries(s); });
    dom.series = lines(LC, dom.chart); dom.chart.timeScale().fitContent();
    txt("dom-empty", !S.records ? "Dominance records are unavailable right now." : !rows.length ? "No daily record yet. One reading is saved each day and the chart builds from there." : "");
    var v = rows.map(function (r) { return r[1]; });
    var set = function (k, text) { txt(k, text); };
    set("dm-avg", v.length > 1 ? (v.reduce(function (a, b) { return a + b; }) / v.length).toFixed(2) + "%" : "n/a");
    var hi = v.length > 1 ? Math.max.apply(null, v) : null, lo = v.length > 1 ? Math.min.apply(null, v) : null;
    set("dm-hi", hi === null ? "n/a" : hi.toFixed(2) + "%"); set("dm-lo", lo === null ? "n/a" : lo.toFixed(2) + "%");
    set("dm-hi-k", hi === null ? "High" : "High, " + date(rows[v.indexOf(hi)][0] * DAY));
    set("dm-lo-k", lo === null ? "Low" : "Low, " + date(rows[v.indexOf(lo)][0] * DAY));
    var chg = q("dm-chg");
    if (v.length > 1) { var d = v[v.length - 1] - v[0]; chg.textContent = signed(d, 2) + " pts"; updown(chg, d); } else { chg.textContent = "n/a"; updown(chg, 0); }
    var all = S.records || [];
    txt("dom-since", all.length ? "Daily records begin on " + date(all[0][0] * DAY) + "." : "");
  }
  function overlayButtons() {
    var host = q("dom-overlay");
    ASSETS.slice(1).forEach(function (a) {
      var b = document.createElement("button"); b.type = "button"; b.setAttribute("aria-pressed", "false");
      b.innerHTML = "<i></i>" + a[1];
      b.addEventListener("click", function () {
        var on = S.overlay[a[1]] = !S.overlay[a[1]];
        b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); b.firstChild.style.background = on ? a[2] : "";
        domChart();
      });
      host.appendChild(b);
    });
  }

  /* ---------- monthly returns ---------- */
  function table() {
    var m = S.months, now = new Date(), thisY = now.getUTCFullYear(), thisM = now.getUTCMonth(), close = {}, years = {};
    m.forEach(function (b) { var d = new Date(b.t); close[d.getUTCFullYear() * 12 + d.getUTCMonth()] = b.c; years[d.getUTCFullYear()] = 1; });
    var ret = function (to, from) { return has(close[to]) && has(close[from]) ? (close[to] / close[from] - 1) * 100 : null; };
    var sums = [], rows = Object.keys(years).map(Number).sort(function (a, b) { return b - a; }).map(function (y) {
      var cells = MON.map(function (_, i) {
        var v = ret(y * 12 + i, y * 12 + i - 1), live = y === thisY && i === thisM;
        if (v !== null && !live) (sums[i] = sums[i] || []).push(v);
        return { v: v, live: live };
      });
      var last = y === thisY ? y * 12 + thisM : y * 12 + 11, year = ret(last, y * 12 - 1);
      if (year !== null && y !== thisY) (sums[12] = sums[12] || []).push(year);
      return { y: y, cells: cells.concat([{ v: year, live: y === thisY }]) };
    });
    var avg = [];
    for (var i = 0; i < 13; i++) avg.push({ v: sums[i] ? sums[i].reduce(function (a, b) { return a + b; }) / sums[i].length : null, live: false });
    return { rows: rows, avg: avg };
  }
  function pct(v) { return v === null ? "n/a" : signed(v, 1) + "%"; }
  function heatColor(v) { var k = 0.35 + 0.65 * Math.min(1, Math.abs(v) / 30); return v >= 0 ? "rgba(15,143,96," + k + ")" : "rgba(194,50,59," + k + ")"; }
  function cellHtml(c, year) {
    var cls = (c.v === null ? "na " : "") + (c.live ? "now " : "") + (year ? "yr" : "");
    return '<td class="' + cls + '"' + (c.v === null ? "" : ' style="background:' + heatColor(c.v) + '"') + (c.live ? ' title="To date"' : "") + ">" + pct(c.v) + "</td>";
  }
  function heat() {
    var host = q("heat");
    if (!S.months) { host.innerHTML = '<tbody><tr><td class="na">Monthly prices are unavailable right now.</td></tr></tbody>'; return; }
    var t = table();
    var row = function (label, cells) { return "<tr><th scope=\"row\">" + label + "</th>" + cells.map(function (c, i) { return cellHtml(c, i === 12); }).join("") + "</tr>"; };
    host.innerHTML = "<thead><tr><th>Year</th>" + MON.concat(["Year"]).map(function (n) { return "<th scope=\"col\">" + n + "</th>"; }).join("") + "</tr></thead><tbody>" +
      t.rows.map(function (r) { return row(r.y, r.cells); }).join("") + "</tbody><tfoot>" + row("Average", t.avg) + "</tfoot>";
  }
  function loadMonths() {
    return json(BN + "klines?symbol=BTCUSDT&interval=1M&limit=1000").then(function (rows) {
      S.months = rows.map(function (r) { return { t: +r[0], h: +r[2], l: +r[3], c: +r[4] }; }); S.monthsAt = Date.now();
    }).catch(function () {}).then(function () { heat(); stats(); });
  }

  /* ---------- snapshots ---------- */
  // Charts are drawn again at a fixed size off screen, so phones and desktops export the same picture.
  function offscreen(build, source) {
    var LC = window.LightweightCharts, host = document.createElement("div");
    host.style.cssText = "position:fixed;left:-20000px;top:0;width:1456px;height:640px";
    document.body.appendChild(host);
    var chart = LC.createChart(host, options(LC, { width: 1456, height: 640, layout: { background: { type: "solid", color: "#131e2e" }, textColor: MUTE, attributionLogo: false, fontFamily: '"JetBrains Mono", monospace', fontSize: 18 } }));
    try {
      build(LC, chart); chart.timeScale().fitContent();
      var range = source.timeScale().getVisibleLogicalRange(); if (range) chart.timeScale().setVisibleLogicalRange(range);
      return chart.takeScreenshot();
    } finally { chart.remove(); host.remove(); }
  }
  function chartPanel(canvas) {
    var h = 1464 * canvas.height / canvas.width;
    return { h: h + 24, mark: [800, h / 2], draw: function (ctx, x, y, w) { ctx.drawImage(canvas, x + 12, y + 12, w - 24, h); ctx.save(); ctx.globalAlpha = 0.07; ctx.fillStyle = "#e2e8f0"; ctx.font = '700 84px "JetBrains Mono", monospace'; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("coingyaan.com", x + w / 2, y + h / 2); ctx.restore(); } };
  }
  function priceShot() {
    if (!S.bars.length) return null;
    var last = S.bars[S.bars.length - 1], shot = offscreen(function (LC, chart) { chart.applyOptions({ timeScale: { timeVisible: px.chart.options().timeScale.timeVisible } }); fill(candleSet(LC, chart)); }, px.chart);
    return { title: "Bitcoin price chart (BTC/USDT)", file: "bitcoin-price-" + S.tf.toLowerCase(), timeframe: S.tf + " view, " + TF[S.tf][2] + ", volume in BTC. Last " + usd(last.c), stamp: "Data as of " + stamp(S.barsAt), source: "", share: "Bitcoin price " + usd(last.c) + " on CoinGyaan", panel: chartPanel(shot) };
  }
  function domShot() {
    var rows = shown(); if (!rows.length) return null;
    var shot = offscreen(function (LC, chart) { lines(LC, chart); }, dom.chart);
    return { title: "Bitcoin dominance chart", file: "bitcoin-dominance", timeframe: "Share of total crypto market cap, " + date(rows[0][0] * DAY) + " to " + date(rows[rows.length - 1][0] * DAY), stamp: "Daily records", source: "", share: "Bitcoin dominance chart on CoinGyaan",
      legend: ASSETS.filter(function (a, i) { return !i || S.overlay[a[1]]; }).map(function (a) { return { label: a[0], color: a[2] }; }), panel: chartPanel(shot) };
  }
  function shareShot() {
    var s = S.share; if (!s) return null;
    var diff = changeFrom(S.chg), period = { 1: "1D", 7: "7D", 30: "30D", 365: "1Y" }[S.chg];
    return { title: "Crypto market share today", file: "bitcoin-market-share", timeframe: "Bitcoin dominance " + s.vals[0].toFixed(2) + "%", stamp: "Data as of " + stamp(s.at), source: "", share: "Bitcoin dominance is " + s.vals[0].toFixed(2) + "% on CoinGyaan",
      panel: { h: 640, mark: [800, 610], draw: function (ctx, x, y, w, t) {
        var bx = x + 40, bw = w - 80, at = bx;
        s.vals.forEach(function (v, i) { var seg = bw * v / 100; ctx.fillStyle = ASSETS[i][2]; ctx.fillRect(at, y + 40, Math.max(1, seg - 3), 36); at += seg; });
        ctx.textBaseline = "middle"; ctx.font = "600 20px " + t.SANS; ctx.fillStyle = t.C.muted; ctx.textAlign = "left"; ctx.fillText("Asset", bx, y + 118);
        ctx.textAlign = "right"; ctx.fillText("Share", bx + bw * 0.72, y + 118); ctx.fillText(period + " change in points", bx + bw, y + 118);
        ASSETS.forEach(function (a, i) {
          var ry = y + 172 + i * 72;
          ctx.fillStyle = t.C.border; ctx.fillRect(bx, ry - 36, bw, 1);
          t.box(ctx, bx, ry - 9, 18, 18, 4, a[2]);
          ctx.textAlign = "left"; ctx.font = "600 28px " + t.SANS; ctx.fillStyle = t.C.text; ctx.fillText(a[0], bx + 32, ry);
          ctx.textAlign = "right"; ctx.font = "700 28px " + t.MONO; ctx.fillText(s.vals[i].toFixed(2) + "%", bx + bw * 0.72, ry);
          ctx.fillStyle = !diff ? DIM : diff[i] > 0 ? GREEN : diff[i] < 0 ? RED : t.C.muted;
          ctx.fillText(diff ? signed(diff[i], 2) : "no record yet", bx + bw, ry);
        });
      } } };
  }
  function returnsShot() {
    if (!S.months) return null;
    var tb = table(), rows = tb.rows.map(function (r) { return [String(r.y), r.cells]; }).concat([["Average", tb.avg]]), rh = 54;
    return { title: "Bitcoin monthly returns", file: "bitcoin-monthly-returns", timeframe: "BTC/USDT monthly closes in UTC. Dashed cell is the current month to date", stamp: "Data as of " + stamp(S.monthsAt), source: "", share: "Bitcoin monthly returns on CoinGyaan",
      panel: { h: 70 + rows.length * rh, mark: [800, (70 + rows.length * rh) / 2], draw: function (ctx, x, y, w, t) {
        var first = 130, cw = (w - 24 - first) / 13, ox = x + 12;
        ctx.textBaseline = "middle"; ctx.textAlign = "center"; ctx.font = "700 18px " + t.MONO; ctx.fillStyle = t.C.muted;
        MON.concat(["Year"]).forEach(function (n, i) { ctx.fillText(n, ox + first + cw * i + cw / 2, y + 34); });
        rows.forEach(function (r, j) {
          var cy = y + 60 + j * rh;
          ctx.textAlign = "left"; ctx.font = "700 19px " + t.MONO; ctx.fillStyle = t.C.text; ctx.fillText(r[0], ox + 14, cy + rh / 2);
          ctx.textAlign = "center"; ctx.font = "700 19px " + t.MONO;
          r[1].forEach(function (c, i) {
            var cx = ox + first + cw * i + 2;
            t.box(ctx, cx, cy + 2, cw - 4, rh - 4, 6, c.v === null ? t.C.bg : heatColor(c.v));
            if (c.live) { ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.strokeRect(cx + 3, cy + 5, cw - 10, rh - 10); ctx.restore(); }
            ctx.fillStyle = c.v === null ? DIM : "#ffffff"; ctx.fillText(pct(c.v), cx + (cw - 4) / 2, cy + rh / 2);
          });
        });
      } } };
  }

  function boot() {
    var LC = window.LightweightCharts; if (!LC || !q("px-chart")) return;
    px = { chart: LC.createChart(q("px-chart"), options(LC, { autoSize: true })) };
    px.set = candleSet(LC, px.chart);
    px.chart.subscribeCrosshairMove(function (p) {
      var b = p && p.time ? S.bars.filter(function (x) { return x.t / 1000 === p.time; })[0] : null;
      legend(b || S.bars[S.bars.length - 1]);
    });
    dom = { chart: LC.createChart(q("dom-chart"), options(LC, { autoSize: true })), series: [] };
    overlayButtons();
    seg("tf", function (v) { S.tf = v; loadBars(true); });
    seg("chg", function (v) { S.chg = +v; shareCard(); });
    seg("dom", function (v) { S.range = +v; domChart(); });
    if (window.CGSnap) {
      window.CGSnap.attach(q("cam-price"), priceShot); window.CGSnap.attach(q("cam-share"), shareShot);
      window.CGSnap.attach(q("cam-dom"), domShot); window.CGSnap.attach(q("cam-returns"), returnsShot);
    }
    ["btc", "usd"].forEach(function (k) {
      var e = q("conv-" + k); if (e) e.addEventListener("input", function () { convFrom = k; convert(); });
    });
    loadBars(true); loadMonths(); loadStats();
    json("/api/btc-dominance").then(function (d) { S.records = d.rows || []; }).catch(function () { S.records = null; }).then(function () { domChart(); shareCard(); });
    liveShare();
    setInterval(function () { if (!document.hidden) { loadStats(); loadBars(false); } }, 60000);
    setInterval(function () { if (!document.hidden) liveShare(); }, 600000);
  }
  if (document.readyState !== "loading") boot();
  else document.addEventListener("DOMContentLoaded", boot);
})();
