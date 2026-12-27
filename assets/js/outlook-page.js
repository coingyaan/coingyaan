/* CoinGyaan · /bitcoin-outlook/ full page hydration.
   Fills the verdict panel, signals table and drivers from
   /api/bitcoin-outlook. Static editorial below stays regardless. */
(function () {
  "use strict";
  var API = "/api/bitcoin-outlook";
  var toneClass = { up: "st-green", down: "st-red", neutral: "st-amber", info: "st-blue" };
  var leanText = { up: "Bullish", down: "Bearish", neutral: "Neutral" };

  function q(sel) { return document.querySelector('[data-cg="' + sel + '"]'); }
  function txt(sel, val) { var el = q(sel); if (el && val != null) el.textContent = val; }
  function age(s) { if (s == null) return ""; if (s < 60) return "just now"; return Math.round(s / 60) + "m ago"; }
  function toneOfScore(s) { return s == null ? "neutral" : s > 0.1 ? "up" : s < -0.1 ? "down" : "neutral"; }
  function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]; }); }

  function fillMeta(sel, val, tone) {
    var el = q(sel); if (!el) return;
    el.textContent = val;
    if (el.classList.contains("st")) el.className = "st " + (toneClass[tone] || "st-amber");
  }

  var lastPayload = null;
  function apply(p) {
    lastPayload = p;
    if (!p || !p.data) { stampError(); return; }
    var d = p.data, t = d.tones || {}, s = p.signals || {}, sc = p.scores || {}, w = p.weights || {};

    var big = q("p-upside"); if (big) big.textContent = d.upsideProbability;
    txt("p-stance", d.stance.charAt(0).toUpperCase() + d.stance.slice(1));
    txt("p-summary", d.summary);
    txt("p-price", "$" + Number(d.price).toLocaleString("en-US"));
    fillMeta("p-direction", d.direction, t.direction);
    fillMeta("p-conf", d.confidenceLabel + " (" + d.confidence + ")", t.confidence);
    fillMeta("p-risk", d.risk, t.risk);
    fillMeta("p-condition", d.condition, t.condition);
    txt("p-momentum", d.momentum);
    txt("p-range", d.expectedRange.display + "  (\u00b1" + d.expectedRange.pct + "%)");

    var bd = q("p-bias-down"), bu = q("p-bias-up");
    if (bd) { bd.style.width = d.bias.downside + "%"; bd.textContent = d.bias.downside + "%"; }
    if (bu) { bu.style.width = d.bias.upside + "%"; bu.textContent = d.bias.upside + "%"; }
    txt("p-legend-down", "Downside " + d.bias.downside + "% \u2193");
    txt("p-legend-up", "\u2191 Upside " + d.bias.upside + "%");

    // how the number is built: 50 plus each signal's score x weight x spread
    var SPREAD = 35; // probSpread in functions/_lib/engine-config.js
    var has = function (v) { return v != null; };
    var signed = function (v) { return (v > 0 ? "+" : "") + v; };
    var rows = [
      ["trend", "Trend", has(sc.trend) ? (sc.trend > 0 ? "Above moving averages" : sc.trend < 0 ? "Below moving averages" : "Flat") : "n/a"],
      ["momentum", "Momentum (RSI and MACD)", has(s.rsi) ? "RSI " + s.rsi + (has(s.macdHist) ? ", MACD " + signed(s.macdHist) : "") : "n/a"],
      ["funding", "Funding (8h, OI weighted)", has(s.funding) ? signed(s.funding) + "%" : "n/a"],
      ["oi", "Open interest (24h)", has(s.oiChangePct) ? signed(s.oiChangePct) + "%" : "n/a"],
      ["etf", "ETF flows (5 day average)", has(sc.etf) ? (sc.etf > 0 ? "Net inflows" : sc.etf < 0 ? "Net outflows" : "Flat") : "n/a"],
      ["fng", "Sentiment (Fear and Greed)", has(s.fearGreed) ? s.fearGreed : "n/a"],
    ].map(function (r) {
      var ok = has(sc[r[0]]) && has(w[r[0]]);
      return { name: r[1], read: r[2], ok: ok, weight: ok ? w[r[0]] : null, pts: ok ? sc[r[0]] * w[r[0]] * SPREAD : null, tone: toneOfScore(sc[r[0]]) };
    });
    var total = rows.reduce(function (t, r) { return t + (r.pts || 0); }, 50);
    // round to tenths so the rows add up exactly to the engine's composite
    var live = rows.filter(function (r) { return r.ok; });
    if (has(p.composite) && live.length) {
      var gap = (50 + p.composite * SPREAD - total) / live.length;
      var tenths = live.map(function (r) { return (r.pts + gap) * 10; });
      var left = Math.round(p.composite * SPREAD * 10) - tenths.reduce(function (t, v) { return t + Math.floor(v); }, 0);
      var up = tenths.map(function (v, i) { return [v - Math.floor(v), i]; }).sort(function (a, b) { return b[0] - a[0]; }).slice(0, left).map(function (x) { return x[1]; });
      live.forEach(function (r, i) { r.pts = (Math.floor(tenths[i]) + (up.indexOf(i) >= 0 ? 1 : 0)) / 10; });
      total = live.reduce(function (t, r) { return t + r.pts; }, 50);
    }
    // hide the points if they no longer add up to the published number
    var addsUp = Math.abs(total - d.upsideProbability) <= 1;
    var tb = q("p-signals");
    if (tb) {
      var cell = function (cls, val) { return '<td class="' + cls + '">' + val + "</td>"; };
      var body = rows.map(function (r) {
        var pts = r.ok && addsUp ? r.pts.toFixed(1) : null;
        var ptsText = pts == null ? "--" : (pts > 0 ? "+" : "") + (pts === "-0.0" ? "0.0" : pts);
        var lean = r.ok ? '<i class="st ' + toneClass[r.tone] + '">' + leanText[r.tone] + "</i>" : '<i class="st st-muted">Not available</i>';
        return "<tr>" + cell("ol-sname", esc(r.name)) + cell("ol-read", esc(r.read)) + cell("ol-num", r.ok ? Math.round(r.weight * 100) + "%" : "--") +
          cell("ol-num ol-pts " + (pts > 0 ? "mc-up" : pts < 0 ? "mc-down" : ""), ptsText) + cell("ol-lean", lean) + "</tr>";
      }).join("");
      if (addsUp) {
        var sum = function (label, val, cls) { return '<tr class="' + cls + '"><td class="ol-sname" colspan="3">' + label + '</td><td class="ol-num ol-pts">' + val + '</td><td class="ol-lean"></td></tr>'; };
        body = sum("Starting point, an even chance", "50.0", "ol-base") + body + sum("Upside probability", d.upsideProbability + "%", "ol-total");
      }
      tb.innerHTML = body;
    }
    txt("p-how", "How we got to " + d.upsideProbability + "%");

    // reasons
    var rc = q("p-reasons");
    if (rc) {
      if (d.reasons && d.reasons.length) {
        rc.innerHTML = d.reasons.map(function (x) {
          return '<div class="ol-reason ol-' + (x.tone || "neutral") + '"><span class="ol-rtag">' + esc(x.signal) + "</span><span>" + esc(x.note) + "</span></div>";
        }).join("");
      } else { rc.innerHTML = '<p class="ol-empty">No standout drivers right now. Signals are balanced.</p>'; }
    }

    var stamp = q("p-stamp");
    if (stamp) {
      var label = p.status === "stale" ? "Delayed" : "Live";
      stamp.innerHTML = '<i class="dot"></i>' + label + " \u00b7 updated " + age(p.ageSeconds);
    }

    renderShort(p);
  }

  function cgPad2(n){return (n<10?"0":"")+n;}
  function cgUtcHM(ms){var d=new Date(ms);return cgPad2(d.getUTCHours())+":"+cgPad2(d.getUTCMinutes());}
  function cgTfWindow(tf){
    var ms={"15m":900000,"1h":3600000,"4h":14400000}[tf];
    if(!ms) return null;
    var start=Math.floor(Date.now()/ms)*ms;
    return { asOf: cgUtcHM(start), start: cgUtcHM(start), end: cgUtcHM(start+ms) };
  }
  function cgWhenBlock(tf){
    var ms={"15m":900000,"1h":3600000,"4h":14400000}[tf];
    if(!ms||!window.CGTime) return "";
    var start=window.CGTime.floorUTC(Date.now(), ms);
    return '<div class="stf-when"><span class="stf-asof">As of \u00b7 '+window.CGTime.stamp(start)+'</span>'+
           '<span class="stf-win">Signal window \u00b7 '+window.CGTime.window(start, start+ms)+'</span></div>';
  }
  function renderShort(p) {
    var host = q("p-short");
    if (!host) return;
    var st = p && p.shortTerm;
    if (!st || !st.frames || !st.frames.length) {
      host.innerHTML = '<div class="ol-empty">Short term signals are not available right now.</div>';
      return;
    }
    var updated = age(p.ageSeconds);
    host.innerHTML = st.frames.map(function (f) {
      if (!f.available) {
        return '<div class="stf-card stf-off">' +
          '<div class="stf-tf">' + esc(f.label) + '</div>' +
          '<div class="stf-dir"><i class="st st-muted">Not available</i></div>' +
          '<div class="stf-int">' + esc(f.interpretation || "") + '</div>' +
          '</div>';
      }
      var cls = toneClass[f.tone] || "st-amber";
      return '<div class="stf-card">' +
        '<div class="stf-tf">' + esc(f.label) + '</div>' +
        '<div class="stf-dir"><i class="st ' + cls + '">' + esc(f.direction) + '</i></div>' +
        cgWhenBlock(f.tf) +
        '<div class="stf-prob"><span class="stf-up">Upside ' + f.upside + '%</span><span class="stf-dn">Downside ' + f.downside + '%</span></div>' +
        '<div class="stf-bar"><i style="width:' + f.upside + '%"></i></div>' +
        '<div class="stf-conf">Confidence: <b>' + esc(f.confidenceLabel) + '</b> \u00b7 ' + f.confidence + '/100</div>' +
        '<div class="stf-int">' + esc(f.interpretation) + '</div>' +
        '<div class="stf-upd">Updated ' + updated + '</div>' +
        '</div>';
    }).join("");
  }

  /* ---- snapshot of the probability panel: published values only ---- */
  function snapshot() {
    var p = lastPayload; if (!p || !p.data) return null;
    var d = p.data, at = Date.parse(p.asOf), up = d.bias.upside, down = d.bias.downside;
    var sc = p.scores || {}, keys = ["trend", "momentum", "funding", "oi", "etf", "fng"];
    var n = keys.filter(function (k) { return sc[k] != null; }).length;
    var stance = d.stance.charAt(0).toUpperCase() + d.stance.slice(1);
    var metrics = [["Price", "$" + Number(d.price).toLocaleString("en-US")], ["Direction", d.direction], ["Confidence", d.confidenceLabel + " (" + d.confidence + ")"],
      ["Risk", d.risk], ["Market condition", d.condition], ["Momentum", d.momentum], ["Expected 24 hour range", d.expectedRange.display + "  (\u00b1" + d.expectedRange.pct + "%)"]];
    return {
      title: "Bitcoin Market Outlook Snapshot",
      timeframe: "Next 24 hours",
      stamp: isFinite(at) ? "Reading as of " + new Date(at).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC" + (p.status === "stale" ? " (delayed)" : "") : "",
      source: "CoinGyaan six signal model, " + n + " of 6 signals available. A probability is not a guarantee and this is not financial advice.",
      legend: [], file: "bitcoin-market-outlook-snapshot",
      share: "Bitcoin Market Outlook: " + d.upsideProbability + "% upside probability over the next 24 hours, via CoinGyaan",
      panel: { h: 640, mark: [800, 590], draw: function (ctx, x, y, w, k) {
        var C = k.C, lx = x + 56, lw = 620, rx = x + 780, end = x + w - 56;
        ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
        ctx.font = "600 22px " + k.SANS; ctx.fillStyle = C.muted; ctx.fillText("Upside probability over the next 24 hours", lx, y + 72);
        ctx.font = "800 150px " + k.MONO; ctx.fillStyle = C.text; ctx.fillText(d.upsideProbability + "%", lx, y + 232);
        ctx.font = "700 36px " + k.SANS;
        var lines = k.wrap(ctx, stance, lw); lines.forEach(function (l, i) { ctx.fillText(l, lx, y + 312 + i * 48); });
        var by = y + 312 + lines.length * 48 + 16, split = lw * down / 100;
        ctx.save(); k.box(ctx, lx, by, lw, 60, 12); ctx.clip();
        ctx.fillStyle = "#ef4444"; ctx.fillRect(lx, by, split, 60); ctx.fillStyle = "#22c55e"; ctx.fillRect(lx + split, by, lw - split, 60); ctx.restore();
        ctx.font = "600 22px " + k.SANS;
        ctx.fillStyle = "#f87171"; ctx.fillText("Downside " + down + "%", lx, by + 100);
        ctx.fillStyle = "#4ade80"; ctx.textAlign = "right"; ctx.fillText("Upside " + up + "%", lx + lw, by + 100);
        ctx.strokeStyle = C.border; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(x + 728, y + 48); ctx.lineTo(x + 728, y + 540); ctx.stroke();
        metrics.forEach(function (m, i) {
          var my = y + 84 + i * 72, size = 26;
          ctx.textAlign = "left"; ctx.font = "500 22px " + k.SANS; ctx.fillStyle = C.muted; ctx.fillText(m[0], rx, my);
          var room = end - rx - ctx.measureText(m[0]).width - 28;
          do { ctx.font = "700 " + size + "px " + k.MONO; size--; } while (ctx.measureText(m[1]).width > room && size > 16);
          ctx.textAlign = "right"; ctx.fillStyle = C.text; ctx.fillText(m[1], end, my);
          if (i < metrics.length - 1) { ctx.beginPath(); ctx.moveTo(rx, my + 30); ctx.lineTo(end, my + 30); ctx.stroke(); }
        });
        ctx.textAlign = "left";
      } }
    };
  }
  if (window.CGSnap) window.CGSnap.attach(q("p-stamp"), snapshot, true);

  function stampError() {
    var stamp = q("p-stamp");
    if (stamp) stamp.innerHTML = '<i class="dot"></i>Live data unavailable';
  }

  function load() {
    fetch(API, { headers: { accept: "application/json" } })
      .then(function (r) { return r.json(); }).then(apply).catch(stampError);
    window.addEventListener("cg-tz-change", function(){ if(lastPayload) renderShort(lastPayload); });
    setInterval(function(){ if(lastPayload) renderShort(lastPayload); }, 20000);
  }
  if (document.readyState !== "loading") load();
  else document.addEventListener("DOMContentLoaded", load);
  setInterval(load, 300000);
})();
