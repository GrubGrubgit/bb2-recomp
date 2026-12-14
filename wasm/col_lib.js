// BBCollision — WRAM wall-table packs for BB2 static recomp.
// Table: flat WRAM 0x1C180, 13 rows, stride 0x80 B, 17 word-cols.
// Values: 0x0000 open, 0x0050 open-special, 0x00C2/00C5/00C6 solid.
// Apply post-round-entry; reapply on round change (table rebuilt per round).
(function () {
  var BASE = 0x1C180, STRIDE = 0x80, ROWS = 13, COLS = 17;
  function addr(r, c) { return BASE + r * STRIDE + c * 2; }
  function applyPack(ex, pack) {
    var T = (pack && pack.table) || {};
    var base = T.base != null ? T.base : BASE;
    var stride = T.stride != null ? T.stride : STRIDE;
    (pack.cells || []).forEach(function (cell) {
      if (cell.r < 0 || cell.r >= ROWS || cell.c < 0 || cell.c >= COLS) return;
      var v = typeof cell.v === "string" ? parseInt(cell.v, 16) : (cell.v | 0);
      var a = base + cell.r * stride + cell.c * 2;
      ex.bb_dbg_wram_set(a, v & 255);
      ex.bb_dbg_wram_set(a + 1, (v >> 8) & 255);
    });
    return pack.cells ? pack.cells.length : 0;
  }
  function readStage(ex) {
    var rows = [];
    for (var r = 0; r < ROWS; r++) {
      var row = [];
      for (var c = 0; c < COLS; c++) {
        var a = addr(r, c);
        var lo = ex.bb_dbg_wram_byte(a) & 255;
        var hi = ex.bb_dbg_wram_byte(a + 1) & 255;
        row.push((hi << 8) | lo);
      }
      rows.push(row);
    }
    return rows;
  }
  /*__BASE_TABLES__*/
  window.BBCollision = {
    BASE: BASE, STRIDE: STRIDE, ROWS: ROWS, COLS: COLS,
    OPEN: 0x0000, OPEN_SPECIAL: 0x0050,
    WALL: 0x00C2, CHECKER: 0x00C5, BORDER: 0x00C6,
    BASE_TABLES: BASE_TABLES,
    applyPack: applyPack, readStage: readStage,
    stagePack: stagePack, clearPack: clearPack, reconcile: reconcile
  };

  /* ---------- staged pack + blast-safe reconciler ---------- */
  // Rule: write a pack cell ONLY while it still holds its stock base value.
  // Round rebuilds restore stock -> pack re-fires. Blast-cleared cells hold
  // non-stock values -> left alone (destruction stands). Already-applied
  // cells equal pack values (non-stock unless pack restores stock) -> skipped.
  var _staged = null;
  function exLive() { try { return window.BB && window.BB.ex; } catch (e) { return null; } }
  function wramW(ex, off, v) { try { ex.bb_dbg_wram_set(off, v & 255); } catch (e) {} }
  function wramB(ex, off) { try { return ex.bb_dbg_wram_byte(off) & 255; } catch (e) { return -1; } }
  function stagePack(pack) {
    var base = BASE_TABLES[pack.stage];
    if (!base) { colLog("no base table for stage " + pack.stage); return 0; }
    _staged = { pack: pack, base: base };
    colLog("staged pack: stage " + pack.stage + ", " + pack.cells.length + " cells");
    return pack.cells.length;
  }
  function clearPack() { _staged = null; colLog("pack cleared"); }
  function reconcile(ex) {
    if (!_staged) return 0;
    ex = ex || exLive();
    if (!ex) return 0;
    var T = _staged.pack.table || {}, n = 0;
    var base = T.base != null ? T.base : BASE;
    var stride = T.stride != null ? T.stride : STRIDE;
    _staged.pack.cells.forEach(function (cell) {
      if (cell.r < 0 || cell.r >= ROWS || cell.c < 0 || cell.c >= COLS) return;
      var stock = _staged.base[cell.r][cell.c];
      var a = base + cell.r * stride + cell.c * 2;
      var cur = (wramB(ex, a)) | ((wramB(ex, a + 1)) << 8);
      if (cur === stock) {
        var v = typeof cell.v === "string" ? parseInt(cell.v, 16) : (cell.v | 0);
        if (v !== cur) { wramW(ex, a, v); wramW(ex, a + 1, v >> 8); n++; }
      }
    });
    return n;
  }
  var _tick = 0;
  function afterFrame() {
    if (!_staged) return;
    try {
      _tick++;
      if (_tick % 30 === 0) reconcile();
    } catch (e) {}
  }
  function tryHook() {
    try {
      var bus = window.BBFrameHooks;
      if (bus && bus.indexOf(afterFrame) < 0) { bus.push(afterFrame); colLog("hooked via BBFrameHooks bus"); }
    } catch (e) {}
  }
  try { setInterval(tryHook, 1000); } catch (e) {}

  /* ---------- dev UI ---------- */
  function $(id) { try { return document.getElementById(id); } catch (e) { return null; } }
  function colLog(m) {
    try {
      var el = $("colLog");
      if (el) { el.value += m + "\n"; el.scrollTop = el.scrollHeight; }
    } catch (e) {}
    try { if (window.BBCollisionLog) window.BBCollisionLog.push(m); } catch (e2) {}
  }
  window.BBCollision.log = colLog;
  window.BBCollision.staged = function () { return _staged; };
  var _wired = false;
  function wireUI() {
    if (_wired) return;
    try {
      var b = $("colApplyBtn"); if (!b) return;
      _wired = true;
      b.onclick = function () {
        try {
          var pack = JSON.parse($("colPackJson").value);
          stagePack(pack);
          var n = reconcile();
          colLog("applied now: " + n + " cells (rest already set/blast-kept)");
        } catch (e) { colLog("pack JSON error: " + e.message); }
      };
      var br = $("colReadBtn");
      if (br) br.onclick = function () {
        var ex = exLive(); if (!ex) { colLog("no wasm exports yet"); return; }
        var rows = readStage(ex);
        colLog("live table r0: " + rows[0].map(function (w) { return ("0000" + w.toString(16)).slice(-4); }).join(" "));
      };
      var bc = $("colClearBtn");
      if (bc) bc.onclick = function () { clearPack(); };
      colLog("collision UI wired (packs: 0x0000 open, 0x00C2 wall; base tables s0-7 embedded)");
    } catch (e) {}
  }
  try { setInterval(wireUI, 500); } catch (e) {}
})();
