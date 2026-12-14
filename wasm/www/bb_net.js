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
    transport: 'direct', // direct | perchance | webrtc | peer (zero user server; rollback core shared)
    onLobbyList: null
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
    refreshMem();
    log('net init: need=' + need + ' slots=' + Net.slots.length);
    return need;
  };

  Net.startMatch = function (opts) {
    opts = opts || {};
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
    status('net match active (' + Net.mode + ') seat ' + Net.mySeat);
    log('match start mode=' + Net.mode + ' mySeat=' + Net.mySeat + ' seats=' + Net.seats.join(','));
  };

  Net.stopMatch = function () {
    Net.active = false;
    Net.mode = 'idle';
    status('net idle');
    log('match stopped');
  };

  // Predict remote inputs by repeat-last. True inputs arrive via remoteQueue.
  function predictedPads(fr) {
    var out = [0, 0, 0, 0, 0];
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
    var fr = Net.frame + 1;
    var idx = fr % Net.slots.length;
    var n = 0;
    try { n = ex.bb_net_save(Net.slots[idx], Net.cap); } catch (e) { n = 0; }
    if (!n) { log('save failed fr=' + fr); return null; }
    var pads = [0, 0, 0, 0, 0];
    if (allLocal) {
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
    try { Net.ex.bb_net_load(Net.slots[fr % Net.slots.length], slot.n); } catch (e) { return; }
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
    refreshMem();
    Net.resims++;
  };

  Net.hashVerify = function () {
    try {
      var n = Net.ex.bb_net_verify(Net.slots[Net.frame % Net.slots.length], Net.cap);
      var h = Net.ex.bb_net_hashed(n);
      return { n: n, hashed: h };
    } catch (e) { return null; }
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
    return new Promise(function (resolve, reject) {
      var pc;
      try { pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }); } catch (e) { reject(e); return; }
      Net.rtc = pc;
      var dc = pc.createDataChannel('inputs');
      Net.rtcDc = dc;
      dc.onmessage = function (ev) { try { Net.onRtcInput(JSON.parse(ev.data)); } catch (e) {} };
      dc.onopen = function () { status('webrtc open (host)'); log('webrtc dc open'); };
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
  Net.webrtcSend = function (frame, pads) {
    try { if (Net.rtcDc && Net.rtcDc.readyState === 'open') Net.rtcDc.send(JSON.stringify({ f: frame, p: pads })); } catch (e) {}
  };
  Net.onRtcInput = function (m) {
    if (!m || typeof m.f !== 'number' || !m.p) return;
    Net.remoteQueue[m.f] = m.p;
    for (var s = 0; s < 4; s++) { if (m.p[s] !== undefined) Net.lastRemote[s] = m.p[s]; }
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
    } else if (msg.op === 'signal' || msg.op === 'relay') {
      // Phase C: seated input relay arrives here. Type values outside ICE 130-136.
      try { Net.onSignal(msg); } catch (e) {}
    } else if (msg.op === 'joined') {
      if (msg.lobby) Net.lobbyId = msg.lobby;
      status('lobby: ' + Net.lobbyId);
      log('joined lobby=' + Net.lobbyId);
    } else if (msg.op === 'input') {
      if (typeof msg.f === "number" && msg.p) {
        try { Net.onRemoteInputs(msg.f | 0, msg.p.slice ? msg.p.slice(0, 4) : msg.p); } catch (e) {}
      }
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
  Net.launch = function () { return Net.send({ op: 'launch', lobby_id: Net.lobbyId }); };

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
      if (typeof t === 'string' && t.indexOf('in:') === 0) {
        var parts = t.split(':');
        fr = parseInt(parts[1], 10) || 0; pad = parseInt(parts[2], 10) || 0; ok = true;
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

  // Phase C: broadcast local input at 30 Hz on every OPEN transport.
  Net.sendInput = function (frame, pad) {
    var any = false;
    try {
      if (Net.ws && Net.ws.readyState === 1) {
        var text = 'in:' + frame + ':' + (pad || 0);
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
        Net.webrtcSend(frame, Ow);
        any = true;
      }
    } catch (e) {}
    try {
      var Ow2 = (Net.inputs[frame] || [0, 0, 0, 0, 0]).slice();
      Ow2[Net.mySeat] = pad || 0;
      if (Net.peerSend && Net.peerSend(frame, Ow2) > 0) any = true;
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
      function ex() { return (window.BBNet && BBNet.ex) ? BBNet.ex : null; }
      dump.addEventListener('click', function () {
        try {
          var e = ex(); if (!e) { if (info) info.textContent = 'boot first'; return; }
          var lines = [];
          for (var r = 0; r < 13; r++) {
            var cells = [];
            for (var c = 0; c < 17; c++) {
              var v = e.bb_dbg_wram_byte(0x1a0c0 + r * 0x40 + c * 2) & 0xff;
              cells.push(('0' + v.toString(16)).slice(-2));
            }
            lines.push(cells.join(' '));
          }
          box.value = lines.join('\n');
          if (info) info.textContent = 'dumped 13x17';
        } catch (err) { if (info) info.textContent = 'dump failed'; }
      });
      apply.addEventListener('click', function () {
        try {
          var e2 = ex(); if (!e2) { if (info) info.textContent = 'boot first'; return; }
          var rows = box.value.split('\n');
          var n = 0;
          for (var r2 = 0; r2 < 13; r2++) {
            var toks = (rows[r2] || '').trim().split(/\s+/);
            for (var c2 = 0; c2 < 17; c2++) {
              var t = parseInt(toks[c2] || '20', 16);
              if (isNaN(t)) continue;
              e2.bb_dbg_wram_set(0x1a0c0 + r2 * 0x40 + c2 * 2, t & 0xff);
              n++;
            }
          }
          if (info) info.textContent = 'wrote ' + n + ' tiles';
        } catch (err2) { if (info) info.textContent = 'apply failed'; }
      });
    })();

    try { var _r = localStorage.getItem('bbRelay'); if (_r && $('netRelay')) $('netRelay').value = _r; } catch (e) {}
    start.addEventListener('click', function () {
      try {
        var mode = ($('netMode') || {}).value || 'loopback';
        var seat = parseInt((($('netSeat') || {}).value || '0'), 10) || 0;
        if (mode === 'lobby') { try { BBNet.mySeat = seat; BBNet.autoSeats2P(); } catch (e) {} }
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
        if (typeof d === 'string' && d.indexOf('in:') === 0) Net.onSignal({ text: d });
        else if (d && typeof d.f === 'number') Net.onRtcInput(d);
      } catch (e) {}
    });
    conn.on('close', function () { try { delete Net.peerConns[id]; } catch (e2) {} peerStatus('peer left'); });
    conn.on('error', function () { try { delete Net.peerConns[id]; } catch (e3) {} });
  }
  Net.peerHost = function (lobby, seat) {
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
  Net.peerSend = function (frame, pads) {
    var n = 0;
    for (var id in Net.peerConns) {
      try {
        var c = Net.peerConns[id];
        if (c && c.open) { c.send({ f: frame, p: pads }); n++; }
      } catch (e7) {}
    }
    return n;
  };
})();