/* CoinGyaan · /fear-greed-index/ page.
   Sentiment: full daily history from Alternative.me (falls back to /api/fear-greed).
   Price: Binance BTCUSDT daily close. All dates are UTC. Missing days stay missing. */
(function () {
  "use strict";
  var FNG = "https://api.alternative.me/fng/?limit=0&format=json";
  var BTC = "https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1d&limit=1000&startTime=";
  var DAY = 86400000, START = Date.UTC(2018, 1, 1) / DAY;
  var ZONES = [
    { max: 25, name: "Extreme Fear", color: "#ea3943" },
    { max: 46, name: "Fear", color: "#f97316" },
    { max: 54, name: "Neutral", color: "#94a3b8" },
    { max: 75, name: "Greed", color: "#4ade80" },
    { max: 100, name: "Extreme Greed", color: "#16a34a" }
  ];
  var HORIZONS = [1, 7, 30, 90], MIN_SAMPLE = 30;
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  var fng = {}, price = {}, first = null, last = null, limited = false, nextIn = null;
  var range = "1Y", year = null, picked = null;

  function q(k) { return document.querySelector('[data-cg="' + k + '"]'); }
  function set(k, v) { var e = q(k); if (e) e.textContent = v; }
  function zi(v) { for (var i = 0; i < ZONES.length; i++) if (v <= ZONES[i].max) return i; return 4; }
  function today() { return Math.floor(Date.now() / DAY); }
  function date(d, noYear) {
    var x = new Date(d * DAY);
    return x.getUTCDate() + " " + MONTHS[x.getUTCMonth()] + (noYear ? "" : " " + x.getUTCFullYear());
  }
  function usd(v) { return "$" + Math.round(v).toLocaleString("en-US"); }
  function has(d) { return fng[d] !== undefined; }

  /* ---------- pure calculations ---------- */
  function streak() {
    var d = last, n = 0;
    while (has(d) && fng[d] <= 25) { n++; d--; }
    return { n: n, open: n > 0 && !has(d) && d >= START };  // open = missing data hides the true start
  }
  function median(a) {
    if (!a.length) return null;
    var s = a.slice().sort(function (x, y) { return x - y; }), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  function forward() {
    var cut = today();  // today's candle is still open, so it is never used
    var rows = [0, 1, 2, 3, 4, 5].map(function () { return { days: 0, r: [[], [], [], []] }; });
    for (var d = first; d <= last && d < cut; d++) {
      if (!has(d) || !price[d]) continue;
      var both = [rows[zi(fng[d])], rows[5]];
      both.forEach(function (row) { row.days++; });
      for (var h = 0; h < HORIZONS.length; h++) {
        var t = d + HORIZONS[h];
        if (t >= cut || !price[t]) continue;
        var ret = price[t] / price[d] - 1;
        both[0].r[h].push(ret); both[1].r[h].push(ret);
      }
    }
    return rows.map(function (row) {
      var r30 = row.r[2];
      return {
        days: row.days,
        h: row.r.map(function (a) { return { n: a.length, median: a.length >= MIN_SAMPLE ? median(a) : null }; }),
        up30: r30.length >= MIN_SAMPLE ? r30.filter(function (x) { return x > 0; }).length / r30.length : null
      };
    });
  }

  /* ---------- overview ---------- */
  function gauge(v) {
    function pt(s, r) { var a = Math.PI * (1 - s / 100); return (150 + r * Math.cos(a)).toFixed(1) + " " + (145 - r * Math.sin(a)).toFixed(1); }
    var from = 0, out = "";
    ZONES.forEach(function (z) {
      var to = z.max === 100 ? 100 : z.max + 0.5;
      out += '<path d="M' + pt(from, 118) + " A118 118 0 0 1 " + pt(to, 118) + '" fill="none" stroke="' + z.color + '" stroke-width="14" opacity="' + (zi(v) === ZONES.indexOf(z) ? 1 : 0.32) + '"/>';
      from = to;
    });
    var m = pt(v, 118).split(" ");
    out += '<circle cx="' + m[0] + '" cy="' + m[1] + '" r="10" fill="#fff" stroke="' + ZONES[zi(v)].color + '" stroke-width="4"/>';
    out += '<text x="32" y="162" text-anchor="middle">0</text><text x="268" y="162" text-anchor="middle">100</text>';
    return '<svg viewBox="0 0 300 168" role="img" aria-label="Score ' + v + ' out of 100">' + out + "</svg>";
  }

  function past(key, days) {
    var d = last - days, b = q(key), c = q(key + "c");
    if (!has(d)) { b.textContent = "Unavailable"; b.className = "na"; b.style.color = ""; c.textContent = date(d, true); return; }
    var z = ZONES[zi(fng[d])];
    b.textContent = fng[d]; b.className = ""; b.style.color = z.color; c.textContent = z.name + " · " + date(d, true);
  }

  function overview() {
    var v = fng[last], z = ZONES[zi(v)];
    q("gauge").innerHTML = gauge(v);
    q("score").innerHTML = v + "<small> / 100</small>"; q("score").style.color = z.color;
    set("class", z.name); q("class").style.color = z.color;
    past("d1", 1); past("d7", 7); past("d30", 30);

    var s = streak();
    set("streak", s.n ? (s.open ? s.n + "+" : s.n) + (s.n === 1 ? " day" : " days") : "0 days");
    q("streak").style.color = s.n ? ZONES[0].color : "";
    set("streakc", s.n ? (s.open ? "At least since " : "Since ") + date(last - s.n + 1) : "Not in Extreme Fear now");

    var meaning = [
      "Traders are very reluctant to take risk and selling pressure or recent losses dominate the mood.",
      "Caution is higher than confidence and buyers are holding back.",
      "Neither buyers nor sellers have a clear grip on the mood.",
      "Confidence is building and buyers are more willing to take risk.",
      "Optimism is stretched and many traders are chasing the move."
    ][zi(v)];
    var move = "";
    if (has(last - 1)) {
      var diff = v - fng[last - 1];
      move = diff === 0 ? ", unchanged from yesterday" : ", " + (diff > 0 ? "up " : "down ") + Math.abs(diff) + (Math.abs(diff) === 1 ? " point" : " points") + " from yesterday";
    }
    var say = "The index reads " + v + " (" + z.name + ")" + move + ". " + meaning;
    set("say", say);

    var fresh = last >= today();
    var st = fresh ? "Reading for " + date(last) + " (UTC)" : "Delayed: latest reading is " + date(last) + " (UTC)";
    if (fresh && nextIn > 0) st += " · next in about " + Math.max(1, Math.round(nextIn / 3600)) + "h";
    if (limited) st += " · full history unavailable, showing recent days only";
    set("status", st);
    set("faq-today", "The latest reading is " + v + " (" + z.name + ") for " + date(last) + ".");
    set("faq-streak", s.n ? "Right now the count is " + (s.open ? "at least " : "") + s.n + (s.n === 1 ? " day." : " days.") : "Right now the index is not in extreme fear.");
  }

  /* ---------- chart ---------- */
  var RANGES = [["1M", 30], ["3M", 91], ["6M", 182], ["1Y", 365], ["All", 0]];

  function chart() {
    var avail = last - first + 1;
    var list = RANGES.filter(function (r) { return !r[1] || avail >= r[1]; });
    if (!list.some(function (r) { return r[0] === range; })) range = "All";
    var bar = q("ranges");
    bar.innerHTML = list.map(function (r) { return '<button type="button" data-r="' + r[0] + '"' + (r[0] === range ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + ">" + r[0] + "</button>"; }).join("");
    var days = list.filter(function (r) { return r[0] === range; })[0][1];
    var a = days ? last - days + 1 : first, b = last;

    var box = q("chart"), W = Math.max(300, box.clientWidth), H = W < 600 ? 300 : 420;
    var L = 30, R = 46, T = 8, B = 24, pw = W - L - R, ph = H - T - B;
    function x(d) { return L + (b === a ? 0 : (d - a) / (b - a)) * pw; }
    function y(v) { return T + (1 - v / 100) * ph; }

    var lo = Infinity, hi = -Infinity;
    for (var d = a; d <= b; d++) if (price[d]) { lo = Math.min(lo, price[d]); hi = Math.max(hi, price[d]); }
    var priced = hi > -Infinity, pad = priced ? (hi - lo) * 0.06 || hi * 0.02 : 0;
    lo = Math.max(0, lo - pad); hi += pad;
    function yp(v) { return T + (1 - (v - lo) / (hi - lo)) * ph; }

    var s = "", edges = [0, 25.5, 46.5, 54.5, 75.5, 100];
    ZONES.forEach(function (z, i) {
      s += '<rect x="' + L + '" y="' + y(edges[i + 1]) + '" width="' + pw + '" height="' + (y(edges[i]) - y(edges[i + 1])) + '" fill="' + z.color + '" opacity=".11"/>';
    });
    [0, 25, 50, 75, 100].forEach(function (v) {
      s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="#1e3048"/><text x="' + (L - 6) + '" y="' + (y(v) + 3) + '" text-anchor="end">' + v + "</text>";
    });
    if (priced) for (var i = 0; i <= 4; i++) {
      var pv = lo + (hi - lo) * i / 4;
      s += '<text x="' + (W - R + 6) + '" y="' + (yp(pv) + 3) + '">$' + (pv >= 1000 ? Math.round(pv / 1000) + "K" : Math.round(pv)) + "</text>";
    }
    var ticks = W < 600 ? 4 : 8, span = b - a;
    for (var t = 0; t < ticks; t++) {
      var td = Math.round(a + span * t / (ticks - 1)), dt = new Date(td * DAY);
      var label = span > 400 ? MONTHS[dt.getUTCMonth()] + " " + String(dt.getUTCFullYear()).slice(2) : date(td, true);
      s += '<text x="' + x(td) + '" y="' + (H - 6) + '" text-anchor="' + (t === 0 ? "start" : t === ticks - 1 ? "end" : "middle") + '">' + label + "</text>";
    }
    function path(src, fy) {
      var p = "", pen = false;
      for (var d = a; d <= b; d++) {
        if (src[d] === undefined) { pen = false; continue; }
        p += (pen ? "L" : "M") + x(d).toFixed(1) + " " + fy(src[d]).toFixed(1);
        if (!pen) p += "h0.01";  // keeps a lone day visible
        pen = true;
      }
      return p;
    }
    if (priced) s += '<path d="' + path(price, yp) + '" fill="none" stroke="#f59e0b" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>';
    s += '<path d="' + path(fng, y) + '" fill="none" stroke="#e2e8f0" stroke-width="' + (span > 700 ? 1 : 1.5) + '" stroke-linejoin="round" stroke-linecap="round"/>';
    s += '<line class="cx" y1="' + T + '" y2="' + (T + ph) + '" stroke="#94a3b8" stroke-dasharray="3 3" style="display:none"/><circle class="cd" r="4" fill="#fff" style="display:none"/>';
    box.innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" height="' + H + '" role="img" aria-label="Fear and Greed score and Bitcoin price from ' + date(a) + " to " + date(b) + '">' + s + "</svg>";

    var svg = box.firstChild, cx = svg.querySelector(".cx"), cd = svg.querySelector(".cd");
    function move(e) {
      var rect = svg.getBoundingClientRect(), px = (e.clientX - rect.left) * W / rect.width;
      var d = Math.round(a + Math.max(0, Math.min(1, (px - L) / pw)) * (b - a));
      cx.setAttribute("x1", x(d)); cx.setAttribute("x2", x(d)); cx.style.display = "";
      if (has(d)) { cd.setAttribute("cx", x(d)); cd.setAttribute("cy", y(fng[d])); cd.style.display = ""; } else cd.style.display = "none";
      set("tip", date(d) + " · " + (has(d) ? "Score " + fng[d] + " · " + ZONES[zi(fng[d])].name : "No sentiment reading") + " · BTC " + (price[d] ? usd(price[d]) + (d === today() ? " (so far)" : "") : "unavailable"));
    }
    svg.addEventListener("pointermove", move);
    svg.addEventListener("pointerdown", move);
  }

  /* ---------- calendar ---------- */
  function yearBounds(y) { return [Date.UTC(y, 0, 1) / DAY, Date.UTC(y, 11, 31) / DAY]; }
  function yearOf(d) { return new Date(d * DAY).getUTCFullYear(); }

  function calendar() {
    var years = [];
    for (var y = yearOf(last); y >= yearOf(first); y--) {
      var yb = yearBounds(y);
      for (var k = yb[0]; k <= yb[1]; k++) if (has(k)) { years.push(y); break; }
    }
    if (years.indexOf(year) === -1) year = years[0];
    q("years").innerHTML = years.map(function (y) { return '<button type="button" data-y="' + y + '"' + (y === year ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + ">" + y + "</button>"; }).join("");

    var b = yearBounds(year), lead = (new Date(b[0] * DAY).getUTCDay() + 6) % 7;  // Monday first
    var C = 14, G = 3, L = 30, T = 16, counts = [0, 0, 0, 0, 0], s = "", end = Math.min(b[1], today());
    for (var d = b[0]; d <= b[1]; d++) {
      var i = d - b[0] + lead, cx = L + Math.floor(i / 7) * (C + G), cy = T + (i % 7) * (C + G);
      var dt = new Date(d * DAY);
      if (dt.getUTCDate() === 1) s += '<text x="' + cx + '" y="10">' + MONTHS[dt.getUTCMonth()] + "</text>";
      if (d > end) continue;
      var v = fng[d], fill;
      if (v === undefined) fill = 'fill="transparent" stroke="#1e3048"';
      else { counts[zi(v)]++; fill = 'fill="' + ZONES[zi(v)].color + '"'; }
      s += '<rect data-d="' + d + '" x="' + cx + '" y="' + cy + '" width="' + C + '" height="' + C + '" rx="3" ' + fill + "><title>" + describe(d) + "</title></rect>";
    }
    [["Mon", 0], ["Wed", 2], ["Fri", 4]].forEach(function (w) { s += '<text x="0" y="' + (T + w[1] * (C + G) + 11) + '">' + w[0] + "</text>"; });
    var cols = Math.ceil((b[1] - b[0] + 1 + lead) / 7);
    q("cal").innerHTML = '<svg viewBox="0 0 ' + (L + cols * (C + G)) + " " + (T + 7 * (C + G)) + '">' + s + "</svg>";
    set("cal-sum", year + ": " + (counts[0] + counts[1]) + " days of fear, " + counts[2] + " neutral and " + (counts[3] + counts[4]) + " of greed. " + counts[0] + " were Extreme Fear and " + counts[4] + " Extreme Greed.");
    var wrap = q("calwrap");
    if (year === yearOf(last)) wrap.scrollLeft = wrap.scrollWidth * ((last - b[0]) / 365) - wrap.clientWidth + 60; else wrap.scrollLeft = 0;
    picked = null; set("cal-tip", "Hover or tap a day to see its score.");
  }
  function describe(d) { return date(d) + " · " + (has(d) ? "Score " + fng[d] + " · " + ZONES[zi(fng[d])].name : "No data"); }
  function pick(d) {
    var r = q("cal").querySelector('rect[data-d="' + d + '"]');
    if (!r) return;
    var old = q("cal").querySelector("rect.sel"); if (old) old.classList.remove("sel");
    r.classList.add("sel"); picked = d; set("cal-tip", describe(d));
  }

  /* ---------- forward returns table ---------- */
  function table() {
    var body = q("next");
    if (!Object.keys(price).length) {
      body.innerHTML = '<tr><td colspan="7">Insufficient historical data. Bitcoin price history could not be loaded.</td></tr>';
      return;
    }
    var rows = forward();
    function pct(v) { var t = (v * 100).toFixed(1); return (t === "-0.0" || t === "0.0" ? "0.0" : (v > 0 ? "+" : "") + t) + "%"; }
    function cell(h) {
      if (h.median === null) return "<td><small>Insufficient historical data</small><small>n=" + h.n.toLocaleString("en-US") + "</small></td>";
      return '<td><b class="' + (Math.abs(h.median) < 0.0005 ? "" : h.median > 0 ? "up" : "down") + '">' + pct(h.median) + "</b><small>n=" + h.n.toLocaleString("en-US") + "</small></td>";
    }
    body.innerHTML = rows.slice(0, 5).map(function (r, i) {
      return '<tr><th scope="row"><i class="z' + i + '"></i>' + ZONES[i].name + "</th><td><b>" + r.days.toLocaleString("en-US") + "</b></td>" +
        r.h.map(cell).join("") + "<td>" + (r.up30 === null ? "<small>Insufficient historical data</small>" : "<b>" + Math.round(r.up30 * 100) + "%</b><small>n=" + r.h[2].n.toLocaleString("en-US") + "</small>") + "</td></tr>";
    }).join("");
    var all = rows[5];
    if (all.up30 !== null) set("next-all", "For comparison, the median across all " + all.days.toLocaleString("en-US") + " days was " +
      all.h.map(function (h, i) { return pct(h.median) + " after " + HORIZONS[i] + (HORIZONS[i] === 1 ? " day" : " days"); }).join(", ").replace(/, ([^,]*)$/, " and $1") +
      ", with Bitcoin higher after 30 days " + Math.round(all.up30 * 100) + "% of the time.");
  }

  /* ---------- data ---------- */
  function getJson(url) {
    var c = new AbortController(), t = setTimeout(function () { c.abort(); }, 12000);
    return fetch(url, { signal: c.signal }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) { clearTimeout(t); return j; }, function (e) { clearTimeout(t); throw e; });
  }
  function addReading(t, v) {
    var d = Math.floor(t / 86400), n = Number(v);
    if (v === "" || v === null || !isFinite(n) || n < 0 || n > 100 || !isFinite(d) || d < START) return;
    fng[d] = Math.round(n);
    if (first === null || d < first) first = d;
    if (last === null || d > last) last = d;
  }
  function loadSentiment() {
    return getJson(FNG).then(function (j) {
      if (!j.data || !j.data.length) throw new Error("empty");
      limited = false;
      nextIn = Number(j.data[0].time_until_update) || null;
      j.data.forEach(function (r) { addReading(Number(r.timestamp), r.value); });
    }).catch(function () {
      return getJson("/api/fear-greed").then(function (p) {
        if (first !== null) return;
        limited = true;
        (p.history || []).forEach(function (r) { addReading(r.t, r.v); });
      });
    });
  }
  function loadPrice(from, hops) {
    return getJson(BTC + from * DAY).then(function (k) {
      k.forEach(function (r) { var v = Number(r[4]); if (v > 0) price[Math.floor(r[0] / DAY)] = v; });
      if (k.length === 1000 && hops < 8) return loadPrice(Math.floor(k[999][0] / DAY) + 1, hops + 1);
    });
  }

  function render() {
    if (first === null) {
      set("class", "Unavailable"); set("say", "The sentiment reading could not be loaded. Please try again shortly."); set("status", "Data unavailable");
      q("chart").innerHTML = q("cal").innerHTML = '<div class="fgx-empty">History unavailable</div>';
      q("next").innerHTML = '<tr><td colspan="7">Insufficient historical data</td></tr>';
      return;
    }
    overview(); chart(); calendar(); table();
  }

  function init() {
    if (!q("gauge")) return;
    var s = loadSentiment().catch(function () {}), p = loadPrice(START, 0).catch(function () {});
    s.then(function () { if (first !== null) overview(); });
    Promise.all([s, p]).then(render);

    q("ranges").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) { range = b.getAttribute("data-r"); chart(); } });
    q("years").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) { year = Number(b.getAttribute("data-y")); calendar(); } });
    var cal = q("cal");
    ["pointerover", "click"].forEach(function (ev) {
      cal.addEventListener(ev, function (e) { var d = e.target.getAttribute && e.target.getAttribute("data-d"); if (d) pick(Number(d)); });
    });
    cal.addEventListener("keydown", function (e) {
      var step = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[e.key];
      if (!step) return;
      e.preventDefault();
      var b = yearBounds(year);
      pick(picked === null ? Math.max(b[0], Math.min(last, b[1])) : picked + step);
    });
    var w = window.innerWidth, timer;
    window.addEventListener("resize", function () {
      if (window.innerWidth === w || first === null) return;
      w = window.innerWidth; clearTimeout(timer); timer = setTimeout(chart, 150);
    });
    setInterval(function () { if (!document.hidden) loadSentiment().then(function () { if (first !== null) { overview(); chart(); } }).catch(function () {}); }, 1800000);
  }
  if (document.readyState !== "loading") init();
  else document.addEventListener("DOMContentLoaded", init);
})();
