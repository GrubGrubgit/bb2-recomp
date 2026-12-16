/* BBNet: rollback driver + lobby client for Super Bomberman 2 WASM port.
 * Phase B: rollback core with loopback proof + WS_LOBBY lobby UI skeleton.
 * Phase C wires the seated signal relay for live input exchange.
 * No engine changes; uses thin wasm exports bb_net_* + bb_net_need.
 * Game: superbomberman2-usa. Seats map 1:1 to multitap seats 0..3; empties stay COM.
 */
(function () {
  'use strict';

  var GAME_NAME = 'superbomberman2-usa';
  var INPUT_DELAY = 3;
  var RING_DEFAULT = 30;
  var MAX_SEATS = 4;

  function log(m) {
    try { console.log('[bbnet] ' + m); } catch (e) {}
    try {
      var el = document.getElementById('netLog');
      if (el) { el.value += (el.value ? String.fromCharCode(10) : '') + m; el.scrollTop = el.scrollHeight; }
    } catch (e2) {}
  }

  function status(s) {
    try {
      var el = document.getElementById('netStatus');
      if (el) el.textContent = s;
    } catch (e) {}
  }

  var Net = {
    ex: null,
    mem: null,
    active: false,
    mode: 'idle', // idle | loopback | lobby
    frame: 0,
    mySeat: 0,
    seats: [0, 0, 0, 0], // seat -> 0 local, 1 remote, 2 COM
    need: 0,
    cap: 0,
    slots: [],
    snaps: [],
    inputs: {}, // frame -> [p0,p1,p2,p3,p4]
    remoteQueue: {}, // frame -> pads array (true inputs arriving late)
    lastRemote: [0, 0, 0, 0, 0],
    resims: 0,
    mispredicts: 0,
    delay: INPUT_DELAY,
    ws: null,
    playerId: null,
    lobbyId: null,
    displayName: 'P1',
    serverUrl: 'ws://netplay.retcomm.net:8765',
    relayUrl: '', // wss relay in front of the ws-only lobby; persisted to localStorage bbRelay
    transport: 'direct', pendingCfg: null, isHost: false, // direct | perchance | webrtc | peer (zero user server; rollback core shared)
    onLobbyList: null,
    phase: 'live', controllerSeat: 0, syncGo: false, gotFirstSetup: false,
    lastSetupPads: [0, 0, 0, 0, 0], lastRdyMs: 0, nextControllerSeat: -1,
    lastWinnerRound: -1, winnerSeat: -1, roundSeq: 0, lastArenaRound: 0, syncBeginMs: 0, setupLastFrame: -1
  };

  function refreshMem() {
    try { Net.mem = new Uint8Array(Net.ex.memory.buffer); } catch (e) {}
  }

  Net.init = function (ex) {
    Net.ex = ex;
    refreshMem();
    var need = 0;
    try { need = ex.bb_net_need(); } catch (e) { need = 0; }
    if (!need) {
      try { need = ex.bb_net_bound() + 65536; } catch (e2) {}
    }
    Net.need = need;
    Net.cap = need;
    Net.slots = [];
    Net.snaps = [];
    for (var i = 0; i < RING_DEFAULT; i++) {
      try { Net.slots.push(ex.malloc(Net.cap)); } catch (e) { break; }
    }
    try { Net.hashPtr = ex.malloc(Net.cap); } catch (e) { Net.hashPtr = 0; }
    refreshMem();
    log('net init: need=' + need + ' slots=' + Net.slots.length);
    return need;
  };

  Net.startMatch = function (opts) {
    opts = opts || {};
    if (window.BBCollision && window.BBCollision.hasLocalArena(Net.ex)) {
      status('Clear the local arena and start a fresh round before netplay.');
      return;
    }
    Net.mode = opts.mode || 'loopback';
    Net.mySeat = opts.mySeat || 0;
    Net.frame = opts.fromFrame || 0;
    Net.inputs = {};
    Net.remoteQueue = {};
    Net.snaps = [];
    Net.lastRemote = [0, 0, 0, 0, 0];
    Net.resims = 0;
    Net.mispredicts = 0;
    var seats = opts.seats || [0, 2, 2, 2];
    Net.seats = seats.slice(0, 4);
    Net.active = true;
    Net.phase = 'live';
    Net.controllerSeat = Net.mySeat;
    Net.syncGo = true; Net.gotFirstSetup = true;
    status('net match active (' + Net.mode + ') seat ' + Net.mySeat);
    log('match start mode=' + Net.mode + ' mySeat=' + Net.mySeat + ' seats=' + Net.seats.join(','));
  };

  Net.stopMatch = function () {
    Net.active = false;
    Net.phase = 'live'; Net.syncGo = false; Net.gotFirstSetup = false;
    Net.mode = 'idle';
    status('net idle');
    log('match stopped');
  };

  // Predict remote inputs by repeat-last. True inputs arrive via remoteQueue.
  function predictedPads(fr) {
    var out = [0, 0, 0, 0, 0];
    if (Net.phase === 'setup') {
      var q2 = Net.remoteQueue[fr];
      if (q2) { for (var ss = 0; ss < 5; ss++) out[ss] = q2[ss] || 0; }
      else { for (var ss2 = 0; ss2 < 5; ss2++) out[ss2] = Net.lastSetupPads[ss2] || 0; }
      return out;
    }
    for (var s = 0; s < 4; s++) {
      if (s === Net.mySeat) continue;
      if (Net.seats[s] === 2) { out[s] = 0; continue; } // COM: engine drives via menu bytes
      var q = Net.remoteQueue[fr];
      if (q && q[s] !== undefined) out[s] = q[s];
      else out[s] = Net.lastRemote[s] || 0;
    }
    return out;
  }

  // One rollback tick. localPad is this client's pad word for mySeat.
  // Returns { resim: bool }.
  Net.step = function (localPad, allLocal) {
    var ex = Net.ex;
    if (!ex || !Net.active) return null;
    if (Net.phase === 'setup') {
      if (Net.mySeat === Net.controllerSeat && !Net.syncGo) {
        if (Date.now() - Net.syncBeginMs > 12000) { Net.syncGo = true; log('sync: no ready ack in 12s, starting anyway'); }
        else return null;
      }
      if (Net.mySeat !== Net.controllerSeat && Net.remoteQueue[Net.frame + 1] === undefined) {
        // Setup is lockstep-with-delay, never predicted: resimulating frames
        // would replay launcher/menu overlay ticks whose statics are not in
        // snapshots (drive counters would double-count and diverge).
        if (!Net.gotFirstSetup && Date.now() - Net.lastRdyMs > 2000) { Net.lastRdyMs = Date.now(); try { Net.sendRdy(); } catch (e) {} }
        return null;
      }
    }
    try { Net.applyPendingCfg(); } catch (e) {}
    var fr = Net.frame + 1;
    var idx = fr % Net.slots.length;
    var n = 0;
    try { n = ex.bb_net_save(Net.slots[idx], Net.cap); } catch (e) { n = 0; }
    if (!n) { log('save failed fr=' + fr); return null; }
    var pads = [0, 0, 0, 0, 0];
    if (Net.phase === 'setup' && Net.mode !== 'loopback') {
      if (Net.mySeat === Net.controllerSeat) {
        for (var s3 = 0; s3 < 5; s3++) pads[s3] = allLocal ? (allLocal[s3] || 0) : (s3 === Net.mySeat ? (localPad || 0) : (Net.lastSetupPads[s3] || 0));
        Net.lastSetupPads = pads.slice();
      } else {
        var predS = predictedPads(fr);
        for (var s4 = 0; s4 < 5; s4++) pads[s4] = predS[s4] || 0;
      }
    } else if (allLocal && Net.mode === 'loopback') {
      for (var s = 0; s < 5; s++) pads[s] = allLocal[s] || 0;
    } else {
      pads[Net.mySeat] = localPad || 0;
      var pred = predictedPads(fr);
      for (var t = 0; t < 4; t++) { if (t !== Net.mySeat) pads[t] = pred[t]; }
      pads[4] = 0;
    }
    Net.inputs[fr] = pads.slice();
    Net.snaps[idx] = { fr: fr, n: n, pads: pads.slice() };
    for (var q = 0; q < 5; q++) { try { ex.bb_set_pad(q, pads[q]); } catch (e) {} }
    try { ex.bb_run_frame(); } catch (e) {}
    refreshMem();
    Net.frame = fr;
    try { Net._syncTick(); } catch (e) {}
    // Loopback: true remote input is the local seq delayed; detect mispredicts.
    var out = { resim: false, frame: fr };
    if (Net.mode === 'loopback' && Net.onLoopbackCheck) {
      try { Net.onLoopbackCheck(fr, pads); } catch (e) {}
    }
    return out;
  };

  // Called when true remote pads for frame fr arrive (transport).
  Net.onRemoteInputs = function (fr, pads) {
    if (!Net.active) return;
    if (Net.phase === 'setup') { Net.onSetupInputs(fr, pads); return; }
    if (Net.setupLastFrame >= 0 && fr <= Net.setupLastFrame) return; // setup-stepped: controller vector authoritative
    Net.remoteQueue[fr] = pads.slice ? pads.slice() : pads;
    for (var s = 0; s < 4; s++) {
      if (s !== Net.mySeat && Net.seats[s] !== 2) Net.lastRemote[s] = pads[s] || 0;
    }
    var slot = Net.snaps[fr % Net.slots.length];
    if (!slot || slot.fr !== fr) return; // too old, outside ring
    var used = slot.pads;
    var needResim = false;
    for (var t = 0; t < 4; t++) {
      if (t === Net.mySeat || Net.seats[t] === 2) continue;
      if ((used[t] || 0) !== (pads[t] || 0)) { needResim = true; break; }
    }
    if (!needResim) return;
    Net.mispredicts++;
    // Reload and re-simulate fr..current with corrected inputs.
    // Resim frames are speculative (invisible): suppress APU sync + DSP
    // output via RtlSetSpeculativeFrame so a mispredict burst costs
    // emulation only (bb_net_speculative is a no-op-safe export probe).
    var specOn = false;
    try { Net.ex.bb_net_speculative(1); specOn = true; } catch (e) {}
    try { Net.ex.bb_net_load(Net.slots[fr % Net.slots.length], slot.n); } catch (e) { try { if (specOn) Net.ex.bb_net_speculative(0); } catch (e2) {} return; }
    for (var rf = fr; rf <= Net.frame; rf++) {
      var cur = Net.inputs[rf];
      if (rf === fr) {
        for (var u = 0; u < 4; u++) {
          if (u === Net.mySeat || Net.seats[u] === 2) continue;
          cur[u] = pads[u] || 0;
        }
      } else {
        var q = Net.remoteQueue[rf];
        for (var v = 0; v < 4; v++) {
          if (v === Net.mySeat || Net.seats[v] === 2) continue;
          if (q && q[v] !== undefined) cur[v] = q[v];
        }
      }
      Net.inputs[rf] = cur;
      var ridx = rf % Net.slots.length;
      var nn = 0;
      try {
        for (var w = 0; w < 5; w++) Net.ex.bb_set_pad(w, cur[w] || 0);
        // Re-save pre-frame snapshot for this re-simulated frame.
        nn = Net.ex.bb_net_save(Net.slots[ridx], Net.cap);
        Net.ex.bb_run_frame();
      } catch (e) { break; }
      Net.snaps[ridx] = { fr: rf, n: nn, pads: cur.slice() };
    }
    try { if (specOn) Net.ex.bb_net_speculative(0); } catch (e) {}
    refreshMem();
    Net.resims++;
    for (var hf = fr; hf <= Net.frame; hf++) { if (Net.hashes) delete Net.hashes[hf]; } // hashes were computed pre-correction; drop to avoid false desyncs
  };

  // Deterministic snapshot hash (FNV-1a over the hashed prefix) for desync
  // detection. bb_net_verify writes a ring-blanked snapshot (equal states ->
  // equal bytes); bb_net_hashed(n) is the comparable length. JS hashes the
  // prefix; peers exchange the 8-hex-digit hash every hashEvery frames.
  // Sampled FNV-1a: 4 bytes per 16-byte stride + length mix. A full
  // 1.24MB scan costs ~2.6s in JS (unusable); sampled costs <5ms and
  // still catches real desyncs (diverged states differ almost everywhere).
  // Reads stay within [ptr, ptr+len) so stale slot tails cannot pollute it.
  function fnv1a(mem, ptr, len) {
    var h = 0x811c9dc5;
    for (var i = 0; i < len; i += 16) {
      h ^= mem[ptr + i] & 0xff;
      h = Math.imul(h, 0x01000193) >>> 0;
      if (i + 5 < len) {
        h ^= mem[ptr + i + 5] & 0xff;
        h = Math.imul(h, 0x01000193) >>> 0;
      }
      if (i + 11 < len) {
        h ^= mem[ptr + i + 11] & 0xff;
        h = Math.imul(h, 0x01000193) >>> 0;
      }
      if (i + 13 < len) {
        h ^= mem[ptr + i + 13] & 0xff;
        h = Math.imul(h, 0x01000193) >>> 0;
      }
    }
    h ^= len & 0xffffffff;
    h = Math.imul(h, 0x01000193) >>> 0;
    return ('00000000' + h.toString(16)).slice(-8);
  }

  Net.hashEvery = 30;
  Net.hashes = {};
  Net.desyncs = 0;

  Net.frameHash = function () {
    try {
      var idx = Net.frame % Net.slots.length;
      if (!Net.hashPtr) { try { Net.hashPtr = Net.ex.malloc(Net.cap); } catch (e) { return null; } }
      var n = Net.ex.bb_net_verify(Net.hashPtr, Net.cap);
      if (!n) return null;
      var hlen = n;
      try { hlen = Net.ex.bb_net_hashed(n); } catch (e) {}
      refreshMem();
      var hash = fnv1a(Net.mem, Net.hashPtr, hlen);
      return { n: n, hlen: hlen, hash: hash };
    } catch (e) { return null; }
  };

  Net.hashVerify = function () {
    var r = null;
    try { r = Net.frameHash(); } catch (e) { r = null; }
    if (r) {
      try { Net.hashes[Net.frame] = r.hash; } catch (e) {}
      log('hash f=' + Net.frame + ' ' + r.hash + ' (bytes ' + r.hlen + '/' + r.n + ')');
    }
    return r;
  };

  Net.onRemoteHash = function (fr, remoteHash) {
    if (!remoteHash) return;
    var local = null;
    try { local = Net.hashes[fr]; } catch (e) {}
    if (local === undefined || local === null) return;
    if (local !== remoteHash) {
      Net.desyncs++;
      log('DESYNC f=' + fr + ' local=' + local + ' remote=' + remoteHash + ' (' + Net.desyncs + ')');
      try {
        var el = document.getElementById('netDesync');
        if (el) el.textContent = String(Net.desyncs);
      } catch (e) {}
    }
  };

  // In-page save/load/verify micro-benchmark (live page, ROM booted).
  // Headless node measured save ~11.3ms / load ~12.5ms / verify+hash
  // ~11.4ms on a 1.26MB blob; this reports the browser numbers.
  Net.benchSaveLoad = function (iters) {
    var ex = Net.ex;
    if (!ex) { log('bench: boot first'); return null; }
    var k = iters || 20;
    var ptr = 0;
    try { ptr = ex.malloc(Net.cap); } catch (e) { log('bench: malloc failed'); return null; }
    var t0, t1, i, n = 0;
    t0 = performance.now();
    for (i = 0; i < k; i++) { try { n = ex.bb_net_save(ptr, Net.cap); } catch (e) { break; } }
    t1 = performance.now();
    var saveMs = (t1 - t0) / k;
    t0 = performance.now();
    for (i = 0; i < k; i++) { try { ex.bb_net_load(ptr, n); } catch (e) { break; } }
    t1 = performance.now();
    var loadMs = (t1 - t0) / k;
    refreshMem();
    t0 = performance.now();
    var hh = null;
    for (i = 0; i < k; i++) { try { var nv = ex.bb_net_verify(ptr, Net.cap); var hl = ex.bb_net_hashed(nv); refreshMem(); hh = fnv1a(Net.mem, ptr, hl); } catch (e) { break; } }
    t1 = performance.now();
    var verMs = (t1 - t0) / k;
    log('bench x' + k + ': save ' + saveMs.toFixed(2) + 'ms load ' + loadMs.toFixed(2) + 'ms verify+hash ' + verMs.toFixed(2) + 'ms blob=' + n + ' hash=' + hh);
    return { saveMs: saveMs, loadMs: loadMs, verifyMs: verMs, blob: n, hash: hh };
  };

  // Shell save states (same guarded-dump exports as rollback).
  Net.statePtr = 0;
  Net.stateN = 0;
  Net.saveState = function () {
    try {
      if (!Net.statePtr) Net.statePtr = Net.ex.malloc(Net.cap);
      Net.stateN = Net.ex.bb_net_save(Net.statePtr, Net.cap);
      refreshMem();
      log('state saved (' + Net.stateN + ' bytes)');
      return Net.stateN;
    } catch (e) { log('state save failed'); return 0; }
  };
  Net.loadState = function () {
    try {
      if (!Net.statePtr || !Net.stateN) { log('state empty'); return false; }
      Net.ex.bb_net_load(Net.statePtr, Net.stateN);
      refreshMem();
      log('state loaded');
      return true;
    } catch (e) { log('state load failed'); return false; }
  };


  /* ---- Synchronized setup (NET-1): controller-driven input-sync from boot ---- */
  Net._norm5 = function (p) {
    p = p || [];
    return [p[0] || 0, p[1] || 0, p[2] || 0, p[3] || 0, p[4] || 0];
  };
  Net._routePads = function (fr, pads) {
    if (Net.phase === 'setup') { Net.onSetupInputs(fr, pads); return; }
    Net.onRemoteInputs(fr, pads);
  };
  Net.onSetupInputs = function (fr, pads) {
    if (!Net.active || Net.phase !== 'setup') return;
    if (Net.mySeat === Net.controllerSeat) return; // we are the source
    var v = Net._norm5(pads);
    Net.gotFirstSetup = true;
    Net.lastSetupPads = v.slice();
    Net.remoteQueue[fr] = v.slice();
    var slot = Net.snaps[fr % Net.slots.length];
    if (!slot || slot.fr !== fr) return;
    for (var t = 0; t < 5; t++) {
      if ((slot.pads[t] || 0) !== v[t]) { Net.mispredicts++; Net._setupResimFrom(fr); return; }
    }
  };
  // Setup resim: patch ALL five slots from the controller's true vector
  // (live resim preserves mySeat/COM seats; setup has a single source).
  Net._setupResimFrom = function (fr) {
    var slot = Net.snaps[fr % Net.slots.length];
    if (!slot || slot.fr !== fr) return;
    var specOn = false;
    try { Net.ex.bb_net_speculative(1); specOn = true; } catch (e) {}
    try { Net.ex.bb_net_load(Net.slots[fr % Net.slots.length], slot.n); } catch (e) { try { if (specOn) Net.ex.bb_net_speculative(0); } catch (e2) {} return; }
    for (var rf = fr; rf <= Net.frame; rf++) {
      var cur = Net.inputs[rf];
      if (!cur) break;
      var q = Net.remoteQueue[rf];
      if (q) { for (var u = 0; u < 5; u++) cur[u] = q[u] || 0; }
      Net.inputs[rf] = cur;
      var ridx = rf % Net.slots.length;
      var nn = 0;
      try {
        for (var w = 0; w < 5; w++) Net.ex.bb_set_pad(w, cur[w] || 0);
        nn = Net.ex.bb_net_save(Net.slots[ridx], Net.cap);
        Net.ex.bb_run_frame();
      } catch (e) { break; }
      Net.snaps[ridx] = { fr: rf, n: nn, pads: cur.slice() };
    }
    try { if (specOn) Net.ex.bb_net_speculative(0); } catch (e) {}
    refreshMem();
    Net.resims++;
    for (var hf = fr; hf <= Net.frame; hf++) { if (Net.hashes) delete Net.hashes[hf]; } // hashes were computed pre-correction; drop to avoid false desyncs
  };
  Net.beginSetupSync = function (opts) {
    opts = opts || {};
    if (!Net.ex) { log('sync: not booted'); return false; }
    Net.mySeat = (opts.mySeat !== undefined ? opts.mySeat : Net.mySeat);
    Net.controllerSeat = (opts.controllerSeat !== undefined ? opts.controllerSeat : Net.controllerSeat) | 0;
    if (opts.seats) Net.seats = opts.seats.slice(0, 4);
    Net.mode = opts.mode || Net.mode || 'lobby';
    Net.phase = 'setup';
    Net.setupLastFrame = -1;
    Net.frame = 0;
    Net.inputs = {}; Net.remoteQueue = {}; Net.snaps = [];
    Net.lastRemote = [0, 0, 0, 0, 0]; Net.lastSetupPads = [0, 0, 0, 0, 0];
    Net.gotFirstSetup = false;
    var hasRemote = false;
    for (var s = 0; s < 4; s++) { if (Net.seats[s] === 1) hasRemote = true; }
    Net.syncGo = (Net.mySeat !== Net.controllerSeat) || !hasRemote;
    Net.syncBeginMs = Date.now();
    Net.lastRdyMs = 0;
    Net._playersLive = false; Net._plz = 0; Net._tkz = 0;
    Net.active = true;
    status('sync setup: controller seat ' + Net.controllerSeat + (Net.mySeat === Net.controllerSeat ? ' (you)' : ' (remote)'));
    log('sync setup begin mySeat=' + Net.mySeat + ' controller=' + Net.controllerSeat + ' seats=' + Net.seats.join(','));
    if (Net.mySeat !== Net.controllerSeat) { try { Net.sendRdy(); } catch (e) {} }
    return true;
  };
  Net._beginSyncLocal = function (controllerSeat, seats) {
    var done = function () { Net.beginSetupSync({ mode: 'lobby', mySeat: Net.mySeat, controllerSeat: controllerSeat, seats: (seats || Net.seats).slice() }); };
    try {
      if (window.BBRebootFresh) {
        var p = window.BBRebootFresh();
        if (p && p.then) {
          p.then(function (ok) {
            if (ok) done();
            else { status('sync: reboot failed (ROM loaded?) — boot, then Start again'); log('sync: reboot failed'); }
          }).catch(function () { log('sync: reboot error'); });
          return;
        }
      }
    } catch (e) {}
    done();
  };
  Net._handleSync = function (c, seatsStr) {
    if (Net.phase === 'setup' && Net.frame > 0) { log('sync: duplicate start ignored'); return; }
    var seats = null;
    try {
      var arr = String(seatsStr || '').split(',').map(function (x) { return parseInt(x, 10) || 0; });
      // Signal seats are sender-perspective (0=local to sender); mirror 0/1
      // into receiver perspective (2P lobby; COM entries unchanged).
      if (arr.length === 4) seats = arr.map(function (v) { return v === 0 ? 1 : (v === 1 ? 0 : v); });
    } catch (e) { seats = null; }
    log('sync start received: controller seat ' + (c | 0));
    Net.nextControllerSeat = c | 0;
    Net._beginSyncLocal(c | 0, seats || Net.seats);
  };
  Net._handleSyncText = function (t) {
    var parts = String(t || '').split(':');
    Net._handleSync(parseInt(parts[1], 10) || 0, parts[2] || '');
  };
  Net.sendSyncSignal = function () {
    var c = (Net.nextControllerSeat >= 0 ? Net.nextControllerSeat : Net.mySeat) | 0;
    var seatsStr = (Net.seats || [0, 1, 2, 2]).join(',');
    try { if (Net.ws && Net.ws.readyState === 1) Net.ws.send(JSON.stringify({ op: 'signal', lobby_id: Net.lobbyId, type: 202, text: 'sync:' + c + ':' + seatsStr })); } catch (e) {}
    try { if (Net.psock) Net.psock.send(JSON.stringify({ op: 'sync', lobby: Net.lobbyId, c: c, seats: seatsStr })); } catch (e) {}
    try { if (Net.rtcDc && Net.rtcDc.readyState === 'open') Net.rtcDc.send(JSON.stringify({ sync: c, seats: seatsStr })); } catch (e) {}
    try { if (Net.peerConns) for (var pid in Net.peerConns) { try { Net.peerConns[pid].send('sync:' + c + ':' + seatsStr); } catch (e) {} } } catch (e) {}
    Net.controllerSeat = c;
    log('sync signal sent controller=' + c);
    return c;
  };
  Net.sendRdy = function () {
    try { if (Net.ws && Net.ws.readyState === 1) Net.ws.send(JSON.stringify({ op: 'signal', lobby_id: Net.lobbyId, type: 203, text: 'rdy' })); } catch (e) {}
    try { if (Net.psock) Net.psock.send(JSON.stringify({ op: 'rdy', lobby: Net.lobbyId })); } catch (e) {}
    try { if (Net.rtcDc && Net.rtcDc.readyState === 'open') Net.rtcDc.send(JSON.stringify({ rdy: 1 })); } catch (e) {}
    try { if (Net.peerConns) for (var pid in Net.peerConns) { try { Net.peerConns[pid].send('rdy'); } catch (e) {} } } catch (e) {}
  };
  // Per-frame phase/winner bookkeeping (called from Net.step after run_frame).
  Net._syncTick = function () {
    var ex = Net.ex;
    if (!ex || Net.mode === 'loopback') return;
    var pl = 0;
    try { pl = ex.bb_menu_in_round ? (ex.bb_menu_in_round() ? 2 : 0) : (ex.bb_menu_players_live ? (ex.bb_menu_players_live() | 0) : (ex.bb_arena_round && ex.bb_arena_round() > 0 ? 2 : 0)); } catch (e) { pl = 0; }
    if (pl >= 2) {
      Net._plz = 0;
      if (!Net._playersLive) {
        Net._playersLive = true;
        Net.roundSeq++;
        if (Net.phase === 'setup') { Net.setupLastFrame = Net.frame; Net.phase = 'live'; log('sync: round live (players=' + pl + '), phase=live'); status('match live'); }
      }
    } else {
      Net._plz = (Net._plz || 0) + 1;
      if (Net._plz > 60) Net._playersLive = false;
    }
    if (ex.bb_menu_round_winner) {
      var w = -1;
      try { w = ex.bb_menu_round_winner() | 0; } catch (e) {}
      if (w >= 0 && Net.lastWinnerRound !== Net.roundSeq) {
        Net.lastWinnerRound = Net.roundSeq;
        Net.winnerSeat = w;
        var human = (Net.seats[w] === 0 || Net.seats[w] === 1);
        Net.nextControllerSeat = human ? w : Net.controllerSeat;
        log('winner seat ' + w + ' -> next setup controller ' + Net.nextControllerSeat + (human ? '' : ' (COM win: controller unchanged)'));
        status('round winner: seat ' + w + (human ? ' — controls next setup' : ' (controller unchanged)'));
      }
    }
    if (Net.phase === 'live' && Net.mode === 'lobby' && pl < 2) {
      var tk = 0;
      try { tk = ex.bb_menu_takeover ? ex.bb_menu_takeover() : 0; } catch (e) {}
      if (tk) {
        Net.phase = 'setup';
        Net.controllerSeat = (Net.nextControllerSeat >= 0 ? Net.nextControllerSeat : Net.controllerSeat);
        if (Net.mySeat !== Net.controllerSeat) Net.gotFirstSetup = false;
        Net.syncBeginMs = Date.now();
        log('sync: setup menu again, phase=setup controller=' + Net.controllerSeat);
        status('setup: controller seat ' + Net.controllerSeat);
        if (Net.mySeat !== Net.controllerSeat) { try { Net.sendRdy(); } catch (e) {} }
      }
    }
  };

  /* ---- Lobby client (WS_LOBBY JSON protocol) ---- */

  function swappedScheme(u) {
    if (u.indexOf('ws://') === 0) return 'wss://' + u.slice(5);
    if (u.indexOf('wss://') === 0) return 'ws://' + u.slice(6);
    return null;
  }

  function tryOne(u, name, resolve, reject, fellBack) {
    var ws;
    try { ws = new WebSocket(u); } catch (e) { reject(e); return; }
    Net.ws = ws;
    var welcomed = false;
    status('connecting ' + u + (fellBack ? ' (fallback)' : '') + ' ...');
    ws.onopen = function () {
      log('lobby connected');
      try { ws.send(JSON.stringify({ op: 'hello', display_name: Net.displayName, game_name: GAME_NAME })); } catch (e) {}
    };
    ws.onmessage = function (ev) {
      var msg = null;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      if (msg && msg.op === 'welcome') welcomed = true;
      Net.onServer(msg, resolve);
    };
    ws.onerror = function () { status('lobby error'); };
    ws.onclose = function () {
      status('lobby closed'); log('lobby closed'); Net.ws = null;
      if (!welcomed && !fellBack) {
        var alt = swappedScheme(u);
        if (alt && alt !== u) {
          log('retrying alternate transport ' + alt);
          tryOne(alt, name, resolve, reject, true);
          return;
        }
      }
      if (!welcomed) { try { resolve(false); } catch (e) {} }
    };
    setTimeout(function () { if (!Net.playerId) { try { resolve(false); } catch (e) {} } }, 6000);
  }

  // connect(url, name, relay): relay (wss) is preferred on https pages;
  // direct ws stays for APK/zip. One automatic ws<->wss retry on failure.
  Net.connect = function (url, name, relay) {
    if (typeof relay === 'string' && relay) {
      Net.relayUrl = relay;
      try { localStorage.setItem('bbRelay', relay); } catch (e) {}
    }
    if (!Net.relayUrl) { try { Net.relayUrl = localStorage.getItem('bbRelay') || ''; } catch (e) {} }
    if (url) Net.serverUrl = url;
    if (name) Net.displayName = name;
    var primary = Net.serverUrl;
    try {
      if (window.location && window.location.protocol === 'https:' && Net.relayUrl) primary = Net.relayUrl;
    } catch (e) {}
    return new Promise(function (resolve, reject) { tryOne(primary, name, resolve, reject, false); });
  };

  // Zero-server transports. Rollback core untouched: both feed Net.remoteQueue like the ws path.
  Net.perchanceConnect = function () {
    return new Promise(function (resolve) {
      var root = null;
      try { root = (typeof window !== 'undefined' && window.root) ? window.root : (typeof root !== 'undefined' ? root : null); } catch (e) {}
      if (!root || !root.createServerSocket) { status('perchance transport needs server-plugin import'); log('add: createServerSocket = {import:server-plugin}'); resolve(false); return; }
      var sock;
      try { sock = root.createServerSocket(); } catch (e) { status('perchance socket failed'); resolve(false); return; }
      Net.psock = sock;
      var opened = false;
      sock.addEventListener('open', function () {
        opened = true;
        try { sock.send(JSON.stringify({ op: 'hello', display_name: Net.displayName, game_name: 'superbomberman2-usa' })); } catch (e) {}
        status('perchance lobby open'); log('perchance lobby open');
        resolve(true);
      });
      sock.addEventListener('message', function (ev) {
        var msg = null; try { msg = JSON.parse(ev.data); } catch (e) { return; }
        Net.onServer(msg, function () {});
      });
      sock.addEventListener('close', function (ev) {
        var code = (ev && ev.code) || 0;
        if (code === 4403) { status('perchance-only: open this page on perchance.org'); log('4403: server-plugin works on perchance.org only (GH/APK use other transports)'); }
        else { status('perchance lobby closed'); }
        Net.psock = null;
        if (!opened) { try { resolve(false); } catch (e) {} }
      });
      setTimeout(function () { if (!opened) { try { resolve(false); } catch (e) {} } }, 6000);
    });
  };

  // WebRTC manual-SDP transport: no server at all. Host: createOffer -> send code via any chat.
  // Guest: acceptOffer(code) -> send answer code back. Host: acceptAnswer(code). Inputs ride the DataChannel.
  Net.rtc = null; Net.rtcDc = null;
  Net.webrtcCreate = function () {
    Net.isHost = true;
    return new Promise(function (resolve, reject) {
      var pc;
      try { pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }); } catch (e) { reject(e); return; }
      Net.rtc = pc;
      var dc = pc.createDataChannel('inputs');
      Net.rtcDc = dc;
      dc.onmessage = function (ev) { try { Net.onRtcInput(JSON.parse(ev.data)); } catch (e) {} };
      dc.onopen = function () { status('webrtc open (host)'); log('webrtc dc open'); try { Net.sendCfg(); } catch (e) {} };
      pc.ondatachannel = function (ev) {
        Net.rtcDc = ev.channel;
        Net.rtcDc.onmessage = function (e2) { try { Net.onRtcInput(JSON.parse(e2.data)); } catch (e3) {} };
      };
      pc.onicecandidate = function (ev) { if (!ev.candidate) { try { resolve(btoa(JSON.stringify(pc.localDescription))); } catch (e) { reject(e); } } };
      pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).catch(reject);
    });
  };
  Net.webrtcAcceptOffer = function (code) {
    return new Promise(function (resolve, reject) {
      var pc;
      try { pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }); } catch (e) { reject(e); return; }
      Net.rtc = pc;
      pc.ondatachannel = function (ev) {
        Net.rtcDc = ev.channel;
        Net.rtcDc.onmessage = function (e2) { try { Net.onRtcInput(JSON.parse(e2.data)); } catch (e3) {} };
        Net.rtcDc.onopen = function () { status('webrtc open (guest)'); log('webrtc dc open'); };
      };
      var o = null; try { o = JSON.parse(atob(String(code).trim())); } catch (e) { reject(e); return; }
      pc.setRemoteDescription(o).then(function () { return pc.createAnswer(); }).then(function (a) {
        return pc.setLocalDescription(a).then(function () {
          pc.onicecandidate = function (ev) { if (!ev.candidate) { try { resolve(btoa(JSON.stringify(pc.localDescription))); } catch (e) { reject(e); } } };
        });
      }).catch(reject);
    });
  };
  Net.webrtcAcceptAnswer = function (code) {
    var a = null; try { a = JSON.parse(atob(String(code).trim())); } catch (e) { return Promise.reject(e); }
    try { return Net.rtc.setRemoteDescription(a).then(function () { status('webrtc open (host)'); }); } catch (e) { return Promise.reject(e); }
  };
  Net.webrtcSend = function (frame, pads, h) {
    try { if (Net.rtcDc && Net.rtcDc.readyState === 'open') Net.rtcDc.send(JSON.stringify(h ? { f: frame, p: pads, h: h } : { f: frame, p: pads })); } catch (e) {}
  };
  Net.onRtcInput = function (m) {
    if (m && m.cfg !== undefined) { Net.pendingCfg = String(m.cfg); log('cfg received (rtc)'); return; }
    if (m && m.sync !== undefined) { try { Net._handleSync(m.sync | 0, m.seats || ''); } catch (e) {} return; }
    if (m && m.rdy) { Net.syncGo = true; log('sync ready received'); return; }
    if (!m || typeof m.f !== 'number' || !m.p) return;
    if (m.h) { try { Net.onRemoteHash(m.f, m.h); } catch (e) {} }
    if (Net.active) { try { Net._routePads(m.f, m.p); } catch (e2) {} }
    else { Net.remoteQueue[m.f] = m.p; for (var s = 0; s < 4; s++) { if (m.p[s] !== undefined) Net.lastRemote[s] = m.p[s]; } }
  };
  Net.onServer = function (msg, resolve) {
    if (!msg || !msg.op) return;
    if (msg.op === 'welcome') {
      Net.playerId = msg.player_id || null;
      log('welcome id=' + Net.playerId);
      try { if (resolve) resolve(true); } catch (e) {}
    } else if (msg.op === 'hello_ok') {
      log('hello ok as ' + msg.display_name);
    } else if (msg.op === 'lobby_list') {
      try { if (Net.onLobbyList) Net.onLobbyList(msg); } catch (e) {}
    } else if (msg.op === 'lobby_update') {
      try { if (Net.onLobbyList) Net.onLobbyList(msg); } catch (e) {}
      if (msg.lobby_id) log('lobby update ' + msg.lobby_id);
    } else if (msg.op === 'create_ok' || msg.op === 'join_ok') {
      Net.lobbyId = msg.lobby_id || (msg.lobby && msg.lobby.lobby_id) || Net.lobbyId;
      log(msg.op + ' lobby=' + Net.lobbyId);
      if (msg.op === 'create_ok') Net.isHost = true;
    } else if (msg.op === 'signal' || msg.op === 'relay') {
      // Phase C: seated input relay arrives here. Type values outside ICE 130-136.
      try { Net.onSignal(msg); } catch (e) {}
    } else if (msg.op === 'joined') {
      if (msg.lobby) Net.lobbyId = msg.lobby;
      status('lobby: ' + Net.lobbyId);
      log('joined lobby=' + Net.lobbyId);
    } else if (msg.op === 'input') {
      if (typeof msg.f === "number" && msg.p) {
        try { Net._routePads(msg.f | 0, msg.p.slice ? msg.p.slice(0, 5) : msg.p); } catch (e) {}
      }
    } else if (msg.op === 'cfg') {
      if (msg.v !== undefined) { Net.pendingCfg = String(msg.v); log('cfg received (relay)'); }
    } else if (msg.op === 'sync') {
      try { Net._handleSync(msg.c | 0, msg.seats || ''); } catch (e) {}
    } else if (msg.op === 'rdy') {
      Net.syncGo = true; log('sync ready received');
    } else if (msg.op === 'launch') {
      if (msg.lobby) Net.lobbyId = msg.lobby;
      try { Net.autoSeats2P(); } catch (e) {}
      status('launch! lobby=' + Net.lobbyId);
      log('launch lobby=' + Net.lobbyId + ' seats=' + Net.seats.join(','));
    } else if (msg.op === 'peer') {
      log('peer ' + (msg.id || '?'));
    } else if (msg.op === 'error') {
      log('server error: ' + (msg.reason || msg.message || '?'));
    }
  };

  Net.send = function (obj) {
    if (!Net.ws || Net.ws.readyState !== 1) { log('not connected'); return false; }
    try { Net.ws.send(JSON.stringify(obj)); return true; } catch (e) { return false; }
  };

  Net.list = function () { return Net.send({ op: 'list', game_name: GAME_NAME }); };
  Net.createLobby = function (name, maxSlots) {
    return Net.send({ op: 'create', name: name || 'bb2-match', game_name: GAME_NAME, max_slots: maxSlots || 4 });
  };
  Net.joinLobby = function (id) { return Net.send({ op: 'join', lobby_id: id }); };
  Net.setSeat = function (seat) { return Net.send({ op: 'seat', lobby_id: Net.lobbyId, seat: seat }); };
  Net.launch = function () {
    Net.isHost = true;
    Net.nextControllerSeat = -1;
    Net.controllerSeat = Net.mySeat;
    try { Net.sendCfg(); } catch (e) {}
    var sc = 0;
    try { sc = Net.sendSyncSignal(); } catch (e) { sc = Net.mySeat; }
    try { Net._beginSyncLocal(sc, Net.seats); } catch (e) {}
    return Net.send({ op: 'launch', lobby_id: Net.lobbyId });
  };

  // Phase C: incoming relayed inputs -> onRemoteInputs (2P: first remote seat).
  Net.remoteSeatOf = function (from) {
    for (var s = 0; s < 4; s++) {
      if (s !== Net.mySeat && Net.seats[s] === 1) return s;
    }
    return -1;
  };
  Net.onSignal = function (msg) {
    if (!msg) return;
    var fr = -1, pad = 0, ok = false;
    try {
      var t = msg.text || '';
      if (typeof t === 'string' && t.indexOf('cfg:') === 0) { Net.pendingCfg = t.slice(4); log('cfg received'); return; }
      if (typeof t === 'string' && t.indexOf('sync:') === 0) { Net._handleSyncText(t); return; }
      if (t === 'rdy') { Net.syncGo = true; log('sync ready received'); return; }
      if (typeof t === 'string' && t.indexOf('si:') === 0) {
        var sp2 = t.split(':');
        var sf = parseInt(sp2[1], 10) || 0;
        var sv = [0, 0, 0, 0, 0];
        for (var si2 = 0; si2 < 5; si2++) sv[si2] = parseInt(sp2[2 + si2], 10) || 0;
        if (sp2[7] && sp2[7] !== '-') { try { Net.onRemoteHash(sf, sp2[7]); } catch (e) {} }
        Net.onSetupInputs(sf, sv);
        return;
      }
      if (typeof t === 'string' && t.indexOf('in:') === 0) {
        var parts = t.split(':');
        fr = parseInt(parts[1], 10) || 0; pad = parseInt(parts[2], 10) || 0; ok = true;
        if (parts.length >= 4 && parts[3]) {
          try { Net.onRemoteHash(fr, parts[3]); } catch (e) {}
        }
      } else if (typeof msg.f === "number" && msg.p !== undefined) {
        fr = msg.f | 0;
        pad = (typeof msg.p === "number") ? msg.p : (msg.p[Net.remoteSeatOf()] || 0);
        ok = true;
      }
    } catch (e) { ok = false; }
    if (!ok || fr < 0) { log("signal type=" + msg.type); return; }
    var seat = Net.remoteSeatOf(msg.from);
    if (seat < 0) return;
    var pads = [0, 0, 0, 0];
    pads[seat] = pad;
    Net.onRemoteInputs(fr, pads);
  };

  // Host settings sync: pack all menu globals and send to peers on every
  // transport. Receiver stores pendingCfg; Net.step applies it once the
  // setup menu has armed (arm resets defaults, so applying earlier is lost).
  Net.sendCfg = function () {
    if (!Net.ex || !Net.isHost) return false;
    var v = null;
    try { v = String(Net.ex.bb_menu_settings_pack()); } catch (e) { return false; }
    var any = false;
    try { if (Net.ws && Net.ws.readyState === 1) { Net.ws.send(JSON.stringify({ op: 'signal', lobby_id: Net.lobbyId, type: 201, text: 'cfg:' + v })); any = true; } } catch (e) {}
    try { if (Net.psock) { Net.psock.send(JSON.stringify({ op: 'cfg', lobby: Net.lobbyId, v: v })); any = true; } } catch (e) {}
    try { if (Net.rtcDc && Net.rtcDc.readyState === 'open') { Net.rtcDc.send(JSON.stringify({ cfg: v })); any = true; } } catch (e) {}
    try { if (Net.peerConns) for (var pid in Net.peerConns) { try { Net.peerConns[pid].send('cfg:' + v); any = true; } catch (e) {} } } catch (e) {}
    if (any) log('cfg sent');
    return any;
  };
  Net.applyPendingCfg = function () {
    if (!Net.pendingCfg || !Net.ex) return;
    var tk = 0;
    try { tk = Net.ex.bb_menu_takeover(); } catch (e) { tk = 0; }
    if (!tk) return;
    try {
      Net.ex.bb_menu_settings_apply(BigInt(Net.pendingCfg));
      log('cfg applied');
    } catch (e) { log('cfg apply failed'); }
    Net.pendingCfg = null;
  };
  // Phase C: broadcast local input at 30 Hz on every OPEN transport.
  Net.sendInput = function (frame, pad) {
    var any = false;
    if (Net.phase === 'setup') {
      if (Net.mySeat !== Net.controllerSeat) return false;
      var sp = (Net.inputs[frame] || [0, 0, 0, 0, 0]).slice();
      var sh = null;
      if (Net.ex && Net.slots.length && (frame % Net.hashEvery === 0)) {
        try { var hr2 = Net.frameHash(); if (hr2) { sh = hr2.hash; Net.hashes[frame] = hr2.hash; } } catch (e) {}
      }
      try { if (Net.ws && Net.ws.readyState === 1) { Net.ws.send(JSON.stringify({ op: 'signal', lobby_id: Net.lobbyId, type: 204, text: 'si:' + frame + ':' + sp.join(':') + ':' + (sh || '-') })); any = true; } } catch (e) {}
      try { if (Net.psock) { Net.psock.send(JSON.stringify({ op: 'input', lobby: Net.lobbyId, f: frame, p: sp })); any = true; } } catch (e) {}
      try { if (Net.rtcDc && Net.rtcDc.readyState === 'open') { Net.webrtcSend(frame, sp, sh); any = true; } } catch (e) {}
      try { if (Net.peerSend && Net.peerSend(frame, sp, sh) > 0) any = true; } catch (e) {}
      return any;
    }
    var myHash = null;
    if (Net.active && Net.ex && Net.slots.length && (frame % Net.hashEvery === 0)) {
      try {
        var hr = Net.frameHash();
        if (hr) { myHash = hr.hash; Net.hashes[frame] = hr.hash; }
      } catch (e) {}
    }
    var usedPad = (Net.inputs[frame] && Net.inputs[frame][Net.mySeat] !== undefined) ? (Net.inputs[frame][Net.mySeat] || 0) : (pad || 0);
    try {
      if (Net.ws && Net.ws.readyState === 1) {
        var text = 'in:' + frame + ':' + usedPad + (myHash ? ':' + myHash : '');
        if (text.length < 4096) {
          Net.ws.send(JSON.stringify({ op: "signal", lobby_id: Net.lobbyId, type: 200, text: text }));
          any = true;
        }
      }
    } catch (e) {}
    try {
      if (Net.psock) {
        var full = (Net.inputs[frame] || [0, 0, 0, 0, 0]).slice();
        full[Net.mySeat] = pad || 0;
        Net.psock.send(JSON.stringify({ op: "input", lobby: Net.lobbyId, f: frame, p: full }));
        any = true;
      }
    } catch (e) {}
    try {
      if (Net.rtcDc && Net.rtcDc.readyState === "open") {
        var Ow = (Net.inputs[frame] || [0, 0, 0, 0, 0]).slice();
        Ow[Net.mySeat] = pad || 0;
        Net.webrtcSend(frame, Ow, myHash);
        any = true;
      }
    } catch (e) {}
    try {
      var Ow2 = (Net.inputs[frame] || [0, 0, 0, 0, 0]).slice();
      Ow2[Net.mySeat] = pad || 0;
      if (Net.peerSend && Net.peerSend(frame, Ow2, myHash) > 0) any = true;
    } catch (e) {}
    return any;
  };

  // Lobby default: 2P (my seat local, first other seat remote, rest COM).
  Net.autoSeats2P = function () {
    var s = [2, 2, 2, 2];
    s[Net.mySeat] = 0;
    for (var i = 0; i < 4; i++) { if (i !== Net.mySeat) { s[i] = 1; break; } }
    Net.seats = s;
  };
  window.BBNet = Net;
})();

