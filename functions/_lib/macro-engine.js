// CoinGyaan · Macro normalization (macro-engine.js). Pure, no network, unit-testable.
// Takes raw FRED observations (newest first per series) and produces display-ready
// metrics with values, changes, observation dates, freshness and a single grounded
// interpretation note. Never invents a value: a missing observation becomes an
// Unavailable metric, never zero. Macro is CONTEXT ONLY and does not feed the score.

import { SERIES, DAILY_SIGNAL_KEYS, FOMC_DATES, FOMC_CALENDAR_URL } from "./macro-config.js";

const DAY = 86400000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function validObs(rows) {
  // FRED missing values arrive as "."; keep only finite numeric observations, newest first.
  if (!Array.isArray(rows)) return [];
  return rows
    .map((r) => ({ date: r.date, value: parseFloat(r.value) }))
    .filter((r) => r.date && Number.isFinite(r.value));
}

function ageDays(dateStr) {
  const t = Date.parse(dateStr + "T00:00:00Z");
  if (!Number.isFinite(t)) return Infinity;
  return (Date.now() - t) / DAY;
}

function fmtMonth(dateStr) {
  const d = new Date(dateStr + "T00:00:00Z");
  if (isNaN(d)) return dateStr;
  return MONTHS[d.getUTCMonth()] + " " + d.getUTCFullYear();
}

function freshOf(kind, dateStr) {
  const a = ageDays(dateStr);
  if (!Number.isFinite(a)) return "unavailable";
  if (kind === "monthly") return a <= 45 ? "current" : "delayed";
  return a <= 4 ? "current" : a <= 14 ? "delayed" : "delayed";
}

function fmtVal(n, unit, decimals) {
  if (!Number.isFinite(n)) return null;
  const v = n.toFixed(decimals);
  return unit === "%" ? v + "%" : v;
}

function buildMetric(def, rows) {
  const obs = validObs(rows);
  if (!obs.length) {
    return { key: def.key, label: def.label, kind: def.kind, source: "FRED " + def.id,
      value: null, raw: null, change: null, dir: null, obs: null, fresh: "unavailable",
      meaning: def.note || "" };
  }
  const latest = obs[0];
  let value, change = null, dir = null, obsLabel, raw;

  if (def.yoy) {
    // Year over year percent change from the index level 12 observations back.
    const yearAgo = obs[12];
    if (yearAgo && Number.isFinite(yearAgo.value) && yearAgo.value !== 0) {
      raw = (latest.value / yearAgo.value - 1) * 100;
      value = raw.toFixed(def.decimals) + "%";
      // momentum vs the prior month's YoY, when available
      const prev = obs[1], prevYear = obs[13];
      if (prev && prevYear && prevYear.value) {
        const prevYoy = (prev.value / prevYear.value - 1) * 100;
        const d = raw - prevYoy;
        dir = d > 0.03 ? "up" : d < -0.03 ? "down" : "flat";
        if (Math.abs(d) >= 0.05) change = (d >= 0 ? "+" : "") + d.toFixed(1) + " pp";
      }
    } else {
      raw = null; value = null;
    }
    obsLabel = fmtMonth(latest.date);
  } else {
    raw = latest.value;
    value = fmtVal(latest.value, def.unit, def.decimals);
    const prev = obs[1];
    if (prev && Number.isFinite(prev.value)) {
      const d = latest.value - prev.value;
      dir = d > 0 ? "up" : d < 0 ? "down" : "flat";
      if (def.unit === "%") {
        // yields / rates: show the move in basis points
        change = (d >= 0 ? "+" : "") + Math.round(d * 100) + " bp";
      } else {
        const pct = prev.value ? (d / prev.value) * 100 : 0;
        change = (pct >= 0 ? "+" : "") + pct.toFixed(2) + "%";
      }
    }
    obsLabel = latest.date;
  }

  return {
    key: def.key, label: def.label, kind: def.kind, source: "FRED " + def.id,
    value: value, raw: value == null ? null : raw, change, dir,
    obs: obsLabel, fresh: value == null ? "unavailable" : freshOf(def.kind, latest.date),
    meaning: def.note || "",
  };
}

function nextFomc() {
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = FOMC_DATES.filter((d) => d >= today).sort();
  return { next: upcoming.length ? upcoming[0] : null, url: FOMC_CALENDAR_URL };
}

// One grounded interpretation line, generated ONLY when the inputs are current.
function interpret(byKey) {
  const dxy = byKey.dxy, ten = byKey.dgs10;
  if (!dxy || dxy.fresh !== "current" || dxy.dir == null || dxy.dir === "flat") return null;
  const dollarUp = dxy.dir === "up";
  let s = dollarUp
    ? "The US dollar has strengthened recently, a potentially less supportive macro backdrop for risk assets."
    : "The US dollar has softened recently, a potentially more supportive macro backdrop for risk assets.";
  if (ten && ten.fresh === "current" && ten.dir && ten.dir !== "flat") {
    const yieldsUp = ten.dir === "up";
    if (yieldsUp === dollarUp) {
      s += yieldsUp
        ? " Treasury yields are also rising, reinforcing the tighter backdrop."
        : " Treasury yields are also easing, reinforcing the softer backdrop.";
    }
  }
  return s;
}

export function computeMacro(rawByKey) {
  const metrics = SERIES.map((def) => buildMetric(def, rawByKey[def.key]));
  const byKey = {};
  metrics.forEach((m) => { byKey[m.key] = m; });

  // Derived 10y-2y spread, only when both legs are present.
  let spread = null;
  const two = byKey.dgs2, ten = byKey.dgs10;
  if (two && ten && Number.isFinite(two.raw) && Number.isFinite(ten.raw)) {
    const d = ten.raw - two.raw;
    spread = {
      key: "spread", label: "10y minus 2y spread", source: "FRED (derived)",
      value: (d >= 0 ? "+" : "") + d.toFixed(2) + "%",
      dir: d >= 0 ? "up" : "down",
      obs: ten.obs, fresh: ten.fresh,
      meaning: d < 0 ? "Inverted curve, often a sign of tighter financial conditions." : "Positively sloped curve.",
    };
  }

  const anyCurrent = metrics.some((m) => m.fresh === "current");
  return {
    status: metrics.some((m) => m.value != null) ? "ok" : "error",
    metrics,
    spread,
    dailyKeys: DAILY_SIGNAL_KEYS,
    note: anyCurrent ? interpret(byKey) : null,
    fomc: nextFomc(),
    contextOnly: true,
  };
}
