/* BB2 house shell: loads bb2.wasm, runs frames, presents video + audio, 5-seat input.
 * Shell UI (ported from the SM shell): Play/Dev views, Controls/Audio/Display
 * modals, touch pad, gamepad status, canvas scale, persisted prefs, IndexedDB
 * ROM cache, PWA install wiring, dev log. Engine contract (bb_boot / set_pad /
 * run_frame / video_ptr / audio_read + EX SETUP toggle) is unchanged. */
(function () {
  var EXPECTED_CRC = 0x9c1f11e4;
  var W = 256, H = 224;
  function $(id) { return document.getElementById(id); }
  var canvas = $('game');
  var ctx = canvas.getContext('2d');
  var statusEl = $('status');
  var romInput = $('romInput');
  var bootBtn = $('bootBtn');
  var audioBtn = $('audioBtn');
  var romBytes = null;
  var ex = null, mem8 = null, mem32 = null;
  var running = false;
  var pads = [0, 0, 0, 0, 0];
  var audioCtx = null, audioOn = false, masterGain = null;

  function status(s) { if (statusEl) statusEl.textContent = s; }
  function log(m) {
    try {
      var el = $('logEl');
      if (el) { el.value += (el.value ? '\n' : '') + m; el.scrollTop = el.scrollHeight; }
    } catch (e) {}
    try { console.log('[bb]', m); } catch (e2) {}
  }
  function devInfo() {
    try {
      var ri = $('romInfo');
      if (ri) ri.textContent = romBytes ? (romBytes.length + ' bytes, crc32 ' + ('00000000' + crc32(romBytes).toString(16)).slice(-8)) : 'none';
    } catch (e) {}
    try {
      var wi = $('wasmInfo');
      if (wi) wi.textContent = ex ? 'loaded (bb_boot/bb_run_frame live)' : 'not loaded';
    } catch (e2) {}
    try {
      var mi = $('menuInfo');
      if (mi) {
        if (!ex || !ex.bb_menu_is_open) { mi.textContent = running ? 'running (menu n/a)' : 'not booted'; }
        else {
          var abi = ex.bb_menu_abi ? ex.bb_menu_abi() : '?';
          mi.textContent = 'open=' + ex.bb_menu_is_open() + ' abi=' + abi;
        }
      }
    } catch (e3) {}
  }

  // crc32 (IEEE) for ROM check
  var crcTable = (function () {
    var t = new Uint32Array(256), c, i, k;
    for (i = 0; i < 256; i++) {
      c = i;
      for (k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();
  function crc32(u8) {
    var c = 0xffffffff, i;
    for (i = 0; i < u8.length; i++) c = crcTable[(c ^ u8[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  // ---- tiny IndexedDB ROM cache (local only, never leaves the browser) ----
  var IDB_DB = 'bb2-shell', IDB_STORE = 'kv', IDB_KEY = 'rom';
  function idbOpen() {
    return new Promise(function (res, rej) {
      try {
        var rq = indexedDB.open(IDB_DB, 1);
        rq.onupgradeneeded = function () { try { rq.result.createObjectStore(IDB_STORE); } catch (e) {} };
        rq.onsuccess = function () { res(rq.result); };
        rq.onerror = function () { rej(rq.error || new Error('idb open failed')); };
      } catch (e) { rej(e); }
    });
  }
  function idbSet(key, val) {
    return idbOpen().then(function (db) {
      return new Promise(function (res, rej) {
        try {
          var tx = db.transaction(IDB_STORE, 'readwrite');
          tx.objectStore(IDB_STORE).put(val, key);
          tx.oncomplete = function () { try { db.close(); } catch (e) {} res(); };
          tx.onerror = function () { rej(tx.error || new Error('idb put failed')); };
        } catch (e) { rej(e); }
      });
    });
  }
  function idbGet(key) {
    return idbOpen().then(function (db) {
      return new Promise(function (res, rej) {
        try {
          var tx = db.transaction(IDB_STORE, 'readonly');
          var rq = tx.objectStore(IDB_STORE).get(key);
          rq.onsuccess = function () { try { db.close(); } catch (e) {} res(rq.result || null); };
          rq.onerror = function () { rej(rq.error || new Error('idb get failed')); };
        } catch (e) { rej(e); }
      });
    });
  }
  function idbDel(key) {
    return idbOpen().then(function (db) {
      return new Promise(function (res, rej) {
        try {
          var tx = db.transaction(IDB_STORE, 'readwrite');
          tx.objectStore(IDB_STORE).delete(key);
          tx.oncomplete = function () { try { db.close(); } catch (e) {} res(); };
          tx.onerror = function () { rej(tx.error || new Error('idb del failed')); };
        } catch (e) { rej(e); }
      });
    });
  }

  function validRomFile(f) {
    if (!f) return 'no file picked';
    var n = (f.name || '').toLowerCase();
    if (n && !(/(\.sfc|\.smc|\.bin)$/.test(n))) return '"' + f.name + '" does not look like a ROM (want .sfc/.smc/.bin) — still trying.';
    return null;
  }

  function onRomBytes(bytes, name) {
    romBytes = bytes;
    var crc = crc32(romBytes);
    var hex = ('00000000' + crc.toString(16)).slice(-8);
    if (romBytes.length !== 1048576) {
      status('ROM size ' + romBytes.length + ' (expected 1048576). Trying anyway — crc32=' + hex);
    } else {
      status('ROM ready: ' + name + ' crc32=' + hex + (crc === EXPECTED_CRC ? ' (match)' : ' (WARNING: expected 9c1f11e4)'));
    }
    log('rom: ' + name + ' ' + romBytes.length + ' bytes crc32=' + hex);
    bootBtn.disabled = false;
    devInfo();
    try { idbSet(IDB_KEY, romBytes).then(function () { log('rom cached in IndexedDB'); }).catch(function (e) { log('cache note: ' + (e && e.message || e)); }); } catch (e) {}
  }

  romInput.addEventListener('change', function () {
    var f = romInput.files[0];
    if (!f) return;
    var warn = validRomFile(f);
    if (warn) { status(warn); log(warn); }
    else status('Reading ' + f.name + '…');
    var r = new FileReader();
    r.onload = function () { onRomBytes(new Uint8Array(r.result), f.name); };
    r.readAsArrayBuffer(f);
  });

  var loadCachedBtn = $('loadCachedBtn');
  if (loadCachedBtn) loadCachedBtn.addEventListener('click', function () {
    status('Loading cached ROM…');
    idbGet(IDB_KEY).then(function (c) {
      if (!c || c.length < 0x100000) { status('no cached ROM found — drop a ROM file'); return; }
      var u8 = c instanceof Uint8Array ? c : new Uint8Array(c);
      onRomBytes(u8, 'IndexedDB-cache');
    }).catch(function (e) { status('cache error: ' + (e && e.message || e)); });
  });
  var wipeBtn = $('wipeBtn');
  if (wipeBtn) wipeBtn.addEventListener('click', function () {
    idbDel(IDB_KEY).then(function () { log('IndexedDB cache wiped.'); status('Cache wiped — drop a ROM to reload.'); })
      .catch(function (e) { status('wipe error: ' + (e && e.message || e)); });
  });
  // Drag-drop ROM onto the wrap.
  try {
    var wrap = $('wrap');
    if (wrap) {
      wrap.addEventListener('dragover', function (e) { e.preventDefault(); });
      wrap.addEventListener('drop', function (e) {
        e.preventDefault();
        var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (!f) return;
        var warn = validRomFile(f);
        status(warn || ('Reading ' + f.name + '…'));
        var r = new FileReader();
        r.onload = function () { onRomBytes(new Uint8Array(r.result), f.name); };
        r.readAsArrayBuffer(f);
      });
    }
  } catch (e) {}
  // If a cached ROM exists, say so up front.
  try {
    idbGet(IDB_KEY).then(function (c) {
      if (c && c.length >= 0x100000 && !romBytes) status('Cached ROM found — tap load cached or drop a file.');
    }).catch(function () {});
  } catch (e) {}

  // P1 keyboard
  var keyMap = {
    ArrowUp: 0x10, ArrowDown: 0x20, ArrowLeft: 0x40, ArrowRight: 0x80,
    z: 0x01, Z: 0x01,           // B
    x: 0x100, X: 0x100,         // A (bomb)
    a: 0x02, A: 0x02,           // Y
    s: 0x200, S: 0x200,         // X button
    q: 0x400, Q: 0x400,         // L
    w: 0x800, W: 0x800,         // R
    Shift: 0x04, Enter: 0x08
  };
  var held = {};
  window.addEventListener('keydown', function (e) {
    if (e.key in keyMap) { held[e.key] = true; e.preventDefault(); }
  });
  window.addEventListener('keyup', function (e) { delete held[e.key]; });

  function readKeyboardP1() {
    var w = 0, k;
    for (k in held) w |= keyMap[k] || 0;
    return w & 0xfff;
  }

  // ---- touch pad (P1 bits, merged with keyboard + gamepad 1) ----
  var TOUCH_BITS = { up: 0x10, down: 0x20, left: 0x40, right: 0x80, b: 0x01, a: 0x100, y: 0x02, x: 0x200, l: 0x400, r: 0x800, select: 0x04, start: 0x08 };
  var touchMask = 0;
  function loadNum(k, d) { try { var v = parseFloat(localStorage.getItem(k)); return Number.isFinite(v) ? v : d; } catch (e) { return d; } }

  // Gamepads: standard mapping, gamepad i drives seat i (5 seats, multitap on port 2).
  // Buttons plus left-stick axes (deadzone 0.35) so stick-first controllers work.
  function readGamepads() {
    var out = [0, 0, 0, 0, 0];
    var gps = [];
    try { gps = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) {}
    for (var i = 0; i < 5; i++) {
      var gp = gps[i];
      if (!gp || !gp.connected) continue;
      var w = 0;
      var b = gp.buttons || [];
      function pb(n) { return b[n] && b[n].pressed; }
      if (pb(1)) w |= 0x01;   // B
      if (pb(0)) w |= 0x100;  // A
      if (pb(3)) w |= 0x02;   // Y
      if (pb(2)) w |= 0x200;  // X button
      if (pb(8)) w |= 0x04;   // Select
      if (pb(9)) w |= 0x08;   // Start
      if (pb(12)) w |= 0x10;  // Up
      if (pb(13)) w |= 0x20;  // Down
      if (pb(14)) w |= 0x40;  // Left
      if (pb(15)) w |= 0x80;  // Right
      if (pb(4)) w |= 0x400;  // L
      if (pb(5)) w |= 0x800;  // R
      try {
        var ax = gp.axes || [];
        if (ax.length >= 2) {
          if (ax[0] < -0.35) w |= 0x40;
          else if (ax[0] > 0.35) w |= 0x80;
          if (ax[1] < -0.35) w |= 0x10;
          else if (ax[1] > 0.35) w |= 0x20;
        }
      } catch (axe) {}
      out[i] = w & 0xfff;
    }
    return out;
  }

  function refreshPads() {
    for (var i = 0; i < 5; i++) {
      var el = document.getElementById('pad' + i);
      if (el) el.className = pads[i] ? 'on' : '';
    }
  }
  function refreshPadList() {
    var padsEl = $('padsEl');
    var gps0 = [];
    try { gps0 = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e0) {}
    try {
      for (var s = 0; s < 5; s++) {
        var el = document.getElementById('pad' + s);
        if (!el) continue;
        var gg = gps0[s];
        var tag = (gg && gg.connected) ? '[' + s + ']' : '-';
        el.textContent = 'P' + (s + 1) + ' ' + (s === 0 ? 'kb/tch/' + tag : tag);
      }
    } catch (e2) {}
    if (!padsEl) return;
    try {
      var gps = gps0;
      var names = [];
      for (var i = 0; i < gps.length; i++) {
        var g = gps[i];
        if (g && g.connected) names.push('[' + i + '] ' + String(g.id).slice(0, 44));
      }
      padsEl.textContent = names.length ? names.join(' · ') : 'no gamepad detected — press any button and rescan';
    } catch (e) { padsEl.textContent = 'gamepad API unavailable'; }
  }


  function refreshMem() {
    if (!ex || !ex.memory) return;
    mem8 = new Uint8Array(ex.memory.buffer);
    mem32 = new Uint32Array(ex.memory.buffer);
  }

  async function loadWasmInstance() {
    if (!romBytes) return -9;
    status('Loading bb2.wasm…');
    var wasmBuf;
    try {
      var resp = await fetch('src/bb2.wasm');
      wasmBuf = await resp.arrayBuffer();
    } catch (e) {
      status('Failed to fetch bb2.wasm: ' + e);
      return -2;
    }
    var mod = new WebAssembly.Module(wasmBuf);
    var imports = WebAssembly.Module.imports(mod);
    // Same stub table as proven headless harness (32 imports).
    var sigToType = { 0: 0, 1: 1, 3: 3, 4: 4, 6: 6, 7: 7, 10: 10, 13: 13, 14: 14, 17: 17, 19: 19, 20: 20, 21: 21, 22: 22 };
    var typeResult = { 0: 0, 1: 0, 3: 1, 4: 0, 6: 1, 7: 0, 10: 0, 13: 1, 14: 0, 17: 2, 19: 1, 20: 2, 21: 0, 22: 0 };
    var importSigs = [0, 4, 1, 1, 0, 0, 0, 10, 19, 1, 4, 4, 4, 17, 6, 4, 4, 4, 0, 4, 7, 20, 20, 13, 19, 4, 4, 14, 4, 21, 4, 22, 0, 3, 0, 6, 7, 0];
    var env = {};
    imports.filter(function (i) { return i.kind === 'function'; }).forEach(function (imp, idx) {
      var sig = importSigs[idx];
      var res = (sig !== undefined) ? typeResult[sigToType[sig]] : 0;
      var nm = imp.name;
      env[nm] = function () {
        if (nm === 'snes_runahead_active' || nm === 'recomp_worker_busy') return 0;
        if (res === 2) return 0n;
        return 0;
      };
    });
    var inst = new WebAssembly.Instance(mod, { env: env });
    ex = inst.exports;
    if (ex.__wasm_call_ctors) ex.__wasm_call_ctors();
    refreshMem();
    var romPtr = ex.malloc(romBytes.length + 64);
    refreshMem();
    mem8.set(romBytes, romPtr);
    var rc = ex.bb_boot(romPtr, romBytes.length);
    log('bb_boot rc=' + rc);
    try { if (window.BBNet) BBNet.init(ex); } catch (e) {}
    return rc;
  }
  function startLoopOnce() {
    if (running) return;
    running = true;
    var img = ctx.createImageData(W, H);
    var last = performance.now(), acc = 0;
    function frame(now) {
      if (!running) return;
      requestAnimationFrame(frame);
      var dt = now - last; last = now;
      acc += dt;
      // step at 60Hz (allow catch-up, max 3 steps)
      var steps = 0;
      while (acc >= 1000 / 60 && steps < 3) {
        if (window.BBNetHold) { acc = 0; break; }
        var gpPads = readGamepads();
        pads[0] = (readKeyboardP1() | touchMask | (gpPads[0] || 0)) & 0xfff;
        for (var s = 1; s < 5; s++) pads[s] = gpPads[s] || 0;
        if (window.BBNet && BBNet.active && BBNet.ex) {
          try {
            var lp = pads[BBNet.mySeat] || 0;
            if (BBNet.mode === 'loopback') {
              // loopback: drive all seats locally; remote seats use scripted pattern
              var all = pads.slice();
              BBNet.step(0, all);
            } else { BBNet.step(lp, pads.slice()); }
            try { BBNet.sendInput(BBNet.frame, lp); } catch (e) {}
          } catch (e) { for (var q2 = 0; q2 < 5; q2++) ex.bb_set_pad(q2, pads[q2]); ex.bb_run_frame(); }
        } else { for (var q = 0; q < 5; q++) ex.bb_set_pad(q, pads[q]); ex.bb_run_frame(); }
        try { var _fh = window.BBFrameHooks; if (_fh) for (var _k = 0; _k < _fh.length; _k++) _fh[_k](); } catch (_e) {}
        refreshMem();
        acc -= 1000 / 60;
        steps++;
      }
      if (steps === 3) acc = 0;
      // present
      var ptr = ex.bb_video_ptr();
      var src = new Uint8Array(ex.memory.buffer, ptr, W * H * 4);
      img.data.set(src);
      ctx.putImageData(img, 0, 0);
      refreshPads();
    }
    requestAnimationFrame(frame);
  }
  // Fresh-instance reboot for netplay synchronized setup (NET-1): the frame
  // loop holds (BBNetHold) while a virgin instance boots at frame 0.
  window.BBRebootFresh = async function () {
    if (!romBytes) { status('netplay sync: load the ROM first'); return false; }
    window.BBNetHold = true;
    try {
      var rc = await loadWasmInstance();
      if (rc !== 0) { status('netplay sync: reboot failed rc=' + rc); return false; }
      startLoopOnce();
      return true;
    } finally { window.BBNetHold = false; }
  };
  bootBtn.addEventListener('click', async function () {
    if (!romBytes) return;
    bootBtn.disabled = true;
    var rc = await loadWasmInstance();
    if (rc !== 0) { if (rc !== -2) status('bb_boot failed rc=' + rc); bootBtn.disabled = false; return; }
    status('Running — title music should start ~3s in. Press Enter (Start).');
    audioBtn.disabled = false;
    try {
      if (ex.bb_menu_abi) log('menu abi=' + ex.bb_menu_abi());
      if (ex.bb_menu_dbg_mask !== undefined) log('menu dbg ready');
    } catch (e) {}
    devInfo();
    startLoopOnce();
  });

  // ---- audio: ScriptProcessor through a master gain (persisted vol/mute) ----
  function applyAudioPrefs() {
    var v = loadNum('bbVol', 0.8), m = false;
    try { m = localStorage.getItem('bbMuted') === '1'; } catch (e) {}
    var mv = $('masterVol'), mvv = $('masterVolVal'), mc = $('muteChk');
    if (mv) mv.value = String(v);
    if (mvv) mvv.textContent = Math.round(v * 100) + '%';
    if (mc) mc.checked = m;
    try { if (masterGain) masterGain.gain.value = m ? 0 : v; } catch (e2) {}
  }
  audioBtn.addEventListener('click', function () {
    if (!ex || audioOn) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { status('WebAudio unavailable'); return; }
    audioCtx = new AC({ sampleRate: 48000 });
    masterGain = audioCtx.createGain();
    var v = loadNum('bbVol', 0.8), m = false;
    try { m = localStorage.getItem('bbMuted') === '1'; } catch (e) {}
    masterGain.gain.value = m ? 0 : v;
    masterGain.connect(audioCtx.destination);
    var node = audioCtx.createScriptProcessor(4096, 0, 2);
    var tmpPtr = ex.malloc(4096 * 4);
    node.onaudioprocess = function (e) {
      if (!running) return;
      var n = e.outputBuffer.length;
      if (n > 4096) n = 4096;
      var got = ex.bb_audio_read(tmpPtr, n);
      var s16 = new Int16Array(ex.memory.buffer, tmpPtr, got * 2);
      var L = e.outputBuffer.getChannelData(0), R = e.outputBuffer.getChannelData(1);
      for (var i = 0; i < got; i++) {
        L[i] = s16[i * 2] / 32768;
        R[i] = s16[i * 2 + 1] / 32768;
      }
      for (var j = got; j < n; j++) { L[j] = 0; R[j] = 0; }
    };
    node.connect(masterGain);
    audioCtx.resume();
    audioOn = true;
    audioBtn.disabled = true;
    status('Audio on — title music from f173.');
    log('audio on @48kHz');
  });

  // ---- shell modals (open/close) ----
  try {
    document.querySelectorAll('[data-open]').forEach(function (b) {
      b.addEventListener('click', function () {
        var m = document.getElementById(b.getAttribute('data-open'));
        if (m) { m.classList.add('on'); m.setAttribute('aria-hidden', 'false'); }
      });
    });
    document.querySelectorAll('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () {
        var m = b.closest('.bbModal');
        if (m) { m.classList.remove('on'); m.setAttribute('aria-hidden', 'true'); }
      });
    });
    document.querySelectorAll('.bbModal').forEach(function (m) {
      m.addEventListener('click', function (e) {
        if (e.target === m) { m.classList.remove('on'); m.setAttribute('aria-hidden', 'true'); }
      });
    });
  } catch (e) {}

  // ---- display: canvas scale + fullscreen (persisted) ----
  try {
    var scaleSel = $('canvasScale');
    var savedScale = 'auto';
    try { savedScale = localStorage.getItem('bbCanvasScale') || 'auto'; } catch (e) {}
    if (scaleSel) {
      scaleSel.value = savedScale;
      var applyScale = function () {
        var v = scaleSel.value;
        try { localStorage.setItem('bbCanvasScale', v); } catch (e) {}
        canvas.style.width = (v === 'auto') ? '' : ((256 * parseInt(v, 10)) + 'px');
      };
      scaleSel.addEventListener('change', applyScale);
      applyScale();
    }
    var fsBtn = $('fsBtn');
    if (fsBtn) fsBtn.addEventListener('click', function () {
      try {
        if (document.fullscreenElement) document.exitFullscreen();
        else if (canvas.requestFullscreen) canvas.requestFullscreen();
      } catch (e) {}
    });
  } catch (e) {}

  // ---- touch pad wiring ----
  try {
    var touchPad = $('touchPad');
    var padWanted = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
    var setTouchVisible = function (v) {
      if (!touchPad) return;
      touchPad.classList.toggle('on', v);
      try { document.body.classList.toggle('padOn', v); } catch (e) {}
    };
    var applyTouchPrefs = function () {
      var s = loadNum('bbTouchScale', 1), o = loadNum('bbTouchOpacity', 0.85);
      var tS = $('touchScale'), tSV = $('touchScaleVal'), tO = $('touchOpacity'), tOV = $('touchOpacityVal');
      if (tS) tS.value = String(s);
      if (tO) tO.value = String(o);
      if (tSV) tSV.textContent = Math.round(s * 100) + '%';
      if (tOV) tOV.textContent = Math.round(o * 100) + '%';
      if (touchPad) { touchPad.style.transform = 'scale(' + s + ')'; touchPad.style.transformOrigin = 'bottom center'; touchPad.style.opacity = String(o); }
    };
    var tScale = $('touchScale'), tOp = $('touchOpacity');
    if (tScale) tScale.addEventListener('input', function () { try { localStorage.setItem('bbTouchScale', tScale.value); } catch (e) {} applyTouchPrefs(); });
    if (tOp) tOp.addEventListener('input', function () { try { localStorage.setItem('bbTouchOpacity', tOp.value); } catch (e) {} applyTouchPrefs(); });
    var tShow = $('touchShowBtn');
    if (tShow) tShow.addEventListener('click', function () { var pt = $('padToggle'); if (pt) pt.click(); });
    var tReset = $('resetTouchBtn');
    if (tReset) tReset.addEventListener('click', function () { try { localStorage.removeItem('bbTouchScale'); localStorage.removeItem('bbTouchOpacity'); } catch (e) {} applyTouchPrefs(); });
    applyTouchPrefs();
    var padToggle = $('padToggle');
    var isCoarseHash = false;
    try { isCoarseHash = (location.hash || '').toLowerCase().indexOf('#/dev') !== 0 && padWanted; } catch (e) {}
    if (padToggle) padToggle.addEventListener('click', function () {
      padWanted = !touchPad.classList.contains('on');
      setTouchVisible(padWanted);
    });
    // Start visible on touch-coarse devices (Play view only; Dev hides it).
    try {
      var dev = (location.hash || '').toLowerCase().indexOf('#/dev') === 0;
      setTouchVisible(padWanted && !dev);
      window.__bbSetTouchVisible = setTouchVisible;
      window.__bbPadWanted = function () { return padWanted; };
    } catch (e) { setTouchVisible(padWanted); }
    if (touchPad) touchPad.querySelectorAll('[data-pad]').forEach(function (b) {
      if (b.closest && b.closest('#tDir')) return; // D-pad: sliding zone below
      var name = b.getAttribute('data-pad');
      var bit = TOUCH_BITS[name] || 0;
      var on = function (e) {
        e.preventDefault();
        // Release implicit capture so sliding onto a neighbouring button
        // fires its pointerenter (tracked below) instead of staying captured.
        try { if (e.pointerId !== undefined) b.releasePointerCapture(e.pointerId); } catch (err) {}
        b.classList.add('pressed'); touchMask |= bit;
      };
      var onEnter = function (e) { if (e.buttons) on(e); };
      var off = function (e) { e.preventDefault(); b.classList.remove('pressed'); touchMask &= ~bit; };
      b.addEventListener('pointerdown', on);
      b.addEventListener('pointerenter', onEnter);
      b.addEventListener('pointerup', off);
      b.addEventListener('pointercancel', off);
      b.addEventListener('pointerleave', off);
      b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    });
    // D-pad as one sliding zone: capture on the grid, direction(s) from
    // offset-to-centre. Thumb slides across buttons AND the centre pivot
    // switch cleanly; resting on the pivot = neutral. (Owner playtest:
    // per-button touches felt dead and fell through to the page below.)
    var tDir = touchPad ? touchPad.querySelector('#tDir') : null;
    if (tDir) {
      var DIRMASK = 0x10 | 0x20 | 0x40 | 0x80;
      var dirBtns = {};
      tDir.querySelectorAll('[data-pad]').forEach(function (b) { dirBtns[b.getAttribute('data-pad')] = b; });
      var dirPointer = null;
      function dirPaint(bits) {
        touchMask = (touchMask & ~DIRMASK) | bits;
        if (dirBtns.up) dirBtns.up.classList.toggle('pressed', !!(bits & 0x10));
        if (dirBtns.down) dirBtns.down.classList.toggle('pressed', !!(bits & 0x20));
        if (dirBtns.left) dirBtns.left.classList.toggle('pressed', !!(bits & 0x40));
        if (dirBtns.right) dirBtns.right.classList.toggle('pressed', !!(bits & 0x80));
      }
      function dirFromXY(x, y) {
        var r = tDir.getBoundingClientRect();
        var dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2);
        var dead = Math.min(r.width, r.height) * 0.08;
        var bits = 0;
        if (Math.abs(dx) > dead) bits |= dx < 0 ? 0x40 : 0x80;
        if (Math.abs(dy) > dead) bits |= dy < 0 ? 0x10 : 0x20;
        dirPaint(bits);
      }
      tDir.addEventListener('pointerdown', function (e) {
        e.preventDefault(); dirPointer = e.pointerId;
        try { tDir.setPointerCapture(e.pointerId); } catch (err) {}
        dirFromXY(e.clientX, e.clientY);
      });
      tDir.addEventListener('pointermove', function (e) { if (e.pointerId === dirPointer) { e.preventDefault(); dirFromXY(e.clientX, e.clientY); } });
      var dirEnd = function (e) { if (e.pointerId === dirPointer) { dirPointer = null; dirPaint(0); } };
      tDir.addEventListener('pointerup', dirEnd);
      tDir.addEventListener('pointercancel', dirEnd);
      tDir.addEventListener('lostpointercapture', dirEnd);
      tDir.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    }
  } catch (e) {}

  // ---- gamepad status ----
  try {
    var rpb = $('refreshPadsBtn');
    if (rpb) rpb.addEventListener('click', refreshPadList);
    try {
      window.addEventListener('gamepadconnected', refreshPadList);
      window.addEventListener('gamepaddisconnected', refreshPadList);
    } catch (e2) {}
    refreshPadList();
  } catch (e) {}

  // ---- audio prefs ----
  try {
    var mv2 = $('masterVol'), mc2 = $('muteChk');
    if (mv2) mv2.addEventListener('input', function () { try { localStorage.setItem('bbVol', mv2.value); } catch (e) {} applyAudioPrefs(); });
    if (mc2) mc2.addEventListener('change', function () { try { localStorage.setItem('bbMuted', mc2.checked ? '1' : '0'); } catch (e) {} applyAudioPrefs(); });
    applyAudioPrefs();
  } catch (e) {}

  // ---- Play/Dev hash views ----
  try {
    var playView = $('playView'), devView = $('devView'), navPlay = $('navPlay'), navDev = $('navDev');
    var applyHash = function () {
      var dev = (location.hash || '').toLowerCase().indexOf('#/dev') === 0;
      if (playView) playView.hidden = dev;
      if (devView) devView.hidden = !dev;
      if (navPlay) navPlay.classList.toggle('on', !dev);
      if (navDev) navDev.classList.toggle('on', dev);
      try {
        if (window.__bbSetTouchVisible && window.__bbPadWanted) window.__bbSetTouchVisible(window.__bbPadWanted() && !dev);
      } catch (e) {}
      if (dev) devInfo();
    };
    window.addEventListener('hashchange', applyHash);
    if (navPlay) navPlay.addEventListener('click', function () { location.hash = '#/play'; applyHash(); });
    if (navDev) navDev.addEventListener('click', function () { location.hash = '#/dev'; applyHash(); });
    applyHash();
  } catch (e) {}

  // ---- PWA install ----
  try {
    var installBtn = $('installBtn'), deferred = null;
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferred = e;
      if (installBtn) installBtn.hidden = false;
      log('install available');
    });
    if (installBtn) installBtn.addEventListener('click', function () {
      (async function () {
        try {
          if (!deferred) return;
          deferred.prompt();
          var r = await deferred.userChoice;
          deferred = null;
          installBtn.hidden = true;
          log('install ' + (r && r.outcome));
        } catch (e) { log('install err ' + (e && e.message || e)); }
      })();
    });
    window.bbInstallState = function () { return deferred ? 'ready' : 'unavailable'; };
  } catch (e) {}

  devInfo();
  // Live-drive/debug handle (page_eval uses BB.*).
  window.BB = { pads: pads, get running() { return running; }, get rom() { return romBytes; }, get ex() { return ex; }, status: status, log: log };
    window.BBFrameHooks = window.BBFrameHooks || [];
})();
