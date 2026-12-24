/* CoinGyaan · ads.js — Phase 1 AdSense manual placements (coexists with Auto Ads).
   ------------------------------------------------------------------------------
   Centralized ad configuration and rendering for the whole site. One file drives
   News and Guides without duplicating code.

   Manual units (Phase 1):
     - CG-Home-Top      Display, responsive   homepage, after hero, before BTC Outlook
     - CG-Home-Outlook  Display, responsive   homepage, after BTC Outlook
     - CG-Article-Inline In-article (fluid)   News + Guides, adaptive by article length

   Coexistence: these are standard <ins class="adsbygoogle"> units. Google Auto Ads
   detects existing Google ads on the page and places around them, so manual and Auto
   serve together without us disabling anything. We only ADD our units; we never touch
   Auto Ads.

   Safety:
     - The AdSense loader is ensured exactly once (no duplicate script).
     - Dup-init guarded (window.__cgAds) and each unit pushes at most once.
     - Space is reserved (CSS min-height) so ads do not cause layout shift (CLS).
     - Every manual unit is clearly labelled "Advertisement".
     - Lazy: each unit calls adsbygoogle.push only when it nears the viewport.
     - Excluded pages (legal, about, contact, search, 404, guides hub) get no manual ads.
     - Until real slot IDs are set below, units render as reserved, labelled, no-op
       placeholders (nothing is pushed), so the site is never broken in preview.
*/
(function () {
  "use strict";
  if (window.__cgAds) return;           // prevent duplicate initialization
  window.__cgAds = true;

  var CLIENT = "ca-pub-9704432095241296";

  /* Slot IDs — REPLACE each PLACEHOLDER_* with the real numeric data-ad-slot from
     AdSense. A value still starting with "PLACEHOLDER_" renders a reserved, labelled,
     no-op unit (never pushed), so it is safe to test but must NOT be deployed live. */
  var SLOTS = {
    homeTop:       "6644733032",   // CG-Home-Top (Display, responsive)
    homeOutlook:   "1639818368",   // CG-Home-Outlook (Display, responsive)
    articleInline: "6070017965"    // CG-Article-Inline (In-article, fluid)
  };

  /* Pages that must never carry manual ads. */
  var EXCLUDE = [
    /^\/about(\/|$)/, /^\/privacy-policy(\/|$)/, /^\/terms-of-use(\/|$)/,
    /^\/cookie-policy(\/|$)/, /^\/disclaimer(\/|$)/, /^\/media-kit(\/|$)/,
    /^\/search(\/|$)/, /^\/guides\/?$/, /^\/404(\.html)?$/
  ];

  var path = location.pathname.replace(/index\.html$/, "");
  if (path.charAt(path.length - 1) !== "/" && path.indexOf(".") === -1) path += "/";

  function excluded() {
    for (var i = 0; i < EXCLUDE.length; i++) if (EXCLUDE[i].test(path)) return true;
    return false;
  }
  function slotReady(id) { return id && id.indexOf("PLACEHOLDER_") !== 0; }

  /* Ensure the AdSense loader is present exactly once. */
  function ensureLoader() {
    if (document.querySelector('script[src*="adsbygoogle.js"]')) return;
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + CLIENT;
    s.crossOrigin = "anonymous";
    document.head.appendChild(s);
  }

  /* Build a labelled, space-reserved container holding one <ins> unit. */
  function makeUnit(slotId, kind) {
    var wrap = document.createElement("div");
    wrap.className = "cg-ad cg-ad--" + kind;
    wrap.setAttribute("role", "complementary");
    wrap.setAttribute("aria-label", "Advertisement");

    var label = document.createElement("span");
    label.className = "cg-ad__label";
    label.textContent = "Advertisement";
    wrap.appendChild(label);

    var ins = document.createElement("ins");
    ins.className = "adsbygoogle";
    ins.style.display = "block";
    ins.setAttribute("data-ad-client", CLIENT);
    if (kind === "inline") {
      ins.setAttribute("data-ad-layout", "in-article");
      ins.setAttribute("data-ad-format", "fluid");
    } else {
      ins.setAttribute("data-ad-format", "auto");
      ins.setAttribute("data-full-width-responsive", "true");
    }
    if (slotReady(slotId)) ins.setAttribute("data-ad-slot", slotId);
    else wrap.setAttribute("data-cg-pending", "1");  // placeholder: reserved, never pushed
    wrap.appendChild(ins);
    return wrap;
  }

  /* Push once, lazily, when the unit nears the viewport. Placeholders never push. */
  function lazyPush(wrap) {
    if (wrap.getAttribute("data-cg-pending")) return;
    var done = false;
    function push() {
      if (done) return; done = true;
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {}
    }
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          if (entries[i].isIntersecting) { push(); io.disconnect(); break; }
        }
      }, { rootMargin: "400px 0px" });
      io.observe(wrap);
    } else {
      push();
    }
  }

  function insert(anchor, where, wrap) {
    if (where === "after") anchor.parentNode.insertBefore(wrap, anchor.nextSibling);
    else if (where === "before") anchor.parentNode.insertBefore(wrap, anchor);
    else anchor.appendChild(wrap);  // "fill"
  }

  function place(anchor, where, slotId, kind) {
    if (!anchor) return;
    var wrap = makeUnit(slotId, kind);
    insert(anchor, where, wrap);
    lazyPush(wrap);
    return wrap;
  }

  /* ---------- Homepage ---------- */
  function homepage() {
    place(document.querySelector('[data-cg-ad="home-top"]'), "fill", SLOTS.homeTop, "home");
    place(document.querySelector('[data-cg-ad="home-outlook"]'), "fill", SLOTS.homeOutlook, "home");
  }

  /* ---------- Data pages: one unit below the main block, one or two further down ---------- */
  var DATA_PAGES = [
    [/^\/open-interest\/$/, [".oix-main", "after"], ['[data-cg="who-sec"]', "after"]],
    [/^\/etf-flows\/$/, [".etfx-duo", "after"], ['[data-cg="product"] > section.ol-sec', "after"]],
    [/^\/funding-rate\/$/, ["main .ol-panel", "after"], ['main section[aria-label="Open interest weighted funding"]', "before"], ["main .ol-prose", "after"]],
    [/^\/fear-greed-index\/$/, ["main .fg-hero", "after"], ['main section[aria-label="Fear and Greed calendar"]', "after"], ["main .fgx-faq", "before"]],
    [/^\/bitcoin-outlook\/$/, ["main .ol-panel", "after"], ["main .ol-chart", "after"], ["main .bo-faq", "before"]],
    [/^\/tools\/calculators\/$/, ["#calc", "after"], ["#fees-guide", "before"], ["main .bo-faq", "before"]],
    [/^\/markets\/[a-z]+\/$/, ["main .ol-panel", "after"], ["main .ol-prose", "before"]]
  ];
  function dataPage() {
    DATA_PAGES.forEach(function (d) {
      if (!d[0].test(path)) return;
      place(document.querySelector(d[1][0]), d[1][1], SLOTS.homeTop, "home");
      place(document.querySelector(d[2][0]), d[2][1], SLOTS.homeOutlook, "home");
      if (d[3]) place(document.querySelector(d[3][0]), d[3][1], SLOTS.articleInline, "inline");
    });
  }

  /* ---------- In-article (News + Guides) ---------- */
  /* Ad count by article length (words). */
  function adCount(words) {
    return words < 1000 ? 1 : 2;
  }
  /* Even target positions (as a fraction of the article) per ad count. */
  var TARGETS = {
    1: [0.45],
    2: [0.33, 0.68]
  };

  function inArticle() {
    if (path === "/tools/calculators/") return; // placed by DATA_PAGES
    var content = document.querySelector(".art-content");
    if (!content) return;

    var words = (content.textContent || "").trim().split(/\s+/).filter(Boolean).length;
    var n = adCount(words);

    var kids = Array.prototype.slice.call(content.children);
    if (!kids.length) return;

    /* Candidate break points, in document order:
       - after the intro lead paragraph (first ad reads "after the introduction")
       - before every <h2> (a natural section break; never splits a heading from its
         following paragraph, because the ad sits ABOVE the heading)
       Each candidate keeps its DOM index for spacing + spread math. */
    var candidates = [];
    var lead = content.querySelector("p.art-lead");
    if (!lead) { for (var i = 0; i < kids.length; i++) { if (kids[i].tagName === "P") { lead = kids[i]; break; } } }
    if (lead) candidates.push({ el: lead, where: "after", idx: kids.indexOf(lead) });
    for (var j = 0; j < kids.length; j++) {
      if (kids[j].tagName === "H2") candidates.push({ el: kids[j], where: "before", idx: j });
    }
    if (!candidates.length) return;

    /* Minimum gap (in block elements) between two ads, so reading space stays comfortable. */
    var MIN_GAP = 4;
    var total = kids.length;
    var targets = TARGETS[n] || TARGETS[1];
    var chosen = [];
    var usedIdx = [];

    targets.forEach(function (frac) {
      var want = Math.round(frac * total);
      var best = null, bestDist = Infinity;
      for (var c = 0; c < candidates.length; c++) {
        var cand = candidates[c];
        if (usedIdx.indexOf(cand.idx) !== -1) continue;
        // enforce spacing against already-chosen anchors
        var tooClose = false;
        for (var u = 0; u < usedIdx.length; u++) { if (Math.abs(cand.idx - usedIdx[u]) < MIN_GAP) { tooClose = true; break; } }
        if (tooClose) continue;
        var d = Math.abs(cand.idx - want);
        if (d < bestDist) { bestDist = d; best = cand; }
      }
      if (best) { chosen.push(best); usedIdx.push(best.idx); }
    });

    /* Keep document order so insertion is stable. */
    chosen.sort(function (a, b) { return a.idx - b.idx; });
    chosen.forEach(function (c) { place(c.el, c.where, SLOTS.articleInline, "inline"); });
  }

  /* ---------- init ---------- */
  function init() {
    if (excluded()) return;
    ensureLoader();
    if (path === "/") homepage();
    dataPage();
    inArticle();  // no-op when there is no .art-content
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
