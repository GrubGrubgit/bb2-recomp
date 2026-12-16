// net_setup_sync_probe: two independent wasm instances + two BBNet copies,
// lagged fake transport. A (seat0) is setup controller; B (seat1) follower.
// Asserts sampled snapshot hashes match at takeover / round-live / +600 live /
// post-winner / round2 checkpoints, desync counters stay 0, and both peers
// derive winner=seat1 -> nextController=1 after A suicides in live play.
import fs from "node:fs";
import vm from "node:vm";
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var LAG = 3;
var MAXITER = 30000;
function HX(x, n) { var s = (x >>> 0).toString(16); while (s.length < n) s = "0" + s; return s; }
var importSigs = [0,4,1,4,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var mod = new WebAssembly.Module(wasmBuf);
function makeEx() {
  var env = {};
  WebAssembly.Module.imports(mod).filter(function(i){return i.kind==="function";}).forEach(function(imp,idx){
    var s = importSigs[idx]; var r = (s!==undefined)?typeResult[sigToType[s]]:0;
    env[imp.name] = function(){ if(r===2) return 0n; return 0; };
  });
  var ex = new WebAssembly.Instance(mod,{env:env}).exports;
  if (ex.__wasm_call_ctors) ex.__wasm_call_ctors();
  var rp = ex.malloc(romBuf.length+64);
  new Uint8Array(ex.memory.buffer).set(romBuf, rp);
  if (ex.bb_boot(rp, romBuf.length) !== 0) throw Error("boot failed");
  return ex;
}
const netCode = fs.readFileSync(new URL("www/bb_net.js", import.meta.url), "utf8");
function makePeer(ex, mySeat) {
  const els = {};
  const mkEl = () => ({ dataset: {}, textContent: "", value: "", scrollTop: 0, scrollHeight: 0, addEventListener() {}, appendChild() {} });
  const box = {
    console: { log: () => {}, warn: console.warn, error: console.error },
    setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {},
    document: { readyState: "loading", getElementById: (id) => els[id] || (els[id] = mkEl()), addEventListener: () => {} },
    localStorage: { getItem: () => null, setItem: () => {} },
  };
  box.window = box; box.globalThis = box;
  vm.runInNewContext(netCode, box, { filename: "bb_net.js" });
  const Net = box.BBNet;
  Net.init(ex);
  Net.mySeat = mySeat;
  Net.autoSeats2P();
  return Net;
}
const exA = makeEx(), exB = makeEx();
const A = makePeer(exA, 0);
const B = makePeer(exB, 1);
const rbA = a => exA.bb_dbg_wram_byte(a) & 255;
const queue = []; // {at, to, text}
let iter = 0;
function wire(fromNet, toNet) {
  fromNet.ws = { readyState: 1, send: (s) => {
    let m = null; try { m = JSON.parse(s); } catch (e) { return; }
    if (m && m.op === "signal" && typeof m.text === "string") queue.push({ at: iter + LAG, to: toNet, text: m.text });
  }};
}
wire(A, B); wire(B, A);
function deliver() {
  for (let i = queue.length - 1; i >= 0; i--) {
    if (queue[i].at <= iter) { const q = queue.splice(i, 1)[0]; try { q.to.onSignal({ text: q.text }); } catch (e) { console.log("DELIVER_ERR", e.message); } }
  }
}
// Host launch: cfg + sync signal to B; A begins as controller, B via signal.
A.launch();
console.log("LAUNCHED A phase", A.phase, "controller", A.controllerSeat, "B phase(pending)", B.phase);
// --- script state (A-local decisions; B follows purely via synced inputs) ---
let tkFrame = -1, stageDoneFrame = -1, pokeFrame = -1, disarmFrame = -1;
let liveTarget = -1, winnerTarget = -1, r2Target = -1;
const hashes = {}; // frame -> {A, B}
const TARGETS = new Set();
const cmpDone = {};
// Compare pre-frame-F snapshots by loading each into a third instance and
// hashing its ring-blanked verify output (immune to prediction timing:
// slots are re-saved by resims, so a comparison a few frames later hashes
// the converged state).
const exC = makeEx();
const cCap = exC.bb_net_need();
const cBuf = exC.malloc(cCap);
const cScratch = exC.malloc(cCap);
function fnv1a(mem, ptr, len) {
  let h = 0x811c9dc5;
  for (let i = 0; i < len; i += 16) {
    h ^= mem[ptr + i] & 0xff; h = Math.imul(h, 0x01000193) >>> 0;
    if (i + 5 < len) { h ^= mem[ptr + i + 5] & 0xff; h = Math.imul(h, 0x01000193) >>> 0; }
    if (i + 11 < len) { h ^= mem[ptr + i + 11] & 0xff; h = Math.imul(h, 0x01000193) >>> 0; }
    if (i + 13 < len) { h ^= mem[ptr + i + 13] & 0xff; h = Math.imul(h, 0x01000193) >>> 0; }
  }
  h ^= len & 0xffffffff; h = Math.imul(h, 0x01000193) >>> 0;
  return ("00000000" + h.toString(16)).slice(-8);
}
function slotHash(peer, F) {
  const idx = F % peer.slots.length;
  const s = peer.snaps[idx];
  if (!s || s.fr !== F) {
    if (!peer._dbgSlot) { peer._dbgSlot = true; console.log("SLOTDBG peer.frame", peer.frame, "slots", peer.slots.length, "idx", idx, "snap.fr", s ? s.fr : null, "snaps.len", peer.snaps.length); }
    return null;
  }
  const bytes = new Uint8Array(peer.ex.memory.buffer).slice(peer.slots[idx], peer.slots[idx] + s.n);
  new Uint8Array(exC.memory.buffer).set(bytes, cBuf);
  if (exC.bb_net_load(cBuf, s.n) !== 1) return "LOADFAIL";
  const n = exC.bb_net_verify(cScratch, cCap);
  if (!n) return null;
  return fnv1a(new Uint8Array(exC.memory.buffer), cScratch, exC.bb_net_hashed(n));
}
function stateSig(peer, F) {
  const idx = F % peer.slots.length; const s = peer.snaps[idx];
  if (!s || s.fr !== F) return null;
  const raw = new Uint8Array(peer.ex.memory.buffer).slice(peer.slots[idx], peer.slots[idx] + s.n);
  new Uint8Array(exC.memory.buffer).set(raw, cBuf);
  if (exC.bb_net_load(cBuf, s.n) !== 1) return { loadFail: true, raw, ha: null };
  const wHash = exC.bb_dbg_wram_hash(0, 0x20000) >>> 0;
  let vh = 0x811c9dc5;
  for (let i = 0; i < 0x8000; i++) { vh ^= exC.bb_dbg_vram_word(i) & 0xffff; vh = Math.imul(vh, 0x01000193) >>> 0; }
  let ch = 0x811c9dc5;
  for (let i = 0; i < 256; i++) { ch ^= exC.bb_dbg_cgram_word(i) & 0xffff; ch = Math.imul(ch, 0x01000193) >>> 0; }
  const oam = [];
  for (let i = 0; i < 256; i++) oam.push(exC.bb_dbg_oam_word(i));
  const n = exC.bb_net_verify(cScratch, cCap);
  const ha = n ? fnv1a(new Uint8Array(exC.memory.buffer), cScratch, exC.bb_net_hashed(n)) : null;
  return { wHash, vh, ch, oam, ha, raw };
}
let snapRangeDumped = false;
function dumpRawRanges(A0, B0, F) {
  snapRangeDumped = true;
  const a = A0.raw, b = B0.raw;
  console.log("RAWDIFF frame", F, "lenA", a.length, "lenB", b.length);
  let groups = 0, tot = 0, i = 0;
  const lim = Math.min(a.length, b.length);
  while (i < lim) {
    if (a[i] !== b[i]) {
      const st = i;
      while (i < lim && a[i] !== b[i]) i++;
      tot += i - st;
      if (groups < 30) console.log("RAWDIFF range", st.toString(16), "-", (i - 1).toString(16), "len", i - st, "A", Buffer.from(a.subarray(st, Math.min(i, st + 8))).toString("hex"), "B", Buffer.from(b.subarray(st, Math.min(i, st + 8))).toString("hex"));
      groups++;
    } else i++;
  }
  console.log("RAWDIFF totalDiffBytes", tot, "groups", groups, "lenDiff", a.length - b.length);
}
function tryCompare() {
  for (const F of TARGETS) {
    if (cmpDone[F] !== undefined) continue;
    if (A.frame < F + 2 || B.frame < F + 2) continue;
    const A0 = stateSig(A, F), B0 = stateSig(B, F);
    if (!A0 || !B0 || A0.ha === null || B0.ha === null) {
      if (A.frame >= F + 25 && B.frame >= F + 25) { console.log("HASH", F, "MISSING", A0 ? A0.ha : null, B0 ? B0.ha : null); cmpDone[F] = false; }
      continue;
    }
    let oamEq = true;
    for (let k = 0; k < 256; k++) if (A0.oam[k] !== B0.oam[k]) { oamEq = false; break; }
    const eq = !A0.loadFail && !B0.loadFail && A0.wHash === B0.wHash && A0.vh === B0.vh && A0.ch === B0.ch && oamEq;
    cmpDone[F] = eq;
    console.log("HASH", F, eq ? "MATCH" : "MISMATCH", A0.ha, B0.ha, "stateEq", eq, "wHashEq", A0.wHash === B0.wHash, "vramEq", A0.vh === B0.vh, "cgramEq", A0.ch === B0.ch, "oamEq", oamEq);
    if (!eq) dumpDiff(F);
    else if (A0.ha !== B0.ha && !snapRangeDumped) dumpRawRanges(A0, B0, F);
  }
}
let diffDumped = false;
function dumpDiff(F) {
  if (diffDumped) return; diffDumped = true;
  const snap = (peer) => {
    const idx = F % peer.slots.length; const s = peer.snaps[idx];
    if (!s || s.fr !== F) return null;
    const bytes = new Uint8Array(peer.ex.memory.buffer).slice(peer.slots[idx], peer.slots[idx] + s.n);
    new Uint8Array(exC.memory.buffer).set(bytes, cBuf);
    if (exC.bb_net_load(cBuf, s.n) !== 1) return null;
    const w = new Uint8Array(0x20000);
    for (let i = 0; i < 0x20000; i++) w[i] = exC.bb_dbg_wram_byte(i);
    const oam = [];
    for (let i = 0; i < 256; i++) oam.push(exC.bb_dbg_oam_word(i));
    return { w, oam };
  };
  const A0 = snap(A), B0 = snap(B);
  console.log("DIFFDUMP frame", F, "resims A/B", A.resims, B.resims, "mispred", A.mispredicts, B.mispredicts);
  if (!A0 || !B0) { console.log("DIFFDUMP snap fail", !!A0, !!B0); return; }
  let groups = 0, i = 0;
  while (i < 0x20000 && groups < 40) {
    if (A0.w[i] !== B0.w[i]) {
      const st = i;
      while (i < 0x20000 && A0.w[i] !== B0.w[i]) i++;
      console.log("WDIFF", st.toString(16), "-", (i - 1).toString(16), "A", Buffer.from(A0.w.subarray(st, Math.min(i, st + 12))).toString("hex"), "B", Buffer.from(B0.w.subarray(st, Math.min(i, st + 12))).toString("hex"));
      groups++;
    } else i++;
  }
  let od = 0;
  for (let k = 0; k < 256; k++) if (A0.oam[k] !== B0.oam[k]) od++;
  console.log("WDIFF groupsShown", groups, "oamDiffWords", od);
  done = true;
}
function padA() {
  const f = A.frame + 1; // frame about to step
  let p = 0;
  if (tkFrame < 0) {
    if (f >= 950 && f < 965) p = 0x100;
    return p;
  }
  const t = f - tkFrame;
  if (stageDoneFrame < 0) {
    if (t >= 0 && t < 240 && (t % 75) < 15) p = 0x20;               // 4x DOWN -> seat row
    else if (t >= 300 && t < 315) p = 0x20;                          // DOWN -> stage row
    else if (t >= 375 && (rbA(0x1ccd) & 7) !== 0 && ((t - 375) % 75) < 15) p = 0x80; // R until latch 0
    if (t >= 375 && (rbA(0x1ccd) & 7) === 0) { stageDoneFrame = f; pokeFrame = f + 30; }
    return p;
  }
  if (f >= pokeFrame + 30 && f < pokeFrame + 45) return 0x8;         // START disarm
  if (f >= pokeFrame + 45 && f < pokeFrame + 60) { disarmFrame = f; }
  if (disarmFrame > 0 && f >= disarmFrame + 350 && f < disarmFrame + 365) return 0x8; // confirm stage
  if (liveTarget > 0) {
    const lt = f - liveTarget;
    if (lt >= 600 && lt < 630) return 0x100;                          // suicide bomb hold
    if (lt >= 0 && lt < 60) return 0x80;                              // move east
  }
  return p;
}
function padB() {
  const f = B.frame + 1;
  if (liveTarget > 0) {
    const lt = f - liveTarget;
    if (lt >= 0 && lt < 60) return 0x40;                              // move west
    if (lt >= 200 && lt < 260) return 0x10;                           // move north
  }
  return 0;
}
function poke(ex) { ex.bb_dbg_wram_set(0x14050 + 2*2, 2); ex.bb_dbg_wram_set(0x14050 + 2*3, 2); }
let pokedA = false, pokedB = false;
let done = false;
for (iter = 0; iter < MAXITER && !done; iter++) {
  deliver();
  if (tkFrame < 0 && A.ex.bb_menu_takeover()) { tkFrame = A.frame; TARGETS.add(tkFrame + 30); console.log("TAKEOVER A frame", tkFrame); }
  if (pokeFrame > 0) {
    if (!pokedA && A.frame >= pokeFrame) { poke(exA); pokedA = true; console.log("POKE A @", A.frame); }
    if (!pokedB && B.frame >= pokeFrame) { poke(exB); pokedB = true; console.log("POKE B @", B.frame); }
  }
  const pa = padA(), pb = padB();
  A.step(pa, [pa, 0, 0, 0, 0]);
  A.sendInput(A.frame, pa);
  B.step(pb, [0, pb, 0, 0, 0]);
  B.sendInput(B.frame, pb);
  tryCompare();
  if (iter % 1000 === 0) console.log("ITER", iter, "A.f", A.frame, A.phase, "B.f", B.frame, B.phase, "ctrl", A.controllerSeat, B.controllerSeat, "desync", A.desyncs, B.desyncs);
  if (liveTarget < 0 && exA.bb_menu_in_round()) {
    liveTarget = A.frame; TARGETS.add(liveTarget + 120); TARGETS.add(liveTarget + 600); for (let F = liveTarget; F <= liveTarget + 124; F += 4) TARGETS.add(F);
    console.log("LIVE A frame", liveTarget, "phases", A.phase, B.phase);
  }
  if (winnerTarget < 0 && A.winnerSeat === 1) {
    winnerTarget = A.frame; TARGETS.add(winnerTarget + 300);
    console.log("WINNER A frame", winnerTarget, "nextCtrl A/B", A.nextControllerSeat, B.nextControllerSeat);
  }
  if (winnerTarget > 0 && r2Target < 0 && A.roundSeq >= 2 && exA.bb_menu_in_round()) {
    r2Target = A.frame; TARGETS.add(r2Target + 300); console.log("R2LIVE A frame", r2Target);
  }
  if (r2Target > 0 && A.frame >= r2Target + 310 && B.frame >= r2Target + 310) done = true;
}
tryCompare();
console.log("LOOP_END iter", iter, "A.f", A.frame, A.phase, "B.f", B.frame, B.phase);
console.log("WINNER A", A.winnerSeat, A.nextControllerSeat, "B", B.winnerSeat, B.nextControllerSeat, "roundSeq", A.roundSeq, B.roundSeq);
console.log("DESYNC A", A.desyncs, "B", B.desyncs, "resims A", A.resims, "B", B.resims, "mispred A", A.mispredicts, "B", B.mispredicts);
function cmp(F, label) {
  const r = cmpDone[F];
  if (r === undefined) { console.log("HASH", label, F, "NOT_COMPARED"); return false; }
  console.log("HASH", label, F, r ? "MATCH" : "MISMATCH");
  return r;
}
let allOk = true;
if (tkFrame > 0) allOk = cmp(tkFrame + 30, "takeover+30") && allOk;
if (liveTarget > 0) {
  allOk = cmp(liveTarget + 120, "round-live+120") && allOk;
  allOk = cmp(liveTarget + 600, "live+600") && allOk;
}
if (winnerTarget > 0) allOk = cmp(winnerTarget + 300, "post-winner+300") && allOk;
if (r2Target > 0) allOk = cmp(r2Target + 300, "round2+300") && allOk;
const winOk = A.winnerSeat === 1 && B.winnerSeat === 1 && A.nextControllerSeat === 1 && B.nextControllerSeat === 1;
console.log("WINNER_OK", winOk);
if (!winOk || A.desyncs !== 0 || B.desyncs !== 0) allOk = false;
console.log(allOk ? "SYNC_PROBE_OK" : "SYNC_PROBE_FAIL");
if (!allOk) process.exit(1);
