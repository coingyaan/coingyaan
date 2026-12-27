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
    var news = document.querySelector('section[aria-labelledby="feed-h"]');
    if (news) {
      var host = document.createElement("div");
      host.className = "wrap cg-ad-host";
      news.parentNode.insertBefore(host, news);
      place(host, "fill", SLOTS.homeOutlook, "home");
    }
    place(document.querySelector('[data-cg-ad="home-top"]'), "fill", SLOTS.homeTop, "home");
    place(document.querySelector('[data-cg-ad="home-outlook"]'), "fill", SLOTS.homeOutlook, "home");
    place(document.querySelector('[data-cg-ad="home-sentiment"]'), "fill", SLOTS.homeTop, "home");
  }

  /* ---------- Data pages: one unit below the main block, one or two further down ---------- */
  var DATA_PAGES = [
    [/^\/open-interest\/$/, [".oix-main", "after"], ['[data-cg="who-sec"]', "after"]],
    [/^\/etf-flows\/$/, [".etfx-duo", "after"], ['[data-cg="product"] > section.ol-sec', "after"]],
    [/^\/funding-rate\/$/, ["main .ol-panel", "after"], ['main section[aria-label="Open interest weighted funding"]', "before"], ["main .ol-prose", "after"]],
    [/^\/fear-greed-index\/$/, ["main .fg-hero", "after"], ['main section[aria-label="Fear and Greed calendar"]', "after"], ["main .fgx-faq", "before"]],
    [/^\/bitcoin-outlook\/$/, ["main .ol-panel", "after"], ["main .ol-chart", "after"], ["main .bo-faq", "before"]],
    [/^\/tools\/calculators\/$/, ["#calc", "after"], ["#fees-guide", "before"], ["main .bo-faq", "before"]],
    [/^\/markets\/stablecoins\/$/, ['[data-cg="sc-hero"]', "after"], ['[data-cg="sc-total"]', "after"], ['[data-cg="sc-duel"]', "after"]],
    [/^\/markets\/altcoins\/$/, ['[data-cg="al-main"]', "after"], ['[data-cg="al-history"]', "after"], ['[data-cg="al-movers"]', "after"]],
    [/^\/markets\/bitcoin\/$/, ['[data-cg="bm-price"]', "after"], ['[data-cg="bm-dom"]', "after"], ['[data-cg="bm-returns"]', "after"]],
    [/^\/markets\/(?!stablecoins\/|altcoins\/|bitcoin\/)[a-z]+\/$/, ["main .ol-panel", "after"], ["main .ol-prose", "before"]]
  ];
  function dataPage() {
    DATA_PAGES.forEach(function (d) {
      if (!d[0].test(path)) return;
      place(document.querySelector(d[1][0]), d[1][1], SLOTS.homeTop, "home");
      place(document.querySelector(d[2][0]), d[2][1], SLOTS.homeOutlook, "home");
      if (d[3]) place(document.querySelector(d[3][0]), d[3][1], SLOTS.articleInline, "inline");
    });
  }

  /* ---------- Article lists: one unit after every six cards ---------- */
  var EVERY = 6;
  function feedAds(grid, cardSel) {
    function fill() {
      var cards = Array.prototype.filter.call(grid.children, function (el) { return el.matches(cardSel); });
      for (var i = EVERY - 1; i < cards.length; i += EVERY) {
        if (cards[i].getAttribute("data-cg-after")) continue;   // already has its ad
        cards[i].setAttribute("data-cg-after", "1");
        var wrap = place(cards[i], "after", SLOTS.homeTop, "home");
        wrap.style.gridColumn = "1 / -1";
        wrap.style.margin = "4px 0";
        wrap.style.minWidth = "0";
      }
    }
    fill();
    // Cards loaded later (infinite scroll) get their ads too.
    if ("MutationObserver" in window) new MutationObserver(fill).observe(grid, { childList: true });
  }
  function lists() {
    Array.prototype.forEach.call(document.querySelectorAll(".efeed"), function (g) { feedAds(g, ".ecard"); });
    Array.prototype.forEach.call(document.querySelectorAll(".nl-grid"), function (g) { feedAds(g, ".nl-card"); });
  }

  /* ---------- In-article (News + Guides) ----------
     First unit after the second paragraph, the rest spread evenly by word count
     through the body (FAQ, glossary and references stay clear). */
  function adCount(words) {
    if (words < 500) return 1;
    if (words < 900) return 2;
    return words < 2000 ? 3 : 4;
  }
  function wordsIn(el) { return (el.textContent || "").trim().split(/\s+/).filter(Boolean).length; }

  function inArticle() {
    if (path === "/tools/calculators/") return; // placed by DATA_PAGES
    var content = document.querySelector(".art-content");
    if (!content) return;

    // Top level blocks, looking inside plain wrappers so long sections can be split.
    var blocks = [];
    (function walk(el) {
      Array.prototype.forEach.call(el.children, function (k) {
        var plain = (k.tagName === "SECTION" || (k.tagName === "DIV" && !k.className)) && k.querySelector("p, h2");
        if (plain) walk(k); else blocks.push(k);
      });
    })(content);

    var total = 0, end = null, paras = 0, first = -1;
    var before = blocks.map(function (el) {
      var at = total;
      if (end === null && el.tagName === "H2" && /frequently asked|^faq|glossary|references|continue your/i.test(el.textContent)) end = at;
      total += wordsIn(el);
      return at;
    });
    if (end === null) end = total;

    // Candidate gaps: after a paragraph or list, or before a subheading.
    var spots = [];
    blocks.forEach(function (el, i) {
      var tag = el.tagName, next = blocks[i + 1];
      if (tag === "P" && ++paras === 2) first = i;
      if ((tag === "H2" || tag === "H3") && i > 0 && !/^H[23]$/.test(blocks[i - 1].tagName))
        spots.push({ el: el, where: "before", at: before[i], head: true });
      else if ((tag === "P" || tag === "UL" || tag === "OL" || tag === "FIGURE" || tag === "TABLE") &&
               next && !/:\s*$/.test(el.textContent) && !/^H[23]$/.test(next.tagName))
        spots.push({ el: el, where: "after", at: before[i] + wordsIn(el) });
    });
    if (first < 0) return;

    var n = adCount(total);
    var start = before[first] + wordsIn(blocks[first]);
    var chosen = [{ el: blocks[first], where: "after", at: start }];
    var step = (end - start) / n;

    for (var k = 1; k < n; k++) {
      var want = start + k * step, best = null, bestScore = Infinity;
      for (var c = 0; c < spots.length; c++) {
        var s = spots[c];
        if (s.at > end || s.at - chosen[chosen.length - 1].at < 150) continue;
        var score = Math.abs(s.at - want) - (s.head ? 80 : 0);  // prefer section breaks
        if (score < bestScore) { bestScore = score; best = s; }
      }
      if (best) chosen.push(best);
    }
    chosen.forEach(function (c) { place(c.el, c.where, SLOTS.articleInline, "inline"); });
  }

  /* ---------- init ---------- */
  function init() {
    if (excluded()) return;
    ensureLoader();
    if (path === "/") homepage();
    dataPage();
    lists();
    inArticle();  // no-op when there is no .art-content
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
