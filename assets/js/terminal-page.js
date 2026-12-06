/* CoinGyaan Terminal page (terminal-page.js)
   Reads /api/terminal (one cached snapshot for all venues and assets), renders the scanner and
   the comparison and wires the calculators (terminal-calc.js). The browser never calls an
   exchange. Polling only runs while the tab is visible. Values are re-aged on the client so an
   old response can never be shown as current. */
(function () {
  'use strict';

  var API = '/api/terminal';
  var CLIENT_STALE_SECONDS = 150; // a "live" value older than this is shown as stale in the browser
  var MONO = { hyperliquid: 'HL', lighter: 'LT', variational: 'VR', txflow: 'TX', arcus: 'AR', binance: 'BN', bybit: 'BY', okx: 'OK', kucoin: 'KC', coinbase: 'CB' };
  var ASSET_REF = { BTC: 60000, ETH: 2200, SOL: 130 }; // example calculator inputs only, never shown as market data
  var STATUS_UI = {
    live: ['st-green', 'Live'], delayed: ['st-amber', 'Delayed'], stale: ['st-amber', 'Stale'],
    unavailable: ['st-red', 'Unavailable'], unsupported: ['st-muted', 'Not listed'], pending: ['st-blue', 'Pending']
  };

  var S = { asset: 'BTC', venue: 'all', sort: 'oi', dir: 'desc', cmp: null, snap: null, lastOk: 0, failed: false, timer: null, inflight: null };

  function q(sel, root) { return (root || document).querySelector(sel); }
  function qa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function tm(name) { return q('[data-tm="' + name + '"]'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ---------------- formatting ---------------- */
  function fmtUsd(v, dp) {
    if (v == null || !isFinite(v)) return '--';
    var d = dp == null ? 2 : dp;
    return (v < 0 ? '−$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function fmtPrice(v) { return fmtUsd(v, S.asset === 'SOL' ? 3 : 2); }
  function fmtCompact(v) {
    if (v == null || !isFinite(v)) return '--';
    var a = Math.abs(v), s;
    if (a >= 1e9) s = (a / 1e9).toFixed(2) + 'B'; else if (a >= 1e6) s = (a / 1e6).toFixed(1) + 'M'; else if (a >= 1e3) s = (a / 1e3).toFixed(1) + 'K'; else s = a.toFixed(0);
    return (v < 0 ? '−$' : '$') + s;
  }
  function fmtRate(frac, dp) {
    if (frac == null || !isFinite(frac)) return '--';
    var p = frac * 100, d = dp == null ? 4 : dp;
    return (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p).toFixed(d) + '%';
  }
  function tone(v) { return v > 0 ? 'up' : v < 0 ? 'down' : ''; }
  function fmtTime(iso) {
    if (!iso) return '--';
    var d = new Date(iso);
    if (isNaN(d)) return '--';
    return d.toISOString().slice(11, 19) + ' UTC';
  }
  function fmtHours(h) { return h >= 1 ? (Math.round(h * 100) / 100) + 'h' : Math.round(h * 60) + 'm'; }
  function ageSec(iso) { return iso ? (Date.now() - Date.parse(iso)) / 1000 : Infinity; }

  /* ---------------- data helpers ---------------- */
  function venueMeta(id) { return (S.snap && S.snap.venues || []).filter(function (v) { return v.id === id; })[0] || { id: id, name: id, type: '' }; }
  function effStatus(r) {
    if ((r.status === 'live' || r.status === 'delayed') && ageSec(r.fetchedAt) > CLIENT_STALE_SECONDS) return 'stale';
    return r.status;
  }
  function servable(r) { var s = effStatus(r); return s === 'live' || s === 'delayed' || s === 'stale'; }
  function current(r) { var s = effStatus(r); return (s === 'live' || s === 'delayed') && r.flags.indexOf('price-outlier') < 0; }
  function rowsFor(asset) {
    var m = S.snap && S.snap.markets && S.snap.markets[asset];
    return m ? m.rows : [];
  }
  function filtered() {
    return rowsFor(S.asset).filter(function (r) { return S.venue === 'all' || venueMeta(r.venue).type === S.venue; });
  }
  function sortVal(r, k) {
    if (!servable(r)) return null;
    if (k === 'price') return r.price ? r.price.value : null;
    if (k === 'funding') return r.funding ? r.funding.rate8h : null;
    if (k === 'oi') return r.oi ? r.oi.usd : null;
    if (k === 'volume') return r.volume ? r.volume.usd : null;
    return null;
  }
  function rank(r) { return servable(r) ? 0 : r.status === 'pending' ? 2 : 1; }
  function sorted(rows) {
    var k = S.sort, m = S.dir === 'asc' ? 1 : -1;
    return rows.slice().sort(function (a, b) {
      if (rank(a) !== rank(b)) return rank(a) - rank(b); // pending and empty venues always last
      if (k === 'name') return m * venueMeta(a.venue).name.localeCompare(venueMeta(b.venue).name);
      var va = sortVal(a, k), vb = sortVal(b, k);
      if (va == null && vb == null) return venueMeta(a.venue).name.localeCompare(venueMeta(b.venue).name);
      if (va == null) return 1; if (vb == null) return -1; // missing values always last
      return m * (va - vb);
    });
  }
  // Mirrors summarize() in functions/_lib/terminal/normalize.js, applied to the visible venues.
  function summarize(rows) {
    var ok = rows.filter(current);
    var f = ok.filter(function (r) { return r.funding && isFinite(r.funding.rate8h); });
    var o = ok.filter(function (r) { return r.oi && r.oi.basis === 'single-sided'; });
    var v = ok.filter(function (r) { return r.volume; });
    var mk = ok.filter(function (r) { return r.price && r.price.type === 'mark'; });
    var sum = function (xs) { return xs.reduce(function (a, b) { return a + b; }, 0); };
    var spread = null;
    if (mk.length >= 2) {
      var ps = mk.map(function (r) { return r.price.value; });
      var hi = Math.max.apply(null, ps), lo = Math.min.apply(null, ps);
      spread = { abs: hi - lo, pct: (hi - lo) / lo * 100, n: mk.length, hi: mk[ps.indexOf(hi)].venue, lo: mk[ps.indexOf(lo)].venue };
    }
    return {
      fund: f.length ? { v: sum(f.map(function (r) { return r.funding.rate8h; })) / f.length, n: f.length } : null,
      oi: o.length ? { v: sum(o.map(function (r) { return r.oi.usd; })), n: o.length } : null,
      vol: v.length ? { v: sum(v.map(function (r) { return r.volume.usd; })), n: v.length, approx: v.filter(function (r) { return r.volume.basis !== 'quote-notional'; }).length } : null,
      spread: spread, total: rows.filter(function (r) { return r.status !== 'pending'; }).length, reporting: ok.length,
      pending: rows.filter(function (r) { return r.status === 'pending'; }).length,
      oiOther: ok.filter(function (r) { return r.oi && r.oi.basis !== 'single-sided'; }).map(function (r) { return r.venue; }),
      nonMark: ok.filter(function (r) { return r.price && r.price.type !== 'mark'; }).map(function (r) { return r.venue; }),
      outliers: rows.filter(function (r) { return r.flags.indexOf('price-outlier') >= 0; }).map(function (r) { return r.venue; }),
      stale: rows.filter(function (r) { return effStatus(r) === 'stale'; }).map(function (r) { return r.venue; })
    };
  }
  function liveMark(asset) {
    var ms = rowsFor(asset).filter(function (r) { return current(r) && r.price && r.price.type === 'mark'; }).map(function (r) { return r.price.value; }).sort(function (a, b) { return a - b; });
    if (!ms.length) return null;
    var m = ms.length >> 1;
    return ms.length % 2 ? ms[m] : (ms[m - 1] + ms[m]) / 2;
  }
  var names = function (ids) { return ids.map(function (id) { return venueMeta(id).name; }).join(', '); };

  /* ---------------- scanner ---------------- */
  function renderStamp() {
    var stamp = tm('stamp'), dot = tm('dot');
    var s = S.snap;
    dot.style.animation = ''; dot.style.background = '';
    if (!s) { stamp.textContent = S.failed ? 'Market data unavailable' : 'Loading market data'; if (S.failed) { dot.style.animation = 'none'; dot.style.background = 'var(--red)'; } return; }
    if (s.status === 'pending') { stamp.textContent = 'Venue integrations awaiting verification'; dot.style.animation = 'none'; dot.style.background = 'var(--dim)'; return; }
    if (s.status === 'error') { stamp.textContent = 'Market data temporarily unavailable'; dot.style.animation = 'none'; dot.style.background = 'var(--red)'; return; }
    var txt = 'Snapshot ' + fmtTime(s.generatedAt) + ' · refreshes about every ' + (s.refreshSeconds || 60) + ' s';
    if (S.failed) { txt = 'Could not refresh. Showing snapshot from ' + fmtTime(s.generatedAt); dot.style.animation = 'none'; dot.style.background = 'var(--amber)'; }
    else if (ageSec(s.generatedAt) > CLIENT_STALE_SECONDS) { dot.style.animation = 'none'; dot.style.background = 'var(--amber)'; }
    if (s.preview) txt += ' · PREVIEW, includes unverified venues';
    stamp.textContent = txt;
  }

  function renderCounts() {
    var el = tm('counts'), c = S.snap && S.snap.counts;
    if (!c) { el.innerHTML = ''; return; }
    var pill = function (n, label) { return n ? '<span class="tm-pill"><b>' + n + '</b> ' + label + '</span>' : ''; };
    el.innerHTML = pill(c.active, 'active venue' + (c.active === 1 ? '' : 's') + (c.partial ? ' (' + c.partial + ' partial)' : '')) +
      pill(c.pending, 'pending') + pill(c.unavailable, 'unavailable now');
  }

  function cellReason(t) { return '<span class="tm-na" title="' + esc(t) + '">--</span><span class="tm-sub2">' + esc(t) + '</span>'; }

  function rowHtml(r) {
    var v = venueMeta(r.venue), st = effStatus(r), ui = STATUS_UI[st] || STATUS_UI.unavailable, ok = servable(r);
    var reason = r.reason || '';
    if (st === 'stale' && r.status !== 'stale') reason = 'values are more than ' + Math.round(CLIENT_STALE_SECONDS / 60) + ' minutes old';
    var unverified = S.snap.preview && !v.verified && ok;
    var ven = '<div class="tm-ven"><span class="tm-mono" aria-hidden="true">' + (MONO[r.venue] || '?') + '</span><div><div class="tm-vname">' + esc(v.name) + '</div>' +
      '<span class="tm-vtype ' + (v.type === 'perp-dex' ? 'dex">PERP DEX' : 'cex">PERP CEX') + '</span>' +
      (r.symbol ? '<span class="tm-sub2">' + esc(r.symbol) + '</span>' : '') + (v.note ? '<span class="tm-sub2" title="' + esc(v.note) + '">US perp-style only, excl. Deribit</span>' : '') + '</div></div>';
    var price = '--', fNat = '--', f8 = '--', oi = '--', vol = '--';
    if (ok) {
      price = r.price ? fmtPrice(r.price.value) + '<span class="tm-sub2">' + esc(r.price.type) + (r.flags.indexOf('price-outlier') >= 0 ? ' · <span class="tm-flag">outlier, excluded</span>' : '') + '</span>' : cellReason('no price');
      if (r.funding) {
        fNat = '<span class="' + tone(r.funding.rate) + '">' + fmtRate(r.funding.rate) + '</span><span class="tm-sub2">per ' + fmtHours(r.funding.intervalHours) + (r.funding.nextFundingTime ? ' · next ' + fmtTime(r.funding.nextFundingTime).slice(0, 5) : '') + '</span>';
        f8 = '<span class="' + tone(r.funding.rate8h) + '">' + fmtRate(r.funding.rate8h) + '</span>';
      } else { fNat = cellReason((r.reasons && r.reasons.funding) || 'not provided'); f8 = '<span class="tm-na">--</span>'; }
      oi = r.oi ? fmtCompact(r.oi.usd) + (r.oi.basis !== 'single-sided' ? '<span class="tm-sub2">long + short, trader only</span>' : '') : cellReason((r.reasons && r.reasons.oi) || 'not provided');
      vol = r.volume ? fmtCompact(r.volume.usd) + (r.volume.basis === 'base-x-last' ? '<span class="tm-sub2">approx. base × last</span>' : r.volume.basis === 'contracts-x-index' ? '<span class="tm-sub2">approx. contracts × index</span>' : '') : cellReason((r.reasons && r.reasons.volume) || 'not provided');
    }
    var upd = r.fetchedAt ? fmtTime(r.fetchedAt) + (r.sourceTime && Math.abs(Date.parse(r.sourceTime) - Date.parse(r.fetchedAt)) > 60000 ? '<span class="tm-sub2">source ' + fmtTime(r.sourceTime) + '</span>' : '') : '--';
    var partial = ok && r.reasons && Object.keys(r.reasons).length;
    var stat = '<i class="st ' + ui[0] + '" title="' + esc(reason) + '">' + ui[1] + '</i>' + (unverified ? '<span class="tm-sub2">unverified</span>' : '') +
      (partial ? '<span class="tm-sub2" title="' + esc(Object.keys(r.reasons).join(', ') + ' not yet verified') + '">partial data</span>' : '') +
      (!ok && reason ? '<span class="tm-sub2" style="white-space:normal;max-width:180px;margin-left:auto">' + esc(reason) + '</span>' : '');
    return '<tr class="' + (ok ? '' : 'is-muted') + '">' +
      '<td>' + ven + '</td><td data-l="Price">' + price + '</td><td data-l="Funding (native)">' + fNat + '</td><td data-l="8h equivalent">' + f8 + '</td>' +
      '<td data-l="Open interest">' + oi + '</td><td data-l="24h volume">' + vol + '</td><td data-l="Updated">' + upd + '</td><td data-l="Status">' + stat + '</td></tr>';
  }

  function renderScanner() {
    tm('title').textContent = 'Scanner · ' + S.asset + ' perpetuals';
    renderStamp();
    renderCounts();
    var body = tm('tbody');
    qa('[data-tm="table"] th[data-k]').forEach(function (th) {
      th.setAttribute('aria-sort', th.getAttribute('data-k') === S.sort ? (S.dir === 'asc' ? 'ascending' : 'descending') : 'none');
    });
    if (!S.snap) {
      if (S.failed) body.innerHTML = '<tr><td colspan="8" class="tm-msg"><b>Market data is temporarily unavailable.</b><br>The calculators below still work. <br><button type="button" class="btn btn-ghost" data-tm="retry">Try again</button></td></tr>';
      setStats(null); return;
    }
    if (S.snap.status === 'error' && !rowsFor(S.asset).length) {
      body.innerHTML = '<tr><td colspan="8" class="tm-msg"><b>Market data is temporarily unavailable.</b><br>No values are shown rather than old ones. The calculators below still work.<br><button type="button" class="btn btn-ghost" data-tm="retry">Try again</button></td></tr>';
      setStats(null); return;
    }
    var rows = filtered();
    if (S.snap.status === 'pending') {
      body.innerHTML = '<tr><td colspan="8" class="tm-msg"><b>Venue integrations are awaiting live verification.</b><br>Each exchange is checked against its own live data before any figure is published here, so no market values are shown yet. The calculators below already work.</td></tr>' +
        sorted(rows).map(rowHtml).join('');
      setStats(summarize(rows)); return;
    }
    body.innerHTML = rows.length ? sorted(rows).map(rowHtml).join('') : '<tr><td colspan="8" class="tm-msg">No venues match this filter.</td></tr>';
    var sm = summarize(rows);
    setStats(sm);
    var notes = [];
    if (sm.oiOther.length) notes.push(names(sm.oiOther) + ' open interest is reported as separate long and short trader positions, so it is shown but left out of the aggregate.');
    if (sm.nonMark.length) notes.push(names(sm.nonMark) + ' does not publish a mark price here, so its price is labelled and left out of the spread.');
    if (sm.outliers.length) notes.push(names(sm.outliers) + ' price is far from the other venues and is excluded from totals until it converges.');
    if (sm.stale.length) notes.push(names(sm.stale) + ' could not be refreshed and is shown as stale, excluded from totals.');
    if (sm.vol && sm.vol.approx) notes.push('Volume for venues marked "approx." is converted from base or contract volume at the current price.');
    tm('foot').innerHTML = 'Price is the venue\'s mark price unless labelled otherwise. Open interest and volume are USD notional, with USDT and USDC treated at par. The 8 hour equivalent scales the current rate to an 8 hour interval for comparison. It is not a forecast of future payments. Missing values are never counted as zero.' +
      (notes.length ? '<br><b>Notes:</b> ' + esc(notes.join(' ')) : '');
  }

  function setStats(sm) {
    var put = function (k, v, n, cls) { var el = tm(k); el.innerHTML = v; el.className = 'tm-stat-v' + (cls ? ' ' + cls : ''); tm(k + '-n').textContent = n; };
    if (!sm || !sm.reporting) {
      var none = S.snap && S.snap.status === 'pending' ? 'no verified venues yet' : 'no venues reporting';
      put('s-fund', '--', none); put('s-oi', '--', none); put('s-vol', '--', none); put('s-spread', '--', none); return;
    }
    var of = function (n) { return n + ' of ' + sm.total + ' ' + (S.snap && S.snap.preview ? 'preview' : 'verified') + ' venue' + (sm.total === 1 ? '' : 's'); };
    put('s-fund', sm.fund ? fmtRate(sm.fund.v) : '--', sm.fund ? of(sm.fund.n) + ' · ' + fmtRate(sm.fund.v * 3 * 365, 2) + ' annualized' : 'no funding data', sm.fund ? tone(sm.fund.v) : '');
    put('s-oi', sm.oi ? fmtCompact(sm.oi.v) : '--', sm.oi ? of(sm.oi.n) + ', one side' : 'no compatible data');
    put('s-vol', sm.vol ? fmtCompact(sm.vol.v) : '--', sm.vol ? of(sm.vol.n) : 'no volume data');
    put('s-spread', sm.spread ? fmtUsd(sm.spread.abs, S.asset === 'SOL' ? 3 : 2) : '--', sm.spread ? fmtRate(sm.spread.pct / 100, 3).replace('+', '') + ' · ' + sm.spread.n + ' mark prices' : 'needs two mark prices');
  }

  /* ---------------- comparison ---------------- */
  function cmpCandidates() { return rowsFor(S.asset).filter(servable).map(function (r) { return r.venue; }); }
  function ensureCmp() {
    var avail = cmpCandidates();
    var sel = (S.cmp || []).filter(function (id) { return avail.indexOf(id) >= 0; });
    if (sel.length < 2) {
      var byOi = rowsFor(S.asset).filter(function (r) { return current(r); }).sort(function (a, b) { return (b.oi ? b.oi.usd : 0) - (a.oi ? a.oi.usd : 0); });
      byOi.forEach(function (r) { if (sel.length < 4 && sel.indexOf(r.venue) < 0) sel.push(r.venue); });
    }
    S.cmp = sel.slice(0, 5);
  }
  function renderCompare() {
    tm('cmp-title').textContent = 'Comparison · ' + S.asset + ' perpetuals';
    var pick = tm('cmp-pick');
    var venues = (S.snap && S.snap.venues) || [];
    if (!venues.length) { pick.innerHTML = ''; tm('cmp-read').textContent = S.failed ? 'Comparison needs market data, which is unavailable right now.' : 'Loading.'; ['cmp-fund', 'cmp-oi', 'cmp-vol'].forEach(function (k) { tm(k).innerHTML = ''; }); return; }
    ensureCmp();
    var avail = cmpCandidates();
    pick.innerHTML = venues.map(function (v) {
      var can = avail.indexOf(v.id) >= 0, on = S.cmp.indexOf(v.id) >= 0;
      var r = rowsFor(S.asset).filter(function (x) { return x.venue === v.id; })[0];
      return '<button type="button" class="tm-chip" data-id="' + v.id + '" aria-pressed="' + on + '"' + (can ? '' : ' disabled title="' + esc(r ? (STATUS_UI[effStatus(r)] || [0, ''])[1] + ': ' + (r.reason || '') : 'no data') + '"') + '><span class="dt"></span>' + esc(v.name) + '</button>';
    }).join('') + '<span class="tm-pick-note" data-tm="pick-note">Select 2 to 5 venues</span>';
    var rows = S.cmp.map(function (id) { return rowsFor(S.asset).filter(function (r) { return r.venue === id; })[0]; }).filter(Boolean);
    if (rows.length < 2) {
      ['cmp-fund', 'cmp-oi', 'cmp-vol'].forEach(function (k) { tm(k).innerHTML = ''; });
      tm('cmp-read').textContent = S.snap.status === 'pending' ? 'Comparison becomes available once at least two venues are verified.' : 'Select at least two venues with data to compare.';
      tm('cmp-stamp').textContent = ''; return;
    }
    var bars = function (key, get, fmt, diverge, color) {
      var vals = rows.map(function (r) { return { r: r, v: servable(r) ? get(r) : null }; });
      var present = vals.filter(function (x) { return x.v != null; });
      var max = present.length ? Math.max.apply(null, present.map(function (x) { return Math.abs(x.v); })) : 1;
      tm(key).innerHTML = vals.map(function (x) {
        var nm = esc(venueMeta(x.r.venue).name) + (effStatus(x.r) === 'stale' ? ' (stale)' : '');
        if (x.v == null) return '<div class="tm-bar"><span class="nm">' + nm + '</span><span class="tm-track"></span><span class="vv tm-na">n/a</span></div>';
        var w = max ? Math.abs(x.v) / max * (diverge ? 50 : 100) : 0;
        var style = diverge ? (x.v >= 0 ? 'left:50%;width:' + w + '%;background:var(--green)' : 'right:50%;width:' + w + '%;background:var(--red)') : 'left:0;width:' + Math.max(1.5, w) + '%;background:' + color;
        return '<div class="tm-bar"><span class="nm" title="' + nm + '">' + nm + '</span><span class="tm-track' + (diverge ? ' div' : '') + '"><i style="' + style + '"></i></span><span class="vv ' + (diverge ? tone(x.v) : '') + '">' + fmt(x.v) + '</span></div>';
      }).join('');
      return present;
    };
    var fp = bars('cmp-fund', function (r) { return r.funding ? r.funding.rate8h : null; }, function (v) { return fmtRate(v); }, true);
    var op = bars('cmp-oi', function (r) { return r.oi ? r.oi.usd : null; }, fmtCompact, false, 'var(--gold)');
    var vp = bars('cmp-vol', function (r) { return r.volume ? r.volume.usd : null; }, fmtCompact, false, '#60a5fa');
    var parts = [];
    var nm = function (x) { return '<b>' + esc(venueMeta(x.r.venue).name) + '</b>'; };
    if (fp.length >= 2) {
      var fs = fp.slice().sort(function (a, b) { return b.v - a.v; });
      var gap = fs[0].v - fs[fs.length - 1].v;
      if (Math.abs(gap) < 5e-7) parts.push('All selected venues with funding data show the same 8 hour equivalent funding of <b>' + fmtRate(fs[0].v) + '</b>.');
      else parts.push('Among the selected venues ' + nm(fs[0]) + ' has the highest 8 hour equivalent funding and ' + nm(fs[fs.length - 1]) + ' the lowest, a gap of <b>' + fmtRate(gap) + '</b> (about ' + fmtRate(gap * 3 * 365, 1) + ' a year if it held).');
    } else parts.push('Funding comparison needs at least two selected venues with funding data.');
    var single = op.filter(function (x) { return x.r.oi && x.r.oi.basis === 'single-sided'; });
    if (single.length >= 2) {
      var os = single.slice().sort(function (a, b) { return b.v - a.v; });
      if (os[os.length - 1].v > 0) parts.push(nm(os[0]) + ' holds the most open interest, ' + (os[0].v / os[os.length - 1].v).toFixed(1) + 'x the smallest selected venue on the same one-sided basis.');
    }
    if (vp.length >= 2) { var vs = vp.slice().sort(function (a, b) { return b.v - a.v; }); parts.push(nm(vs[0]) + ' leads 24 hour volume.'); }
    parts.push('<span style="color:var(--dim)">A funding gap alone is not an arbitrage opportunity. Fees, slippage, execution, collateral, liquidation risk and settlement differences can remove it.</span>');
    tm('cmp-read').innerHTML = parts.join(' ');
    tm('cmp-stamp').textContent = S.snap.generatedAt ? 'Snapshot ' + fmtTime(S.snap.generatedAt) : '';
  }

  /* ---------------- calculators ---------------- */
  var C = window.CGTerminalCalc;
  var savedQty = {}, calcAsset = 'BTC';
  function nv(id) { var el = document.getElementById(id); var v = el ? parseFloat(el.value) : NaN; return isFinite(v) ? v : NaN; }
  function sideOf(form) { var b = q('[data-side] [aria-pressed="true"]', form); return b ? b.getAttribute('data-s') : 'long'; }
  function out(panel, key, html, cls) { var el = q('[data-o="' + key + '"]', panel); if (!el) return; el.innerHTML = html; if (cls !== undefined) el.className = el.className.replace(/\s?(up|down)\b/g, '') + (cls ? ' ' + cls : ''); }
  function showErr(form, panel, res) {
    qa('.tm-field', form).forEach(function (f) { f.classList.toggle('err', !!(res.fields && res.fields.indexOf(f.getAttribute('data-f')) >= 0)); });
    out(panel, 'err', res.ok ? '' : esc(res.error));
    return res.ok;
  }
  function clearOut(panel, keys) { keys.forEach(function (k) { out(panel, k, '--', ''); }); }
  var CALC = {
    pnl: function (form, panel) {
      var r = C.pnl({ side: sideOf(form), entry: nv('pnl-entry'), exit: nv('pnl-exit'), qty: nv('pnl-qty'), leverage: nv('pnl-lev'), feePct: nv('pnl-fee') });
      if (!showErr(form, panel, r)) return clearOut(panel, ['net', 'gross', 'fees', 'margin', 'move']), out(panel, 'roe', '');
      out(panel, 'net', (r.net > 0 ? '+' : '') + fmtUsd(r.net), tone(r.net));
      out(panel, 'roe', '<span class="' + tone(r.net) + '">' + fmtRate(r.roePct / 100, 2) + '</span> return on margin at ' + nv('pnl-lev') + 'x');
      out(panel, 'gross', (r.gross > 0 ? '+' : '') + fmtUsd(r.gross), tone(r.gross));
      out(panel, 'fees', '−' + fmtUsd(r.fees));
      out(panel, 'margin', fmtUsd(r.margin));
      out(panel, 'move', fmtRate(r.movePct / 100, 2));
    },
    size: function (form, panel) {
      var r = C.positionSize({ balance: nv('sz-bal'), riskPct: nv('sz-risk'), entry: nv('sz-entry'), stop: nv('sz-stop'), feePct: nv('sz-fee') });
      if (!showErr(form, panel, r)) return clearOut(panel, ['qty', 'risk', 'dir', 'dist', 'lev']), out(panel, 'notional', '');
      out(panel, 'qty', r.qty.toLocaleString('en-US', { maximumFractionDigits: 5 }) + ' ' + calcAsset);
      out(panel, 'notional', fmtUsd(r.notional) + ' notional');
      out(panel, 'risk', fmtUsd(r.risk));
      out(panel, 'dir', r.direction === 'long' ? 'Long' : 'Short', r.direction === 'long' ? 'up' : 'down');
      out(panel, 'dist', r.stopDistPct.toFixed(2) + '%');
      out(panel, 'lev', r.leverageNeeded.toFixed(2) + 'x');
    },
    liq: function (form, panel) {
      var r = C.liquidation({ side: sideOf(form), entry: nv('lq-entry'), leverage: nv('lq-lev'), mmrPct: nv('lq-mmr') });
      if (!showErr(form, panel, r)) return clearOut(panel, ['price', 'imr', 'mmr']), out(panel, 'dist', '');
      var long = sideOf(form) === 'long';
      if (r.price === 0) { out(panel, 'price', 'None', ''); out(panel, 'dist', 'At 1x a long is not liquidated by price alone in this model.'); }
      else { out(panel, 'price', fmtPrice(r.price), long ? 'down' : 'up'); out(panel, 'dist', 'Price ' + (long ? 'falls ' : 'rises ') + Math.abs(r.distPct).toFixed(2) + '% from entry'); }
      out(panel, 'imr', r.imrPct.toFixed(2) + '%');
      out(panel, 'mmr', nv('lq-mmr') + '%');
    },
    fund: function (form, panel) {
      var r = C.fundingFee({ side: sideOf(form), notional: nv('fd-notional'), ratePct: nv('fd-rate'), intervalHours: parseFloat(document.getElementById('fd-int').value), holdHours: nv('fd-hold') });
      if (!showErr(form, panel, r)) return clearOut(panel, ['amount', 'events', 'per', 'apr']), out(panel, 'note', '');
      out(panel, 'label', r.youPay ? 'You pay in funding' : r.youReceive ? 'You receive in funding' : 'Net funding');
      out(panel, 'amount', fmtUsd(r.amount), r.youPay ? 'down' : r.youReceive ? 'up' : '');
      out(panel, 'note', r.pctOfNotional.toFixed(4) + '% of notional over ' + nv('fd-hold') + ' hours');
      out(panel, 'events', r.events % 1 ? r.events.toFixed(2) : String(r.events));
      out(panel, 'per', fmtUsd(r.perEvent));
      out(panel, 'apr', fmtRate(r.annualizedPct / 100, 2), tone(r.annualizedPct));
    },
    be: function (form, panel) {
      var r = C.breakEven({ side: sideOf(form), entry: nv('be-entry'), feePct: nv('be-fee'), fundingPct: nv('be-fund') });
      if (!showErr(form, panel, r)) return clearOut(panel, ['price', 'fees', 'fcost']), out(panel, 'move', '');
      out(panel, 'price', fmtPrice(r.price));
      out(panel, 'move', 'Needs a ' + Math.abs(r.movePct).toFixed(3) + '% move ' + (sideOf(form) === 'long' ? 'up' : 'down') + ' to cover costs');
      out(panel, 'fees', r.roundTripFeePct.toFixed(3) + '% of notional');
      out(panel, 'fcost', r.fundingPct.toFixed(3) + '% of notional');
    }
  };
  function runCalc(form) { var p = form.closest('.tm-calc'); if (C && CALC[form.getAttribute('data-calc')]) CALC[form.getAttribute('data-calc')](form, p); }
  function calcAll() { qa('form[data-calc]').forEach(runCalc); }
  function syncCalcAsset() {
    if (S.asset !== calcAsset) {
      var k = ASSET_REF[S.asset] / ASSET_REF[calcAsset];
      var dp = S.asset === 'BTC' ? 0 : S.asset === 'ETH' ? 1 : 2;
      ['pnl-entry', 'pnl-exit', 'sz-entry', 'sz-stop', 'lq-entry', 'be-entry'].forEach(function (id) { var v = nv(id); if (isFinite(v)) document.getElementById(id).value = Number((v * k).toFixed(dp)); });
      var qv = nv('pnl-qty'); if (isFinite(qv)) savedQty[calcAsset] = qv;
      document.getElementById('pnl-qty').value = savedQty[S.asset] != null ? savedQty[S.asset] : (isFinite(qv) ? Number((qv / k).toPrecision(3)) : '');
      calcAsset = S.asset;
    }
    qa('[data-unit]').forEach(function (u) { u.textContent = calcAsset; });
    var lm = liveMark(calcAsset);
    qa('.tm-fill').forEach(function (b) { b.hidden = !lm; b.title = lm ? 'Median live mark price across venues: ' + fmtPrice(lm) : ''; });
    calcAll();
  }

  /* ---------------- events ---------------- */
  function seg(name, attr, fn) {
    var el = tm(name);
    el.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      qa('button', el).forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      fn(b.getAttribute(attr));
    });
  }
  function setDir(d) { S.dir = d; qa('button', tm('dir-seg')).forEach(function (x) { x.setAttribute('aria-pressed', x.getAttribute('data-d') === d ? 'true' : 'false'); }); }
  function renderAll() { renderScanner(); renderCompare(); syncCalcAsset(); }

  seg('venue-seg', 'data-v', function (v) { S.venue = v; renderScanner(); });
  seg('asset-seg', 'data-a', function (a) { S.asset = a; S.cmp = null; renderAll(); });
  seg('dir-seg', 'data-d', function (d) { S.dir = d; renderScanner(); });
  tm('sort').addEventListener('change', function () { S.sort = this.value; setDir(S.sort === 'name' ? 'asc' : 'desc'); renderScanner(); });
  qa('[data-tm="table"] th[data-k] button').forEach(function (b) {
    b.addEventListener('click', function () {
      var k = b.parentElement.getAttribute('data-k');
      if (S.sort === k) setDir(S.dir === 'asc' ? 'desc' : 'asc'); else { S.sort = k; setDir(k === 'name' ? 'asc' : 'desc'); }
      tm('sort').value = k; renderScanner();
    });
  });
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-tm="retry"]')) { load(true); return; }
    var chip = e.target.closest('.tm-chip');
    if (chip && !chip.disabled) {
      var id = chip.getAttribute('data-id'), i = S.cmp.indexOf(id), note = tm('pick-note');
      if (i >= 0) { if (S.cmp.length <= 2) { note.textContent = 'Keep at least 2 venues selected'; return; } S.cmp.splice(i, 1); }
      else { if (S.cmp.length >= 5) { note.textContent = 'Up to 5 venues at a time'; return; } S.cmp.push(id); }
      renderCompare(); return;
    }
    var fill = e.target.closest('.tm-fill');
    if (fill) { var lm = liveMark(calcAsset); if (lm) { var inp = document.getElementById(fill.getAttribute('data-fill')); inp.value = Number(lm.toFixed(calcAsset === 'SOL' ? 3 : 2)); runCalc(inp.form); } }
  });
  qa('form[data-calc]').forEach(function (f) {
    f.addEventListener('input', function () { runCalc(f); });
    f.addEventListener('change', function () { runCalc(f); });
    f.addEventListener('click', function (e) {
      var b = e.target.closest('[data-side] button'); if (!b) return;
      qa('button', b.parentElement).forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      runCalc(f);
    });
  });
  var tabs = tm('tabs');
  function selectTab(b) {
    qa('[role=tab]', tabs).forEach(function (t) {
      var on = t === b; t.setAttribute('aria-selected', on ? 'true' : 'false'); t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).classList.toggle('on', on);
    });
  }
  tabs.addEventListener('click', function (e) { var b = e.target.closest('[role=tab]'); if (b) selectTab(b); });
  tabs.addEventListener('keydown', function (e) {
    var list = qa('[role=tab]', tabs), i = list.indexOf(document.activeElement);
    if (i < 0) return;
    var n = null;
    if (e.key === 'ArrowRight') n = list[(i + 1) % list.length];
    else if (e.key === 'ArrowLeft') n = list[(i - 1 + list.length) % list.length];
    else if (e.key === 'Home') n = list[0]; else if (e.key === 'End') n = list[list.length - 1];
    if (n) { e.preventDefault(); n.focus(); selectTab(n); }
  });

  /* ---------------- loading + polling ---------------- */
  function schedule() {
    clearTimeout(S.timer);
    if (document.visibilityState !== 'visible') return;
    var secs = (S.snap && S.snap.refreshSeconds) || 60;
    S.timer = setTimeout(function () { load(false); }, (S.failed ? Math.min(secs, 30) : secs) * 1000);
  }
  function load(manual) {
    if (S.inflight) return;
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, 12000);
    S.inflight = fetch(API, { headers: { Accept: 'application/json' }, signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) {
        if (!d || typeof d !== 'object' || !d.markets) throw new Error('bad payload');
        S.snap = d; S.failed = false; S.lastOk = Date.now();
      })
      .catch(function () { S.failed = true; })
      .then(function () { clearTimeout(t); S.inflight = null; renderAll(); schedule(); });
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      var secs = (S.snap && S.snap.refreshSeconds) || 60;
      if (Date.now() - S.lastOk > secs * 1000) load(false); else schedule();
    } else clearTimeout(S.timer);
  });

  calcAll();
  load(false);
})();
