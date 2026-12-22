// /api/collect?key=SECRET   (POST or GET)
// Isolated derivatives historical collector. Runs ONLY collectDerivObservation, in
// its own Pages Function invocation, so it gets a fresh subrequest budget and never
// competes with the heavy /api/refresh engine batch. Additive and read-only against
// the live products: it reads oi:v1, funding:v1 and outlook:btc:v1 and appends one
// hourly observation to obs:deriv:<date>. It changes no product value and never
// touches the Bitcoin Outlook model. Hour-gated and locked inside the collector.
import { collectDerivObservation } from "../_lib/deriv-history-cache.js";

export async function onRequest(context) {
  const { env, request } = context;
  const url = new URL(request.url);
  const key = url.searchParams.get("key") || request.headers.get("x-refresh-key");

  if (!env.REFRESH_KEY || key !== env.REFRESH_KEY) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }

  let derivHistory;
  try { derivHistory = await collectDerivObservation(env); }
  catch (e) { derivHistory = { ok: false, error: String(e) }; }

  // Always 200 so the diagnostic body is visible to an authenticated caller.
  return json({ ok: true, derivHistory }, 200);
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}
