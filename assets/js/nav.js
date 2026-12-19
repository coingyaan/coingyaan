(function () {
  'use strict';

  /* ==========================================================================
     CoinGyaan Version 2 shared navigation. Single source of truth.

     Every page renders this header by placing <div id="site-nav"></div> near
     the top of <body> and loading this file. Desktop matches Homepage v7.
     Mobile uses a premium slide-in menu. Styling: /assets/css/coingyaan.css.
     Clean URLs only, no .html.
     ========================================================================== */

  var LOGO = 'https://coingyaan.com/assets/images/brand/coingyaan-mark.png';

  var NAV = [
    { label: 'Home', href: '/' },
    { label: 'Intelligence', key: 'i', items: [
      { label: 'Bitcoin Outlook',        href: '/bitcoin-outlook/' },
      { label: 'Fear &amp; Greed Index', href: '/fear-greed-index/' },
      { label: 'Funding Rate',           href: '/funding-rate/' },
      { label: 'Open Interest',          href: '/open-interest/' },
      { label: 'ETF Flows',              href: '/etf-flows/' }
    ] },
    { label: 'News', key: 'n', items: [
      { label: 'Crypto',         href: '/news/crypto/' },
      { label: 'Stocks',         href: '/news/stocks/' },
      { label: 'Blockchain',     href: '/news/blockchain/' },
      { label: 'Regulation',     href: '/news/regulation/' },
      { label: 'Press Releases', href: '/news/press-releases/' }
    ] },
    { label: 'Guides', key: 'g', items: [
      { label: 'AI',         href: '/guides/ai/' },
      { label: 'Creators',   href: '/guides/creators/' },
      { label: 'Airdrops',   href: '/guides/airdrops/' }
    ] },
    { label: 'Tools', key: 't', href: '/tools/', items: [
      { label: 'Calculators',       href: '/tools/calculators/' },
      { label: 'Position Size',     href: '/tools/position-size-calculator/', sub: true },
      { label: 'Liquidation',       href: '/tools/liquidation-calculator/', sub: true },
      { label: 'Funding Fee',       href: '/tools/funding-fee-calculator/', sub: true },
      { label: 'Average Entry',     href: '/tools/average-entry-calculator/', sub: true },
      { label: 'Profit &amp; Loss', href: '/tools/profit-loss-calculator/', sub: true }
    ] }
  ];

  var here = location.pathname.replace(/index\.html$/, '');
  if (here.length > 1) here = here.replace(/\/?$/, '/');
  function isCur(href) { return href !== '/' ? here.indexOf(href) === 0 : here === '/'; }
  function ac(href) { return isCur(href) ? ' aria-current="page"' : ''; }
  function link(sub) { var c = []; if (sub.gold) c.push('gold'); if (sub.sub) c.push('dd-sub'); return '<a href="' + sub.href + '"' + (c.length ? ' class="' + c.join(' ') + '"' : '') + ac(sub.href) + '>' + sub.label + '</a>'; }

  function desktopNav() {
    return NAV.map(function (item) {
      if (!item.items) return '<a href="' + item.href + '"' + ac(item.href) + '>' + item.label + '</a>';
      var menu = '<div class="dd-menu" data-menu="' + item.key + '">' + item.items.map(link).join('') + '</div>';
      // A section that is also a page (has href) renders a link plus a separate caret
      // that opens the menu. A section without href is a single toggle, as before.
      if (item.href) {
        return '<div class="dd dd-split">' +
               '<a class="dd-link" href="' + item.href + '"' + ac(item.href) + '>' + item.label + '</a>' +
               '<span class="dd-trigger dd-caret" data-dd="' + item.key + '" role="button" tabindex="0" aria-haspopup="true" aria-expanded="false" aria-label="Open ' + item.label + ' menu">&#9662;</span>' +
               menu + '</div>';
      }
      return '<div class="dd"><span class="dd-trigger" data-dd="' + item.key + '" role="button" tabindex="0" aria-haspopup="true" aria-expanded="false">' + item.label + ' &#9662;</span>' + menu + '</div>';
    }).join('');
  }

  function mobileGroups() {
    return NAV.map(function (item) {
      // A section without children is a direct link.
      if (!item.items) return '<div class="macc"><a class="macc-solo" href="' + item.href + '"' + ac(item.href) + '>' + item.label + '</a></div>';
      // A section with children is a tap-to-expand accordion (collapsed by default,
      // auto-expanded when it contains the current page).
      var open = item.items.some(function (s) { return isCur(s.href); });
      var id = 'macc-' + item.key;
      var chev = '<svg class="macc-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
      var links = item.items.map(function (s) { return '<a href="' + s.href + '"' + (s.sub ? ' class="macc-sub"' : '') + ac(s.href) + '>' + s.label + '</a>'; }).join('');
      // A section that is also a page (has href): the label is a link and a separate
      // chevron button expands the panel. Otherwise the whole header is the toggle.
      if (item.href) {
        return '<div class="macc macc-haslink' + (open ? ' on' : '') + '">' +
          '<a class="macc-link" href="' + item.href + '"' + ac(item.href) + '>' + item.label + '</a>' +
          '<button class="macc-head" type="button" data-acc="' + item.key + '" aria-expanded="' + (open ? 'true' : 'false') + '" aria-controls="' + id + '" aria-label="Toggle ' + item.label + '">' + chev + '</button>' +
          '<div class="macc-panel" id="' + id + '"' + (open ? '' : ' hidden') + '>' + links + '</div>' +
        '</div>';
      }
      return '<div class="macc' + (open ? ' on' : '') + '">' +
        '<button class="macc-head" type="button" data-acc="' + item.key + '" aria-expanded="' + (open ? 'true' : 'false') + '" aria-controls="' + id + '">' +
          '<span>' + item.label + '</span>' + chev +
        '</button>' +
        '<div class="macc-panel" id="' + id + '"' + (open ? '' : ' hidden') + '>' + links + '</div>' +
      '</div>';
    }).join('');
  }

  var HEADER =
    '<header>' +
      '<div class="wrap hbar">' +
        '<a href="/" class="brand">' +
          '<img src="' + LOGO + '" alt="CoinGyaan" width="30" height="30" />' +
          '<span class="brand-txt"><strong>Coin<span>Gyaan</span></strong><span class="brand-tag">Crypto Intelligence</span></span>' +
        '</a>' +
        '<nav class="nav" aria-label="Primary">' + desktopNav() + '</nav>' +
        '<div class="hright">' +
          '<div class="search"><svg class="ico ico-sm" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg><input placeholder="Search" aria-label="Search" /></div>' +
          '<span class="pill-soon" title="Layeron coming soon"><span class="pill-soon-n">Layeron</span><span class="pill-soon-b">Coming Soon</span></span>' +
          '<button class="nav-burger" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="mnav"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 6h18M3 12h18M3 18h18"/></svg></button>' +
        '</div>' +
      '</div>' +
    '</header>';

  var PANEL =
    '<div class="mnav-backdrop" id="mnavBackdrop"></div>' +
    '<aside class="mnav" id="mnav" aria-hidden="true" aria-label="Menu">' +
      '<div class="mnav-top">' +
        '<a href="/" class="brand"><img src="' + LOGO + '" alt="CoinGyaan" width="28" height="28" /><span class="brand-txt"><strong>Coin<span>Gyaan</span></strong></span></a>' +
        '<button class="mnav-close" type="button" aria-label="Close menu"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
      '</div>' +
      '<div class="mnav-search"><svg class="ico ico-sm" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg><input placeholder="Search CoinGyaan" aria-label="Search" /></div>' +
      '<nav class="mnav-links" aria-label="Mobile">' + mobileGroups() + '</nav>' +
      '<div class="mnav-foot"><span class="pill-soon" title="Layeron coming soon"><span class="pill-soon-n">Layeron</span><span class="pill-soon-b">Coming Soon</span></span></div>' +
    '</aside>';

  var slot = document.getElementById('site-nav');
  if (slot) slot.outerHTML = HEADER;
  document.body.insertAdjacentHTML('beforeend', PANEL);

  /* Move desktop dropdown menus OUT of the header. The header uses
     backdrop-filter, which in Chromium clips its subtree to the header box and
     was cutting the menus off. Portaling them to <body> removes that clip.
     They are position:fixed and placed under their trigger by positionMenu(). */
  var ddMenus = Array.prototype.slice.call(document.querySelectorAll('header .dd-menu'));
  ddMenus.forEach(function (m) { document.body.appendChild(m); });

  function positionMenu(menu) {
    var trigger = document.querySelector('.dd-trigger[data-dd="' + menu.getAttribute('data-menu') + '"]');
    if (!trigger) return;
    var r = trigger.getBoundingClientRect();
    // Measure the menu without showing it, so we can clamp to the viewport.
    var prevVis = menu.style.visibility, prevDisp = menu.style.display;
    menu.style.visibility = 'hidden';
    menu.style.display = 'block';
    var mw = menu.offsetWidth;
    menu.style.visibility = prevVis;
    menu.style.display = prevDisp;
    var half = mw / 2;
    var left = r.left + r.width / 2;
    // Keep fully on-screen horizontally.
    if (left - half < 10) left = half + 10;
    if (left + half > window.innerWidth - 10) left = window.innerWidth - 10 - half;
    // Always directly below the trigger (never above / never clipped at top).
    var top = r.bottom + 10;
    menu.style.left = Math.round(left) + 'px';
    menu.style.top = Math.round(top) + 'px';
  }
  function closeAllMenus() {
    document.querySelectorAll('.dd-menu.on').forEach(function (m) { m.classList.remove('on'); });
    document.querySelectorAll('.dd-trigger').forEach(function (t) { t.setAttribute('aria-expanded', 'false'); });
  }
  // Menus are anchored to the viewport; if the user scrolls, close them cleanly.
  window.addEventListener('scroll', closeAllMenus, { passive: true });
  window.addEventListener('resize', closeAllMenus);

  var panel = document.getElementById('mnav');
  var backdrop = document.getElementById('mnavBackdrop');
  var root = document.documentElement;

  function openMenu() {
    panel.classList.add('on'); backdrop.classList.add('on');
    panel.setAttribute('aria-hidden', 'false'); root.classList.add('mnav-open');
    var b = document.querySelector('.nav-burger'); if (b) b.setAttribute('aria-expanded', 'true');
  }
  function closeMenu() {
    panel.classList.remove('on'); backdrop.classList.remove('on');
    panel.setAttribute('aria-hidden', 'true'); root.classList.remove('mnav-open');
    var b = document.querySelector('.nav-burger'); if (b) b.setAttribute('aria-expanded', 'false');
  }

  document.addEventListener('click', function (e) {
    // Desktop dropdowns
    var trigger = e.target.closest('.dd-trigger');
    document.querySelectorAll('.dd-menu').forEach(function (m) {
      if (!trigger || m.getAttribute('data-menu') !== trigger.getAttribute('data-dd')) m.classList.remove('on');
    });
    document.querySelectorAll('.dd-trigger').forEach(function (t) { if (t !== trigger) t.setAttribute('aria-expanded', 'false'); });
    if (trigger) {
      e.stopPropagation();
      var menu = document.querySelector('[data-menu="' + trigger.getAttribute('data-dd') + '"]');
      if (menu) {
        if (!menu.classList.contains('on')) positionMenu(menu);
        trigger.setAttribute('aria-expanded', menu.classList.toggle('on') ? 'true' : 'false');
      }
      return;
    }
    // Mobile menu open / close
    if (e.target.closest('.nav-burger')) { e.stopPropagation(); openMenu(); return; }
    if (e.target.closest('.mnav-close') || e.target.closest('.mnav-backdrop')) { closeMenu(); return; }
    // Mobile accordion: tap a section header to expand / collapse it.
    var accHead = e.target.closest('.macc-head');
    if (accHead) {
      var panel = document.getElementById(accHead.getAttribute('aria-controls'));
      var wasOpen = accHead.getAttribute('aria-expanded') === 'true';
      accHead.setAttribute('aria-expanded', wasOpen ? 'false' : 'true');
      accHead.parentNode.classList.toggle('on', !wasOpen);
      if (panel) { if (wasOpen) panel.setAttribute('hidden', ''); else panel.removeAttribute('hidden'); }
      return;
    }
    // Selecting a destination closes the drawer.
    if (e.target.closest('.mnav a')) { closeMenu(); }
  });

  document.addEventListener('keydown', function (e) {
    var trigger = e.target.closest && e.target.closest('.dd-trigger');
    if (trigger && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); trigger.click(); }
    if (e.key === 'Escape') {
      document.querySelectorAll('.dd-menu.on').forEach(function (m) { m.classList.remove('on'); });
      closeMenu();
    }
  });
})();
