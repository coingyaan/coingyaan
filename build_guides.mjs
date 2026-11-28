/* CoinGyaan · Guides generator (build-time baking).
   Reads assets/js/guides-data.js + guides/_content/{slug}.html and writes:
     /guides/{slug}/index.html   tutorial pages (Article + BreadcrumbList schema, ads-ready)
     /guides/index.html          the Guides hub (coverage + latest guides grid)
     /sitemap-guides.xml         published guides (+ hub once mature)
   Standalone and independent of the News build. Authors are reused READ-ONLY
   from news-data.js (NEWS_AUTHORS); News files are never written by this script.
   Run from repo root:  node build_guides.mjs
*/
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const ROOT = __dirname;
const SITE = "https://coingyaan.com";
const MATURITY = 2; // hub is indexed + in the sitemap only at 2+ published guides
const matureRobots = (n) => (n >= MATURITY ? "index, follow" : "noindex, follow");

const { GUIDES, GUIDE_TAGS } = require(path.join(ROOT, "assets/js/guides-data.js"));
const { NEWS_AUTHORS } = require(path.join(ROOT, "assets/js/news-data.js")); // read-only reuse

const all = GUIDES.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
const published = all.filter((g) => !g.draft);

function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function fmtDate(iso) { return new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }); }
function authorOf(g) {
  const k = g.author || "coingyaan-team";
  return NEWS_AUTHORS[k] || { name: "CoinGyaan Team", slug: "coingyaan-team", role: "CoinGyaan" };
}
function tagName(t) { return (GUIDE_TAGS && GUIDE_TAGS[t]) ? GUIDE_TAGS[t] : t; }

/* Related guides by shared tags (published only), newest-weighted. */
function relatedGuides(guide, n = 3) {
  return published.filter((g) => g.slug !== guide.slug)
    .map((g) => ({ g, s: g.tags.filter((t) => guide.tags.includes(t)).length }))
    .filter((x) => x.s > 0).sort((x, y) => y.s - x.s).slice(0, n).map((x) => x.g);
}

/* Lightweight, self-contained branded hero (used when no heroImage is set). */
function guideHero(guide) {
  if (guide.heroImage) return `<img src="${esc(guide.heroImage)}" alt="${esc(guide.title)}" width="1200" height="630" />`;
  const accent = "#f59e0b";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630" role="img" aria-label="${esc(guide.title)}">
  <defs>
    <linearGradient id="gbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#0d1626"/><stop offset="100%" stop-color="#080c16"/></linearGradient>
    <radialGradient id="gglow" cx="50%" cy="42%" r="55%"><stop offset="0%" stop-color="${accent}" stop-opacity=".2"/><stop offset="100%" stop-color="${accent}" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#gbg)"/>
  <g stroke="#1e3048" stroke-width="1" opacity=".4"><path d="M0 105h1200M0 210h1200M0 315h1200M0 420h1200M0 525h1200M200 0v630M400 0v630M600 0v630M800 0v630M1000 0v630"/></g>
  <rect width="1200" height="630" fill="url(#gglow)"/>
  <text x="600" y="300" font-family="JetBrains Mono, monospace" font-size="34" font-weight="800" letter-spacing="14" text-anchor="middle" fill="${accent}">GUIDE</text>
  <image x="520" y="372" width="34" height="34" href="/assets/images/brand/coingyaan-mark.png"/>
  <text x="562" y="397" font-family="JetBrains Mono, monospace" font-size="23" font-weight="700" letter-spacing="0.5" fill="#e6ebf5">Coin<tspan fill="${accent}">Gyaan</tspan></text>
</svg>`;
}

/* ---------- shared head + chrome (mirrors the News build) ---------- */
function head({ title, desc, url, ogImage, extraLd, robots }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="theme-color" content="#0b1120" />
<meta name="color-scheme" content="dark" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}" />
<meta name="robots" content="${robots || "index, follow"}" />
<link rel="canonical" href="${url}" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="CoinGyaan" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(desc)}" />
<meta property="og:url" content="${url}" />
<meta property="og:image" content="${ogImage || SITE + "/assets/images/brand/universal-share-v1.png"}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:site" content="@coin_gyaan" />
<meta name="twitter:title" content="${esc(title)}" />
<meta name="twitter:description" content="${esc(desc)}" />
<meta name="twitter:image" content="${ogImage || SITE + "/assets/images/brand/universal-share-v1.png"}" />
${extraLd ? `<script type="application/ld+json">\n${JSON.stringify(extraLd, null, 2)}\n</script>` : ""}
<meta name="google-adsense-account" content="ca-pub-9704432095241296" />
<link rel="icon" type="image/png" sizes="32x32" href="/assets/images/favicon/coingyaan-favicon-32x32.png" />
<link rel="apple-touch-icon" sizes="180x180" href="/assets/images/favicon/coingyaan-apple-touch-icon-180x180.png" />
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600;700;800&family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/css/coingyaan.css" />
<script async src="https://www.googletagmanager.com/gtag/js?id=G-DXY9ZZ543X"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-DXY9ZZ543X');</script>
</head>
<body>
<div id="site-nav"></div>`;
}
/* Footer for individual guide pages: loads the shared ads.js (CG-Guides ads). */
const FOOT_GUIDE = `<div id="site-footer"></div>
<script src="/assets/js/nav.js"></script>
<script src="/assets/js/footer.js"></script>
<script src="/assets/js/ads.js"></script>
</body>
</html>
`;
/* Footer for the hub: hub stays ad-free, so ads.js self-excludes there, but we
   still include it for uniformity (it no-ops on the hub route). */
