// Scheduled refresh of the Coinalyze funding and open interest feeds, so the
// homepage cards and the Bitcoin Outlook stay current without visitors.
// Only one feed is fetched per run: together they exceed 40 calls a minute.

import * as funding from "./coinalyze-funding.js";
import * as openInterest from "./coinalyze-oi.js";

// Seconds. Refreshing at 40 minutes keeps both under the 45 minute "Delayed"
// mark while limiting KV writes.
const DUE = 2400;

export async function refreshCoinalyze(env, now = Math.floor(Date.now() / 1000)) {
  if (!env.COINALYZE_API_KEY) return { ok: false, reason: "no key" };
  const oi = await openInterest.read(env);
  if (!oi || now - oi.hourlyAt >= DUE) {
    const after = await openInterest.refresh(env, now);
    return { ok: !!after, ran: "oi" };
  }
  const fr = await funding.read(env);
  if (!fr || now - fr.at >= DUE) {
    const after = await funding.refresh(env, now);
    return { ok: !!after, ran: "funding" };
  }
  return { ok: true, skipped: true };
}
