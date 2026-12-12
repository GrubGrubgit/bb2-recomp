/* BB2 house shell: loads bb2.wasm, runs frames, presents video + audio, 5-seat input. */
(function () {
  var EXPECTED_CRC = 0x9c1f11e4;
  var W = 256, H = 224;
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var statusEl = document.getElementById('status');
  var romInput = document.getElementById('romInput');
  var bootBtn = document.getElementById('bootBtn');
  var audioBtn = document.getElementById('audioBtn');
  var menuBtn = document.getElementById('menuBtn');
  var romBytes = null;
  var ex = null, mem8 = null, mem32 = null;
  var running = false;
  var pads = [0, 0, 0, 0, 0];
  var audioCtx = null, audioOn = false;

  function status(s) { statusEl.textContent = s; }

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

  romInput.addEventListener('change', function () {
    var f = romInput.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      romBytes = new Uint8Array(r.result);
      var crc = crc32(romBytes);
      var hex = ('00000000' + crc.toString(16)).slice(-8);
      if (romBytes.length !== 1048576) {
        status('ROM size ' + romBytes.length + ' (expected 1048576). Trying anyway — crc32=' + hex);
      } else {
        status('ROM ready: ' + f.name + ' crc32=' + hex + (crc === EXPECTED_CRC ? ' (match)' : ' (WARNING: expected 9c1f11e4)'));
      }
      bootBtn.disabled = false;
    };
    r.readAsArrayBuffer(f);
  });

  // P1 keyboard
  var keyMap = {
    ArrowUp: 0x10, ArrowDown: 0x20, ArrowLeft: 0x40, ArrowRight: 0x80,
    z: 0x01, Z: 0x01,           // B
    x: 0x100, X: 0x100,         // A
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

  // Gamepads for seats 1..4 (and seat 0 if no keyboard? keyboard wins for P1)
  function readGamepads() {
    var out = [0, 0, 0, 0, 0];
    var gps = [];
    try { gps = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) {}
    for (var i = 0; i < 4; i++) {
      var gp = gps[i];
      if (!gp || !gp.connected) continue;
      var w = 0;
      var b = gp.buttons;
      function pb(n) { return b[n] && b[n].pressed; }
      if (pb(1)) w |= 0x01;   // B (A on xbox? SNES B = gamepad B(index1)? use: btn0=A->SNES A? keep simple)
      if (pb(0)) w |= 0x100;  // A
      if (pb(3)) w |= 0x02;   // Y
      if (pb(2)) w |= 0x200;  // X
      if (pb(8)) w |= 0x04;   // Select
      if (pb(9)) w |= 0x08;   // Start
      if (pb(12)) w |= 0x10;  // Up
      if (pb(13)) w |= 0x20;  // Down
      if (pb(14)) w |= 0x40;  // Left
      if (pb(15)) w |= 0x80;  // Right
      if (pb(4)) w |= 0x400;  // L
      if (pb(5)) w |= 0x800;  // R
      out[i + 1] = w & 0xfff;
    }
    return out;
  }

  function refreshPads() {
    for (var i = 0; i < 5; i++) {
      var el = document.getElementById('pad' + i);
      if (el) el.className = pads[i] ? 'on' : '';
    }
  }

  // EX SETUP menu hook (bb_menu.c): the button calls the toggle export
  // directly. Keyboard Shift+Enter needs no listener here — keyMap already
  // turns it into the Select+Start chord (0x04|0x08), which bb_menu_tick
  // edge-detects natively (a separate keydown toggle would double-toggle).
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

  bootBtn.addEventListener('click', async function () {
    if (!romBytes) return;
    bootBtn.disabled = true;
    status('Loading bb2.wasm…');
    var wasmBuf;
    try {
      var resp = await fetch('bb2.wasm');
      wasmBuf = await resp.arrayBuffer();
    } catch (e) {
      status('Failed to fetch bb2.wasm: ' + e);
      bootBtn.disabled = false;
      return;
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
    function refreshMem() {
      mem8 = new Uint8Array(ex.memory.buffer);
      mem32 = new Uint32Array(ex.memory.buffer);
    }
    refreshMem();
    var romPtr = ex.malloc(romBytes.length + 64);
    refreshMem();
    mem8.set(romBytes, romPtr);
    var rc = ex.bb_boot(romPtr, romBytes.length);
    if (rc !== 0) { status('bb_boot failed rc=' + rc); return; }
    status('Running — title music should start ~3s in. Press Enter (Start).');
    audioBtn.disabled = false;
    if (menuBtn && ex && ex.bb_menu_toggle) menuBtn.disabled = false;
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
        var gpPads = readGamepads();
        pads[0] = readKeyboardP1();
        for (var s = 1; s < 5; s++) pads[s] = gpPads[s] || 0;
        for (var q = 0; q < 5; q++) ex.bb_set_pad(q, pads[q]);
        ex.bb_run_frame();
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
  });

  audioBtn.addEventListener('click', function () {
    if (!ex || audioOn) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { status('WebAudio unavailable'); return; }
    audioCtx = new AC({ sampleRate: 48000 });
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
    node.connect(audioCtx.destination);
    audioCtx.resume();
    audioOn = true;
    audioBtn.disabled = true;
    status('Audio on — title music from f173.');
  });
})();