// Phase B UI wiring (appended by patch).
(function () {
  function $(id) { return document.getElementById(id); }
  function bind() {
    var start = $('netStartBtn'); if (!start || start.dataset.bound) return;
    start.dataset.bound = '1';
    // Arena editor: 13x17 tile grid at 0x1A0C0, pitch 0x40, tile at even offsets.
    (function () {
      var dump = $('arenaDumpBtn'), apply = $('arenaApplyBtn'), box = $('arenaBox'), info = $('arenaInfo');
      if (!dump || !apply || !box || dump.dataset.bound) return;
      dump.dataset.bound = '1';
      var snapshot = null, clear = $('arenaClearBtn');
      function report(message) { if (info) info.textContent = message; }
      function session() {
        var e = window.BBNet.ex;
        if (!e || !window.BBCollision || !e.bb_arena_round) throw Error('boot the matching editor build');
        if (window.BBNet.active) throw Error('arena edits are local only');
        var round = e.bb_arena_round();
        if (!round) throw Error('wait for a live battle round');
        return {ex: e, round: round, stage: e.bb_dbg_wram_byte(0x1ccd) & 7};
      }
      dump.addEventListener('click', function () {
        try {
          snapshot = session();
          snapshot.cells = window.BBCollision.readArena(snapshot.ex);
          box.value = snapshot.cells.map(function (row) {
            return row.map(function (cell) { return ('0' + (cell.tile & 255).toString(16)).slice(-2); }).join(' ');
          }).join('\n');
          report('dumped 13x17');
        } catch (err) { snapshot = null; report(err.message); }
      });
      apply.addEventListener('click', function () {
        try {
          var now = session();
          if (!snapshot || snapshot.ex !== now.ex || snapshot.round !== now.round || snapshot.stage !== now.stage)
            throw Error('dump the current round before editing');
          var updates = window.BBCollision.editArena(now, snapshot.cells, box.value);
          updates.forEach(function (cell) { snapshot.cells[cell.r][cell.c] = cell; });
          report(updates.length ? 'applied ' + updates.length + ' local edits (kept for this arena)' : 'no changes');
        } catch (err) { report(err.message); }
      });
      if (clear) clear.addEventListener('click', function () {
        if (window.BBCollision) window.BBCollision.clearArena();
        snapshot = null;
        report('layout cleared for future rounds; current round unchanged');
      });
    })();

    try { var _r = localStorage.getItem('bbRelay'); if (_r && $('netRelay')) $('netRelay').value = _r; } catch (e) {}
    start.addEventListener('click', function () {
      try {
        var mode = ($('netMode') || {}).value || 'loopback';
        var seat = parseInt((($('netSeat') || {}).value || '0'), 10) || 0;
        if (mode === 'lobby') { try { BBNet.mySeat = seat; BBNet.autoSeats2P(); BBNet.launch(); return; } catch (e) {} }
        BBNet.startMatch({ mode: mode, mySeat: seat, seats: (mode === 'lobby') ? BBNet.seats.slice(0, 4) : [0, 2, 2, 2] });
      } catch (e) {}
    });
    $('netStopBtn').addEventListener('click', function () { try { BBNet.stopMatch(); } catch (e) {} });
    (function () {
      var tp = $('netTransport');
      if (tp && !tp.dataset.bound) { tp.dataset.bound = '1';
        tp.addEventListener('change', function () { try { BBNet.transport = tp.value; } catch (e) {} });
        try { BBNet.transport = tp.value || 'direct'; } catch (e) {}
      }
    })();
    $('netConnBtn').addEventListener('click', function () {
      try {
        var t = (($('netTransport') || {}).value) || BBNet.transport || 'direct';
        BBNet.transport = t;
        if (t === 'perchance') { BBNet.perchanceConnect(); return; }
        if (t === 'webrtc') { try { var st = $('netStatus'); if (st) st.textContent = 'webrtc: make offer code, exchange, then start match'; } catch (e) {} return; }
        if (t === 'peer') { BBNet.peerJoin((($('netLobby') || {}).value) || 'match'); return; }
        BBNet.connect(($('netServer') || {}).value, ($('netName') || {}).value, ($('netRelay') || {}).value);
      } catch (e) {}
    });
    $('netListBtn').addEventListener('click', function () { try { BBNet.list(); } catch (e) {} });
    $('netCreateBtn').addEventListener('click', function () { try { if (BBNet.transport === 'peer') BBNet.peerHost((($('netLobby') || {}).value) || 'match'); else BBNet.createLobby('bb2-match', 4); } catch (e) {} });
    $('netJoinBtn').addEventListener('click', function () { try { if (BBNet.transport === 'peer') BBNet.peerJoin(($('netLobby') || {}).value); else BBNet.joinLobby(($('netLobby') || {}).value); } catch (e) {} });
    $('netLaunchBtn').addEventListener('click', function () { try { BBNet.launch(); } catch (e) {} });
    (function () {
      var sv = $('netSaveBtn'), ld = $('netLoadBtn'), bn = $('netBenchBtn');
      if (sv && !sv.dataset.bound) { sv.dataset.bound = '1'; sv.addEventListener('click', function () { try { BBNet.saveState(); } catch (e) {} }); }
      if (ld && !ld.dataset.bound) { ld.dataset.bound = '1'; ld.addEventListener('click', function () { try { BBNet.loadState(); } catch (e) {} }); }
      if (bn && !bn.dataset.bound) { bn.dataset.bound = '1'; bn.addEventListener('click', function () { try { BBNet.benchSaveLoad(20); } catch (e) {} }); }
    })();
    (function () {
      var ob = $('netRtcOfferBtn'), ab = $('netRtcAnswerBtn'), fb = $('netRtcFinalBtn'), code = $('netRtcCode');
      if (ob && !ob.dataset.bound) { ob.dataset.bound = '1';
        ob.addEventListener('click', function () { BBNet.webrtcCreate().then(function (c) { if (code) code.value = c; }, function (e) { try { $('netStatus').textContent = 'offer failed'; } catch (e2) {} });});
      }
      if (ab && !ab.dataset.bound) { ab.dataset.bound = '1';
        ab.addEventListener('click', function () { BBNet.webrtcAcceptOffer(code ? code.value : '').then(function (c) { if (code) code.value = c; }, function (e) { try { $('netStatus').textContent = 'accept failed'; } catch (e2) {} });});
      }
      if (fb && !fb.dataset.bound) { fb.dataset.bound = '1';
        fb.addEventListener('click', function () { BBNet.webrtcAcceptAnswer(code ? code.value : ''); });
      }
    })();
    BBNet.onLobbyList = function (msg) {
      try {
        var el = $('netLobbies');
        var lobs = (msg.lobbies || []).map(function (l) { return (l.name || l.lobby_id || '?') + '(' + (l.player_count || 0) + '/' + (l.max_slots || 4) + ')'; });
        if (el) el.textContent = lobs.join(' | ') || 'none';
      } catch (e) {}
    };
  }
  if (document.readyState !== 'loading') bind();
  else document.addEventListener('DOMContentLoaded', bind);
})();

