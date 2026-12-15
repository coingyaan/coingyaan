// CoinGyaan · Macroeconomic context config (macro-config.js).
// Phase 1: FRED series only, contextual, NOT part of the Bitcoin Outlook score.
// Free FRED API key is read from env.FRED_API_KEY (a free credential, not a paid
// upgrade). If the key is absent the macro endpoint returns an Unavailable state
// rather than fabricating values.
//
// Source-specific freshness: daily market series (dollar, yields, Fed Funds) are
// expected to update about once a business day; monthly inflation series (CPI, PCE)
// update once a month with a publication lag. Those cadences drive the freshness
// labels in the engine, so a monthly series is never shown as "live".

export const SERIES = [
  { key: "dxy",   id: "DTWEXBGS", label: "US Dollar Index (broad)", kind: "daily",   unit: "index", decimals: 2, invertForRisk: true,
    note: "Trade-weighted broad US dollar index from FRED (DTWEXBGS). This is not the ICE DXY." },
  { key: "dgs2",  id: "DGS2",     label: "US 2-year Treasury yield", kind: "daily",   unit: "%", decimals: 2 },
  { key: "dgs10", id: "DGS10",    label: "US 10-year Treasury yield", kind: "daily",  unit: "%", decimals: 2 },
  { key: "dff",   id: "DFF",      label: "Effective Federal Funds Rate", kind: "daily", unit: "%", decimals: 2 },
  { key: "cpi",   id: "CPIAUCSL", label: "CPI (year over year)", kind: "monthly", unit: "%", decimals: 1, yoy: true },
  { key: "pce",   id: "PCEPI",    label: "PCE price index (year over year)", kind: "monthly", unit: "%", decimals: 1, yoy: true },
];

// Which metrics belong in the daily read versus event/longer-term context.
// Used only for UI grouping and the one-line interpretation; no scoring.
export const DAILY_SIGNAL_KEYS = ["dxy", "dgs10"];

// FOMC meeting dates. MAINTAINED LIST — verify and update against the official
// calendar at https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm
// The UI shows the next date from this list and always links to the official
// calendar, so a stale entry degrades to "check the official calendar".
export const FOMC_DATES = [
  "2027-01-27", "2027-03-17", "2027-04-28", "2027-06-16",
  "2027-07-28", "2027-09-22", "2027-11-03", "2027-12-15",
];
export const FOMC_CALENDAR_URL = "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm";

export const REFRESH = {
  // Daily data: refetch roughly every 6 hours is plenty and stays far inside FRED limits.
  refetchSeconds: 21600,   // 6h cadence (cron still pings every 5 min, this gate skips)
  ttlSeconds: 43200,       // 12h: still "current" within a normal business day
  staleSeconds: 172800,    // 48h: beyond this force a sync (covers weekends/holidays)
  lockSeconds: 120,
  kvKey: "macro:v1",
  prevKey: "macro:prev",
  lockKey: "macro:lock",
  obsLimit: 14,            // observations pulled per series (enough for change + YoY context)
};
