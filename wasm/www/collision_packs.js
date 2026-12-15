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
  var BASE_TABLES={"0":[[197,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,197],[197,198,0,0,0,194,0,194,0,194,194,194,0,0,0,198,197],[197,198,0,197,194,197,194,197,194,197,194,197,194,197,0,198,197],[197,198,0,194,194,194,194,194,194,194,194,0,194,194,0,198,197],[197,198,194,197,194,197,194,197,194,197,194,197,194,197,194,198,197],[197,198,194,194,194,194,194,194,194,194,194,0,194,194,194,198,197],[197,198,0,197,194,197,0,197,194,197,194,197,194,197,0,198,197],[197,198,194,194,194,194,194,194,194,0,194,0,194,194,194,198,197],[197,198,194,197,194,197,194,197,194,197,194,197,194,197,194,198,197],[197,198,0,194,194,194,194,194,194,194,194,194,0,194,0,198,197],[197,198,0,197,194,197,194,197,194,197,194,197,194,197,0,198,197],[197,198,0,0,0,194,194,0,194,0,194,194,0,0,0,198,197],[197,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,197]],"1":[[198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198],[198,198,7,7,7,194,194,194,7,194,194,194,7,7,7,198,198],[198,198,7,197,194,197,7,197,194,197,7,197,194,197,7,198,198],[198,198,7,194,73,194,7,7,73,194,194,194,73,194,7,198,198],[198,198,7,197,8,197,7,197,8,197,7,197,8,197,194,198,198],[198,198,194,194,194,194,8,194,194,194,194,194,194,194,194,198,198],[198,198,194,197,194,197,7,197,194,197,194,197,194,197,7,198,198],[198,198,194,7,194,194,194,8,194,194,194,194,194,194,194,198,198],[198,198,7,197,8,197,194,197,8,197,7,197,8,197,194,198,198],[198,198,7,194,73,194,194,194,73,194,194,194,73,194,7,198,198],[198,198,7,197,194,197,194,197,194,197,194,197,194,197,7,198,198],[198,198,7,7,7,194,194,194,194,194,7,194,7,7,7,198,198],[198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198]],"2":[[198,198,198,198,0,198,198,198,198,198,198,198,0,198,198,198,198],[198,198,0,0,0,0,0,0,0,0,0,0,0,0,0,198,198],[198,198,0,197,0,197,197,197,0,197,197,197,0,197,0,198,198],[198,198,0,197,0,0,0,0,0,0,0,0,0,197,0,198,198],[198,198,0,197,0,197,194,197,197,197,194,197,0,197,0,198,198],[198,198,0,197,0,197,194,194,194,194,194,197,0,197,0,198,198],[198,198,0,197,194,194,194,197,197,197,194,194,194,197,0,198,198],[198,198,0,197,0,197,194,194,194,194,194,197,0,197,0,198,198],[198,198,0,197,0,197,194,197,197,197,194,197,0,197,0,198,198],[198,198,0,197,0,0,0,0,0,0,0,0,0,197,0,198,198],[198,198,0,197,0,197,197,197,0,197,197,197,0,197,0,198,198],[198,198,0,0,0,0,0,0,0,0,0,0,0,0,0,198,198],[198,198,198,198,0,198,198,198,198,198,198,198,0,198,198,198,198]],"3":[[198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198],[198,198,194,194,194,194,0,0,0,0,0,194,194,194,194,198,198],[198,198,194,197,194,197,0,197,0,197,0,197,194,197,194,198,198],[198,198,194,194,14,14,14,14,14,14,14,14,14,194,194,198,198],[198,198,0,197,14,197,0,197,194,197,0,197,14,197,0,198,198],[198,198,0,0,14,0,0,0,0,0,0,0,14,0,0,198,198],[198,198,194,197,14,197,0,197,0,197,0,197,14,197,194,198,198],[198,198,0,0,14,0,0,0,0,0,0,0,14,0,0,198,198],[198,198,0,197,14,197,0,197,194,197,0,197,14,197,0,198,198],[198,198,194,194,14,14,14,14,14,14,14,14,14,194,194,198,198],[198,198,194,197,194,197,0,197,0,197,0,197,194,197,194,198,198],[198,198,194,194,194,194,0,0,0,0,0,194,194,194,194,198,198],[198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198]],"4":[[198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198],[198,198,0,0,0,194,0,0,20,194,0,0,0,0,0,198,198],[198,198,0,197,194,197,0,197,0,197,194,197,194,197,0,198,198],[198,198,0,194,194,194,0,194,194,194,194,0,20,0,0,198,198],[198,198,194,197,194,197,194,197,194,197,194,197,194,197,194,198,198],[198,198,194,194,194,0,194,194,194,194,20,0,194,0,194,198,198],[198,198,0,197,194,197,0,197,194,197,194,197,194,197,0,198,198],[198,198,194,194,194,194,194,194,194,0,20,0,194,194,194,198,198],[198,198,0,197,194,197,194,197,0,197,194,197,194,197,194,198,198],[198,198,0,194,194,194,0,0,194,194,0,194,20,194,0,198,198],[198,198,0,197,194,197,194,197,194,197,194,197,194,197,0,198,198],[198,198,0,0,0,194,194,0,194,0,0,194,0,0,0,198,198],[198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198]],"5":[[198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198],[198,198,0,0,0,0,0,194,194,194,0,0,0,0,0,198,198],[198,198,0,197,0,197,194,197,194,197,194,197,0,197,0,198,198],[198,198,0,0,80,194,194,194,194,194,194,194,80,0,0,198,198],[198,198,0,197,194,197,194,197,194,197,194,197,194,197,0,198,198],[198,198,194,194,194,194,194,194,194,194,194,194,194,194,194,198,198],[198,198,194,197,194,197,194,197,194,197,194,197,194,197,194,198,198],[198,198,194,194,194,194,194,194,194,194,194,194,194,194,194,198,198],[198,198,0,197,194,197,194,197,194,197,194,197,194,197,0,198,198],[198,198,0,0,80,194,194,194,194,194,194,194,80,0,0,198,198],[198,198,0,197,0,197,194,197,194,197,194,197,0,197,0,198,198],[198,198,0,0,0,0,0,194,194,194,0,0,0,0,0,198,198],[198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198]],"6":[[198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198],[198,198,0,0,0,0,0,0,0,0,0,0,0,0,0,198,198],[198,198,0,197,197,197,197,197,0,197,197,197,197,197,0,198,198],[198,198,0,197,0,0,0,0,0,0,0,0,0,197,0,198,198],[198,198,0,197,0,197,197,197,197,197,197,197,0,197,0,198,198],[198,198,0,197,0,197,0,0,194,0,0,197,0,197,0,198,198],[198,198,0,15,0,0,0,197,15,197,0,0,0,15,0,198,198],[198,198,0,197,0,197,0,0,0,0,0,197,0,197,0,198,198],[198,198,0,197,0,197,197,197,197,197,197,197,0,197,0,198,198],[198,198,0,197,0,0,0,0,0,0,0,0,0,197,0,198,198],[198,198,0,197,197,197,197,197,0,197,197,197,197,197,0,198,198],[198,198,0,0,0,0,0,0,0,0,0,0,0,0,0,198,198],[198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198]],"7":[[198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198],[198,198,0,0,0,0,0,0,0,0,0,0,0,0,0,198,198],[198,198,0,197,194,197,194,197,0,197,194,197,194,197,0,198,198],[198,198,0,0,29,23,23,23,23,23,23,23,27,0,0,198,198],[198,198,0,197,25,197,194,197,0,197,194,197,26,197,0,198,198],[198,198,0,194,25,194,194,194,18,194,194,194,26,194,0,198,198],[198,198,0,197,25,197,194,197,0,197,194,197,26,197,0,198,198],[198,198,0,194,25,194,194,194,19,194,194,194,26,194,0,198,198],[198,198,0,197,25,197,194,197,0,197,194,197,26,197,0,198,198],[198,198,0,0,30,24,24,24,24,24,24,24,28,0,0,198,198],[198,198,0,197,194,197,194,197,0,197,194,197,194,197,0,198,198],[198,198,0,0,0,0,0,0,0,0,0,0,0,0,0,198,198],[198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198,198]]};
  var layout = null, editedRound = null;
  function tileAddr(r, c) { return 0x1a0c0 + r * 0x40 + c * 2; }
  function readWord(ex, a) { return ex.bb_dbg_wram_byte(a) | (ex.bb_dbg_wram_byte(a + 1) << 8); }
  function readArena(ex) {
    var rows = [];
    for (var r = 0; r < ROWS; r++) {
      var row = [];
      for (var c = 0; c < COLS; c++) row.push({tile: readWord(ex, tileAddr(r, c)), wall: readWord(ex, addr(r, c))});
      rows.push(row);
    }
    return rows;
  }
  function writeArena(ex, cells) {
    var bg = ex.bb_dbg_bg2map() & 0x7fff;
    cells.forEach(function (cell) {
      var t = tileAddr(cell.r, cell.c), w = addr(cell.r, cell.c);
      var v = (bg + (cell.r + 3) * 32 + cell.c) & 0x7fff;
      ex.bb_dbg_wram_set(t, cell.tile & 255);
      ex.bb_dbg_wram_set(w, cell.wall & 255);
      ex.bb_dbg_wram_set(w + 1, cell.wall >> 8);
      ex.bb_dbg_vram_set(v, (ex.bb_dbg_vram_word(v) & 0xff00) | (cell.tile & 255));
    });
  }
  function editArena(now, saved, text) {
    var lines = text.trim().split(/\r?\n/).map(function (line) { return line.trim().split(/\s+/); });
    if (lines.length !== ROWS || lines.some(function (line) {
      return line.length !== COLS || line.some(function (t) { return !/^[0-9a-f]{2}$/i.test(t); });
    })) throw Error('expected 13 rows of 17 two-digit hex values');
    var ex = now.ex, updates = [], cells = layout && layout.ex === ex && layout.stage === now.stage ? layout.cells.slice() : [];
    lines.forEach(function (line, r) { line.forEach(function (token, c) {
      var tile = parseInt(token, 16), old = saved[r][c];
      if (tile === (old.tile & 255)) return;
      if (readWord(ex, tileAddr(r, c)) !== old.tile || readWord(ex, addr(r, c)) !== old.wall)
        throw Error('edited cell changed during play; dump again');
      var stock = BASE_TABLES[now.stage][r][c];
      if ((stock !== 0 && stock !== 0xc2) || (old.wall !== 0 && old.wall !== 0xc2) ||
          (tile !== 0x20 && tile !== 0x02)) throw Error('use 20 (floor) or 02 (soft block) on ordinary cells only');
      var cell = {r: r, c: c, tile: (old.tile & 0xff00) | tile, wall: tile === 0x02 ? 0xc2 : 0};
      updates.push(cell);
      cells[r * COLS + c] = cell;
    }); });
    if (!updates.length) return updates;
    if (_staged) throw Error('clear the staged collision pack first');
    writeArena(ex, updates);
    layout = {ex: ex, stage: now.stage, round: now.round, cells: cells};
    editedRound = {ex: ex, round: now.round};
    return updates;
  }
  function clearArena() { layout = null; }
  function hasLocalArena(ex) {
    return !!((layout && layout.ex === ex) || (editedRound && editedRound.ex === ex &&
      (!ex.bb_arena_round() || ex.bb_arena_round() === editedRound.round)));
  }
  function applyLayoutOnRound(ex) {
    if (!layout || layout.ex !== ex) return;
    var round = ex.bb_arena_round();
    if (!round || layout.round === round) return;
    layout.round = round;
    if ((ex.bb_dbg_wram_byte(0x1ccd) & 7) !== layout.stage) return;
    writeArena(ex, layout.cells);
    editedRound = {ex: ex, round: round};
  }
  window.BBCollision = {
    BASE: BASE, STRIDE: STRIDE, ROWS: ROWS, COLS: COLS,
    OPEN: 0x0000, OPEN_SPECIAL: 0x0050,
    WALL: 0x00C2, CHECKER: 0x00C5, BORDER: 0x00C6,
    BASE_TABLES: BASE_TABLES,
    readArena: readArena, editArena: editArena, clearArena: clearArena, hasLocalArena: hasLocalArena,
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
    if (hasLocalArena(exLive())) throw Error("clear the local arena and start a fresh round first");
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
    try {
      applyLayoutOnRound(exLive());
      if (!_staged) return;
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
  tryHook();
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