const FOOT_HUB = `<div id="site-footer"></div>
<script src="/assets/js/nav.js"></script>
<script src="/assets/js/footer.js"></script>
<script src="/assets/js/ads.js"></script>
</body>
</html>
`;

/* guide listing card */
function guideCard(g) {
  const au = authorOf(g);
  return `<a class="nl-card" href="/guides/${g.slug}/">
    <span class="nl-cover">${guideHero(g)}</span>
    <span class="nl-body">
      <span class="nl-cat" style="color:#f59e0b">Guides</span>
      <span class="nl-title">${esc(g.title)}</span>
      <span class="nl-meta">${esc(au.name)} &#183; ${fmtDate(g.date)}</span>
    </span>
  </a>`;
}

/* ---------- individual guide page ---------- */
function guideHtml(guide) {
  const url = `${SITE}/guides/${guide.slug}/`;
  const ogImage = guide.heroImage ? SITE + guide.heroImage : SITE + "/assets/images/brand/universal-share-v1.png";
  const bodyRaw = fs.readFileSync(path.join(ROOT, "guides/_content", guide.slug + ".html"), "utf8");
  // inline any referenced intelligence SVGs (parity with the News build; harmless if none)
  const body = bodyRaw.replace(/<img\s+src="\/assets\/images\/intelligence\/([a-z0-9-]+)\.svg"[^>]*\/?>/g, (m, name) => {
    const f = path.join(ROOT, "assets/images/intelligence", name + ".svg");
    return fs.existsSync(f) ? fs.readFileSync(f, "utf8").trim() : m;
  });
  const au = authorOf(guide);

  const rel = relatedGuides(guide);
  const relHtml = rel.length ? `
  <section class="art-related">
    <h2>Related guides</h2>
    <div class="art-rel-grid">${rel.map((g) => `<a class="art-rel-card" href="/guides/${g.slug}/"><span class="art-rel-cat" style="color:#f59e0b">Guides</span><span class="art-rel-title">${esc(g.title)}</span></a>`).join("")}</div>
  </section>` : "";

  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": "Article", "@id": url + "#article", headline: guide.title, description: guide.excerpt,
      datePublished: guide.date, dateModified: guide.updated || guide.date,
      author: { "@type": "Person", name: au.name, url: `${SITE}/authors/${au.slug}/`, ...((au.x || au.linkedin || au.website) ? { sameAs: [au.x, au.linkedin, au.website].filter(Boolean) } : {}) },
      publisher: { "@type": "Organization", name: "CoinGyaan", logo: { "@type": "ImageObject", url: SITE + "/assets/images/brand/coingyaan-mark.png" } },
      image: ogImage, mainEntityOfPage: { "@id": url + "#webpage" }, articleSection: "Guides",
      keywords: guide.tags.map(tagName).join(", "), inLanguage: "en-US" },
    { "@type": "BreadcrumbList", "@id": url + "#breadcrumb", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE + "/" },
      { "@type": "ListItem", position: 2, name: "Guides", item: SITE + "/guides/" },
      { "@type": "ListItem", position: 3, name: guide.title, item: url },
    ] },
  ] };

  return head({ title: guide.seoTitle ? guide.seoTitle : `${guide.title} | CoinGyaan Guides`, desc: guide.excerpt, url, ogImage, extraLd: null })
    .replace('<meta property="og:type" content="website" />', '<meta property="og:type" content="article" />')
    .replace('<meta name="robots" content="index, follow" />', guide.draft ? '<meta name="robots" content="noindex, nofollow" />' : '<meta name="robots" content="index, follow" />')
    + `<script type="application/ld+json">\n${JSON.stringify(ld, null, 2)}\n</script>` + `
<main class="wrap art">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a><span>/</span><a href="/guides/">Guides</a></nav>
  <article class="art-body">
    <header class="art-head">
      <a class="art-cat" href="/guides/" style="color:#f59e0b">Guides</a>
      <h1>${esc(guide.title)}</h1>
      <div class="art-byline"><a class="art-author" href="/authors/${au.slug}/">${esc(au.name)}</a><span class="art-dot">&#183;</span><time datetime="${guide.date}">${fmtDate(guide.date)}</time><span class="art-dot">&#183;</span><span>${guide.readMins || 5} min read</span></div>
    </header>
    <figure class="art-cover">${guideHero(guide)}</figure>
    <div class="art-content">
${body}
    </div>
${relHtml}
  </article>
</main>
` + FOOT_GUIDE;
}

