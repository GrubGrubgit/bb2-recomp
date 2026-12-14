/* BB2 custom powerups v2 (Item 6 follow-up): stock-observe + custom spawn/collect.
 * Shell-only: uses live bb_dbg_wram/vram/oam exports. No wasm rebuild.
 * Probe-proven mechanics (item62-78, item104-106, stage 5; other stages: census pending):
 * - Staging grid 0x1A0C0, 13 rows x pitch 0x40, 17 cols x 2B (tile,pal).
 * - Blast clears soft(02) -> staging 0x00 + BG2 map 0x1600 (tile 0/pal 5) = ITEM.
 * - No-item clear -> map 0x1808/0x180c directly. P1 steps on 0x00 item ->
 *   staging 00->08, map 1600->1808 (silent, OAM n=4 throughout: BG items).
 * - Stage-5 fixed: (7,14) = bomb-icon item every run. Effect = EXTRA BOMB:
 *   0x80f1 01->02 on collect (verified 5x), forced-02 enables simultaneous
 *   double (two bomb map words), game decrements on place (02->01).
 *   Fire/remote/shield ruled out for this art; speed/kick untested.
 * - Map idx = (r+3)*32+c (BG2 base bb_dbg_bg2map, arena rows 3-15 cols 0-16).
 * - P1 = OAM 72-73, COM/P2 = 64-65 (x,y screen px). P1 cell via calibration
 *   (stage-5 default x=55+(c-4)*17.1, y=50+(r-3)*18.8; per-stage overrides).
 * - VRAM set/word round-trip VERIFIED same-tick (item105diag); game re-renders
 *   BG2 map from staging within ~1f in-round, so customs write BOTH staging
 *   (00) and map word, and replant both every scan tick while unseen.
 * v2 scope (honest): spawn custom BG items + detect stock+custom collects +
 * census/log + verified bomb effect + candidate lab. Fire/speed/etc effects
 * stay TBD (no fake effects). Hooking: direct exports patch is IMPOSSIBLE
 * (wasm exports are non-writable: silent fail sloppy, throws strict), so v2
 * tries direct, then window.BBFrameHooks bus (shell runs it per frame), then
 * MANUAL tick mode (driver calls PUP.afterFrame() after each bb_run_frame).
 * Round change = staging diff-count (>8 cells; own writes are 1-2 cells and
 * never trip it; PUP.forceRound() for manual/same-stage cases). Stock watch
 * skips transition storms (>8 simultaneous 00-cells = scoreboard artifact).
 * Custom spots are round-persistent: collected spots replant on round change.
 */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  var PUP = {
    ex: null, wrapped: false, mode: 'none', on: true, hold: 0,
    seen: {},            // 'r,c' -> true (collected this round)
    customs: {},         // 'r,c' -> {word, effect, label}
    gridSnap: null,      // 221 staging bytes; big diffs = round change
    logLines: [],
    manualLogged: false,
    calib: { x0: 55, dx: 17.1, c0: 4, y0: 50, dy: 18.8, r0: 3 },
    log: function (m) {
      PUP.logLines.push(m);
      try { var el2 = $('pupLog'); if (el2) { el2.value += (el2.value ? '\n' : '') + m; el2.scrollTop = el2.scrollHeight; } } catch (e2) {}
      try { console.log('[pup] ' + m); } catch (e3) {}
    }
  };
  window.BBPowerups = PUP;

  /* ---------- guest access ---------- */
  function ex() { return PUP.ex; }
  function wramB(off) { try { return ex().bb_dbg_wram_byte(off) & 0xff; } catch (e) { return 0; } }
  function wramW(off, v) { try { ex().bb_dbg_wram_set(off, v & 0xff); } catch (e) {} }
  function vrd(w) { try { return ex().bb_dbg_vram_word(w) & 0xffff; } catch (e) { return 0; } }
  function vrw(w, v) { try { ex().bb_dbg_vram_set(w, v & 0xffff); } catch (e) {} }
  function oamW(e2) { try { return ex().bb_dbg_oam_word(e2) & 0xffff; } catch (e) { return 0; } }
  function mapBase() { try { return ex().bb_dbg_bg2map() & 0x7fff; } catch (e) { return 0x4000; } }

  var G1 = 0x1a0c0;
  function stageTile(r, c) { return wramB(G1 + r * 0x40 + c * 2); }
  function mapIdx(r, c) { return (r + 3) * 32 + c; }
  function mapWord(r, c) { return vrd(mapBase() + mapIdx(r, c)); }
  function p1xy() {
    var ox = 0, oy = 0, n = 0;
    for (var e = 72; e <= 73; e++) {
      var w0 = oamW(e * 2);
      ox += w0 & 0xff; oy += (w0 >> 8) & 0xff; n++;
    }
    return n ? { x: ox / n, y: oy / n } : null;
  }
  function p1cell() {
    var p = p1xy();
    if (!p) return null;
    var c = Math.round((p.x - PUP.calib.x0) / PUP.calib.dx + PUP.calib.c0);
    var r = Math.round((p.y - PUP.calib.y0) / PUP.calib.dy + PUP.calib.r0);
    if (r < 0 || r > 12 || c < 0 || c > 16) return null;
    return { r: r, c: c };
  }
  var GRID_N = 13 * 17;
  function gridBytes() {
    var a = new Array(GRID_N), i = 0, r, c;
    for (r = 0; r < 13; r++) for (c = 0; c < 17; c++, i++) a[i] = wramB(G1 + r * 0x40 + c * 2);
    return a;
  }

  /* ---------- stock observe ---------- */
  // Returns [{r,c,map}] for every staging-0x00 cell (item present).
  function scanItems() {
    var out = [], r, c;
    if (!ex()) return out;
    for (r = 0; r < 13; r++) for (c = 0; c < 17; c++) {
      if (wramB(G1 + r * 0x40 + c * 2) === 0x00) out.push({ r: r, c: c, map: mapWord(r, c) });
    }
    return out;
  }
  function checkRound() {
    // Big staging diffs (>8 cells) = round rebuild (or scoreboard/fade between
    // rounds); own writes (spawn/collect = 1-2 cells) never trip it. Snapshots
    // resync every call so small diffs can't accumulate into a false event.
    // Same-stage back-to-back rounds with identical staging may read diff 0
    // and be MISSED (scoreboard/fade intermediate usually still trips it).
    var cur = gridBytes(), i, diff = 0;
    if (!PUP.gridSnap) { PUP.gridSnap = cur; return; } // silent init
    for (i = 0; i < GRID_N; i++) if (PUP.gridSnap[i] !== cur[i]) { diff++; PUP.gridSnap[i] = cur[i]; }
    if (diff > 8) {
      PUP.seen = {};
      PUP.log('round change (' + diff + ' cells), seen-set cleared');
      replantCustoms();
    }
  }
  PUP.forceRound = function () {
    PUP.gridSnap = gridBytes();
    PUP.seen = {};
    PUP.log('round change (forced), seen-set cleared');
    replantCustoms();
  };
  function watchStock(prev, cur) {
    // prev/cur: maps 'r,c'->mapWord. Any vanished staging-00 cell = item gone
    // (natural items render 1600, customs/mimics render game-derived 1c00-ish;
    // staging 00 IS the item marker either way, so no art check here).
    var pc = p1cell();
    for (var k in prev) {
      if (!(k in cur) && !PUP.seen['s' + k]) {
        PUP.seen['s' + k] = true;
        PUP.log('stock collect @cell(' + k + ')' + (pc ? ' p1=(' + pc.r + ',' + pc.c + ')' : ''));
      }
    }
  }

  /* ---------- custom items (staging 00 + map word, both) ---------- */
  // word: full BG2 map word to render (default 0x1600 bomb-icon tile 0/pal 5).
  // Spots are round-persistent: replanted on round change even if collected.
  function spawnCustom(r, c, opt) {
    opt = opt || {};
    var word = (opt.word !== undefined) ? opt.word : 0x1600;
    try { wramW(G1 + r * 0x40 + c * 2, 0x00); } catch (e) {}
    try { vrw(mapBase() + mapIdx(r, c), word & 0xffff); } catch (e2) {}
    PUP.customs[r + ',' + c] = { word: word & 0xffff, effect: opt.effect || 'bomb', label: opt.label || 'custom' };
    PUP.log('custom spawned @(' + r + ',' + c + ') effect=' + PUP.customs[r + ',' + c].effect);
  }
  function clearCustom(r, c) { delete PUP.customs[r + ',' + c]; }
  function replantCustoms() {
    // Rewrite ONLY cells whose staging-00 marker is gone (round reset, blast).
    // While the marker holds the game's own render stands (no write race).
    for (var k in PUP.customs) {
      if (PUP.seen['c' + k]) continue; // collected this round: stay collected
      var parts = k.split(','), r = +parts[0], c = +parts[1];
      if (wramB(G1 + r * 0x40 + c * 2) === 0x00) continue;
      try { wramW(G1 + r * 0x40 + c * 2, 0x00); } catch (e) {}
      try { vrw(mapBase() + mapIdx(r, c), PUP.customs[k].word); } catch (e2) {}
    }
  }
  // Effect ids: 'bomb' VERIFIED (0x80f1+1). Others TBD (no fake effects).
  function applyEffect(id) {
    if (id === 'bomb') {
      var v = 0, i;
      try { v = ex().bb_dbg_wram_byte(0x80f1) & 0xff; } catch (e) {}
      try { ex().bb_dbg_wram_set(0x80f1, v + 1); } catch (e2) {}
      PUP.log('effect bomb: 0x80f1 ' + v + '->' + (v + 1));
      return true;
    }
    PUP.log('effect ' + id + ': TBD (unverified, not applied)');
    return false;
  }
  function checkCustoms() {
    var pc = p1cell();
    if (!pc) return;
    var k = pc.r + ',' + pc.c, cu = PUP.customs[k];
    if (cu && !PUP.seen['c' + k]) {
      PUP.seen['c' + k] = true;
      PUP.seen['s' + k] = true; // claim it: not a stock-vanish event
      try { wramW(G1 + pc.r * 0x40 + pc.c * 2, 0x08); } catch (e) {}
      try { vrw(mapBase() + mapIdx(pc.r, pc.c), 0x1808); } catch (e2) {}
      PUP.log('custom collect @(' + k + ') ' + cu.label);
      applyEffect(cu.effect);
    }
  }

  /* ---------- per-frame ---------- */
  var lastItems = {}, tick = 0;
  function afterFrame() {
    if (!PUP.on || !ex()) return;
    try {
      tick++;
      checkRound();
      if (tick % 6 === 0) {
        var items = scanItems(), i;
        if (items.length > 8) {
          // transition artifact (scoreboard/fade/scratch grids show dozens of
          // transient 00-cells): ignore this scan AND the next two; do NOT
          // learn the storm as lastItems (prevents ~200 bogus collect logs).
          PUP.hold = 2; lastItems = {};
        } else if (PUP.hold > 0) {
          PUP.hold--; lastItems = {};
        } else {
          var cur = {};
          for (i = 0; i < items.length; i++) cur[items[i].r + ',' + items[i].c] = items[i].map;
          watchStock(lastItems, cur);
          lastItems = cur;
          replantCustoms();
          checkCustoms();
        }
      }
    } catch (e) {}
  }
  PUP.afterFrame = afterFrame;
  function tryWrap() {
    if (PUP.wrapped) return;
    // 1. direct exports patch (fails: wasm exports are non-writable)
    try {
      var live = (window.BB && PUP.ex !== window.BB.ex) ? window.BB.ex : PUP.ex;
      if (live && live.bb_run_frame) {
        PUP.ex = live;
        var orig = live.bb_run_frame.bind(live);
        var probe = function () { var r = orig(); try { afterFrame(); } catch (e) {} return r; };
        try { live.bb_run_frame = probe; } catch (e) {}
        if (live.bb_run_frame === probe) {
          PUP.wrapped = true; PUP.mode = 'direct';
          PUP.log('hooked bb_run_frame (direct patch)');
          return;
        }
      }
    } catch (e) {}
    // 2. shell hook bus (bb_shell runs BBFrameHooks per emulated frame)
    try {
      var bus = window.BBFrameHooks;
      if (bus && bus.indexOf(afterFrame) < 0) {
        bus.push(afterFrame);
        if (!PUP.ex && window.BB) PUP.ex = window.BB.ex;
        PUP.wrapped = true; PUP.mode = 'bus';
        PUP.log('hooked via BBFrameHooks bus (exports non-writable)');
        return;
      }
      if (bus) {
        if (!PUP.ex && window.BB) PUP.ex = window.BB.ex;
        PUP.wrapped = true; PUP.mode = 'bus';
        return;
      }
    } catch (e2) {}
    // 3. manual tick: driver calls PUP.afterFrame() after each frame
    if (!PUP.manualLogged) { PUP.manualLogged = true; PUP.log('MANUAL tick mode (call PUP.afterFrame() per frame)'); }
    PUP.mode = 'manual';
  }
  try { setInterval(tryWrap, 500); } catch (e) {}
  try { setInterval(function () { if (PUP.on && ex() && !PUP.wrapped) tryWrap(); }, 2000); } catch (e2) {}

  /* ---------- dev UI ---------- */
  function census() {
    var items = scanItems();
    PUP.log('census: ' + items.length + ' item(s): ' + items.map(function (it) {
      return '(' + it.r + ',' + it.c + '):' + ('0000' + it.map.toString(16)).slice(-4);
    }).join(' '));
    return items;
  }
  PUP.scan = scanItems; PUP.census = census;
  PUP.spawnCustom = spawnCustom; PUP.clearCustom = clearCustom;
  PUP.applyEffect = applyEffect; PUP.p1cell = p1cell;
  PUP.candRead = function (a) { return wramB(a); };
  PUP.candWrite = function (a, v) { wramW(a, v); PUP.log('cand write ' + a.toString(16) + '=' + v); };

  /* ---------- dev UI wiring (self-attaches; safe before DOM/BB exist) ---------- */
  var wired = false;
  function wireUI() {
    if (wired) return;
    try {
      var b1 = $('pupCensusBtn'); if (!b1) return;
      wired = true;
      b1.onclick = function () { census(); };
      $('pupSpawnBtn').onclick = function () {
        var r = +$('pupRow').value || 0, c = +$('pupCol').value || 0;
        var w = parseInt(($('pupWord').value || '1600'), 16);
        spawnCustom(r, c, { word: w, effect: $('pupEffect').value, label: 'dev' });
      };
      $('pupBombBtn').onclick = function () { applyEffect('bomb'); };
      $('pupCandReadBtn').onclick = function () {
        var a = parseInt(($('pupCandAddr').value || '80f1'), 16);
        PUP.log('cand [' + a.toString(16) + '] = ' + wramB(a));
      };
      $('pupCandWriteBtn').onclick = function () {
        var a = parseInt(($('pupCandAddr').value || '80f1'), 16);
        var v = parseInt(($('pupCandVal').value || '2'), 10);
        PUP.candWrite(a, v);
      };
      $('pupClearBtn').onclick = function () {
        try { $('pupLog').value = ''; } catch (e) {}
        PUP.logLines = [];
      };
      PUP.log('powerups UI wired (stage-5 fixed: (7,14)=bomb item; 0x80f1=count)');
    } catch (e) {}
  }
  try { setInterval(wireUI, 500); } catch (e) {}
})();
