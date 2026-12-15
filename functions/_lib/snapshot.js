// CoinGyaan · Daily historical snapshot archive (snapshot.js). Additive, read-only
// against the live engines: it reads each engine's cached KV value and writes one
// compact daily record for future backtesting and a "what changed" diff. It never
// recomputes or changes any intelligence value.
//
// Design rules (per the approved plan):
//  - One record per UTC day under snap:YYYY-MM-DD. If today's record exists, skip
//    (no duplicate records).
//  - Source timestamps (each engine's asOf) and the collection timestamp are stored
//    SEPARATELY.
//  - Missing inputs are stored as null, never zero and never "live".
//  - Retention: keep ~400 days. Older records and their index entries are pruned.
//  - An index key (snap:index) lists stored dates so cleanup needs no key scan.

const RETENTION_DAYS = 400;
const INDEX_KEY = "snap:index";
const SRC = {
  outlook: "outlook:btc:v1",
  etf: "etf:btc:v1",
  funding: "funding:v1",
  oi: "oi:v1",
  macro: "macro:v1",
  network: "network:v1",
};

async function readKV(env, key) {
  try { const s = await env.OUTLOOK_KV.get(key); return s ? JSON.parse(s) : null; } catch { return null; }
}
function num(v) { return Number.isFinite(v) ? v : null; }
function pick(obj, path) {
  try { return path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj); } catch { return undefined; }
}
function macroVal(macro, key) {
  const m = pick(macro, "data.metrics");
  if (!Array.isArray(m)) return null;
  const hit = m.find((x) => x.key === key);
  return hit ? num(hit.raw) : null;
}
function netVal(net, key) {
  const m = pick(net, "data.metrics");
  if (!Array.isArray(m)) return null;
  const hit = m.find((x) => x.key === key);
  return hit ? hit.value : null; // network values are display strings; store as-is for reference
}

export async function writeDailySnapshot(env) {
  const date = new Date().toISOString().slice(0, 10);

  // No duplicate for today.
  let index = (await readKV(env, INDEX_KEY)) || [];
  if (!Array.isArray(index)) index = [];
  if (index.indexOf(date) !== -1) return { ok: true, skipped: "exists", date };

  const [outlook, etf, funding, oi, macro, network] = await Promise.all([
    readKV(env, SRC.outlook), readKV(env, SRC.etf), readKV(env, SRC.funding),
    readKV(env, SRC.oi), readKV(env, SRC.macro), readKV(env, SRC.network),
  ]);

  // Need at least the outlook payload to make a meaningful record.
  if (!outlook || !outlook.data) return { ok: false, reason: "no outlook payload yet" };

  const s = outlook.signals || {}, d = outlook.data || {}, sc = outlook.scores || {}, w = outlook.weights || {};

  const inputs = {
    price: num(d.price),
    rsi: num(s.rsi),
    macdHist: num(s.macdHist),
    funding: num(s.funding),
    oiChangePct: num(s.oiChangePct),
    etfNet: num(pick(etf, "data.momentum.avg5") ) != null ? num(pick(etf, "data.momentum.avg5")) : num(s.etfNet),
    fearGreed: num(s.fearGreed),
    dominance: num(s.dominance),
    volatilityPct: num(s.volatilityPct),
  };

  const record = {
    date,
    collectedAt: new Date().toISOString(),
    // source observation timestamps, kept separate from the collection timestamp
    sources: {
      outlook: outlook.asOf || null,
      etf: etf && etf.asOf || null,
      funding: funding && funding.asOf || null,
      oi: oi && oi.asOf || null,
      macro: macro && macro.asOf || null,
      network: network && network.asOf || null,
    },
    inputs,
    macro: {
      dxy: macroVal(macro, "dxy"), dgs2: macroVal(macro, "dgs2"), dgs10: macroVal(macro, "dgs10"),
      dff: macroVal(macro, "dff"), cpi: macroVal(macro, "cpi"), pce: macroVal(macro, "pce"),
    },
    network: {
      hashrate: netVal(network, "hashrate"), difficulty: netVal(network, "difficulty"),
      diffAdj: netVal(network, "diffAdj"), mempool: netVal(network, "mempool"),
      fees: netVal(network, "fees"), minerRev: netVal(network, "minerRev"),
    },
    outputs: {
      upsideProbability: num(d.upsideProbability),
      direction: d.direction || null,
      confidence: num(d.confidence),
      confidenceLabel: d.confidenceLabel || null,
      condition: d.condition || null,
      expectedRange: d.expectedRange || null,
      scores: sc,
      weights: w,
    },
    availability: {
      // which inputs were actually present at collection time (for honest backtesting)
      present: Object.keys(inputs).filter((k) => inputs[k] != null),
      missing: Object.keys(inputs).filter((k) => inputs[k] == null),
      macroStatus: macro && macro.status || "absent",
      networkStatus: network && network.status || "absent",
    },
  };

  try { await env.OUTLOOK_KV.put("snap:" + date, JSON.stringify(record)); }
  catch (e) { return { ok: false, reason: "write failed: " + String(e) }; }

  // Update index and prune beyond retention.
  index.push(date);
  index = index.filter(function (v, i, a) { return a.indexOf(v) === i; }).sort();
  const cutoff = new Date(Date.now() - RETENTION_DAYS * 86400000).toISOString().slice(0, 10);
  const keep = [], drop = [];
  index.forEach((dt) => { (dt >= cutoff ? keep : drop).push(dt); });
  for (const dt of drop) { try { await env.OUTLOOK_KV.delete("snap:" + dt); } catch { /* ignore */ } }
  try { await env.OUTLOOK_KV.put(INDEX_KEY, JSON.stringify(keep)); } catch { /* ignore */ }

  return { ok: true, date, kept: keep.length, pruned: drop.length };
}