/* ---------- hub ---------- */
const COVERAGE = [
  ["Crypto education and tutorials", "Clear explainers on how Bitcoin, crypto and the broader market work, from first principles to practical use."],
  ["Trading and technical analysis", "How to read price action, structure and common indicators, with a focus on risk rather than predictions."],
  ["Crypto airdrop research", "How to evaluate airdrop opportunities and separate genuine programs from noise, with a research first approach."],
  ["Testnet participation guides", "Step by step walkthroughs for taking part in testnets and early ecosystems the right way."],
  ["Perpetual DEX research", "How onchain perpetual exchanges work, what to look at and how to compare them."],
  ["Altcoin research and watchlists", "Frameworks for researching altcoins and building watchlists grounded in data rather than hype."],
  ["Stock market education", "The fundamentals of equities and how traditional markets connect to crypto."],
  ["Financial market explainers", "Plain language explainers on the wider financial system, from macro basics to market mechanics."],
];
function hubHtml() {
  const url = SITE + "/guides/";
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": "CollectionPage", "@id": url + "#webpage", url, name: "Crypto and Market Guides | CoinGyaan", description: "A growing library of research driven guides covering crypto, trading, airdrops, testnets, perpetual DEXs, altcoins, stocks and financial markets.", isPartOf: { "@id": SITE + "/#website" }, inLanguage: "en-US", breadcrumb: { "@id": url + "#breadcrumb" } },
    { "@type": "BreadcrumbList", "@id": url + "#breadcrumb", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE + "/" },
      { "@type": "ListItem", position: 2, name: "Guides", item: url },
    ] },
  ] };
  const latest = published.length
    ? `<div class="page-explore"><h2>Latest guides</h2><div class="nl-grid">${published.map(guideCard).join("")}</div></div>`
    : "";
  const coverage = `<div class="page-explore"><h2>What CoinGyaan Guides covers</h2><p class="page-lead" style="margin-top:0">The library spans crypto and the wider financial markets. These are the subjects you will find here as guides are published.</p><div class="dir-grid">${
    COVERAGE.map(([t, d]) => `<div class="dir-card"><h3>${esc(t)}</h3><p>${esc(d)}</p></div>`).join("")
  }</div></div>`;
  return head({ title: "Crypto and Market Guides | Research, Trading and Education | CoinGyaan", desc: "CoinGyaan Guides is a growing library of research driven guides covering crypto education, trading and technical analysis, airdrop and testnet research, perpetual DEX and altcoin research, stock market education and financial market explainers.", url, extraLd: ld, robots: matureRobots(published.length) }) + `
<main class="wrap page">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a><span>/</span><span>Guides</span></nav>
  <span class="page-eyebrow">Guides</span>
  <h1>CoinGyaan Guides</h1>
  <p class="page-lead">Research driven guides for crypto and financial markets, in one place. CoinGyaan Guides is where we explain how markets work, how to read them and how to do your own research, written with the same analytical approach as the rest of CoinGyaan. This is a single, growing library, so new guides are published here as they are completed.</p>
  ${latest}
  ${coverage}
</main>
` + FOOT_HUB;
}

/* ---------- run ---------- */
let n = 0;
for (const guide of all) {
  const dir = path.join(ROOT, "guides", guide.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), guideHtml(guide));
  n++; console.log((guide.draft ? "guide(draft) " : "guide        ") + "/guides/" + guide.slug + "/");
}
fs.writeFileSync(path.join(ROOT, "guides", "index.html"), hubHtml());
console.log("hub          /guides/  (robots: " + matureRobots(published.length) + ", " + published.length + " published)");

/* sitemap-guides.xml: hub once mature + published guides */
const now = new Date().toISOString().slice(0, 10);
const smUrls = [
  ...(published.length >= MATURITY ? [SITE + "/guides/"] : []),
  ...published.map((g) => `${SITE}/guides/${g.slug}/`),
];
fs.writeFileSync(path.join(ROOT, "sitemap-guides.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  smUrls.map((u) => `  <url><loc>${u}</loc><lastmod>${now}</lastmod></url>`).join("\n") +
  `\n</urlset>\n`);
console.log("sitemap-guides.xml (" + smUrls.length + " urls)");
console.log(n + " guide page(s), " + published.length + " published, " + (n - published.length) + " draft");
