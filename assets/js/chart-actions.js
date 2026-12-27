/* CoinGyaan · chart snapshot menu and branded PNG export.
   A page calls CGSnap.attach(element, specFn). specFn returns what is on screen now
   (or null when there is nothing to export) and never fetches or calculates data. */
(function () {
  "use strict";
  var LOGO = "/assets/images/brand/coingyaan-mark.png";
  var C = { bg: "#0b1120", card: "#131e2e", border: "#1e3048", text: "#e2e8f0", muted: "#94a3b8", gold: "#f59e0b", blue: "#3b9eff" };
  var MONO = '"JetBrains Mono", ui-monospace, Menlo, monospace', SANS = 'Inter, system-ui, sans-serif';
  var W = 1600, PAD = 56, CHART = 1000;
  var logo = null, open = null;

  function image(src) {
    return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { no(new Error("image failed")); }; i.src = src; });
  }
  function assets() {
    if (!logo) logo = image(LOGO).catch(function (e) { logo = null; throw e; });
    var fonts = document.fonts && document.fonts.load ? Promise.all(["700 34px " + MONO, "600 16px " + MONO, "700 40px " + SANS, "500 22px " + SANS].map(function (f) {
      return document.fonts.load(f).catch(function () {});
    })) : Promise.resolve();
    return Promise.all([logo, fonts]).then(function (r) { return r[0]; });
  }

  /* ---------- reading the live chart ---------- */
  var PROPS = ["fill", "fill-opacity", "stroke", "stroke-width", "stroke-opacity", "stroke-dasharray", "stroke-linejoin", "stroke-linecap", "opacity", "display", "visibility"];
  // Page CSS does not travel with a serialised SVG, so styles are copied onto the clone.
  // Labels are drawn separately on the canvas so they keep the page fonts.
  // x axis dates for exports: never ambiguous, whatever the range.
  var DAY = 86400000;
  function axisDate(ms, from, to) {
    var span = to - from, years = new Date(from).getUTCFullYear() !== new Date(to).getUTCFullYear();
    var o = span <= 3 * DAY ? { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }
      : span > 300 * DAY ? { month: "short", year: "numeric" } : years ? { day: "numeric", month: "short", year: "numeric" } : { day: "numeric", month: "short" };
    o.timeZone = "UTC";
    return new Date(ms).toLocaleString("en-GB", o);
  }
  function capture(svg, axis) {
    var vb = svg.viewBox && svg.viewBox.baseVal;
    var w = vb && vb.width ? vb.width : svg.clientWidth, h = vb && vb.height ? vb.height : svg.clientHeight;
    var clone = svg.cloneNode(true), from = svg.querySelectorAll("*"), to = clone.querySelectorAll("*"), texts = [], drop = [];
    for (var i = 0; i < from.length; i++) {
      var el = from[i], cs = window.getComputedStyle(el), cls = el.getAttribute("class") || "";
      if (el.tagName === "text") {
        if (cs.display !== "none") texts.push({ x: +el.getAttribute("x") || 0, y: +el.getAttribute("y") || 0, s: el.textContent, anchor: cs.textAnchor, fill: cs.fill, size: parseFloat(cs.fontSize) || 10, weight: cs.fontWeight, family: cs.fontFamily });
        drop.push(to[i]); continue;
      }
      // hover crosshairs and invisible hit areas are page controls, not chart content
      if (el.tagName === "title" || /(^|\s)(frx-cross|oix-cross|cx|cd|etfx-hit)(\s|$)/.test(cls)) { drop.push(to[i]); continue; }
      var style = "";
      PROPS.forEach(function (p) { var v = cs.getPropertyValue(p); if (v) style += p + ":" + v + ";"; });
      to[i].setAttribute("style", style);
    }
    drop.forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
    // the bottom row of labels is the date axis
    var dates = texts.filter(function (t) { return t.y >= h - 8; }).sort(function (a, b) { return a.x - b.x; });
    dates.forEach(function (t, i) { t.date = true; if (axis) t.s = axis(i, dates.length, t.s); });
    var k = (W - PAD * 2 - 24) / w;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("viewBox", "0 0 " + w + " " + h);
    clone.setAttribute("width", Math.round(w * k)); clone.setAttribute("height", Math.round(h * k));
    clone.removeAttribute("style");
    return { markup: new XMLSerializer().serializeToString(clone), w: w * k, h: h * k, k: k, texts: texts };
  }
  // Draws the chart once at a fixed width, reads it, then puts the page back. All in one
  // task, so nothing flickers and phones and desktops export the same layout.
  function grab(host, redraw, axis) {
    if (!host) return null;
    var keep = host.getAttribute("style");
    if (redraw) { host.style.width = CHART + "px"; host.style.maxWidth = "none"; host.style.minWidth = CHART + "px"; redraw(); }
    var svg = host.querySelector("svg"), out = svg ? capture(svg, axis) : null;
    if (redraw) { if (keep === null) host.removeAttribute("style"); else host.setAttribute("style", keep); redraw(); }
    return out;
  }

  /* ---------- composing the PNG ---------- */
  function wrap(ctx, text, max) {
    var out = [], line = "";
    String(text).split(" ").forEach(function (word) {
      var next = line ? line + " " + word : word;
      if (line && ctx.measureText(next).width > max) { out.push(line); line = word; } else line = next;
    });
    if (line) out.push(line);
    return out;
  }
  function box(ctx, x, y, w, h, r, fill, stroke) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
  }
  function compose(spec) {
    var chart = spec.chart, inner = W - PAD * 2;
    return Promise.all([assets(), chart ? image("data:image/svg+xml;charset=utf-8," + encodeURIComponent(chart.markup)) : null]).then(function (r) {
      var mark = r[0], art = r[1];
      var probe = document.createElement("canvas").getContext("2d");
      probe.font = "700 40px " + SANS; var title = wrap(probe, spec.title, inner);
      probe.font = "500 22px " + SANS; var meta = wrap(probe, [spec.timeframe, spec.stamp].filter(Boolean).join("  ·  "), inner);
      probe.font = "500 20px " + SANS; var source = wrap(probe, spec.source || "", inner - 260);
      // legend rows
      probe.font = "600 20px " + SANS;
      var rows = [[]], used = 0;
      (spec.legend || []).forEach(function (l) {
        var w = 24 + probe.measureText(l.label).width + 34;
        if (used && used + w > inner) { rows.push([]); used = 0; }
        rows[rows.length - 1].push({ label: l.label, color: l.color, x: used }); used += w;
      });
      var legendH = (spec.legend || []).length ? rows.length * 32 + 8 : 0;
      var bodyH = chart ? chart.h + 24 : spec.panel.h;
      var headH = 132 + title.length * 50 + meta.length * 32 + 14 + legendH;
      var footH = Math.max(1, source.length) * 28 + 52;
      var H = Math.max(900, Math.ceil(headH + bodyH + footH));
      var cv = document.createElement("canvas"); cv.width = W; cv.height = H;
      var ctx = cv.getContext("2d");
      ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
      var accent = ctx.createLinearGradient(0, 0, W, 0); accent.addColorStop(0, C.blue); accent.addColorStop(1, C.gold);
      ctx.fillStyle = accent; ctx.fillRect(0, 0, W, 6);
      ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
      // wordmark, styled as it is in the site header
      ctx.drawImage(mark, PAD, 38, 60, 60);
      ctx.font = "700 36px " + MONO; ctx.fillStyle = C.gold; ctx.fillText("Coin", PAD + 76, 81);
      ctx.fillStyle = C.text; ctx.fillText("Gyaan", PAD + 76 + ctx.measureText("Coin").width, 81);
      var y = 162;
      ctx.font = "700 40px " + SANS; ctx.fillStyle = C.text; title.forEach(function (l) { ctx.fillText(l, PAD, y); y += 50; });
      y -= 10; ctx.font = "500 22px " + SANS; ctx.fillStyle = C.muted; meta.forEach(function (l) { ctx.fillText(l, PAD, y); y += 32; });
      if (legendH) {
        y += 6; ctx.font = "600 20px " + SANS;
        rows.forEach(function (row) {
          row.forEach(function (l) { ctx.fillStyle = l.color; box(ctx, PAD + l.x, y - 14, 15, 15, 4, l.color); ctx.fillStyle = C.text; ctx.fillText(l.label, PAD + l.x + 24, y); });
          y += 32;
        });
      }
      var top = headH + Math.max(0, (H - footH - headH - bodyH) / 2);
      box(ctx, PAD, top, inner, bodyH, 16, C.card, C.border);
      // subtle watermark behind the data
      ctx.save(); ctx.globalAlpha = 0.07; ctx.fillStyle = C.text; ctx.font = "700 " + ((!chart && spec.panel.mark[2]) || 84) + "px " + MONO; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      var at = chart ? [W / 2, bodyH / 2] : spec.panel.mark;
      ctx.fillText("coingyaan.com", at[0], top + at[1]); ctx.restore();
      if (chart) {
        var ox = PAD + 12, oy = top + 12;
        ctx.drawImage(art, ox, oy, chart.w, chart.h);
        var taken = [], dates = chart.texts.filter(function (t) { return t.date; });
        // place the first and last date before the ones between, and skip any that would collide
        var order = chart.texts.filter(function (t) { return !t.date; }).concat(dates.length > 1 ? [dates[0], dates[dates.length - 1]].concat(dates.slice(1, -1)) : dates);
        order.forEach(function (t) {
          ctx.font = t.weight + " " + (t.size * chart.k) + "px " + t.family; ctx.fillStyle = t.fill;
          var width = ctx.measureText(t.s).width, x = ox + t.x * chart.k;
          var left = x - (t.anchor === "end" ? width : t.anchor === "middle" ? width / 2 : 0);
          if (t.date) {
            left = Math.max(ox, Math.min(ox + chart.w - width, left));
            if (taken.some(function (b) { return left < b[1] + 14 && left + width + 14 > b[0]; })) return;
            taken.push([left, left + width]);
          }
          ctx.textAlign = "left"; ctx.fillText(t.s, left, oy + t.y * chart.k);
        });
      } else spec.panel.draw(ctx, PAD, top, inner, { box: box, wrap: wrap, C: C, MONO: MONO, SANS: SANS });
      ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
      var fy = H - footH + 44;
      ctx.font = "500 20px " + SANS; ctx.fillStyle = C.muted; source.forEach(function (l) { ctx.fillText(l, PAD, fy); fy += 28; });
      ctx.textAlign = "right"; ctx.font = "600 22px " + MONO; ctx.fillStyle = C.gold; ctx.fillText("coingyaan.com", W - PAD, H - 36);
      return new Promise(function (ok, no) { cv.toBlob(function (b) { if (b) ok(b); else no(new Error("no image")); }, "image/png"); });
    });
  }

  /* ---------- gauge meter ---------- */
  // Segments sit at the real classification boundaries, so the needle and the label always agree.
  var ZONE_EDGES = [0, 25.5, 46.5, 54.5, 75.5, 100];
  function needleAngle(v) { return Math.PI * (1 - Math.max(0, Math.min(100, v)) / 100); }
  function gauge(ctx, cx, cy, R, value, names, colors) {
    var r = R * 0.56;
    function pt(v, rad) { var a = needleAngle(v); return [cx + rad * Math.cos(a), cy - rad * Math.sin(a)]; }
    ctx.save();
    for (var i = 0; i < 5; i++) {
      var a0 = -needleAngle(ZONE_EDGES[i]), a1 = -needleAngle(ZONE_EDGES[i + 1]);
      ctx.beginPath(); ctx.arc(cx, cy, R, a0, a1); ctx.arc(cx, cy, r, a1, a0, true); ctx.closePath();
      ctx.fillStyle = colors[i]; ctx.fill();
      ctx.lineWidth = 5; ctx.strokeStyle = C.card; ctx.stroke();
    }
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#ffffff"; ctx.font = "700 21px " + MONO;
    for (var j = 0; j < 5; j++) {
      var at = pt((ZONE_EDGES[j] + ZONE_EDGES[j + 1]) / 2, R * (j === 2 ? 0.86 : 0.8)), words = names[j].split(" ");
      words.forEach(function (word, k) { ctx.fillText(word, at[0], at[1] + (k - (words.length - 1) / 2) * 26); });
    }
    ctx.strokeStyle = "#64748b"; ctx.lineWidth = 2; ctx.fillStyle = C.muted; ctx.font = "600 24px " + MONO;
    [0, 25, 50, 75, 100].forEach(function (v) {
      var p0 = pt(v, R + 8), p1 = pt(v, R + 34), p2 = pt(v, R + 66);
      ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
      ctx.fillText(String(v), p2[0], p2[1]);
    });
    var tip = pt(value, r + 28), a = needleAngle(value), dx = Math.cos(a), dy = -Math.sin(a);
    ctx.strokeStyle = "#ffffff"; ctx.fillStyle = "#ffffff"; ctx.lineWidth = 7; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(tip[0] - dx * 18, tip[1] - dy * 18); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(tip[0], tip[1]);
    ctx.lineTo(tip[0] - dx * 30 - dy * 13, tip[1] - dy * 30 + dx * 13);
    ctx.lineTo(tip[0] - dx * 30 + dy * 13, tip[1] - dy * 30 - dx * 13); ctx.closePath(); ctx.fill();
    ctx.shadowColor = C.gold; ctx.shadowBlur = 28; ctx.fillStyle = C.gold;
    ctx.beginPath(); ctx.arc(cx, cy, 20, 0, 2 * Math.PI); ctx.fill(); ctx.fill();
    ctx.shadowBlur = 0; ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(cx, cy, 8, 0, 2 * Math.PI); ctx.fill();
    ctx.restore();
  }

  /* ---------- page address ---------- */
  function pageUrl() {
    var c = document.querySelector('link[rel="canonical"]');
    return c ? c.href : location.origin + location.pathname;
  }

  /* ---------- small UI ---------- */
  var CSS = ".cgs-btn{display:inline-flex;align-items:center;justify-content:center;width:36px;height:34px;flex:none;background:var(--card2,#0d1626);border:1px solid var(--border,#1e3048);border-radius:8px;color:var(--muted,#94a3b8);cursor:pointer;padding:0}" +
    ".cgs-btn:hover,.cgs-btn[aria-expanded=true]{color:var(--gold,#f59e0b);border-color:var(--gold,#f59e0b)}.cgs-btn:focus-visible,.cgs-menu button:focus-visible{outline:2px solid #3b9eff;outline-offset:1px}" +
    ".cgs-corner{position:absolute;top:10px;right:10px}" +
    ".cgs-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}" +
    ".cgs-menu{position:fixed;z-index:10000;width:220px;background:#131e2e;border:1px solid #1e3048;border-radius:10px;padding:6px;box-shadow:0 14px 40px rgba(0,0,0,.55);font-family:var(--sans,system-ui)}" +
    ".cgs-menu p{margin:0;padding:8px 10px 6px;font:600 10px var(--mono,monospace);letter-spacing:.14em;text-transform:uppercase;color:#94a3b8}" +
    ".cgs-menu button{display:flex;gap:10px;align-items:center;width:100%;background:none;border:0;border-radius:6px;color:#e2e8f0;font:500 13px var(--sans,system-ui);padding:10px;cursor:pointer;text-align:left}" +
    ".cgs-menu button:hover{background:#1e3048}" +
    ".cgs-toast{position:fixed;z-index:10002;left:50%;bottom:24px;transform:translateX(-50%);max-width:calc(100vw - 32px);background:#131e2e;border:1px solid #f59e0b;color:#e2e8f0;border-radius:8px;padding:11px 16px;font:500 13px var(--sans,system-ui)}" +
    ".cgs-dim{position:fixed;inset:0;z-index:10001;background:rgba(3,7,18,.82);display:flex;align-items:center;justify-content:center;padding:16px}" +
    ".cgs-card{background:#131e2e;border:1px solid #1e3048;border-radius:12px;padding:14px;max-width:760px;width:100%;max-height:92vh;overflow:auto;color:#e2e8f0;font:500 13px var(--sans,system-ui)}" +
    ".cgs-card img{display:block;width:100%;height:auto;border-radius:8px;margin:10px 0}.cgs-card input{width:100%;box-sizing:border-box;background:#0d1626;border:1px solid #1e3048;color:#e2e8f0;border-radius:6px;padding:10px;margin:10px 0}" +
    ".cgs-card .cgs-act{display:flex;gap:8px;justify-content:flex-end}.cgs-card a,.cgs-card button{background:#0d1626;border:1px solid #1e3048;color:#e2e8f0;border-radius:6px;padding:8px 14px;cursor:pointer;text-decoration:none;font:600 12px var(--sans,system-ui)}";
  function icon(d) { return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>"; }
  var CAMERA = icon('<path d="M4 8h3l1.6-2.4h6.8L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.4"/>');

  var toastTimer;
  function toast(msg) {
    var t = document.querySelector(".cgs-toast");
    if (!t) { t = document.createElement("div"); t.className = "cgs-toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = msg; clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.remove(); }, 4200);
  }
  function dialog(html) {
    var d = document.createElement("div"); d.className = "cgs-dim";
    d.innerHTML = '<div class="cgs-card" role="dialog" aria-modal="true">' + html + "</div>";
    function close() { d.remove(); document.removeEventListener("keydown", esc); }
    function esc(e) { if (e.key === "Escape") close(); }
    d.addEventListener("click", function (e) { if (e.target === d || (e.target.hasAttribute && e.target.hasAttribute("data-close"))) close(); });
    document.addEventListener("keydown", esc); document.body.appendChild(d);
    d.querySelector("[data-close]").focus();
    return d;
  }
  function download(blob, name) {
    var a = document.createElement("a"), u = URL.createObjectURL(blob);
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
  }
  function fail() { toast("The image could not be created. Please try again."); }
  function copyFallback(blob, name) {
    var u = URL.createObjectURL(blob);
    var d = dialog('<div>Your browser did not allow copying the image. Right click or press and hold the image to copy it, or download it.</div><img alt="Chart snapshot" src="' + u + '"><div class="cgs-act"><a href="' + u + '" download="' + name + '">Download image</a><button type="button" data-close>Close</button></div>');
    d.id = "cgs-fallback";
  }

  var ACTIONS = [
    ["download", "Download image", '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'],
    ["copy", "Copy image", '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a1 1 0 0 1 1-1h9"/>'],
    ["link", "Copy link", '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>'],
    ["tab", "Open in new tab", '<path d="M14 5h5v5M19 5l-8 8M17 14v5H5V7h5"/>'],
    ["x", "Share on X", '<path d="M5 4l14 16M19 4L5 20"/>']
  ];
  function run(action, getSpec) {
    var url = pageUrl();
    if (action === "link") {
      var manual = function () { dialog('<div>Copy this link</div><input readonly value="' + url + '"><div class="cgs-act"><button type="button" data-close>Close</button></div>').querySelector("input").select(); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(function () { toast("Link copied"); }, manual);
      else manual();
      return;
    }
    var spec = null;
    try { spec = getSpec(); } catch (e) { if (window.console) console.error(e); }
    if (action === "x") {
      var text = spec ? spec.share : document.title;
      window.open("https://x.com/intent/tweet?text=" + encodeURIComponent(text) + "&url=" + encodeURIComponent(url), "_blank", "noopener");
      return;
    }
    if (!spec) { toast("Chart data is not available yet."); return; }
    var name = "coingyaan-" + spec.file + ".png";
    if (action === "download") { compose(spec).then(function (b) { download(b, name); toast("Image downloaded"); }, fail); return; }
    if (action === "tab") {
      var w = window.open("", "_blank");   // opened inside the click so it is not blocked
      if (!w) { toast("Please allow pop ups to open the image in a new tab."); return; }
      w.document.title = spec.title + " | CoinGyaan";
      w.document.body.style.cssText = "margin:0;background:#0b1120;color:#94a3b8;font-family:system-ui";
      w.document.body.textContent = "Creating image";
      compose(spec).then(function (b) {
        var i = w.document.createElement("img"); i.alt = spec.title; i.style.cssText = "display:block;max-width:100%;height:auto;margin:auto";
        i.src = URL.createObjectURL(b); w.document.body.textContent = ""; w.document.body.appendChild(i);
      }, function () { w.document.body.textContent = "The image could not be created."; });
      return;
    }
    // copy: the promise is handed to the clipboard at once, which Safari requires
    var png = compose(spec);
    var fallback = function () { png.then(function (b) { copyFallback(b, name); }, fail); };
    if (!navigator.clipboard || !navigator.clipboard.write || !window.ClipboardItem) return fallback();
    try { navigator.clipboard.write([new ClipboardItem({ "image/png": png })]).then(function () { toast("Image copied"); }, fallback); }
    catch (e) { fallback(); }
  }

  function close(focus) {
    if (!open) return;
    open.menu.remove(); open.btn.setAttribute("aria-expanded", "false"); if (focus) open.btn.focus(); open = null;
  }
  function show(btn, getSpec, label) {
    var m = document.createElement("div"); m.className = "cgs-menu"; m.setAttribute("role", "menu"); m.setAttribute("aria-label", label);
    m.innerHTML = "<p>" + label + "</p>" + ACTIONS.map(function (a) { return '<button type="button" role="menuitem" data-cgs="' + a[0] + '">' + icon(a[2]) + "<span>" + a[1] + "</span></button>"; }).join("");
    document.body.appendChild(m);
    var r = btn.getBoundingClientRect(), vw = document.documentElement.clientWidth, h = m.offsetHeight;
    m.style.left = Math.max(8, Math.min(vw - m.offsetWidth - 8, r.right - m.offsetWidth)) + "px";
    m.style.top = (r.bottom + 6 + h > window.innerHeight && r.top - h - 6 > 0 ? r.top - h - 6 : r.bottom + 6) + "px";
    btn.setAttribute("aria-expanded", "true"); open = { btn: btn, menu: m, y: window.scrollY };
    m.addEventListener("click", function (e) { var b = e.target.closest("[data-cgs]"); if (!b) return; var a = b.getAttribute("data-cgs"); close(); run(a, getSpec); });
    m.addEventListener("keydown", function (e) {
      var list = [].slice.call(m.querySelectorAll("button")), i = list.indexOf(document.activeElement);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); list[(i + (e.key === "ArrowDown" ? 1 : list.length - 1)) % list.length].focus(); }
      if (e.key === "Tab") close();
    });
    m.querySelector("button").focus({ preventScroll: true });
  }

  var styled = false;
  // beside: put the button next to `el` in its own row, for containers with their own click handling.
  function attach(el, getSpec, beside, opts) {
    var label = (opts && opts.label) || "Chart snapshot";
    if (!el || el.getAttribute("data-cgs-on")) return;
    el.setAttribute("data-cgs-on", "1");
    if (!styled) { var s = document.createElement("style"); s.textContent = CSS; document.head.appendChild(s); styled = true; }
    var b = document.createElement("button"); b.type = "button"; b.className = "cgs-btn"; b.title = label;
    b.setAttribute("aria-label", label); b.setAttribute("aria-haspopup", "menu"); b.setAttribute("aria-expanded", "false"); b.innerHTML = CAMERA;
    b.addEventListener("click", function () { var mine = open && open.btn === b; close(); if (!mine) show(b, getSpec, label); });
    if (opts && opts.corner) { el.style.position = "relative"; b.className += " cgs-corner"; }
    b.addEventListener("pointerenter", function () { assets().catch(function () {}); });
    if (beside) { var row = document.createElement("div"); row.className = "cgs-row"; el.parentNode.insertBefore(row, el); row.appendChild(el); row.appendChild(b); }
    else el.appendChild(b);
  }
  document.addEventListener("click", function (e) { if (open && !open.menu.contains(e.target) && !open.btn.contains(e.target)) close(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(true); });
  window.addEventListener("resize", function () { close(); });
  window.addEventListener("scroll", function () { if (open && Math.abs(window.scrollY - open.y) > 40) close(); }, { passive: true });

  window.CGSnap = { attach: attach, grab: grab, compose: compose, pageUrl: pageUrl, axisDate: axisDate, gauge: gauge, needleAngle: needleAngle };
})();
