// GET /api/deriv-history
// Internal verification endpoint for the Stage 1 derivatives observation archive.
//
// Decision 5 (keep raw third-party observations internal): by default this returns a
// COVERAGE SUMMARY only, no raw per-venue exchange series. Full per-venue detail is
// gated behind the existing REFRESH_KEY secret, sent as a REQUEST HEADER only (never
// a URL query parameter), so the secret is not exposed in URLs, logs, browser history
// or referrers:
//   curl -H "x-refresh-key: <REFRESH_KEY>" https://coingyaan.com/api/deriv-history
//   curl -H "x-refresh-key: <REFRESH_KEY>" "https://coingyaan.com/api/deriv-history?date=YYYY-MM-DD"
// It is marked noindex and never cached.

import { INDEX_KEY, KEY_PREFIX } from "../_lib/deriv-history-config.js";

export async function onRequest(context) {
  const { env, request } = context;
  const url = new URL(request.url);
  // Auth via request header ONLY, never a URL query parameter, so the secret never
  // appears in URLs, access logs, browser history or referrers. The non-secret
  // "date" selector may still come from the query string.
  const headerKey = request.headers.get("x-refresh-key");
  const authorized = !!env.REFRESH_KEY && headerKey === env.REFRESH_KEY;

  const readKV = async (k) => { try { const s = await env.OUTLOOK_KV.get(k); return s ? JSON.parse(s) : null; } catch { return null; } };

  let index = (await readKV(INDEX_KEY)) || [];
  if (!Array.isArray(index)) index = [];
  index = index.filter((v, i, a) => a.indexOf(v) === i).sort();
  const latest = index.length ? index[index.length - 1] : null;

  if (authorized) {
    const date = url.searchParams.get("date");
    if (date) {
      const day = await readKV(KEY_PREFIX + date);
      return json({ ok: true, mode: "full", date, day }, 200);
    }
    const day = latest ? await readKV(KEY_PREFIX + latest) : null;
    return json({ ok: true, mode: "full", dates: index, latest, day }, 200);
  }

  // Public: coverage summary only. No raw per-venue values.
  const day = latest ? await readKV(KEY_PREFIX + latest) : null;
  let latestSummary = null;
  if (day && Array.isArray(day.observations) && day.observations.length) {
    const o = day.observations[day.observations.length - 1];
    latestSummary = {
      hour: o.hour,
      synchronized: o.synchronized,
      coverage: {
        price: o.price.value != null,
        openInterestVenues: o.openInterest.coverageCount,
        fundingVenues: o.funding.coverageCount,
      },
      aggregates: {
        priceUsd: o.price.value,
        openInterestUsd: o.openInterest.aggregateUsd,
        fundingRate8h: o.funding.aggregateRate8h,
      },
      missing: o.availability.missing,
    };
  }

  return json({
    ok: true,
    mode: "summary",
    note: "Raw per-venue exchange observations are internal and not exposed here.",
    days: index.length,
    dateRange: index.length ? { from: index[0], to: latest } : null,
    observationsToday: day && Array.isArray(day.observations) ? day.observations.length : 0,
    latest: latestSummary,
  }, 200, true);
}

function json(obj, status, noindex) {
  const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
  if (noindex) headers["x-robots-tag"] = "noindex";
  return new Response(JSON.stringify(obj), { status, headers });
}
