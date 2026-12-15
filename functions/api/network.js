// GET /api/network  (public, cached, stale-while-revalidate)
// Bitcoin network and miner intelligence from mempool.space. Context only; does NOT
// feed the Bitcoin Outlook score.
import { readNetwork } from "../_lib/network-cache.js";

export async function onRequestGet(context) {
  const { env } = context;
  let payload;
  try {
    payload = await readNetwork(env, context);
  } catch (e) {
    payload = { asOf: new Date().toISOString(), status: "unavailable", source: "coingyaan-network-v1", data: null, error: String(e) };
  }
  return new Response(JSON.stringify(payload), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=60",
      "access-control-allow-origin": "*",
    },
  });
}
