// GET /api/oi-market: Bitcoin open interest across the exchanges Coinalyze covers.
// Without COINALYZE_API_KEY it answers "error" and the page keeps our own feed.
import { read, refresh, view } from "../_lib/coinalyze-oi.js";

export async function onRequestGet(context) {
  const { env } = context;
  let state = await read(env);
  const run = () => refresh(env).catch((e) => { console.log("coinalyze_refresh_failed " + e.message); return null; });
  if (state) context.waitUntil(run());
  else state = await run();
  return new Response(JSON.stringify(view(state)), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=300" },
  });
}
