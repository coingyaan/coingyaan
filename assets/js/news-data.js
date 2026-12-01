/* CoinGyaan · News + Intelligence data layer (source of truth).
   One entry per article. The generator (build_news.py) bakes real HTML pages,
   index, category and tag pages, and internal links from this file.

   Content types:
     type: "original"  → CoinGyaan Intelligence, SEO asset, lives at /news/{slug}/
     type: "external"  → aggregated headline, metadata only, links out (added later)

   Publishing an original article:
     1. Add an entry to ARTICLES below (newest first).
     2. Put the body HTML in news/_content/{slug}.html
     3. Run the generator.
*/

/* Primary editorial categories (locked). slug drives /news/{category}/ pages.
   accent + icon drive the V7 SVG cover identity. */
var NEWS_CATEGORIES = [
  { slug: "crypto", name: "Crypto", accent: "#a855f7", icon: "coin",
    h1: "Crypto News and Analysis",
    seoTitle: "Crypto News and Analysis | Bitcoin, Ethereum and Digital Assets | CoinGyaan",
    metaDesc: "Crypto news and analysis from CoinGyaan covering Bitcoin, Ethereum, altcoins, stablecoins, ETFs, DeFi and perpetual DEXs, with a focus on what moves the market.",
    blurb: "Digital assets and cryptocurrency markets.",
    intro: "In depth coverage of digital assets and cryptocurrency markets, from Bitcoin and Ethereum to altcoins, stablecoins, ETFs, DeFi and perpetual DEXs. CoinGyaan analysis on where the crypto market is heading and why." },
  { slug: "stocks", name: "Stocks", accent: "#16c784", icon: "stocks",
    h1: "Stock Market News and Analysis",
    seoTitle: "Stock Market News and Analysis | Equities and Digital Assets | CoinGyaan",
    metaDesc: "Stock market news and analysis from CoinGyaan, focused on where equities, technology, digital assets and institutional adoption meet.",
    blurb: "Equity markets where they meet technology and digital assets.",
    intro: "Coverage of traditional equity markets where they intersect with technology, digital assets and institutional adoption, including listed company earnings, tokenized equities and public companies moving into crypto." },
  { slug: "blockchain", name: "Blockchain", accent: "#f59e0b", icon: "blocks",
    h1: "Blockchain News and Technology",
    seoTitle: "Blockchain News and Technology | Layer 1, Layer 2 and Infrastructure | CoinGyaan",
    metaDesc: "Blockchain news and technology from CoinGyaan covering Layer 1 and Layer 2 networks, protocol upgrades, scaling and infrastructure.",
    blurb: "Protocol level analysis across the major chains.",
    intro: "Analysis of blockchain technology and infrastructure, including Layer 1 and Layer 2 networks, protocol launches, network upgrades, scaling and the developer ecosystems building onchain." },
  { slug: "regulation", name: "Regulation", accent: "#eab308", icon: "gavel",
    h1: "Crypto Regulation and Policy",
    seoTitle: "Crypto Regulation and Policy News | SEC, MiCA and Global Rules | CoinGyaan",
    metaDesc: "Crypto regulation and policy news from CoinGyaan across the US, UK, EU and major markets, from the SEC and MiCA to stablecoin law and taxation.",
    blurb: "Policy, rulings and the shifting legal landscape.",
    intro: "Coverage of financial and digital asset regulation across the US, UK, European Union and other major markets, from SEC and CFTC actions to MiCA, stablecoin legislation, licensing and taxation." },
  { slug: "press-releases", name: "Press Releases", accent: "#60a5fa", icon: "mic",
    h1: "Crypto and Blockchain Press Releases",
    seoTitle: "Crypto and Blockchain Press Releases | CoinGyaan",
    metaDesc: "Official crypto and blockchain press releases, clearly separated from independent CoinGyaan reporting.",
    blurb: "Announcements and official statements.",
    intro: "Official announcements from crypto companies, exchanges, blockchain networks and financial technology firms. Clearly distinguished from independent CoinGyaan reporting and never presented as verified journalism." },
];

/* Tag registry. Tags are specific and drive cross site relationships.
   accent optional (used for asset tags to tint covers when an article is
   asset specific). */
