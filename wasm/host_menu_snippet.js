/* Drop-in shell wiring for the EX SETUP menu hook (corrected).
 * Paste into www/bb_shell.js inside the IIFE, near refreshPads().
 * Assumes wasm built with bb_menu.c (exports bb_menu_toggle/bb_menu_is_open).
 *
 * Button expected in index.html (same .row as bootBtn/audioBtn):
 *   <button id="menuBtn" disabled>EX SETUP (Shift+Enter)</button>
 *
 * Do NOT add a Shift+Enter keydown toggle: keyMap already maps
 * Shift->0x04 + Enter->0x08, so the chord reaches bb_menu_tick natively
 * (a keydown toggle on top would double-toggle). The button calls the
 * toggle export directly, which also works while the game runs.
 */

// --- element refs (next to bootBtn/audioBtn): add:
//   var menuBtn = document.getElementById('menuBtn');

// --- wiring (top-level IIFE scope, needs `ex` + `status` in scope):
if (menuBtn) menuBtn.addEventListener('click', function () {
  try {
    if (ex && ex.bb_menu_toggle) {
      ex.bb_menu_toggle();
      var open = ex.bb_menu_is_open ? ex.bb_menu_is_open() : -1;
      status(open === 1 ? 'EX SETUP open — arrows change, Start closes.' :
             open === 0 ? 'Running.' : 'Menu toggled.');
    } else {
      status('Menu not available in this build.');
    }
  } catch (e) { status('Menu toggle failed: ' + e); }
});

// --- inside boot success, after `audioBtn.disabled = false;` add:
//   if (menuBtn && ex && ex.bb_menu_toggle) menuBtn.disabled = false;
