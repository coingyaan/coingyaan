/* CoinGyaan · Macroeconomic context on /bitcoin-outlook/ (macro-page.js).
   Fills the MACROECONOMIC CONTEXT section from /api/macro. Context only: it never
   touches the Bitcoin Outlook probability. Missing values render as Unavailable,
   never zero; a stale payload renders DELAYED, never LIVE. */
(function () {
  "use strict";
  function q(sel) { return document.querySelector('[data-cg="' + sel + '"]'); }
  function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]; }); }
  function dirClass(d) { return d === "up" ? "mc-up" : d === "down" ? "mc-down" : "mc-flat"; }

  function stamp(p) {
    var el = q("macro-stamp"); if (!el) return;
    var st = p && p.status, cls, text;
    if (!p || !p.data || st === "unavailable" || st === "error") { cls = "unavailable"; text = "UNAVAILABLE"; }
    else if (st === "stale") { cls = "delayed"; text = "DELAYED"; }
    else { cls = "current"; text = "LIVE"; }
    el.textContent = text; el.className = "bmo-live mc-fresh " + cls;
  }

  function row(m) {
    var val = m.value != null ? esc(m.value) : '<span class="mc-flat">Unavailable</span>';
    var change = m.change != null ? '<span class="' + dirClass(m.dir) + '">' + esc(m.change) + '</span>' : '<span class="mc-flat">--</span>';
    var fresh = '<span class="mc-fresh ' + (m.fresh || "unavailable") + '">' + (m.fresh === "current" ? "current" : m.fresh === "delayed" ? "delayed" : "n/a") + '</span>';
    return "<tr><td>" + esc(m.label) + "</td><td>" + val + "</td><td>" + change + "</td><td>" + esc(m.obs || "--") + " " + fresh + '</td><td class="mc-src">' + esc(m.source || "") + "</td></tr>";
  }

  function apply(p) {
    stamp(p);
    var tb = q("macro-rows");
    if (!p || !p.data || !Array.isArray(p.data.metrics)) {
      if (tb) tb.innerHTML = '<tr><td colspan="5" class="ol-empty">Macroeconomic data is unavailable right now.</td></tr>';
      return;
    }
    var rows = p.data.metrics.slice();
    if (p.data.spread) rows.push(p.data.spread);
    if (tb) tb.innerHTML = rows.map(row).join("");

    var note = q("macro-note");
    if (note) { if (p.data.note) { note.textContent = p.data.note; note.style.display = ""; } else { note.style.display = "none"; } }

    var fomc = q("macro-fomc");
    if (fomc && p.data.fomc) {
      fomc.innerHTML = (p.data.fomc.next ? esc(p.data.fomc.next) : "see calendar") +
        ' · <a href="' + esc(p.data.fomc.url) + '" target="_blank" rel="nofollow noopener">Federal Reserve calendar</a>';
    }
  }

  function load() {
    fetch("/api/macro", { headers: { accept: "application/json" } })
      .then(function (r) { return r.json(); }).then(apply)
      .catch(function () { stamp(null); var tb = q("macro-rows"); if (tb) tb.innerHTML = '<tr><td colspan="5" class="ol-empty">Macroeconomic data is unavailable right now.</td></tr>'; });
  }
  if (document.readyState !== "loading") load();
  else document.addEventListener("DOMContentLoaded", load);
  setInterval(load, 300000);
})();