var NEWS_TAGS = [
  { slug: "bitcoin", name: "Bitcoin", accent: "#f7931a", icon: "bitcoin" },
  { slug: "ai-agents", name: "AI Agents", accent: "#a855f7" },
  { slug: "defi", name: "DeFi", accent: "#16c784" },
  { slug: "ethereum", name: "Ethereum", accent: "#627eea", icon: "ethereum" },
  { slug: "solana", name: "Solana", accent: "#14f195" },
  { slug: "base", name: "Base", accent: "#0052ff" },
  { slug: "arbitrum", name: "Arbitrum", accent: "#28a0f0" },
  { slug: "optimism", name: "Optimism", accent: "#ff0420" },
  { slug: "linea", name: "Linea", accent: "#61dfff" },
  { slug: "metamask", name: "MetaMask", accent: "#e2761b" },
  { slug: "bnb", name: "BNB", accent: "#f3ba2f" },
  { slug: "xrp", name: "XRP", accent: "#23292f" },
  { slug: "polygon", name: "Polygon", accent: "#8247e5" },
  { slug: "avalanche", name: "Avalanche", accent: "#e84142" },
  { slug: "sui", name: "Sui", accent: "#4da2ff" },
  { slug: "aptos", name: "Aptos", accent: "#06f7c9" },
  { slug: "chainlink", name: "Chainlink", accent: "#375bd2" },
  { slug: "circle", name: "Circle", accent: "#4b9ce8" },
  { slug: "hyperliquid", name: "Hyperliquid", accent: "#97fce4" },
  { slug: "robinhood-chain", name: "Robinhood Chain", accent: "#ccff00" },
  { slug: "morph", name: "Morph", accent: "#00d95f" },
  { slug: "miden", name: "Miden", accent: "#b18cff" },
  { slug: "seismic", name: "Seismic", accent: "#ff7a59" },
  { slug: "ritual", name: "Ritual", accent: "#e8e8e8" },
  { slug: "1money", name: "1Money", accent: "#5aa9ff" },
  { slug: "rise", name: "Rise", accent: "#39e6b0" },
  { slug: "void", name: "VOID", accent: "#c7cfdd" },
  { slug: "arc", name: "Arc", accent: "#f59e0b" },
  { slug: "giwa", name: "GIWA", accent: "#6db3ff" },
  { slug: "layer-2", name: "Layer 2" },
  { slug: "funding-rate", name: "Funding Rate", accent: "#38bdf8" },
  { slug: "open-interest", name: "Open Interest", accent: "#22d3ee" },
  { slug: "derivatives", name: "Derivatives" },
  { slug: "futures", name: "Futures" },
  { slug: "perpetual-futures", name: "Perpetual Futures" },
  { slug: "leverage", name: "Leverage" },
  { slug: "fear-greed", name: "Fear & Greed" },
  { slug: "etf", name: "ETF" },
  { slug: "stablecoins", name: "Stablecoins", accent: "#3b82f6" },
  { slug: "bitcoin-etf", name: "Bitcoin ETF" },
  { slug: "ibit", name: "IBIT" },
  { slug: "institutional-investors", name: "Institutional Investors" },
  { slug: "market-sentiment", name: "Market Sentiment" },
  { slug: "liquidations", name: "Liquidations" },
  { slug: "whale-activity", name: "Whale Activity" },
  { slug: "rsi", name: "RSI" },
  { slug: "trading", name: "Trading" },
  { slug: "prediction-markets", name: "Prediction Markets" },
  { slug: "usdt", name: "USDT", accent: "#26a17b" },
  { slug: "usdc", name: "USDC", accent: "#2775ca" },
  { slug: "digital-assets", name: "Digital Assets" },
  { slug: "payments", name: "Payments" },
  { slug: "altcoins", name: "Altcoins" },
  { slug: "market-outlook", name: "Market Outlook" },
  { slug: "gas", name: "Gas" },
  { slug: "tvl", name: "TVL" },
  { slug: "blackrock", name: "BlackRock" },
  { slug: "sec", name: "SEC" },
  { slug: "coinbase", name: "Coinbase" },
  { slug: "us-crypto-regulation", name: "US Crypto Regulation" },
  { slug: "irs", name: "IRS" },
  { slug: "crypto-taxes", name: "Crypto Taxes" },
  { slug: "form-1099-da", name: "Form 1099-DA" },
  { slug: "digital-assets", name: "Digital Assets" },
  { slug: "hmrc", name: "HMRC" },
  { slug: "carf", name: "CARF" },
  { slug: "dac8", name: "DAC8" },
];

