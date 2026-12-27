// GET /api/altcoins-history  (public). Serves the stored view only; the scheduled
// refresh does all collecting, so visitors never trigger provider requests.
import { VIEW_KEY } from "../_lib/altcoins-history-cache.js";

export async function onRequestGet({ env }) {
  let body = null;
  try { body = await env.OUTLOOK_KV.get(VIEW_KEY); } catch { /* ignore */ }
  return new Response(body || JSON.stringify({ status: "collecting", series: [], movers: null }), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      // do not let browsers hold on to the empty "collecting" answer
      "cache-control": body ? "public, max-age=300" : "no-store",
      "access-control-allow-origin": "*",
    },
  });
}
