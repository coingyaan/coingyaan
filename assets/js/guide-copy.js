/* CoinGyaan: one-click copy for prompt blocks. */
(function () {
  document.querySelectorAll('.prompt-copy').forEach(function (btn) {
    var box = document.getElementById(btn.getAttribute('data-copy-target'));
    var status = btn.parentNode.querySelector('.prompt-status');
    if (!box) return;
    function done() { status.textContent = 'Copied!'; setTimeout(function () { status.textContent = ''; }, 2500); }
    function selectText() {
      var r = document.createRange(); r.selectNodeContents(box);
      var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); box.focus();
    }
    function fallback() {
      selectText();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      if (ok) done(); else status.textContent = 'Text selected. Copy it with Ctrl+C or your copy menu.';
    }
    btn.addEventListener('click', function () {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(box.textContent).then(done, fallback);
      else fallback();
    });
  });
})();