/* Author registry. Articles reference an author by key; byline shows the name.
   Room for profile pages later at /news/author/{key}/ without changing URLs. */
var NEWS_AUTHORS = {
  "coingyaan-team": { name: "CoinGyaan Team", slug: "coingyaan-team", role: "Editorial Desk", bio: "The CoinGyaan editorial desk covers crypto markets, intelligence and education, turning on-chain data and market signals into clear, practical analysis.", avatar: null, x: null, website: "https://coingyaan.com" },
  "monesh-kumar": { name: "Monesh Kumar", slug: "monesh-kumar", role: "Founder, CoinGyaan", bio: "Monesh Kumar is the founder of CoinGyaan and a Web3 builder focused on crypto market intelligence, research and education.", avatar: null, x: "https://x.com/mkoneth", website: null },
  "mangal-mishra": { name: "Mangal Mishra", slug: "mangal-mishra", role: "Content Head, CoinGyaan", bio: "Mangal Mishra is the Content Head at CoinGyaan, specializing in Bitcoin intelligence, crypto education, SEO and Web3 content strategy. He creates research driven content that simplifies complex blockchain concepts and helps readers understand digital assets, market trends and emerging technologies.", avatar: null, x: null, linkedin: "https://www.linkedin.com/in/mangal-mishra/", website: null },
};

/* Live Intelligence products, keyed by tag. Each has an API endpoint so the
   Related Intelligence cards can pull a live value, plus a static blurb used
   as fallback and as the card subtitle. field/render describe what to show. */
var NEWS_INTEL_LINKS = {
  "bitcoin": [
    { label: "Bitcoin Outlook", href: "/bitcoin-outlook/", api: "/api/bitcoin-outlook", kind: "outlook", blurb: "24 hour probability read on Bitcoin's direction" },
    { label: "Bitcoin Market Hub", href: "/markets/bitcoin/", api: null, kind: "hub", blurb: "Everything on Bitcoin in one view" },
  ],
  "ethereum": [
    { label: "Ethereum Market Hub", href: "/markets/ethereum/", api: "/api/eth-outlook", kind: "outlook", blurb: "Outlook, gas, TVL and DeFi dominance" },
  ],
  "solana": [
    { label: "Solana Market Hub", href: "/markets/solana/", api: "/api/sol-outlook", kind: "outlook", blurb: "Outlook, price and derivatives for Solana" },
  ],
  "funding-rate": [
    { label: "Funding Rate", href: "/funding-rate/", api: "/api/funding-rate", kind: "funding", blurb: "Live perpetual funding and market bias" },
  ],
  "open-interest": [
    { label: "Open Interest", href: "/open-interest/", api: "/api/open-interest", kind: "oi", blurb: "Aggregate open interest and activity" },
  ],
  "fear-greed": [
    { label: "Fear & Greed Index", href: "/fear-greed-index/", api: "/api/fear-greed", kind: "fng", blurb: "Live market sentiment reading" },
  ],
  "altcoins": [
    { label: "Altcoins Hub", href: "/markets/altcoins/", api: "/api/altcoins", kind: "altcoins", blurb: "Altcoin season and dominance" },
  ],
  "stablecoins": [
    { label: "Stablecoins Hub", href: "/markets/stablecoins/", api: "/api/stablecoins", kind: "stablecoins", blurb: "Supply trend and liquidity outlook" },
  ],
  "etf": [
    { label: "Bitcoin Market Hub", href: "/markets/bitcoin/", api: null, kind: "hub", blurb: "ETF context inside the Bitcoin hub" },
  ],
};

