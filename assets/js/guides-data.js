/* CoinGyaan · Guides data (tutorials).
   One flat, unified Guides section. No categories or tag pages: tags are used
   only for Related guides linking and for display chips. Authors are reused
   read-only from news-data.js (NEWS_AUTHORS), so attribution stays consistent
   and News is never modified.
   States: published (default), draft (noindex,nofollow + excluded from hub,
   sitemap and related), and updated (sets dateModified). Newest first.
   Build with:  node build_guides.mjs
*/

// Internal tags, used only for Related guides linking. Tag chips are NOT displayed
// on guide pages (CoinGyaan uses only the three editorial labels). No tag pages.
var GUIDE_TAGS = {
  "technical-analysis": "Technical Analysis",
  "candlesticks": "Candlesticks",
  "beginner": "Beginner",
  "airdrops": "Airdrops",
  "research": "Research",
  "security": "Security",
  "wallets": "Wallets",
  "trading": "Trading",
  "perp-dex": "Perp DEX",
};

var GUIDES = [
  {
    slug: "perp-dex-airdrops-2027",
    title: "3 Perp DEXs to Watch for Potential Airdrops in 2027",
    seoTitle: "3 Perp DEXs to Watch for Potential Airdrops in 2027 | CoinGyaan Guides",
    excerpt: "Three newer perpetual DEXs worth researching for 2027, with their points programs, key differences and the risks to weigh before you farm any airdrop.",
    author: "monesh-kumar",
    date: "2026-11-28",
    updated: "2026-11-28",
    readMins: 9,
    tags: ["airdrops", "perp-dex", "research"],
    heroImage: "/assets/images/articles/perp-dex-airdrops-2027.jpg",
    draft: false,
    featured: true,
  },
];

if (typeof module !== "undefined" && module.exports) {
  module.exports = { GUIDES: GUIDES, GUIDE_TAGS: GUIDE_TAGS };
}
