/* Drop-in shell wiring for the EX SETUP menu hook.
 * Paste into www/bb_shell.js inside the IIFE, near readKeyboardP1().
 * Assumes wasm built with bb_menu.c (exports bb_menu_toggle/bb_menu_is_open).
 *
 * Button expected in index.html:
 *   <button id="menuBtn" disabled>EX SETUP (Shift+Enter)</button>
 */

// --- inside boot success, after `audioBtn.disabled = false;` add:
//   document.getElementById('menuBtn').disabled = false;

// --- top-level wiring (same scope as key handlers):
(function () {
  var menuBtn = document.getElementById('menuBtn');
  function menuToggle() {
    try {
      if (typeof ex !== 'undefined' && ex && ex.bb_menu_toggle) {
        ex.bb_menu_toggle();
        var open = ex.bb_menu_is_open ? ex.bb_menu_is_open() : -1;
        status(open === 1 ? 'EX SETUP open — arrows change, Start closes.' :
               open === 0 ? 'Running.' : 'Menu toggled.');
      }
    } catch (e) { status('Menu toggle failed: ' + e); }
  }
  if (menuBtn) menuBtn.addEventListener('click', menuToggle);
  // Shift+Enter = Select+Start chord (keyboard has no Select key).
  window.addEventListener('keydown', function (e) {
    if (e.shiftKey && (e.key === 'Enter')) { menuToggle(); e.preventDefault(); }
  });
})();