/* Articles, newest first. Dates are ISO (YYYY-MM-DD). */
var NEWS_ARTICLES = [
  {
    type: "original",
    slug: "uk-eu-crypto-tax-reporting-rules",
    title: "Will HMRC or European Tax Authorities Track Your Crypto? CARF and DAC8 Explained",
    seoTitle: "Will HMRC Track Your Crypto? UK and EU Rules Explained",
    category: "regulation",
    tags: ["crypto-taxes", "hmrc", "carf", "dac8", "digital-assets"],
    date: "2026-12-01",
    updated: "2026-12-01",
    author: "monesh-kumar",
    readMins: 11,
    excerpt: "Find out how CARF and DAC8 affect crypto reporting in the UK and EU, including HMRC, exchanges, Ledger wallets, DeFi and tax reporting deadlines.",
    cover: "/assets/images/articles/uk-eu-crypto-tax-reporting-rules-hero.jpg",
    heroImage: "/assets/images/articles/uk-eu-crypto-tax-reporting-rules-hero.jpg",
    featured: false,
  },
  {
    type: "original",
    slug: "us-crypto-tax-reporting-rules",
    title: "Will the IRS Know About Your Crypto? US Crypto Tax Reporting Rules Explained",
    seoTitle: "Will the IRS Know About Your Crypto? US Reporting Rules",
    category: "regulation",
    tags: ["us-crypto-regulation", "irs", "crypto-taxes", "form-1099-da", "digital-assets"],
    date: "2026-12-01",
    updated: "2026-12-01",
    author: "monesh-kumar",
    readMins: 12,
    excerpt: "Learn how the IRS tracks crypto transactions, what Form 1099-DA reports, which exchanges share data and what US crypto investors need to know.",
    cover: "/assets/images/articles/us-crypto-tax-reporting-rules-hero.jpg",
    heroImage: "/assets/images/articles/us-crypto-tax-reporting-rules-hero.jpg",
    featured: false,
  },
  {
    type: "original",
    slug: "bitcoin-price-outlook-what-happens-next",
    title: "Bitcoin Price Outlook: What Happens Next and What Should Traders Do?",
    seoTitle: "Bitcoin Price Outlook: What Happens Next and What Should Traders Do?",
    category: "crypto",
    tags: ["bitcoin", "etf", "open-interest", "funding-rate", "liquidations", "market-outlook", "market-sentiment", "trading"],
    date: "2026-11-15",
    updated: "2026-11-15",
    author: "monesh-kumar",
    readMins: 11,
    excerpt: "Bitcoin faces intense selling pressure as ETF outflows, macro uncertainty and futures liquidations weigh on the market. Explore BTC price scenarios, key indicators and what traders should consider next.",
    cover: "auto",
    coverTag: "bitcoin",
    heroImage: "/assets/images/articles/bitcoin-price-outlook-hero.png",
    featured: true,
  },
  {
    type: "original",
    slug: "how-to-read-crypto-fear-and-greed-index",
    title: "How to Read the Crypto Fear and Greed Index",
    seoTitle: "How to Read the Crypto Fear and Greed Index | CoinGyaan",
    category: "crypto",
    tags: ["fear-greed", "bitcoin", "market-sentiment", "market-outlook", "open-interest", "funding-rate"],
    date: "2026-08-15",
    updated: "2026-08-15",
    author: "monesh-kumar",
    readMins: 14,
    excerpt: "Learn how to read the crypto Fear and Greed Index, what its zones from extreme fear to extreme greed mean and how to combine sentiment with Bitcoin price, open interest, funding and ETF flows.",
    cover: "auto",
    coverTag: "fear-greed",
    featured: true,
  },
  {
    type: "original",
    slug: "hyperliquid-hip-4-explained",
    title: "Hyperliquid HIP-4 Explained: How Outcome Markets Could Change Onchain Trading",
    seoTitle: "Hyperliquid HIP-4 Explained: How Outcome Markets Could Change Onchain Trading",
    category: "blockchain",
    tags: ["hyperliquid", "prediction-markets", "derivatives", "perpetual-futures", "trading"],
    date: "2026-08-14",
    updated: "2026-08-14",
    author: "monesh-kumar",
    readMins: 12,
    excerpt: "Hyperliquid HIP-4 brings outcome markets to onchain trading. Learn how HIP-4 works, how outcome contracts differ from perps and what could come next.",
    cover: "auto",
    coverTag: "hyperliquid",
    featured: true,
  },
  {
    type: "original",
    slug: "what-are-funding-rates-in-crypto",
    title: "What Are Funding Rates in Crypto? A Complete Beginner's Guide",
    seoTitle: "What Are Funding Rates in Crypto? Beginner's Guide | CoinGyaan",
    category: "crypto",
    tags: ["funding-rate", "bitcoin", "perpetual-futures", "derivatives", "futures", "leverage", "market-sentiment", "open-interest", "trading"],
    date: "2026-08-02",
    updated: "2026-08-02",
    author: "mangal-mishra",
    readMins: 14,
    excerpt: "Learn what crypto funding rates mean, how positive and negative rates work, how funding fees are calculated and what they reveal about market sentiment.",
    cover: "auto",
    coverTag: "funding-rate",
    featured: true,
  },
  {
    type: "original",
    slug: "what-is-open-interest-in-crypto",
    title: "What Is Open Interest in Crypto? A Complete Beginner's Guide (2026)",
    seoTitle: "What Is Open Interest in Crypto? Complete Guide for Beginners | CoinGyaan",
    category: "crypto",
    tags: ["open-interest", "bitcoin", "derivatives", "futures", "leverage", "funding-rate", "liquidations", "trading"],
    date: "2026-08-01",
    updated: "2026-08-01",
    author: "mangal-mishra",
    readMins: 12,
    excerpt: "Learn what open interest in crypto means, how it works, why traders monitor it and how it helps identify market trends. A beginner friendly guide with real world examples.",
    cover: "auto",
    coverTag: "open-interest",
    featured: true,
  },
  {
    type: "original",
    slug: "what-are-stablecoins",
    title: "What Are Stablecoins? A Complete Beginner's Guide to Crypto's Most Stable Digital Assets",
    seoTitle: "What Are Stablecoins? A Complete Beginner's Guide to Crypto's Most Stable Digital Assets (2026)",
    category: "crypto",
    tags: ["stablecoins", "usdt", "usdc", "digital-assets", "payments"],
    date: "2026-07-23",
    updated: "2026-07-23",
    author: "monesh-kumar",
    readMins: 8,
    excerpt: "Learn what stablecoins are, how they work, the different types of stablecoins, their benefits, risks and why digital dollars like USDT and USDC have become essential to the global crypto economy.",
    cover: "auto",
    coverTag: "stablecoins",
    featured: true,
  },
  {
    type: "original",
    slug: "bitcoin-etf-inflows-blackrock-ibit-institutional-demand",
    title: "Bitcoin ETF Inflows Extend Winning Streak as BlackRock's IBIT Leads Institutional Demand",
    category: "crypto",
    tags: ["bitcoin", "bitcoin-etf", "etf", "blackrock", "ibit", "institutional-investors"],
    date: "2026-07-24",
    updated: "2026-07-24",
    author: "monesh-kumar",
    readMins: 8,
    excerpt: "Bitcoin ETF inflows continued as BlackRock's IBIT remained the largest driver of institutional demand. Here is what Bitcoin ETF today data, ETF holdings and recent outflows mean for investors.",
    cover: "auto",
    coverTag: "bitcoin",
    featured: false,
  },
  {
    type: "original",
    slug: "bitcoin-trend-reversal-signals",
    title: "How to Spot Bitcoin Trend Reversals Before Everyone Else: 9 On-Chain and Market Signals That Actually Matter",
    category: "crypto",
    tags: ["bitcoin", "market-sentiment", "funding-rate", "open-interest", "liquidations", "whale-activity", "rsi", "trading"],
    date: "2026-07-24",
    updated: "2026-07-24",
    author: "monesh-kumar",
    readMins: 9,
    excerpt: "Learn how to identify Bitcoin trend reversals using nine proven on chain and market indicators including funding rates, open interest, liquidation data, whale activity, market sentiment and more.",
    cover: "auto",
    coverTag: "bitcoin",
    featured: false,
  },
  {
    type: "original",
    slug: "why-bitcoin-outlook-turned-bullish-after-funding-improved",
    title: "Why Bitcoin Turned Bullish After Funding Improved",
    category: "crypto",
    tags: ["bitcoin", "funding-rate", "market-outlook", "open-interest"],
    date: "2026-07-19",
    updated: "2026-07-19",
    author: "monesh-kumar",
    readMins: 5,
    excerpt: "Bitcoin's short term outlook shifted as perpetual funding moved back to positive and open interest firmed. Here is what changed in the derivatives market and what it means for the next 24 hours.",
    cover: "auto", // "auto" = generated SVG from category/tag; or a path to an image
    coverTag: "bitcoin", // which tag identity tints the cover
    featured: true,
  },
];

/* Expose for both browser (window) and the Node generator (module.exports). */
if (typeof window !== "undefined") {
  window.NEWS_CATEGORIES = NEWS_CATEGORIES;
  window.NEWS_TAGS = NEWS_TAGS;
  window.NEWS_AUTHORS = NEWS_AUTHORS;
  window.NEWS_INTEL_LINKS = NEWS_INTEL_LINKS;
  window.NEWS_ARTICLES = NEWS_ARTICLES;
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = { NEWS_CATEGORIES, NEWS_TAGS, NEWS_AUTHORS, NEWS_INTEL_LINKS, NEWS_ARTICLES };
}
