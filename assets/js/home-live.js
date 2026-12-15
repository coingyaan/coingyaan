/* CoinGyaan · homepage ticker + Live Market Snapshot hydration.
   Wires the fields we have live data for (prices, dominance, Fear and Greed,
   Bitcoin Outlook direction). Funding and Open Interest stay static until their
   engines exist. Static values remain on any fetch error. */
(function () {
  "use strict";
  var toneColor = { up: "#16c784", down: "#ea3943", neutral: "#f59e0b", Bullish: "#16c784", Bearish: "#ea3943", Neutral: "#f59e0b" };

  function q(sel) { return document.querySelector('[data-cg="' + sel + '"]'); }
  function txt(sel, v) { var el = q(sel); if (el && v != null) el.textContent = v; }

  function price(n) {
    if (n == null) return null;
    if (n >= 10000) return "$" + Math.round(n).toLocaleString("en-US");
    return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function pct(n) { return (n >= 0 ? "+" : "") + n.toFixed(1) + "%"; }
  function setChange(sel, n) {
    var el = q(sel); if (!el || n == null) return;
    el.textContent = pct(n);
    el.className = n >= 0 ? "up" : "down";
  }

  // Freshness: a badge reads LIVE only when its source is genuinely current.
  // "stale" from the API maps to DELAYED; no payload maps to UNAVAILABLE.
  function liveLabel(p) {
    if (!p || !p.data) return { text: "UNAVAILABLE", tone: "down" };
    if (p.status === "stale") return { text: "DELAYED", tone: "amber" };
    return { text: "LIVE", tone: "up" };
  }
  function setLive(sel, p) {
    var el = q(sel); if (!el) return;
    var L = liveLabel(p);
    el.textContent = L.text;
    el.classList.toggle("is-stale", L.tone === "amber");
    el.classList.toggle("is-down", L.tone === "down");
  }
  function toneRank(t) { return t === "down" ? 3 : t === "amber" ? 2 : 1; }
  // The Market Pulse badge reflects the WORST freshness across its four sources,
  // so one stale source downgrades the whole card from LIVE to DELAYED.
  var pulseWorst = "up";
  function notePulse(p) {
    var L = liveLabel(p);
    if (toneRank(L.tone) > toneRank(pulseWorst)) pulseWorst = L.tone;
    var el = q("pulse-stamp"); if (!el) return;
    var text = pulseWorst === "down" ? "UNAVAILABLE" : pulseWorst === "amber" ? "DELAYED" : "LIVE";
    el.innerHTML = '<i class="dot"></i>' + text;
    el.classList.toggle("is-stale", pulseWorst === "amber");
    el.classList.toggle("is-down", pulseWorst === "down");
  }

  function markets(p) {
    if (!p || !p.data) return;
    var d = p.data;
    if (d.btc) { txt("tk-btc", price(d.btc.price)); setChange("tk-btc-ch", d.btc.changePct); }
    if (d.eth) { txt("tk-eth", price(d.eth.price)); setChange("tk-eth-ch", d.eth.changePct); }
    if (d.sol) { txt("tk-sol", price(d.sol.price)); setChange("tk-sol-ch", d.sol.changePct); }
    if (d.hype) { txt("tk-hype", price(d.hype.price)); setChange("tk-hype-ch", d.hype.changePct); }
    if (d.dominance != null) txt("tk-dom", d.dominance.toFixed(1) + "%");
  }

  function fng(p) {
    notePulse(p); setLive("ipc-live-fng", p);
    if (!p || !p.data) return;
    var d = p.data, color = toneColor[d.tone] || "#f59e0b";
    txt("tk-fng", d.value);
    var lbl = q("tk-fng-lbl"); if (lbl) { lbl.textContent = d.classification; lbl.className = d.tone === "up" ? "up" : d.tone === "down" ? "down" : ""; }
    // Market Pulse: Market Sentiment
    var s = q("pulse-sentiment"); if (s) { s.textContent = d.classification; s.style.color = color; }
  }

  function outlook(p) {
    notePulse(p); setLive("ipc-live-outlook", p);
    if (!p || !p.data) return;
    var d = p.data;
    // Market Pulse: Bitcoin Momentum. The arrow and colour follow the momentum WORD
    // (which describes the change in momentum), so they can never contradict it.
    var mo = q("pulse-momentum");
    if (mo) {
      var word = d.momentum || "Steady";
      var up = /improv|strengthen|rising/i.test(word);
      var down = /soften|weaken|fad|falling/i.test(word);
      mo.textContent = (up ? "\u2191 " : down ? "\u2193 " : "") + word;
      mo.style.color = up ? "#16c784" : down ? "#ea3943" : "#f59e0b";
    }
    var foot = q("snap-foot");
    if (foot) {
      var ageTxt = (p.ageSeconds == null || p.ageSeconds < 60) ? "just now" : Math.round(p.ageSeconds / 60) + "m ago";
      foot.textContent = "Updated " + ageTxt + (p.status === "stale" ? " \u00b7 delayed" : "");
    }
  }

  function funding(p) {
    notePulse(p); setLive("ipc-live-funding", p);
    if (!p || !p.data) return;
    var d = p.data;
    var word = d.bias === "Long" ? "Positive" : d.bias === "Short" ? "Negative" : "Flat";
    var tk = q("tk-funding"); if (tk) { tk.textContent = word; tk.className = d.tone === "up" ? "up" : d.tone === "down" ? "down" : ""; }
    // Market Pulse: Funding Bias
    var pulseWord = d.bias === "Long" ? "Longs Paying" : d.bias === "Short" ? "Shorts Paying" : "Balanced";
    var color = toneColor[d.tone] || "#f59e0b";
    var sn = q("pulse-funding"); if (sn) { sn.textContent = pulseWord; sn.style.color = color; }
  }

  function oi(p) {
    notePulse(p); setLive("ipc-live-oi", p);
    if (!p || !p.data) return;
    var d = p.data;
    var word = d.activityTone === "up" ? "Increasing" : d.activityTone === "down" ? "Decreasing" : "Steady";
    var color = toneColor[d.activityTone] || "#f59e0b";
    var tk = q("tk-oi"); if (tk) { tk.textContent = word; tk.className = d.activityTone === "up" ? "up" : d.activityTone === "down" ? "down" : ""; }
    // Market Pulse: Market Liquidity
    var sn = q("pulse-liquidity"); if (sn) { sn.textContent = word; sn.style.color = color; }
  }

  function pull(url, fn) {
    fetch(url, { headers: { accept: "application/json" } })
      .then(function (r) { return r.json(); }).then(fn).catch(function () {});
  }
  function load() {
    pulseWorst = "up"; // recompute freshness fresh each cycle
    pull("/api/markets", markets);
    pull("/api/fear-greed", fng);
    pull("/api/bitcoin-outlook", outlook);
    pull("/api/funding-rate", funding);
    pull("/api/open-interest", oi);
  }
  if (document.readyState !== "loading") load();
  else document.addEventListener("DOMContentLoaded", load);
  setInterval(load, 300000);
})();
