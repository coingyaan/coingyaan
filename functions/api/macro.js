// GET /api/macro  (public, cached, stale-while-revalidate)
// Macroeconomic context from FRED. Context only; does NOT feed the Bitcoin Outlook score.
import { readMacro } from "../_lib/macro-cache.js";

export async function onRequestGet(context) {
  const { env } = context;
  let payload;
  try {
    payload = await readMacro(env, context);
  } catch (e) {
    payload = { asOf: new Date().toISOString(), status: "unavailable", source: "coingyaan-macro-v1", data: null, error: String(e) };
  }
  return new Response(JSON.stringify(payload), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=60",
      "access-control-allow-origin": "*",
    },
  });
}
