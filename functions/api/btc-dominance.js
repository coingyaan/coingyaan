// GET /api/btc-dominance  (public). Serves the stored daily records only.
import { readDominance } from "../_lib/dominance-cache.js";

export async function onRequestGet({ env }) {
  const data = await readDominance(env);
  return new Response(JSON.stringify(data), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": data.rows.length ? "public, max-age=600" : "no-store",
      "access-control-allow-origin": "*",
    },
  });
}
