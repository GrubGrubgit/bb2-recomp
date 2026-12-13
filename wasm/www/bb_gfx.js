/* BB2 custom graphics (Item 7): in-page tile/palette/costume editor + packs.
 * Shell-only: uses live bb_dbg_vram/cgram/oam exports. No wasm rebuild.
 * - Tile browser: BG CHR (word 0x0000, 640 tiles), OBJ CHR (0x6000, 208),
 *   BG3 CHR (0x5000, 192). Click a tile to edit its 64 pixels.
 * - Palette editor: BG pals 0-7, OBJ pals 8-15 (P1-P4 = 8-11).
 * - Costumes: per-player CGRAM palette override, reapplied every frame.
 * - Powerups/items: OBJ tile slots + bomb (BG 2/6) + fire (BG 0x62-0x6C)
 *   quick-picks; free CHR slots for brand-new art (BG 0x280+, OBJ 208+).
 * - Stage packs: named {stage, tiles, pals, map} in localStorage, JSON
 *   export/import, auto-applied every frame after bb_run_frame.
 * Wraps ex.bb_run_frame once BB.ex appears (zero shell edits needed).
 */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  var BBG = {
    ex: null, wrapped: false,
    group: 'bg', tile: 8, pal: 6, px: new Array(64).fill(0),
    baseOf: { bg: 0x0000, obj: 0x6000, bg3: 0x5000 },
    countOf: { bg: 640, obj: 208, bg3: 192 },
    freeHint: { bg: 0x280, obj: 208, bg3: 160 },
    activePack: null, packs: [],
    costume: [null, null, null, null], costumeOn: [false, false, false, false],
    log: function (m) {
      try { var el = $('gfxLog'); if (el) { el.value += (el.value ? '\n' : '') + m; el.scrollTop = el.scrollHeight; } } catch (e) {}
      try { console.log('[gfx] ' + m); } catch (e2) {}
    }
  };
  window.BBGfx = BBG;

  /* ---------- low-level guest access ---------- */
  function ex() { return BBG.ex; }
  function vrd(w) { try { return ex().bb_dbg_vram_word(w) & 0xffff; } catch (e) { return 0; } }
  function vrw(w, v) { try { ex().bb_dbg_vram_set(w, v & 0xffff); } catch (e) {} }
  function cgr(i) { try { return ex().bb_dbg_cgram_word(i) & 0x7fff; } catch (e) { return 0; } }
  function cgw(i, v) { try { ex().bb_dbg_cgram_set(i, v & 0x7fff); } catch (e) {} }
  function wramB(off) { try { return ex().bb_dbg_wram_byte(off) & 0xff; } catch (e) { return 0; } }
  function snesToHtml(v) {
    var r = (v & 31), g = (v >> 5) & 31, b = (v >> 10) & 31;
    function c(x) { x = Math.round(x * 255 / 31); return (x < 16 ? '0' : '') + x.toString(16); }
    return '#' + c(r) + c(g) + c(b);
  }
  function htmlToSnes(h) {
    var r = parseInt(h.slice(1, 3), 16) * 31 / 255,
        g = parseInt(h.slice(3, 5), 16) * 31 / 255,
        b = parseInt(h.slice(5, 7), 16) * 31 / 255;
    return (Math.round(r) | (Math.round(g) << 5) | (Math.round(b) << 10)) & 0x7fff;
  }
  /* SNES 4bpp 8x8: tile base word B (16 words). row y: lo word B+y
   * (plane0 low byte, plane1 high byte), hi word B+8+y (planes 2,3). */
  function tileRead(base, t) {
    var B = base + t * 16, px = new Array(64);
    for (var y = 0; y < 8; y++) {
      var w0 = vrd(B + y), w1 = vrd(B + 8 + y);
      var b0 = w0 & 255, b1 = (w0 >> 8) & 255, b2 = w1 & 255, b3 = (w1 >> 8) & 255;
      for (var x = 0; x < 8; x++) {
        var bit = 7 - x;
        px[y * 8 + x] = ((b0 >> bit) & 1) | (((b1 >> bit) & 1) << 1) |
                        (((b2 >> bit) & 1) << 2) | (((b3 >> bit) & 1) << 3);
      }
    }
    return px;
  }
  function tileWrite(base, t, px) {
    var B = base + t * 16;
    for (var y = 0; y < 8; y++) {
      var b0 = 0, b1 = 0, b2 = 0, b3 = 0;
      for (var x = 0; x < 8; x++) {
        var v = px[y * 8 + x] & 15, bit = 7 - x;
        if (v & 1) b0 |= (1 << bit);
        if (v & 2) b1 |= (1 << bit);
        if (v & 4) b2 |= (1 << bit);
        if (v & 8) b3 |= (1 << bit);
      }
      vrw(B + y, b0 | (b1 << 8));
      vrw(B + 8 + y, b2 | (b3 << 8));
    }
  }

  /* ---------- frame hook: reapply active pack + costumes ---------- */
  function afterFrame() {
    var p = BBG.activePack, i;
    if (!ex()) return;
    try {
      if (p) {
        if (p.tiles) {
          if (p.tiles.bg) for (var tb in p.tiles.bg) tileWrite(0x0000, +tb, p.tiles.bg[tb]);
          if (p.tiles.obj) for (var to in p.tiles.obj) tileWrite(0x6000, +to, p.tiles.obj[to]);
          if (p.tiles.bg3) for (var t3 in p.tiles.bg3) tileWrite(0x5000, +t3, p.tiles.bg3[t3]);
        }
        if (p.pals) for (var pi in p.pals) {
          var arr = p.pals[pi], k;
          for (k = 0; k < 16 && k < arr.length; k++) cgw(+pi * 16 + k, arr[k]);
        }
        if (p.map) for (var mw in p.map) vrw(+mw, p.map[mw]);
      }
      for (i = 0; i < 4; i++) {
        if (BBG.costumeOn[i] && BBG.costume[i]) {
          var c = BBG.costume[i];
          for (var s = 0; s < 16; s++) cgw(128 + i * 16 + s, c[s]);
        }
      }
    } catch (e) {}
  }
  function tryWrap() {
    if (BBG.wrapped) return;
    try {
      var live = (window.BB && BBG.ex !== window.BB.ex) ? window.BB.ex : BBG.ex;
      if (!live || !live.bb_run_frame) return;
      BBG.ex = live;
      var orig = live.bb_run_frame.bind(live);
      live.bb_run_frame = function () { var r = orig(); try { afterFrame(); } catch (e) {} return r; };
      BBG.wrapped = true;
      BBG.log('hooked bb_run_frame (per-frame pack/costume apply on)');
    } catch (e) {}
  }
  setInterval(tryWrap, 500);

  /* ---------- sheet browser ---------- */
  function drawSheet(canvasId, base, nTiles, cols) {
    var cv = $(canvasId);
    if (!cv) return;
    cv.width = cols * 8; cv.height = Math.ceil(nTiles / cols) * 8;
    var cx = cv.getContext('2d');
    var img = cx.createImageData(cv.width, cv.height);
    // Grayscale structure view; true colors appear in the pixel editor.
    for (var t = 0; t < nTiles; t++) {
      var px = tileRead(base, t);
      var tc = t % cols, tr = (t / cols) | 0;
      for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
        var v = px[y * 8 + x], g = v * 17;
        var o = (((tr * 8 + y) * cv.width) + (tc * 8 + x)) * 4;
        img.data[o] = g; img.data[o + 1] = g; img.data[o + 2] = g; img.data[o + 3] = 255;
      }
    }
    cx.putImageData(img, 0, 0);
    cv.onclick = function (ev) {
      if (!ex()) { BBG.log('boot the game first'); return; }
      var r = cv.getBoundingClientRect();
      var sx = (ev.clientX - r.left) * cv.width / r.width,
          sy = (ev.clientY - r.top) * cv.height / r.height;
      var t2 = (((sy / 8) | 0) * cols) + ((sx / 8) | 0);
      if (t2 >= 0 && t2 < nTiles) selectTile(t2);
    };
  }
  function drawSheets() {
    if (!ex()) { BBG.log('boot the game first (sheets need live VRAM)'); return; }
    drawSheet('gfxSheetBg', 0x0000, 640, 32);
    drawSheet('gfxSheetObj', 0x6000, 208, 16);
    drawSheet('gfxSheetBg3', 0x5000, 192, 16);
    BBG.log('sheets drawn (bg/obj/bg3)');
  }

  /* ---------- pixel editor ---------- */
  function palColors() {
    var out = [];
    // palettes: bg group uses pal BBG.pal (0-7); obj uses 8-15 mapped from same index
    var p = BBG.group === 'obj' ? 8 + (BBG.pal % 8) : BBG.pal % 8;
    for (var i = 0; i < 16; i++) out.push(cgr(p * 16 + i));
    return { idx: p, colors: out };
  }
  function selectTile(t) {
    BBG.tile = t;
    BBG.px = tileRead(BBG.baseOf[BBG.group], t);
    drawEditor();
    var ti = $('gfxTileInfo');
    if (ti) ti.textContent = BBG.group + ' tile ' + t + ' (0x' + t.toString(16) + ')';
    recordPackTile();
  }
  function drawEditor() {
    var cv = $('gfxTileEd');
    if (!cv) return;
    var S = 16;
    cv.width = 128; cv.height = 128;
    var cx = cv.getContext('2d');
    var pc = palColors();
    for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
      cx.fillStyle = snesToHtml(pc.colors[BBG.px[y * 8 + x] & 15]);
      cx.fillRect(x * S, y * S, S, S);
    }
    cx.strokeStyle = '#888';
    for (var g = 0; g <= 8; g++) {
      cx.beginPath(); cx.moveTo(g * S, 0); cx.lineTo(g * S, 128); cx.stroke();
      cx.beginPath(); cx.moveTo(0, g * S); cx.lineTo(128, g * S); cx.stroke();
    }
    var pr = $('gfxPalRow');
    if (pr) {
      pr.innerHTML = '';
      for (var i = 0; i < 16; i++) {
        (function (ci) {
          var d = document.createElement('div');
          d.style.cssText = 'width:22px;height:22px;border:2px solid ' +
            (ci === BBG.pal % 16 ? '#fff' : '#444') + ';background:' + snesToHtml(pc.colors[ci]) +
            ';cursor:pointer;display:inline-block;margin:1px;';
          d.title = 'color ' + ci + ' ' + snesToHtml(pc.colors[ci]);
          d.onclick = function () { BBG.pen = ci; drawEditor(); };
          pr.appendChild(d);
        })(i);
      }
    }
    var pi = $('gfxPalInfo');
    if (pi) pi.textContent = 'palette ' + pc.idx + ' (cgram ' + (pc.idx * 16) + '..' + (pc.idx * 16 + 15) + ')';
  }
  function editorClick(ev, erase) {
    if (!ex()) { BBG.log('boot first'); return; }
    var cv = $('gfxTileEd'), r = cv.getBoundingClientRect();
    var x = (((ev.clientX - r.left) * 128 / r.width) / 16) | 0,
        y = (((ev.clientY - r.top) * 128 / r.height) / 16) | 0;
    if (x < 0 || x > 7 || y < 0 || y > 7) return;
    BBG.px[y * 8 + x] = erase ? 0 : (BBG.pen || 0);
    tileWrite(BBG.baseOf[BBG.group], BBG.tile, BBG.px);
    recordPackTile();
    drawEditor();
  }
  function recordPackTile() {
    if (!BBG.activePack) return;
    var p = BBG.activePack;
    p.tiles = p.tiles || {};
    p.tiles[BBG.group] = p.tiles[BBG.group] || {};
    p.tiles[BBG.group][BBG.tile] = BBG.px.slice();
  }

  /* ---------- map census + canvas picker ---------- */
  function mapBase() { try { return ex().bb_dbg_bg2map() & 0x7fff; } catch (e) { return 0x4000; } }
  function mapCensus() {
    if (!ex()) { BBG.log('boot first'); return; }
    var base = mapBase(), counts = {};
    for (var k = 0; k < 0x400; k++) {
      var w = vrd(base + k), t = w & 0x3ff;
      counts[t] = (counts[t] || 0) + 1;
    }
    var arr = Object.keys(counts).map(function (t) { return [+t, counts[t]]; });
    arr.sort(function (a, b) { return b[1] - a[1]; });
    var el = $('gfxCensusList');
    if (el) {
      el.innerHTML = '';
      arr.slice(0, 24).forEach(function (e2) {
        var b = document.createElement('button');
        b.className = 'bbBtn sm';
        b.textContent = 't' + e2[0] + ' x' + e2[1];
        b.onclick = function () {
          BBG.group = 'bg';
          var gs = $('gfxGroup');
          if (gs) gs.value = 'bg';
          selectTile(e2[0]);
        };
        el.appendChild(b);
        el.appendChild(document.createTextNode(' '));
      });
    }
    BBG.log('census: top tile ' + arr[0][0] + ' x' + arr[0][1] + ' (click a tile to edit)');
  }
  function canvasPick() {
    if (!ex()) { BBG.log('boot first'); return; }
    BBG.log('click the game canvas to pick its BG tile…');
    var cv = $('game');
    function h(ev) {
      cv.removeEventListener('click', h);
      var r = cv.getBoundingClientRect();
      var x = (ev.clientX - r.left) * 256 / r.width,
          y = (ev.clientY - r.top) * 224 / r.height;
      var hs = 0, vs = 0;
      try { hs = ex().bb_dbg_hscroll(1); vs = ex().bb_dbg_vscroll(1); } catch (e) {}
      var col = (((x + hs) | 0) & 255) >> 3, row = (((y + vs) | 0) & 255) >> 3;
      var w = vrd(mapBase() + row * 32 + col);
      var t = w & 0x3ff, p = (w >> 10) & 7;
      BBG.group = 'bg';
      var gs = $('gfxGroup');
      if (gs) gs.value = 'bg';
      BBG.pal = p;
      var ps = $('gfxPalSel');
      if (ps) ps.value = String(p);
      selectTile(t);
      BBG.pickCell = row * 32 + col;
      BBG.log('picked cell r' + row + ' c' + col + ' -> tile ' + t + ' pal ' + p);
    }
    cv.addEventListener('click', h);
  }
  function repointCell() {
    if (!ex()) return;
    if (BBG.pickCell === undefined) { BBG.log('pick a canvas cell first'); return; }
    var base = mapBase(), idx = base + BBG.pickCell;
    var old = vrd(idx);
    var nw = (old & 0xfc00) | (BBG.tile & 0x3ff);
    vrw(idx, nw);
    if (!BBG.activePack) { BBG.log('no active pack: live-only (not saved)'); return; }
    BBG.activePack.map = BBG.activePack.map || {};
    BBG.activePack.map[idx] = nw;
    BBG.log('cell now points at tile ' + BBG.tile + ' (saved in pack)');
  }

  /* ---------- palette editor ---------- */
  function drawPalEditor() {
    var pe = $('gfxPalEd');
    if (!pe) return;
    pe.innerHTML = '';
    var p = BBG.group === 'obj' ? 8 + (BBG.pal % 8) : BBG.pal % 8;
    for (var i = 0; i < 16; i++) {
      (function (ci) {
        var cur = cgr(p * 16 + ci);
        var lab = document.createElement('span');
        lab.textContent = ci + ':';
        lab.style.cssText = 'font-size:11px;margin-left:4px;';
        var inp = document.createElement('input');
        inp.type = 'color';
        inp.value = snesToHtml(cur);
        inp.oninput = function () {
          var v = htmlToSnes(inp.value);
          cgw(p * 16 + ci, v);
          recordPackPal(p, ci, v);
          drawEditor();
        };
        pe.appendChild(lab); pe.appendChild(inp);
      })(i);
    }
  }
  function recordPackPal(p, ci, v) {
    if (!BBG.activePack) return;
    var pk = BBG.activePack;
    pk.pals = pk.pals || {};
    if (!pk.pals[p]) {
      pk.pals[p] = [];
      for (var k = 0; k < 16; k++) pk.pals[p].push(cgr(p * 16 + k));
    }
    pk.pals[p][ci] = v;
  }

  /* ---------- costumes ---------- */
  function costumeCapture(i) {
    if (!ex()) { BBG.log('boot first'); return; }
    var c = [];
    for (var s = 0; s < 16; s++) c.push(cgr(128 + i * 16 + s));
    BBG.costume[i] = c;
    BBG.log('P' + (i + 1) + ' palette captured (obj pal ' + (8 + i) + ')');
  }
  function costumeRandom(i) {
    var c = [];
    for (var s = 0; s < 16; s++) {
      if (s === 0) c.push(0x01a0);
      else c.push((Math.random() * 0x7fff) | 0);
    }
    BBG.costume[i] = c;
    BBG.costumeOn[i] = true;
    var cb = $('gfxCostume' + i);
    if (cb) cb.checked = true;
    BBG.log('P' + (i + 1) + ' randomized (enable = on)');
  }

  /* ---------- packs ---------- */
  function savePacks() {
    try { localStorage.setItem('bbGfxPacks.v1', JSON.stringify(BBG.packs)); } catch (e) {}
  }
  function loadPacks() {
    try {
      var s = localStorage.getItem('bbGfxPacks.v1');
      BBG.packs = s ? JSON.parse(s) : [];
    } catch (e) { BBG.packs = []; }
  }
  function drawPackList() {
    var el = $('gfxPacks');
    if (!el) return;
    el.innerHTML = '';
    BBG.packs.forEach(function (p, i) {
      var row = document.createElement('div');
      row.className = 'row';
      var tag = document.createElement('code');
      var n = (p.tiles ? Object.keys(p.tiles.bg || {}).length + Object.keys(p.tiles.obj || {}).length + Object.keys(p.tiles.bg3 || {}).length : 0);
      tag.textContent = p.name + ' [stage ' + p.stage + '] ' + n + ' tiles' +
        (BBG.activePack === p ? ' (ACTIVE)' : '');
      row.appendChild(tag);
      function btn(t, fn) {
        var b = document.createElement('button');
        b.className = 'bbBtn sm'; b.textContent = t; b.onclick = fn;
        row.appendChild(b); row.appendChild(document.createTextNode(' '));
      }
      btn('use', function () { BBG.activePack = p; BBG.log('active: ' + p.name); drawPackList(); });
      btn('drop', function () { if (BBG.activePack === p) BBG.activePack = null; drawPackList(); });
      btn('del', function () {
        BBG.packs.splice(i, 1); savePacks();
        if (BBG.activePack === p) BBG.activePack = null;
        drawPackList();
      });
      el.appendChild(row);
    });
  }
  function newPack() {
    var nameEl = $('gfxPackName'), stEl = $('gfxPackStage');
    var name = nameEl && nameEl.value ? nameEl.value.slice(0, 40) : 'pack';
    var stage = stEl ? stEl.value : 'any';
    var p = { name: name, stage: stage, tiles: {}, pals: {}, map: {} };
    BBG.packs.push(p); savePacks();
    BBG.activePack = p;
    drawPackList();
    BBG.log('pack "' + name + '" created (edits now record into it)');
  }
  function exportPacks() {
    var blob = new Blob([JSON.stringify(BBG.packs)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'bb2-gfx-packs.json';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  }
  function importPacks(file) {
    var r = new FileReader();
    r.onload = function () {
      try {
        var arr = JSON.parse(r.result);
        if (Array.isArray(arr)) {
          BBG.packs = BBG.packs.concat(arr);
          savePacks(); drawPackList();
          BBG.log('imported ' + arr.length + ' packs');
        } else BBG.log('bad file (need JSON array)');
      } catch (e) { BBG.log('import failed: ' + e.message); }
    };
    r.readAsText(file);
  }

  /* ---------- wire UI ---------- */
  function init() {
    loadPacks();
    var b;
    b = $('gfxDrawSheets'); if (b) b.onclick = drawSheets;
    b = $('gfxCensusBtn'); if (b) b.onclick = mapCensus;
    b = $('gfxPick'); if (b) b.onclick = canvasPick;
    b = $('gfxRepoint'); if (b) b.onclick = repointCell;
    b = $('gfxApplyTile'); if (b) b.onclick = function () {
      if (!ex()) { BBG.log('boot first'); return; }
      tileWrite(BBG.baseOf[BBG.group], BBG.tile, BBG.px);
      recordPackTile();
      BBG.log('tile applied (in pack too if active)');
    };
    b = $('gfxCaptureTile'); if (b) b.onclick = function () {
      if (!ex()) return;
      BBG.px = tileRead(BBG.baseOf[BBG.group], BBG.tile);
      drawEditor();
      BBG.log('tile reloaded from VRAM');
    };
    b = $('gfxFreeSlot'); if (b) b.onclick = function () {
      selectTile(BBG.freeHint[BBG.group]);
      BBG.log('free-space hint slot selected (edit + repoint a cell)');
    };
    var gs = $('gfxGroup');
    if (gs) gs.onchange = function () { BBG.group = gs.value; drawEditor(); };
    var ps = $('gfxPalSel');
    if (ps) ps.onchange = function () { BBG.pal = +ps.value; drawEditor(); drawPalEditor(); };
    var te = $('gfxTileEd');
    if (te) {
      te.addEventListener('click', function (ev) { editorClick(ev, ev.shiftKey); });
      te.addEventListener('contextmenu', function (ev) { ev.preventDefault(); editorClick(ev, true); });
    }
    b = $('gfxNewPack'); if (b) b.onclick = newPack;
    b = $('gfxExport'); if (b) b.onclick = exportPacks;
    var fi = $('gfxImport');
    if (fi) fi.onchange = function () { if (fi.files[0]) importPacks(fi.files[0]); fi.value = ''; };
    for (var i = 0; i < 4; i++) {
      (function (pi2) {
        var bc = $('gfxCostumeCap' + pi2), br = $('gfxCostumeRnd' + pi2), ck = $('gfxCostume' + pi2);
        if (bc) bc.onclick = function () { costumeCapture(pi2); };
        if (br) br.onclick = function () { costumeRandom(pi2); };
        if (ck) ck.onchange = function () { BBG.costumeOn[pi2] = ck.checked; };
      })(i);
    }
    b = $('gfxClearCostumes'); if (b) b.onclick = function () {
      for (var j = 0; j < 4; j++) { BBG.costumeOn[j] = false; var c = $('gfxCostume' + j); if (c) c.checked = false; }
      BBG.log('costumes off (game palettes live again)');
    };
    drawPackList();
    drawEditor();
    drawPalEditor();
    BBG.log('graphics panel ready (boot a ROM to edit live art)');
  }
  if (document.readyState !== 'loading') init();
  else document.addEventListener('DOMContentLoaded', init);
})();
