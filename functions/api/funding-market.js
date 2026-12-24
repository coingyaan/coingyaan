// GET /api/funding-market: Bitcoin perpetual funding across the exchanges Coinalyze covers.
// The API key stays on the server. Without it this answers "error" and the page
// falls back to /api/funding-rate.
import { read, refresh, view } from "../_lib/coinalyze-funding.js";

export async function onRequestGet(context) {
  const { env } = context;
  let state = await read(env);
  const run = () => refresh(env).catch((e) => { console.log("coinalyze_funding_failed " + e.message); return null; });
  if (state) context.waitUntil(run());
  else state = await run();
  const body = view(state);
  return new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": body.status === "ok" ? "public, max-age=300" : "no-store" },
  });
}
