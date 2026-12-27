/* CoinGyaan · /markets/altcoins/ hydration. Live reading from /api/altcoins,
   history and leaders from /api/altcoins-history. */
(function () {
  "use strict";
  var DAY = 86400000, MIN_MOVE = 0.2;
  var COLOR = { index: "#f59e0b", cap: "#3b82f6" };
  var NAME = { btc: "Bitcoin Season", neutral: "Neutral", alt: "Altcoin Season" };
  var LIVE = null, H = null, range = "90", show = { index: true, cap: true }, shown = null;

  function q(s) { return document.querySelector('[data-cg="' + s + '"]'); }
  function txt(s, v) { var el = q(s); if (el && v != null) el.textContent = v; }
  function has(v) { return typeof v === "number" && isFinite(v); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function date(d, o) { return new Date(d * DAY).toLocaleDateString("en-GB", Object.assign({ timeZone: "UTC" }, o || { day: "numeric", month: "short", year: "numeric" })); }
  function short(d) { return date(d, { day: "numeric", month: "short" }); }
  function stampTime(iso) { return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC"; }
  function season(i) { return i >= 75 ? "alt" : i <= 25 ? "btc" : "neutral"; }
  function usd(v) { return v >= 1e12 ? "$" + (v / 1e12).toFixed(2) + "T" : "$" + (v / 1e9).toFixed(0) + "B"; }
  function pct(v) { return (v > 0 ? "+" : "") + v.toFixed(1) + "%"; }
  function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }

  function series() { return H && H.series ? H.series : []; }
  // the day the newest reading belongs to
  function today() { var r = series(); return r.length ? r[r.length - 1][0] : null; }

  /* ---------- overview ---------- */
  function cell(key, row, note) {
    var v = q(key), s = q(key + "-s");
    if (!v) return;
    if (!row) { v.textContent = "n/a"; v.className = ""; s.textContent = !H ? "History loading" : H.failed ? "History unavailable" : "No reading stored"; return; }
    v.textContent = row[1]; v.className = "al-t-" + season(row[1]);
    s.textContent = NAME[season(row[1])] + " \u00b7 " + (note || date(row[0]));
  }
  function overview() {
    var rows = series(), t = today();
    var by = {}; rows.forEach(function (r) { by[r[0]] = r; });
    cell("o-y", t != null ? by[t - 1] : null);
    cell("o-7", t != null ? by[t - 7] : null);
    cell("o-30", t != null ? by[t - 30] : null);
    var year = t != null ? new Date(t * DAY).getUTCFullYear() : null;
    var mine = rows.filter(function (r) { return new Date(r[0] * DAY).getUTCFullYear() === year; });
    var hi = null, lo = null, nh = 0, nl = 0;
    mine.forEach(function (r) {
      if (!hi || r[1] > hi[1]) { hi = r; nh = 1; } else if (r[1] === hi[1]) { hi = r; nh++; }
      if (!lo || r[1] < lo[1]) { lo = r; nl = 1; } else if (r[1] === lo[1]) { lo = r; nl++; }
    });
    var full = H && H.series && H.series.length;
    txt("o-hi-k", (year || "This year") + " high"); txt("o-lo-k", (year || "This year") + " low");
    cell("o-hi", full ? hi : null, full && hi ? (nh > 1 ? "latest of " + nh + " days, " : "") + short(hi[0]) : "");
    cell("o-lo", full ? lo : null, full && lo ? (nl > 1 ? "latest of " + nl + " days, " : "") + short(lo[0]) : "");
    var foot = q("o-foot");
    if (!foot) return;
    if (full && mine.length) {
      foot.textContent = "Yearly high and low cover " + date(mine[0][0]) + " to " + date(mine[mine.length - 1][0]) + ". Earlier readings are rebuilt from daily prices using today\u2019s coin list, so they are close estimates.";
    } else foot.textContent = H && H.failed ? "Past readings are unavailable right now." : H ? "Past readings are being collected. They appear here once the history is complete." : "Loading past readings.";
  }

  /* ---------- today's reading ---------- */
  function reading() {
    var p = LIVE, stamp = q("a-stamp");
    if (!p || !p.data) {
      if (stamp) stamp.innerHTML = '<i class="dot"></i>Live data unavailable';
      txt("a-index", "n/a"); txt("a-label", "Unavailable"); txt("a-note", "The reading is unavailable right now.");
      ["a-dom", "a-domtrend", "a-breadth"].forEach(function (k) { txt(k, "n/a"); });
      return;
    }
    var d = p.data, i = d.seasonIndex;
    if (stamp) stamp.innerHTML = '<i class="dot"></i>' + (p.status === "stale" ? "Delayed" : "Live") + " \u00b7 updated " + stampTime(p.asOf);
    if (has(i)) {
      var s = season(i);
      txt("a-index", i);
      var l = q("a-label"); l.textContent = NAME[s]; l.className = "al-class al-t-" + s;
      var m = q("a-marker"); m.style.left = Math.max(0, Math.min(100, i)) + "%"; m.hidden = false;
      txt("a-note", d.outperform + " of " + d.total + " eligible coins beat Bitcoin over the last " + d.window + ". " +
        (s === "alt" ? "Strength is broad across altcoins." : s === "btc" ? "Bitcoin is leading and most altcoins are lagging it." : "Neither side is clearly leading."));
      txt("a-breadth", d.outperform + " of " + d.total);
    } else { txt("a-index", "n/a"); txt("a-note", "The reading is unavailable right now."); }
    txt("a-dom", has(d.dominance) ? d.dominance.toFixed(1) + "%" : "n/a");
    var trend = d.domTrend + " since last update", t = today();
    if (H && H.dominance && t != null && has(d.dominance)) {
      var old = H.dominance.filter(function (x) { return x[0] === t - 7; })[0];
      if (old) {
        var diff = d.dominance - old[1];
        trend = (diff > MIN_MOVE ? "Rising" : diff < -MIN_MOVE ? "Falling" : "Steady") + " (" + (diff > 0 ? "+" : "") + diff.toFixed(1) + " pts in 7 days)";
      }
    }
    txt("a-domtrend", trend);
  }

  /* ---------- chart ---------- */
  function visible() {
    var rows = series();
    if (!rows.length || range === "0") return rows;
    var from = rows[rows.length - 1][0] - Number(range) + 1;
    return rows.filter(function (r) { return r[0] >= from; });
  }
  function chart() {
    var box = q("al-chart");
    if (!box) return;
    var rows = visible(), legend = q("al-legend");
    if (rows.length < 2) { legend.innerHTML = ""; shown = null; box.innerHTML = '<p class="al-empty">' + (H && H.failed ? "History is unavailable right now." : H ? "The history is still being collected. Today\u2019s reading is shown alongside." : "Loading history.") + "</p>"; return; }
    var caps = rows.filter(function (r) { return has(r[4]); }), cap = show.cap && caps.length > 1;
    var W = box.clientWidth || 320, Ht = box.clientHeight || 300, L = 30, R = caps.length > 1 ? 48 : 8, T = 26, B = 22;
    var d0 = rows[0][0], d1 = rows[rows.length - 1][0], span = d1 - d0 || 1;
    var x = function (d) { return L + (d - d0) / span * (W - L - R); };
    var y = function (v) { return T + (1 - v / 100) * (Ht - T - B); };
    var out = '<rect x="' + L + '" y="' + y(100) + '" width="' + (W - L - R) + '" height="' + (y(75) - y(100)) + '" fill="#22c55e" fill-opacity=".07"/><rect x="' + L + '" y="' + y(25) + '" width="' + (W - L - R) + '" height="' + (y(0) - y(25)) + '" fill="#3b82f6" fill-opacity=".08"/>';
    [0, 25, 50, 75, 100].forEach(function (v) {
      out += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="#1e2d45"' + (v === 25 || v === 75 ? ' stroke-dasharray="4 4"' : "") + '/><text x="' + (L - 6) + '" y="' + (y(v) + 3) + '" text-anchor="end">' + v + "</text>";
    });
    out += '<text x="0" y="9">Index</text>';
    var n = Math.min(W < 480 ? 3 : 5, rows.length);
    for (var k = 0; k < n; k++) {
      var d = Math.round(d0 + span * k / (n - 1));
      out += '<text x="' + x(d).toFixed(1) + '" y="' + (Ht - 6) + '" text-anchor="' + (k === 0 ? "start" : k === n - 1 ? "end" : "middle") + '">' + date(d, span > 120 ? { month: "short", year: "2-digit" } : { day: "numeric", month: "short" }) + "</text>";
    }
    if (cap) {
      var vals = caps.map(function (r) { return r[4]; }), lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), pad = (hi - lo) * 0.08 || hi * 0.02;
      lo = Math.max(0, lo - pad); hi += pad;
      var cy = function (v) { return T + (1 - (v - lo) / (hi - lo)) * (Ht - T - B); };
      for (var g = 0; g <= 4; g++) { var v = lo + (hi - lo) * g / 4; out += '<text x="' + (W - R + 6) + '" y="' + (cy(v) + 3).toFixed(1) + '" style="fill:' + COLOR.cap + '">' + usd(v) + "</text>"; }
      out += '<text x="' + W + '" y="9" text-anchor="end" style="fill:' + COLOR.cap + '">USD</text>';
      var pen = false, path = "";
      rows.forEach(function (r) { if (!has(r[4])) { pen = false; return; } path += (pen ? "L" : "M") + x(r[0]).toFixed(1) + " " + cy(r[4]).toFixed(1); pen = true; });
      out += '<path d="' + path + '" fill="none" stroke="' + COLOR.cap + '" stroke-width="1.8" stroke-linejoin="round"/>';
    }
    if (show.index) {
      var line = "";   // a missing day breaks the line
      rows.forEach(function (r, i) { line += (i && r[0] - rows[i - 1][0] === 1 ? "L" : "M") + x(r[0]).toFixed(1) + " " + y(r[1]).toFixed(1); });
      out += '<path d="' + line + '" fill="none" stroke="' + COLOR.index + '" stroke-width="' + (rows.length > 120 ? 1.4 : 2) + '" stroke-linejoin="round"/>';
      var end = rows[rows.length - 1];
      out += '<circle cx="' + x(end[0]) + '" cy="' + y(end[1]) + '" r="3.5" fill="' + COLOR.index + '"/>';
    }
    var items = [["index", "Altcoin Season Index (left)"]];
    if (caps.length > 1) items.push(["cap", "Estimated altcoin market cap, " + H.coverage.capCoins + " coins (right)"]);
    legend.innerHTML = items.map(function (i) { return '<button type="button" data-k="' + i[0] + '" class="' + (show[i[0]] ? "" : "off") + '" aria-pressed="' + show[i[0]] + '"><i style="background:' + COLOR[i[0]] + '"></i>' + i[1] + "</button>"; }).join("");
    shown = { from: d0, to: d1, legend: items.filter(function (i) { return show[i[0]]; }).map(function (i) { return { label: i[1], color: COLOR[i[0]] }; }) };
    box.innerHTML = '<svg viewBox="0 0 ' + W + " " + Ht + '" role="img" aria-label="Altcoin Season Index and altcoin market cap from ' + date(d0) + " to " + date(d1) + '">' + out + '<line class="cx" y1="' + T + '" y2="' + (Ht - B) + '" stroke="#94a3b8" stroke-dasharray="3 3" opacity="0"/></svg>';
    hover(box, rows, x);
  }
  function hover(box, rows, x) {
    var svg = box.querySelector("svg"), cross = svg.querySelector(".cx"), tip = document.createElement("div");
    tip.className = "al-tip"; tip.hidden = true; box.appendChild(tip);
    function move(e) {
      var px = e.clientX - svg.getBoundingClientRect().left, best = rows[0], gap = Infinity;
      rows.forEach(function (r) { var g = Math.abs(x(r[0]) - px); if (g < gap) { gap = g; best = r; } });
      var at = x(best[0]);
      cross.setAttribute("x1", at); cross.setAttribute("x2", at); cross.setAttribute("opacity", "1");
      tip.innerHTML = "<b>" + date(best[0]) + "</b>Index " + best[1] + " \u00b7 " + NAME[season(best[1])] + "<br>" + best[2] + " of " + best[3] + " beat BTC" +
        (has(best[4]) ? "<br>Est. altcoin cap " + usd(best[4]) : "") + "<br>" + (best[5] ? "Recorded on the day" : "Rebuilt from daily prices");
      tip.hidden = false;
      tip.style.left = Math.max(0, Math.min(box.clientWidth - tip.offsetWidth, at > box.clientWidth / 2 ? at - tip.offsetWidth - 10 : at + 10)) + "px";
    }
    svg.addEventListener("pointermove", move); svg.addEventListener("pointerdown", move);
    svg.addEventListener("pointerleave", function () { tip.hidden = true; cross.setAttribute("opacity", "0"); });
  }

  /* ---------- season history ---------- */
  function history() {
    var rows = series();
    if (!H || !H.series || !H.series.length) {
      ["h-cats", "h-strip", "h-trans"].forEach(function (s) { var el = q(s); if (el) el.innerHTML = s === "h-trans" ? '<tr><td colspan="4">History is being collected.</td></tr>' : ""; });
      txt("h-range", H && H.failed ? "History is unavailable right now." : H ? "The history is still being collected. This section fills in once it is complete." : "Loading history.");
      return;
    }
    var first = rows[0][0], lastD = rows[rows.length - 1][0], missing = lastD - first + 1 - rows.length;
    txt("h-range", "Covers " + date(first) + " to " + date(lastD) + ": " + plural(rows.length, "daily reading") + (missing ? ", " + plural(missing, "day") + " missing" : ", no gaps") + ".");
    var stats = { btc: { n: 0, best: 0 }, neutral: { n: 0, best: 0 }, alt: { n: 0, best: 0 } };
    var runs = [];
    rows.forEach(function (r, i) {
      var s = season(r[1]), cur = runs[runs.length - 1];
      if (cur && cur.s === s && r[0] - cur.to === 1) { cur.to = r[0]; cur.n++; }
      else runs.push({ s: s, from: r[0], to: r[0], n: 1, idx: r[1], prev: cur && r[0] - cur.to === 1 ? cur : null });
      stats[s].n++;
    });
    runs.forEach(function (x) { var st = stats[x.s]; if (x.n >= st.best) { st.best = x.n; st.run = x; } });
    q("h-cats").innerHTML = ["btc", "neutral", "alt"].map(function (k) {
      var s = stats[k], band = k === "btc" ? "Index 0 to 25" : k === "alt" ? "Index 75 to 100" : "Index 26 to 74";
      return '<div class="' + k + '"><span class="al-k">' + NAME[k] + '</span><b class="al-t-' + k + '">' + plural(s.n, "day") + "</b><small>" + Math.round(s.n / rows.length * 100) + "% of readings \u00b7 " + band + "</small><small>" +
        (s.run ? "Longest streak: " + plural(s.best, "day") + ", " + short(s.run.from) + " to " + date(s.run.to) : "No streak in this period") + "</small></div>";
    }).join("");
    var strip = "", prevTo = null;
    runs.forEach(function (x) {
      if (prevTo != null && x.from - prevTo > 1) strip += '<span class="gap" style="flex:' + (x.from - prevTo - 1) + '" title="No data"></span>';
      strip += '<span class="' + x.s + '" style="flex:' + x.n + '" title="' + NAME[x.s] + ": " + date(x.from) + " to " + date(x.to) + '"></span>';
      prevTo = x.to;
    });
    q("h-strip").innerHTML = strip;
    txt("h-from", date(first)); txt("h-to", date(lastD));
    var moves = runs.filter(function (x) { return x.prev; }).reverse();
    txt("h-count", plural(moves.length, "transition"));
    q("h-trans").innerHTML = moves.length ? moves.map(function (x) {
      return "<tr><td>" + date(x.from) + '</td><td><span class="al-t-' + x.prev.s + '">' + NAME[x.prev.s] + '</span> \u2192 <span class="al-t-' + x.s + '">' + NAME[x.s] + "</span></td><td>" + x.idx + "</td><td>" + plural(x.n, "day") + (x === runs[runs.length - 1] ? " so far" : "") + "</td></tr>";
    }).join("") : '<tr><td colspan="4">No change of season in this period.</td></tr>';
  }

  /* ---------- leaders and laggards ---------- */
  function movers() {
    var m = H && H.movers;
    [["m-up", "top"], ["m-dn", "bottom"]].forEach(function (p) {
      var el = q(p[0]);
      if (!el) return;
      var list = m && m[p[1]];
      if (!list || !list.length) { el.innerHTML = '<li style="display:block">' + (m ? "No coin in this group over the period." : H && H.failed ? "Unavailable right now." : H ? "Still collecting price history." : "Loading.") + "</li>"; return; }
      var max = Math.max.apply(null, list.map(function (c) { return Math.abs(c.rel); })) || 1;
      el.innerHTML = list.map(function (c) {
        return '<li><span class="al-name"><a href="https://coinmarketcap.com/currencies/' + encodeURIComponent(c.slug) + '/" target="_blank" rel="noopener nofollow">' + esc(c.name) + "<small>" + esc(c.symbol) + '</small></a></span><span class="al-rel">' + pct(c.rel) + '</span><span class="al-bar"><i style="width:' + (Math.abs(c.rel) / max * 100).toFixed(1) + '%"></i></span></li>';
      }).join("");
    });
    if (!m) return;
    var d = function (iso) { return date(Math.floor(Date.parse(iso) / DAY)); };
    txt("m-meta", "30 days, " + d(m.from) + " to " + d(m.to) + ". Universe: top " + m.universe + " coins by market cap without stablecoins, wrapped assets or gold tokens. Select a coin to see its details. " +
      m.beating + " of " + m.measured + " beat Bitcoin, which moved " + pct(m.btc30d) + " in US dollars. Updated " + stampTime(H.asOf) + ".");
  }

  function render() { reading(); overview(); chart(); history(); movers(); }

  function get(url) { return fetch(url, { headers: { accept: "application/json" } }).then(function (r) { return r.json(); }); }
  function load() {
    get("/api/altcoins").then(function (p) { LIVE = p; render(); }, function () { if (!LIVE) render(); });
    get("/api/altcoins-history").then(function (p) { H = p; render(); }, function () { if (!H || H.failed) { H = { series: [], movers: null, failed: true }; render(); } });
  }

  Array.prototype.forEach.call(document.querySelectorAll('[data-seg="al-range"] button'), function (b) {
    b.addEventListener("click", function () {
      Array.prototype.forEach.call(b.parentNode.children, function (x) { x.classList.toggle("on", x === b); });
      range = b.getAttribute("data-v"); chart();
    });
  });
  q("al-legend").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    var k = b.getAttribute("data-k"), other = k === "cap" ? "index" : "cap";
    if (show[k] && !show[other]) return;   // keep at least one line
    show[k] = !show[k]; chart();
  });
  if (window.CGSnap) window.CGSnap.attach(q("al-cam"), function () {
    if (!shown) return null;
    var host = q("al-chart"), pic = window.CGSnap.grab(host, function () {
      if (host.style.maxWidth === "none") host.style.height = "440px";
      chart();
    });
    if (!pic) return null;
    return { file: "altcoin-season-index", title: "Altcoin Season Index", timeframe: date(shown.from) + " to " + date(shown.to), legend: shown.legend,
      share: "Altcoin Season Index on CoinGyaan", chart: pic, stamp: "Data to " + date(shown.to) };
  });
  /* ---------- picture of a top 10 list, drawn for the camera menu ---------- */
  function listShot(key, title, file, color) {
    var m = H && H.movers, list = m && m[key];
    if (!list || !list.length) return null;
    var d = function (iso) { return date(Math.floor(Date.parse(iso) / DAY)); };
    var rowH = 66, h = list.length * rowH + 40;
    return {
      file: file, title: title, timeframe: "30 days against Bitcoin, " + d(m.from) + " to " + d(m.to), share: title + " on CoinGyaan",
      panel: {
        h: h, mark: [800, h / 2, 84],
        draw: function (ctx, x, y, w, kit) {
          var max = Math.max.apply(null, list.map(function (c) { return Math.abs(c.rel); })) || 1;
          list.forEach(function (c, i) {
            var top = y + 20 + i * rowH;
            ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
            ctx.font = "600 22px " + kit.MONO; ctx.fillStyle = kit.C.muted; ctx.fillText(String(i + 1), x + 32, top + 30);
            ctx.font = "600 26px " + kit.SANS; ctx.fillStyle = kit.C.text; ctx.fillText(c.name, x + 90, top + 30);
            var wide = ctx.measureText(c.name).width;
            ctx.font = "500 20px " + kit.MONO; ctx.fillStyle = kit.C.muted; ctx.fillText(c.symbol, x + 104 + wide, top + 30);
            ctx.textAlign = "right"; ctx.font = "700 26px " + kit.MONO; ctx.fillStyle = color; ctx.fillText(pct(c.rel), x + w - 32, top + 30);
            var full = w - 122;
            kit.box(ctx, x + 90, top + 42, full, 8, 4, kit.C.bg);
            kit.box(ctx, x + 90, top + 42, Math.max(8, full * Math.abs(c.rel) / max), 8, 4, color);
          });
        }
      }
    };
  }
  /* ---------- picture of today's reading ---------- */
  function nowShot() {
    var d = LIVE && LIVE.data;
    if (!d || !has(d.seasonIndex)) return null;
    var i = d.seasonIndex, s = season(i), tint = { btc: "#60a5fa", neutral: "#f59e0b", alt: "#22c55e" }[s];
    var stats = [["Bitcoin dominance", has(d.dominance) ? d.dominance.toFixed(1) + "%" : "n/a"], ["Eligible coins beating BTC", d.outperform + " of " + d.total], ["Index window", "90 days"]];
    var at = today();
    return {
      file: "altcoin-season-today", title: "Altcoin Season Index Today", share: "Altcoin Season Index is " + i + " (" + NAME[s] + ") on CoinGyaan",
      timeframe: at != null ? date(at) : "",
      panel: {
        h: 600, mark: [800, 560, 56],
        draw: function (ctx, x, y, w, kit) {
          var mid = x + w / 2, left = x + 120, wide = w - 240;
          ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
          ctx.font = "800 170px " + kit.MONO; ctx.fillStyle = kit.C.text; ctx.fillText(String(i), mid, y + 190);
          ctx.font = "600 24px " + kit.MONO; ctx.fillStyle = kit.C.muted; ctx.fillText("out of 100", mid, y + 232);
          ctx.font = "700 46px " + kit.SANS; ctx.fillStyle = tint; ctx.fillText(NAME[s], mid, y + 300);
          [[0, 0.25, "#3b82f6"], [0.25, 0.75, "#475569"], [0.75, 1, "#22c55e"]].forEach(function (z) {
            ctx.fillStyle = z[2]; ctx.fillRect(left + wide * z[0], y + 338, wide * (z[1] - z[0]), 16);
          });
          kit.box(ctx, left + wide * i / 100 - 5, y + 328, 10, 36, 4, "#ffffff");
          ctx.font = "600 20px " + kit.MONO; ctx.fillStyle = kit.C.muted;
          [0, 25, 75, 100].forEach(function (v) { ctx.fillText(String(v), left + wide * v / 100, y + 390); });
          stats.forEach(function (row, k) {
            var top = y + 420 + k * 46;
            ctx.textAlign = "left"; ctx.font = "500 24px " + kit.SANS; ctx.fillStyle = kit.C.muted; ctx.fillText(row[0], left, top + 24);
            ctx.textAlign = "right"; ctx.font = "700 24px " + kit.MONO; ctx.fillStyle = kit.C.text; ctx.fillText(row[1], left + wide, top + 24);
          });
        }
      }
    };
  }
  if (window.CGSnap) {
    window.CGSnap.attach(q("now-cam"), nowShot);
    window.CGSnap.attach(q("up-cam"), function () { return listShot("top", "Top Altcoin Outperformers vs Bitcoin", "altcoin-outperformers", "#22c55e"); });
    window.CGSnap.attach(q("dn-cam"), function () { return listShot("bottom", "Top Altcoin Underperformers vs Bitcoin", "altcoin-underperformers", "#ef4444"); });
  }
  var width = window.innerWidth, timer;
  window.addEventListener("resize", function () {
    if (window.innerWidth === width) return;
    width = window.innerWidth; clearTimeout(timer); timer = setTimeout(chart, 150);
  });
  load();
  setInterval(load, 300000);
})();
