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
  {
    slug: "how-to-research-a-crypto-airdrop",
    title: "How to Research a Crypto Airdrop Before You Spend Time on It",
    seoTitle: "How to Research a Crypto Airdrop (Step by Step) | CoinGyaan Guides",
    excerpt: "A practical framework for checking whether a crypto airdrop is worth your time, using only free public tools and a repeatable research checklist.",
    author: "kohlarn",
    date: "2026-11-25",
    updated: "2026-11-25",
    readMins: 7,
    tags: ["airdrops", "research", "beginner"],
    heroImage: null,
    draft: false,
    featured: true,
  },
  {
    slug: "how-to-read-a-crypto-candlestick-chart",
    title: "How to Read a Crypto Candlestick Chart",
    seoTitle: "How to Read a Crypto Candlestick Chart (Beginner Guide) | CoinGyaan Guides",
    excerpt: "Learn what each candlestick tells you about price, how to read common patterns and how to avoid the mistakes that catch most beginners.",
    author: "monesh-kumar",
    date: "2026-11-20",
    updated: "2026-11-20",
    readMins: 8,
    tags: ["candlesticks", "technical-analysis", "beginner"],
    heroImage: null,
    draft: false,
    featured: false,
  },
  {
    slug: "how-to-set-up-a-crypto-hardware-wallet",
    title: "How to Set Up a Crypto Hardware Wallet",
    seoTitle: "How to Set Up a Crypto Hardware Wallet Safely | CoinGyaan Guides",
    excerpt: "A careful walkthrough of setting up a hardware wallet, protecting your recovery phrase and avoiding the errors that cost people their funds.",
    author: "mangal-mishra",
    date: "2026-11-26",
    updated: "2026-11-26",
    readMins: 6,
    tags: ["security", "wallets", "beginner"],
    heroImage: null,
    draft: true,
    featured: false,
  },
];

if (typeof module !== "undefined" && module.exports) {
  module.exports = { GUIDES: GUIDES, GUIDE_TAGS: GUIDE_TAGS };
}
