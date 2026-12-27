// CoinGyaan · Altcoins engine v2
// Turns BTC dominance and the 90 day Altcoin Season Index (computed by
// altcoins-history-engine.js) into labels. Data providers can change; the read is ours.

import { PARAMS } from "./altcoins-config.js";

const P = PARAMS;

export function computeAltcoins({ dominance, season, prevDominance }) {
  const index = season ? season.index : null;
  const outperform = season ? season.outperform : null, total = season ? season.total : null;
  const gainers = season ? season.gainers : null;

  // one three way reading, matching the Altcoin Season page:
  // 0 to 25 Bitcoin Season, 26 to 74 Neutral, 75 to 100 Altcoin Season
  let label = "Unavailable", outlook = "n/a", tone = "neutral", breadth = "Unavailable";
  if (index != null) {
    if (index >= P.seasonHigh) { label = "Altcoin Season"; outlook = "Alt Season"; tone = "up"; breadth = "Improving"; }
    else if (index > P.compressLow) { label = "Neutral"; outlook = "Neutral"; breadth = "Mixed"; }
    else { label = "Bitcoin Season"; outlook = "BTC Season"; tone = "down"; breadth = "Weakening"; }
  }
  const breadthTone = tone;

  // dominance trend from the previous stored reading (self-accumulating)
  let domTrend = "Steady", domTrendTone = "neutral";
  if (Number.isFinite(dominance) && Number.isFinite(prevDominance)) {
    const d = dominance - prevDominance;
    if (d > P.domTrendBand) { domTrend = "Rising"; domTrendTone = "down"; } // rising BTC dominance pressures alts
    else if (d < -P.domTrendBand) { domTrend = "Falling"; domTrendTone = "up"; }
  }

  let note;
  if (index == null) note = "Altcoin season data is unavailable right now.";
  else if (tone === "up") note = "Altcoins are broadly outperforming Bitcoin. Money is rotating down the risk curve.";
  else if (tone === "down") note = "Bitcoin is leading. Most altcoins are lagging BTC over the window.";
  else note = "Neither Bitcoin nor altcoins are clearly leading over the window.";

  let interpretation;
  if (index == null) interpretation = "The altcoin season reading could not be computed from current data. Bitcoin dominance is still shown above.";
  else interpretation = `Over the last ${P.windowLabel}, ${outperform} of the top ${total} coins outperformed Bitcoin, which puts the Altcoin Season Index at ${index} out of 100. ${tone === "up" ? "That points to altcoin strength, where capital rotates from Bitcoin into higher risk assets." : tone === "down" ? "That points to Bitcoin strength, where capital concentrates in Bitcoin and most altcoins lag." : "That is a neutral reading, with neither side clearly leading."} Bitcoin dominance sits at ${Number.isFinite(dominance) ? dominance.toFixed(1) + "%" : "an unavailable level"}.`;

  return {
    asOf: new Date().toISOString(),
    status: "ok",
    source: "coingyaan-altcoins-v1",
    data: {
      dominance: Number.isFinite(dominance) ? +dominance.toFixed(1) : null,
      domTrend, domTrendTone,
      seasonIndex: index,
      seasonLabel: label,
      outlook, tone,
      outperform, total, gainers, breadth, breadthTone, window: P.windowLabel,
      note, interpretation,
    },
  };
}
