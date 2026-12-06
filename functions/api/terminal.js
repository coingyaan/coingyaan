// GET /api/terminal   (public, cached; CoinGyaan Terminal market scanner data)
// All assets and venues in one small response. The browser never calls exchanges directly.
// Unverified venues are returned as "pending" without values, except on preview deployments
// (see isPreviewHost) where every venue is fetched and clearly labelled unverified.
import { readTerminal } from "../_lib/terminal/cache.js";

/**
 * Preview deployments verify every venue from Cloudflare's own edge, which is the environment
 * that matters (a venue that works on a laptop can still be blocked here). Cloudflare Pages
 * serves branch and per-commit previews on <branch-or-hash>.<project>.pages.dev. The production
 * domain (coingyaan.com) and the bare <project>.pages.dev never match, so production only ever
 * shows venues marked verified in config.js. TERMINAL_PREVIEW=1 forces preview mode as well.
 */
export function isPreviewHost(host) {
  const h = String(host || "").toLowerCase().split(":")[0];
  return h.endsWith(".pages.dev") && h.split(".").length >= 4;
}

export async function onRequestGet(context) {
  const { env, request } = context;
  let host = "";
  try { host = new URL(request.url).hostname; } catch { /* no request url in some tests */ }
  const preview = (env && String(env.TERMINAL_PREVIEW || "") === "1") || isPreviewHost(host);
  let payload;
  try {
    payload = await readTerminal(env, context, { preview });
  } catch (e) {
    payload = { source: "coingyaan-terminal-v1", generatedAt: new Date().toISOString(), status: "error", error: "market data service unavailable", venues: [], markets: {} };
  }
  return new Response(JSON.stringify(payload), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      // short edge/browser cache: the snapshot itself refreshes about every 45 to 60 s
      "cache-control": "public, max-age=15",
      "x-robots-tag": "noindex",
    },
  });
}