// Free-cloud P2P transport (PeerJS cloud, zero user server).
// Host: peerHost(lobby) claims bb2-<lobby>-host. Guest: peerJoin(lobby) dials it.
// 2P v1 (host = seat 0, guest = seat 1). Inputs ride as {f,p} like webrtc.
(function () {
  if (!window.BBNet) return;
  var Net = window.BBNet;
  if (Net.peerHost) return;
  Net.peerConns = {};
  Net.peerLobby = null;
  function peerLog(m) { try { if (Net.log) Net.log(m); } catch (e) {} }
  function peerStatus(m) { try { var el = document.getElementById('netStatus'); if (el) el.textContent = m; } catch (e) {} }
  function cleanLobby(s) { return String(s || 'match').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40) || 'match'; }
  Net.peerCtor = function () {
    if (Net._peerCtor) return Promise.resolve(Net._peerCtor);
    return import('https://esm.sh/peerjs@1.5.4').then(function (mod) {
      var P = mod.Peer || mod.default;
      if (!P) throw new Error('peerjs ctor missing');
      Net._peerCtor = P;
      return P;
    });
  };
  function regConn(id, conn) {
    Net.peerConns[id] = conn;
    conn.on('data', function (d) {
      try {
        if (typeof d === 'string' && (d.indexOf('in:') === 0 || d.indexOf('si:') === 0 || d.indexOf('sync:') === 0 || d === 'rdy')) Net.onSignal({ text: d });
        else if (d && typeof d.f === 'number') Net.onRtcInput(d);
      } catch (e) {}
    });
    conn.on('close', function () { try { delete Net.peerConns[id]; } catch (e2) {} peerStatus('peer left'); });
    conn.on('error', function () { try { delete Net.peerConns[id]; } catch (e3) {} });
  }
  Net.peerHost = function (lobby, seat) {
    Net.isHost = true;
    var lob = cleanLobby(lobby);
    return Net.peerCtor().then(function (P) {
      return new Promise(function (res, rej) {
        var peer;
        try { peer = new P('bb2-' + lob + '-host'); } catch (e) { rej(e); return; }
        var to = setTimeout(function () { rej(new Error('peer-host-timeout')); }, 25000);
        peer.on('open', function (pid) {
          clearTimeout(to);
          Net.peer = peer; Net.peerId = pid; Net.peerLobby = lob;
          Net.mySeat = seat || 0; Net.autoSeats2P();
          peer.on('connection', function (c) { regConn(c.peer, c); peerStatus('peer joined'); });
          peerStatus('peer host ready: ' + lob);
          peerLog('peer host ' + pid);
          res(pid);
        });
        peer.on('error', function (e) { clearTimeout(to); peerStatus('peer host failed'); rej(e); });
      });
    });
  };
  Net.peerJoin = function (lobby, seat) {
    var lob = cleanLobby(lobby);
    return Net.peerCtor().then(function (P) {
      return new Promise(function (res, rej) {
        var peer;
        try { peer = new P(); } catch (e4) { rej(e4); return; }
        var to2 = setTimeout(function () { rej(new Error('peer-join-timeout')); }, 30000);
        peer.on('open', function (pid2) {
          Net.peer = peer; Net.peerId = pid2; Net.peerLobby = lob;
          Net.mySeat = (seat === undefined) ? 1 : seat; Net.autoSeats2P();
          var conn = peer.connect('bb2-' + lob + '-host', { reliable: true });
          conn.on('open', function () {
            clearTimeout(to2);
            regConn('bb2-' + lob + '-host', conn);
            peerStatus('peer joined ' + lob);
            peerLog('peer guest joined ' + lob);
            res(lob);
          });
          conn.on('error', function (e5) { clearTimeout(to2); peerStatus('peer join failed'); rej(e5); });
        });
        peer.on('error', function (e6) { clearTimeout(to2); rej(e6); });
      });
    });
  };
  Net.peerSend = function (frame, pads, h) {
    var n = 0;
    for (var id in Net.peerConns) {
      try {
        var c = Net.peerConns[id];
        if (c && c.open) { c.send(h ? { f: frame, p: pads, h: h } : { f: frame, p: pads }); n++; }
      } catch (e7) {}
    }
    return n;
  };
})();