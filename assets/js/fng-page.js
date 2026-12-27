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
  // Speedometer. Segments sit at the real classification boundaries, so the needle and the label always agree.
  function gauge(v) {
    var EDGES = [0, 25.5, 46.5, 54.5, 75.5, 100], FILL = ["#9b2f26", "#c2741f", "#c9a227", "#2fa552", "#1f6b3a"];
    var CX = 200, CY = 196, R = 152, IN = 84;
    function pt(s, r) { var a = Math.PI * (1 - s / 100); return (CX + r * Math.cos(a)).toFixed(1) + " " + (CY - r * Math.sin(a)).toFixed(1); }
    var out = "";
    ZONES.forEach(function (z, i) {
      var a = EDGES[i], b = EDGES[i + 1];
      out += '<path class="fgx-seg" d="M' + pt(a, R) + " A" + R + " " + R + " 0 0 1 " + pt(b, R) + " L" + pt(b, IN) + " A" + IN + " " + IN + " 0 0 0 " + pt(a, IN) + 'Z" fill="' + FILL[i] + '"/>';
    });
    ZONES.forEach(function (z, i) {
      var mid = (EDGES[i] + EDGES[i + 1]) / 2, at = pt(mid, i === 2 ? 118 : 120).split(" "), words = z.name.split(" ");
      // the Neutral segment is narrow, so its name runs along the radius
      out += '<text class="fgx-seg-name" x="' + at[0] + '" y="' + at[1] + '"' + (i === 2 ? ' transform="rotate(' + (mid * 1.8 - 180) + " " + at.join(" ") + ')"' : "") + ">" +
        words.map(function (w, k) { return '<tspan x="' + at[0] + '" dy="' + (k ? "1.15em" : (words.length > 1 ? "-.22em" : ".35em")) + '">' + w + "</tspan>"; }).join("") + "</text>";
    });
    [0, 25, 50, 75, 100].forEach(function (s) {
      var a = pt(s, R + 3).split(" "), b = pt(s, R + 11).split(" "), c = pt(s, R + 24).split(" ");
      out += '<line class="fgx-tick" x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '"/><text class="fgx-num" x="' + c[0] + '" y="' + c[1] + '" dy=".35em">' + s + "</text>";
    });
    out += '<g class="fgx-needle" transform="rotate(' + (v * 1.8) + " " + CX + " " + CY + ')"><line x1="' + CX + '" y1="' + CY + '" x2="' + (CX - 80) + '" y2="' + CY + '"/>' +
      '<path d="M' + (CX - 94) + " " + CY + " l16 -7 v14 Z" + '"/></g>';
    out += '<circle class="fgx-pivot" cx="' + CX + '" cy="' + CY + '" r="11"/><circle cx="' + CX + '" cy="' + CY + '" r="4.5" fill="#fff"/>';
    return '<svg viewBox="0 6 400 204" role="img" aria-label="Score ' + v + " out of 100, " + ZONES[zi(v)].name + '">' + out + "</svg>";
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

  /* ---------- chart snapshot: reads what the chart is showing ---------- */
  function coverage(src, from, to) {
    var n = 0, a = null, b = null;
    for (var d = from; d <= to; d++) if (src[d] !== undefined) { n++; if (a === null) a = d; b = d; }
    return { n: n, from: a, to: b, missing: to - from + 1 - n };
  }
  function days(n) { return n.toLocaleString("en-US") + (n === 1 ? " day" : " days"); }
  function snapshot() {
    if (first === null) return null;
    var svg = q("chart").querySelector("svg"); if (!svg) return null;
    var span = RANGES.filter(function (r) { return r[0] === range; })[0][1];
    var from = span ? Math.max(first, last - span + 1) : first;
    var s = coverage(fng, from, last), p = coverage(price, from, last), priced = p.n > 0;
    var legend = [{ label: "Fear & Greed score (left)", color: "#e2e8f0" }];
    if (priced) legend.push({ label: "Bitcoin price (right)", color: "#f59e0b" });
    ZONES.forEach(function (z) { legend.push({ label: z.name + " zone", color: z.color }); });
    var cover = "Sentiment coverage: " + days(s.n) + ", " + date(s.from) + " to " + date(s.to) + (s.missing ? ", " + days(s.missing) + " missing" : "") + ". " +
      (priced ? "Bitcoin price coverage: " + days(p.n) + ", " + date(p.from) + " to " + date(p.to) + "." : "Bitcoin price was not available.");
    return {
      title: "Crypto Fear and Greed Index: " + fng[last] + " (" + ZONES[zi(fng[last])].name + ")",
      timeframe: (range === "All" ? (limited ? "All readings held" : "All history") : range + " view") + ", " + date(from) + " to " + date(last),
      stamp: (last >= today() ? "Latest reading " : "Delayed, latest reading ") + date(last) + " (UTC)",
      source: cover + " Sentiment: Alternative.me." + (priced ? " Price: Binance daily close." : "") + (limited ? " Full history was unavailable." : ""),
      legend: legend, file: "fear-and-greed-history-" + range.toLowerCase(),
      share: "Crypto Fear and Greed Index: " + fng[last] + " (" + ZONES[zi(fng[last])].name + ") on " + date(last) + ", via CoinGyaan",
      chart: window.CGSnap.grab(q("chart"), chart, function (i, n) {
        return window.CGSnap.axisDate(Math.round(from + (last - from) * i / (n - 1)) * DAY, from * DAY, last * DAY);
      })
    };
  }
  /* ---------- gauge snapshot: today's reading only ---------- */
  var METER = ["#9b2f26", "#c2741f", "#c9a227", "#2fa552", "#1f6b3a"], INK = ["#f87171", "#fb923c", "#facc15", "#4ade80", "#34d399"];
  function gaugeSnapshot() {
    if (first === null) return null;
    var v = fng[last], i = zi(v), name = ZONES[i].name, s = streak();
    function past(label, back) {
      var d = last - back;
      return has(d) ? [label, String(fng[d]), ZONES[zi(fng[d])].name, date(d), INK[zi(fng[d])]] : [label, "n/a", "Not available", date(d), "#94a3b8"];
    }
    var cards = [past("Yesterday", 1), past("Last week", 7), past("Last month", 30),
      ["Days in Extreme Fear", s.n ? s.n + (s.open ? "+" : "") : "0", s.n === 1 ? "consecutive day" : "consecutive days",
        s.n ? (s.open ? "At least since " : "Since ") + date(last - s.n + 1) : "Not in Extreme Fear now", s.n ? INK[0] : "#e2e8f0"]];
    var fresh = last >= today();
    return {
      title: "Fear & Greed Gauge Snapshot",
      timeframe: "Crypto Fear and Greed Index",
      stamp: (fresh ? "Reading for " : "Delayed, latest reading is for ") + date(last) + " (UTC)",
      source: "Source: Alternative.me." + (limited ? " Full history was unavailable. Data held: " + date(first) + " to " + date(last) + "." : ""),
      legend: [], file: "fear-and-greed-gauge",
      share: "Crypto Fear and Greed Index today: " + v + " out of 100 (" + name + "), " + date(last) + ", via CoinGyaan",
      panel: { h: 1010, mark: [800, 385, 42], draw: function (ctx, x, y, w, k) {
        var cx = x + w / 2, cy = y + 520;
        window.CGSnap.gauge(ctx, cx, cy, 430, v, ZONES.map(function (z) { return z.name; }), METER);
        ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
        ctx.fillStyle = INK[i]; ctx.font = "800 130px " + k.MONO; ctx.fillText(String(v), cx, cy + 160);
        ctx.fillStyle = k.C.muted; ctx.font = "600 24px " + k.MONO; ctx.fillText("out of 100", cx, cy + 204);
        ctx.fillStyle = INK[i]; ctx.font = "700 46px " + k.MONO; ctx.fillText(name.toUpperCase(), cx, cy + 270);
        var gap = 20, cw = (w - 80 - gap * 3) / 4, top = cy + 310;
        cards.forEach(function (c, n) {
          var bx = x + 40 + n * (cw + gap), mid = bx + cw / 2;
          k.box(ctx, bx, top, cw, 160, 12, k.C.bg, k.C.border);
          ctx.fillStyle = k.C.muted; ctx.font = "600 19px " + k.SANS; ctx.fillText(c[0], mid, top + 34);
          ctx.fillStyle = c[4]; ctx.font = "700 46px " + k.MONO; ctx.fillText(c[1], mid, top + 88);
          ctx.fillStyle = k.C.text; ctx.font = "600 19px " + k.SANS; ctx.fillText(c[2], mid, top + 120);
          ctx.fillStyle = k.C.muted; ctx.font = "500 17px " + k.SANS; ctx.fillText(c[3], mid, top + 146);
        });
        ctx.textAlign = "left";
      } }
    };
  }

  function init() {
    if (!q("gauge")) return;
    if (window.CGSnap) {
      window.CGSnap.attach(q("ranges"), snapshot, true, { label: "Historical chart snapshot" });
      window.CGSnap.attach(q("gauge").parentNode, gaugeSnapshot, false, { label: "Gauge snapshot", corner: true });
    }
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
