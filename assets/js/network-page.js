/* CoinGyaan · Bitcoin network intelligence on /bitcoin-outlook/ (network-page.js).
   Fills the BITCOIN NETWORK INTELLIGENCE section from /api/network. Context only:
   it never touches the Bitcoin Outlook probability. Network and miner metrics are
   not holder or exchange-flow signals. Missing values render as Unavailable, never
   zero; a stale payload renders DELAYED, never LIVE. */
(function () {
  "use strict";
  function q(sel) { return document.querySelector('[data-cg="' + sel + '"]'); }
  function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]; }); }
  function dirClass(d) { return d === "up" ? "mc-up" : d === "down" ? "mc-down" : "mc-flat"; }

  function stamp(p) {
    var el = q("network-stamp"); if (!el) return;
    var st = p && p.status, cls, text;
    if (!p || !p.data || st === "unavailable" || st === "error") { cls = "unavailable"; text = "UNAVAILABLE"; }
    else if (st === "stale") { cls = "delayed"; text = "DELAYED"; }
    else { cls = "current"; text = "LIVE"; }
    el.textContent = text; el.className = "bmo-live mc-fresh " + cls;
  }

  function row(m) {
    var val = m.value != null ? '<span class="' + dirClass(m.dir) + '">' + esc(m.value) + "</span>" : '<span class="mc-flat">Unavailable</span>';
    var detail = m.change != null ? esc(m.change) : (m.obs ? esc(m.obs) : "--");
    return "<tr><td>" + esc(m.label) + "</td><td>" + val + '</td><td class="mc-src">' + detail + '</td><td class="mc-src">' + esc(m.source || "") + "</td></tr>";
  }

  function apply(p) {
    stamp(p);
    var tb = q("network-rows");
    if (!p || !p.data || !Array.isArray(p.data.metrics)) {
      if (tb) tb.innerHTML = '<tr><td colspan="4" class="ol-empty">Network data is unavailable right now.</td></tr>';
      return;
    }
    if (tb) tb.innerHTML = p.data.metrics.map(row).join("");
  }

  function load() {
    fetch("/api/network", { headers: { accept: "application/json" } })
      .then(function (r) { return r.json(); }).then(apply)
      .catch(function () { stamp(null); var tb = q("network-rows"); if (tb) tb.innerHTML = '<tr><td colspan="4" class="ol-empty">Network data is unavailable right now.</td></tr>'; });
  }
  if (document.readyState !== "loading") load();
  else document.addEventListener("DOMContentLoaded", load);
  setInterval(load, 300000);
})();
