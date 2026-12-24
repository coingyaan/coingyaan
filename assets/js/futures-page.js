/* CoinGyaan · /tools/calculators/ interface. Math lives in futures-calc.js.
   Live price and BTC funding come from the site's existing endpoints only. */
(function () {
  "use strict";
  var F = window.CGFutures;
  var $ = function (id) { return document.getElementById(id); };
  var st = { side: "long", mode: "isolated", size: "margin", prices: null, funding: null };
  var val = function (id) { var t = $(id).value.trim(); return t === "" ? null : Number(t); };
  var ex = function () { return $("ex").value; };
  var asset = function () { return $("asset").value; };
  var live = function () { var d = st.prices && st.prices[asset().toLowerCase()]; return d && d.price > 0 ? d.price : null; };
  var fmt = function (n, max) { return n.toLocaleString("en-US", { maximumFractionDigits: max }); };
  var usd = function (n) { return n == null || !isFinite(n) ? "--" : (n < 0 ? "-$" : "$") + fmt(Math.abs(n), Math.abs(n) >= 10000 ? 0 : 2); };
  var signed = function (n) { return n == null ? "--" : (n > 0.004 ? "+" : "") + usd(Math.abs(n) < 0.005 ? 0 : n); };
  var pct = function (n) { return n == null || !isFinite(n) ? "--" : (n > 0.004 ? "+" : "") + (Math.abs(n) < 0.005 ? 0 : n).toFixed(2) + "%"; };
  var round = function (p) { return p >= 1000 ? Math.round(p * 10) / 10 : Math.round(p * 10000) / 10000; };
  var set = function (id, v) { $(id).textContent = v; };

  function exchangeDefaults() {
    var e = F.EXCHANGES[ex()];
    $("funding").dataset.user = "";
    $("maker").value = e.maker; $("taker").value = e.taker;
    $("interval").value = (e.intervals && e.intervals[asset()]) || e.interval;
    $("fee-note").textContent = e.feeNote;
    var hl = ex() === "hyperliquid";
    $("mmr").disabled = hl;
    if (hl) $("mmr").value = +(F.tiers(asset())[0].mmr * 100).toFixed(3);
    else $("mmr").value = $("mmr").dataset.own || (e.mmr && e.mmr[asset()]) || 0.5;
    $("mmr-note").textContent = hl ? "Hyperliquid tier table from its docs (checked 24 Dec 2026)." : (e.mmr && e.mmr[asset()]) || !e.mmr && e.mmrNote ? e.mmrNote : "Your assumption. Check the tier for your position size on " + e.name + ".";
    fundingDefault();
  }

  // BTC funding comes from the stored CoinGyaan feed; other assets are user supplied.
  function storedRate() {
    if (asset() !== "BTC" || !st.funding) return null;
    var row = st.funding.filter(function (r) { return r.name === F.EXCHANGES[ex()].name; })[0];
    if (!row || typeof row.reported !== "number") return null;
    return { pct: +(row.reported * 100).toFixed(5), hours: row.hours };
  }
  function fundingDefault() {
    if ($("funding").dataset.user === "1") return;
    var r = storedRate();
    if (r) { $("funding").value = r.pct; $("interval").value = r.hours; $("funding-note").textContent = "Latest BTC rate in CoinGyaan data. It will change."; }
    else {
      $("funding").value = +(0.01 * Number($("interval").value) / 8).toFixed(5);
      $("funding-note").textContent = "Assumed rate. Enter the rate shown on your exchange.";
    }
  }

  function priceUi() {
    var p = live();
    set("live-price", p ? usd(p) : "Unavailable");
    set("live-tag", p ? asset() + " reference price from CoinGyaan, not your exchange's mark price" : "Enter your own entry price");
    $("use-live").disabled = !p;
  }
  function useLive() {
    var p = live(); if (!p) return;
    var s = st.side === "long" ? 1 : -1;
    $("entry").value = round(p); $("stop").value = round(p * (1 - s * 0.02)); $("take").value = round(p * (1 + s * 0.04));
    run();
  }

  function input() {
    var e = F.EXCHANGES[ex()];
    return {
      side: st.side, marginMode: st.mode, sizeMode: st.size, entry: val("entry"), leverage: val("lev"),
      margin: val("margin"), qty: val("qty"), equity: val("equity"), riskPct: val("risk"), balance: val("balance"),
      stop: val("stop"), take: val("take"), market: live(),
      entryFeePct: val($("entry-order").value), exitFeePct: val($("exit-order").value),
      fundingPct: val("funding"), holdHours: val("hold"), intervalHours: val("interval"),
      mmrPct: val("mmr"), tiers: e.tiers ? F.tiers(asset()) : null
    };
  }

  var OUT = ["r-size", "r-size-sub", "r-notional", "r-margin", "r-liq", "r-liq-sub", "r-net", "r-net-sub", "r-gross", "r-fees", "r-funding", "r-be", "r-rr", "c-entry", "c-exit", "c-funding", "c-total"];
  function run() {
    var r = F.calculate(input());
    $("err").textContent = r.ok ? "" : r.error;
    if (!r.ok) {
      OUT.forEach(function (id) { set(id, "--"); });
      $("warn").innerHTML = ""; $("map").innerHTML = "";
      $("scen").innerHTML = '<tr><td colspan="6">Complete the inputs to see scenarios.</td></tr>';
      return;
    }
    var main = r.take || r.market;
    set("r-size", fmt(r.qty, 6) + " " + asset()); set("r-size-sub", usd(r.notional) + " position");
    set("r-notional", usd(r.notional)); set("r-margin", usd(r.margin));
    var lq = r.liq;
    set("r-liq", !lq ? "Not estimated" : lq.none ? "None above $0" : usd(lq.price));
    set("r-liq-sub", !lq ? "Cross margin needs your account balance" : lq.none ? "Estimate" : "Estimate, " + lq.distancePct.toFixed(2) + "% from entry");
    set("r-net", main ? signed(main.net) : "--");
    $("r-net").className = "fc-big " + (main ? (main.net >= 0 ? "up" : "down") : "");
    set("r-net-sub", main ? "ROE " + pct(main.roePct) + (r.take ? " at take profit" : " at current price") : "Add a take profit");
    set("r-gross", main ? signed(main.gross) : "--");
    set("r-fees", main ? usd(main.fees) : "--");
    var paid = r.fundingCost;
    var fundingText = paid === 0 ? "$0" : (paid > 0 ? "You pay " : "You receive ") + usd(Math.abs(paid));
    set("r-funding", fundingText);
    set("r-be", r.breakeven ? usd(r.breakeven.exit) : "--");
    set("r-rr", r.rr ? "1 : " + r.rr.toFixed(2) : "--");
    var exitFee = main ? main.fees - r.entryFee : null;
    set("c-exit-label", r.take ? "Exit fee at take profit" : "Exit fee at current price");
    set("c-entry", usd(r.entryFee));
    set("c-exit", exitFee == null ? "--" : usd(exitFee));
    set("c-funding", fundingText + " (" + r.periods + " settlement" + (r.periods === 1 ? "" : "s") + ")");
    set("c-total", exitFee == null ? "--" : usd(main.fees + paid));
    $("warn").innerHTML = r.warnings.map(function (w) { return "<li>" + w + "</li>"; }).join("");
    scenarios(r); map(r);
  }

  function scenarios(r) {
    var rows = [["Take profit", r.take, "tp"], ["Stop loss", r.stop, "sl"], ["Break even", r.breakeven, "be"], ["Current price", r.market, "mk"]];
    $("scen").innerHTML = rows.map(function (x) {
      var d = x[1];
      if (!d) return '<tr class="' + x[2] + '"><th scope="row">' + x[0] + '</th><td colspan="5">Not set</td></tr>';
      var gone = r.liq && !r.liq.none && (r.side === "long" ? d.exit <= r.liq.price : d.exit >= r.liq.price);
      if (gone) return '<tr class="' + x[2] + '"><th scope="row">' + x[0] + "</th><td>" + usd(d.exit) + '</td><td colspan="4">Beyond estimated liquidation</td></tr>';
      var cls = d.net > 0.004 ? "up" : d.net < -0.004 ? "down" : "";
      return '<tr class="' + x[2] + '"><th scope="row">' + x[0] + "</th><td>" + usd(d.exit) + "</td><td>" + pct(d.movePct) + "</td><td>" + signed(d.gross) +
        '</td><td class="' + cls + '">' + signed(d.net) + '</td><td class="' + cls + '">' + pct(d.roePct) + "</td></tr>";
    }).join("");
  }

  function map(r) {
    var entry = val("entry");
    var pts = [["Liquidation", r.liq && !r.liq.none ? r.liq.price : null, "lq"], ["Stop loss", val("stop"), "sl"], ["Entry", entry, "en"], ["Take profit", val("take"), "tp"]]
      .filter(function (p) { return p[1] != null; });
    var lo = Math.min.apply(null, pts.map(function (p) { return p[1]; })), hi = Math.max.apply(null, pts.map(function (p) { return p[1]; }));
    var span = hi - lo || entry * 0.02;
    var x = function (v) { return 2 + (v - lo) / span * 96; };
    var zone = function (a, b, c) { return a == null || b == null ? "" : '<span class="fc-zone ' + c + '" style="left:' + Math.min(x(a), x(b)) + "%;width:" + Math.abs(x(a) - x(b)) + '%"></span>'; };
    var sorted = pts.slice().sort(function (a, b) { return a[1] - b[1]; });
    $("map").innerHTML = '<div class="fc-bar">' + zone(val("stop"), entry, "sl") + zone(entry, val("take"), "tp") +
      pts.map(function (p) { return '<i class="fc-mark ' + p[2] + '" style="left:' + x(p[1]) + '%"></i>'; }).join("") + "</div>" +
      '<ul class="fc-keys">' + sorted.map(function (p) { return '<li class="' + p[2] + '"><span>' + p[0] + "</span><b>" + usd(p[1]) + "</b></li>"; }).join("") + "</ul>";
  }

  function seg(id, key, after) {
    var box = $(id);
    box.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      st[key] = b.getAttribute("data-v");
      box.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      after(); run();
    });
  }
  function show() {
    document.querySelectorAll("[data-size]").forEach(function (el) { el.hidden = el.getAttribute("data-size") !== st.size; });
    $("balance-wrap").hidden = st.mode !== "cross";
  }
  function flip() { // mirror stop and target when the side changes
    var e = val("entry"), sl = val("stop"), tp = val("take"), s = st.side === "long" ? 1 : -1;
    if (e && sl && s * (e - sl) < 0) $("stop").value = round(2 * e - sl);
    if (e && tp && s * (tp - e) < 0) $("take").value = round(2 * e - tp);
  }

  function avg() {
    var rows = [].map.call(document.querySelectorAll(".fc-fill"), function (r) {
      var i = r.querySelectorAll("input"), n = function (el) { return el.value.trim() === "" ? null : Number(el.value); };
      return { price: n(i[0]), qty: n(i[1]) };
    });
    var a = F.averageEntry(rows);
    set("avg-out", a.ok ? usd(a.avg) + " for " + fmt(a.totalQty, 6) + " " + asset() : a.error);
    $("avg-use").disabled = !a.ok;
    return a;
  }

  function boot() {
    seg("side", "side", flip); seg("mmode", "mode", show); seg("smode", "size", show);
    $("ex").addEventListener("change", function () { exchangeDefaults(); run(); });
    $("asset").addEventListener("change", function () {
      ["entry", "stop", "take", "qty"].forEach(function (id) { $(id).value = ""; });
      exchangeDefaults(); priceUi(); useLive(); run();
    });
    $("interval").addEventListener("change", function () { fundingDefault(); run(); });
    $("mmr").addEventListener("input", function () { this.dataset.own = this.value; });
    $("funding").addEventListener("input", function () { this.dataset.user = "1"; $("funding-note").textContent = "Your rate."; });
    $("calc").addEventListener("input", function (e) {
      if (e.target.id === "lev-range") $("lev").value = e.target.value;
      if (e.target.id === "lev") $("lev-range").value = e.target.value;
      if (e.target.closest(".fc-fill")) avg(); else run();
    });
    $("presets").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      $("lev").value = $("lev-range").value = b.getAttribute("data-v"); run();
    });
    $("use-live").addEventListener("click", useLive);
    $("avg-add").addEventListener("click", function () {
      var f = document.querySelector(".fc-fill").cloneNode(true);
      f.querySelectorAll("input").forEach(function (i) { i.value = ""; });
      $("fills").appendChild(f);
    });
    $("avg-use").addEventListener("click", function () {
      var a = avg(); if (!a.ok) return;
      $("entry").value = round(a.avg); $("qty").value = +a.totalQty.toFixed(6);
      document.querySelector('#smode [data-v="qty"]').click(); flip(); run();
    });
    var q = new URLSearchParams(location.search).get("size");
    if (q === "risk") document.querySelector('#smode [data-v="risk"]').click();
    if (location.hash === "#average-entry") $("average-entry").open = true;
    exchangeDefaults(); show(); run();

    var get = function (u) { return fetch(u, { headers: { accept: "application/json" } }).then(function (r) { return r.json(); }).catch(function () { return null; }); };
    get("/api/markets").then(function (p) {
      st.prices = p && p.status === "ok" ? p.data : null;
      priceUi(); if ($("entry").value === "") useLive(); else run();
    });
    get("/api/funding-market").then(function (p) {
      st.funding = p && p.status === "ok" ? p.exchanges : null;
      fundingDefault(); run();
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
