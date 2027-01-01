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
  "creator-economy": "Creator Economy",
  "x-monetization": "X Monetization",
  "claude": "Claude",
  "anthropic": "Anthropic",
  "claude-opus-5-6": "Claude Opus 5.6",
  "ai-filmmaking": "AI Filmmaking",
  "ai-video": "AI Video",
  "generative-ai": "Generative AI",
  "ai-tools": "AI Tools",
  "cinema": "Cinema",
};

// Primary Guides categories (archive-only pages at /guides/<slug>/). One per guide.
// Header stays a single Guides link; categories surface in the footer, the hub and
// the archives. Flat guide URLs are preserved: category never enters the permalink.
var GUIDE_CATEGORIES = [
  { slug: "ai", name: "AI & Tech", accent: "#a855f7",
    h1: "AI & Tech Guides and Practical Workflows",
    seoTitle: "AI & Tech Guides and Practical Workflows | Tools, Agents and Automation | CoinGyaan",
    metaDesc: "CoinGyaan AI & Tech guides covering AI tools, AI agents, automation and practical AI workflows you can use.",
    intro: "Guides to AI tools, AI agents, automation and the practical workflows that put them to work, written for people who want results rather than hype." },
  { slug: "creators", name: "Creators", accent: "#ec4899",
    h1: "Creator Guides and Monetization",
    seoTitle: "Creator Guides and Monetization | X, YouTube and Audience Growth | CoinGyaan",
    metaDesc: "CoinGyaan creator guides covering X and YouTube monetization, creator rewards, content creation, audience growth, engagement and creator tools.",
    intro: "Guides for creators, covering X and YouTube monetization, creator rewards, content creation, audience growth, engagement and the tools that help you build and earn." },
  { slug: "airdrops", name: "Airdrops", accent: "#f59e0b",
    h1: "Airdrop Guides and Research",
    seoTitle: "Airdrop Guides and Research | Eligibility, Farming and Claims | CoinGyaan",
    metaDesc: "CoinGyaan airdrop guides covering opportunities, eligibility, farming strategies, reward claims and the protocols and platforms that matter for airdrop participation.",
    intro: "Guides to airdrop opportunities and how to approach them with a research first mindset, covering eligibility, farming strategies, reward claims and the DeFi protocols and trading platforms that matter when they are directly relevant to airdrop participation." },
];

var GUIDES = [
  {
    slug: "claude-opus-5-6-ai-filmmaking",
    title: "We Gave Claude Opus 5.6 a Hollywood Film Brief. The Result Was Unreal.",
    seoTitle: "We Tested Claude Opus 5.6 for AI Filmmaking",
    metaDesc: "We gave Claude Opus 5.6 a Hollywood-style film brief and created a 30-second cinematic sci-fi video. Watch the result and try our full prompt.",
    excerpt: "We challenged Claude Opus 5.6 to create a 30-second Hollywood-style science-fiction film. Here's the video, the complete prompt and what this experiment reveals about the future of AI-assisted filmmaking.",
    keywords: "Claude Opus 5.6 video creation, AI filmmaking, Claude Opus 5.6 capabilities, AI cinematic video, Claude AI video creation, AI-generated films, AI video production",
    category: "ai",
    author: "monesh-kumar",
    date: "2026-12-23",
    updated: "2026-12-23",
    readMins: 7,
    tags: ["claude", "anthropic", "claude-opus-5-6", "ai-filmmaking", "ai-video", "generative-ai", "ai-tools", "cinema"],
    heroImage: "/assets/images/articles/claude-opus-5-6-ai-filmmaking-logo-m.jpg",
    heroHeight: 675,
    video: { src: "/assets/video/last-light-on-earth-1080p.mp4", poster: "/assets/video/last-light-on-earth-poster.jpg", duration: "PT30S", uploadDate: "2026-12-23", name: "The Last Light on Earth" },
    draft: false,
    featured: true,
  },
  {
    slug: "x-creator-payouts-by-niche",
    title: "Same Impressions, Different Payouts: The Economics of X Creators",
    seoTitle: "X Creator Payouts by Niche: Why Earnings Differ",
    excerpt: "Why can two X creators earn different payouts from similar impressions? Explore creator rewards estimates across AI, technology, crypto and other niches.",
    category: "creators",
    author: "monesh-kumar",
    date: "2026-12-10",
    updated: "2026-12-10",
    readMins: 9,
    tags: ["creator-economy", "x-monetization"],
    heroImage: "/assets/images/articles/x-creator-payouts-by-niche-logo-m.jpg",
    draft: false,
    featured: false,
  },
  {
    slug: "how-to-grow-on-x",
    title: "How to Grow on X in 2027: What Actually Drives Organic Reach",
    seoTitle: "How to Grow on X in 2027: A Practical Growth Strategy",
    excerpt: "Learn how to grow on X in 2027 with a practical strategy for organic reach, content discovery, engagement, audience building and creator monetization.",
    category: "creators",
    author: "monesh-kumar",
    date: "2026-12-10",
    updated: "2026-12-10",
    readMins: 10,
    tags: ["creator-economy", "x-monetization"],
    heroImage: "/assets/images/articles/how-to-grow-on-x-logo-m.jpg",
    draft: false,
    featured: false,
  },
  {
    slug: "x-growth-ocr-first-payout-13-days",
    title: "How I Grew From 1.8K to 11K Followers in 13 Days and Earned My First $819.61 From X",
    seoTitle: "How I Grew to 11K Followers in 13 Days and Earned $819 on X",
    excerpt: "I grew my X account from 1.8K to 11K followers in 13 days, became eligible for Original Content Rewards and received my first $819.61 payout. Here's how.",
    category: "creators",
    author: "monesh-kumar",
    date: "2026-11-29",
    updated: "2026-11-29",
    readMins: 8,
    tags: ["creator-economy", "x-monetization", "research"],
    heroImage: "/assets/images/articles/x-growth-ocr-first-payout-13-days-logo.jpg",
    draft: false,
    featured: true,
  },
  {
    slug: "perp-dex-airdrops-2027",
    title: "3 Perp DEXs to Watch for Potential Airdrops in 2027",
    seoTitle: "3 Perp DEXs to Watch for Potential Airdrops in 2027 | CoinGyaan Guides",
    excerpt: "Three newer perpetual DEXs worth researching for 2027, with their points programs, key differences and the risks to weigh before you farm any airdrop.",
    category: "airdrops",
    author: "monesh-kumar",
    date: "2026-11-28",
    updated: "2026-11-28",
    readMins: 9,
    tags: ["airdrops", "perp-dex", "research"],
    heroImage: "/assets/images/articles/perp-dex-airdrops-2027-logo-m.jpg",
    draft: false,
    featured: true,
  },
];

if (typeof module !== "undefined" && module.exports) {
  module.exports = { GUIDES: GUIDES, GUIDE_TAGS: GUIDE_TAGS, GUIDE_CATEGORIES: GUIDE_CATEGORIES };
}
