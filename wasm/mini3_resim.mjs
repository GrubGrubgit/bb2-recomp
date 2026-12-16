// mini3_resim: isolate resim-replay exactness in live round.
// Reach live (probe pad script), snapshot pre-X, step V[0..9] direct,
// then replay V from snapshot under variants; compare WRAM+OAM+hash.
import fs from "node:fs";
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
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
const ex = makeEx();
const cap = ex.bb_net_need();
const snapX = ex.malloc(cap), verScratch = ex.malloc(cap);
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
function curHash() {
  const n = ex.bb_net_verify(verScratch, cap);
  return fnv1a(new Uint8Array(ex.memory.buffer), verScratch, ex.bb_net_hashed(n));
}
function capWRAM() {
  const w = new Uint8Array(0x20000);
  for (let i = 0; i < 0x20000; i++) w[i] = ex.bb_dbg_wram_byte(i);
  const oam = [];
  for (let i = 0; i < 256; i++) oam.push(ex.bb_dbg_oam_word(i));
  return { w, oam };
}
function step(p0, p1) { ex.bb_set_pad(0, p0); ex.bb_set_pad(1, p1); ex.bb_set_pad(2, 0); ex.bb_set_pad(3, 0); ex.bb_set_pad(4, 0); ex.bb_run_frame(); }
const rb = a => ex.bb_dbg_wram_byte(a) & 255;
let tkFrame = -1, stageDoneFrame = -1, pokeFrame = -1, disarmFrame = -1, liveTarget = -1;
let poked = false;
function poke() { ex.bb_dbg_wram_set(0x14050 + 2*2, 2); ex.bb_dbg_wram_set(0x14050 + 2*3, 2); }
function padA(f) {
  let p = 0;
  if (tkFrame < 0) { if (f >= 950 && f < 965) p = 0x100; return p; }
  const t = f - tkFrame;
  if (stageDoneFrame < 0) {
    if (t >= 0 && t < 240 && (t % 75) < 15) p = 0x20;
    else if (t >= 300 && t < 315) p = 0x20;
    else if (t >= 375 && (rb(0x1ccd) & 7) !== 0 && ((t - 375) % 75) < 15) p = 0x80;
    if (t >= 375 && (rb(0x1ccd) & 7) === 0) { stageDoneFrame = f; pokeFrame = f + 30; }
    return p;
  }
  if (f >= pokeFrame + 30 && f < pokeFrame + 45) return 0x8;
  if (f >= pokeFrame + 45 && f < pokeFrame + 60) { disarmFrame = f; }
  if (disarmFrame > 0 && f >= disarmFrame + 350 && f < disarmFrame + 365) return 0x8;
  if (liveTarget > 0) {
    const lt = f - liveTarget;
    if (lt >= 600 && lt < 630) return 0x100;
    if (lt >= 0 && lt < 60) return 0x80;
  }
  return p;
}
function padB(f) {
  if (liveTarget > 0) {
    const lt = f - liveTarget;
    if (lt >= 0 && lt < 60) return 0x40;
    if (lt >= 200 && lt < 260) return 0x10;
  }
  return 0;
}
let f = 0;
const XOFF = 30;
while (liveTarget < 0 || f < liveTarget + XOFF) {
  if (tkFrame < 0 && ex.bb_menu_takeover()) tkFrame = f;
  if (pokeFrame > 0 && !poked && f >= pokeFrame) { poke(); poked = true; }
  step(padA(f + 1), padB(f + 1));
  f++;
  if (liveTarget < 0 && ex.bb_menu_in_round()) { liveTarget = f; console.log("LIVE at", f); }
  if (f > 20000) throw Error("never live");
}
console.log("AT_X frame", f, "liveTarget", liveTarget);
// snapshot pre-X (state after f frames)
const nX = ex.bb_net_save(snapX, cap);
console.log("SNAP n", nX, "hash", curHash());
const V = [];
for (let i = 0; i < 10; i++) V.push([i < 5 ? 0x80 : 0, 0x40]);
function runV(spec) {
  if (spec) ex.bb_net_speculative(1);
  for (const [p0, p1] of V) step(p0, p1);
  if (spec) ex.bb_net_speculative(0);
}
function compare(label, ref) {
  const c = capWRAM(); const h = curHash();
  let groups = 0, tot = 0, i = 0;
  const lines = [];
  while (i < 0x20000) {
    if (ref.w[i] !== c.w[i]) {
      const st = i; let cnt = 0;
      while (i < 0x20000 && ref.w[i] !== c.w[i]) { i++; cnt++; }
      tot += cnt;
      if (groups < 25) lines.push("WDIFF " + st.toString(16) + "-" + (i - 1).toString(16) + " ref " + Buffer.from(ref.w.subarray(st, Math.min(i, st + 10))).toString("hex") + " got " + Buffer.from(c.w.subarray(st, Math.min(i, st + 10))).toString("hex"));
      groups++;
    } else i++;
  }
  let od = 0; const oidx = [];
  for (let k = 0; k < 256; k++) if (ref.oam[k] !== c.oam[k]) { od++; if (oidx.length < 10) oidx.push(k + ":" + ref.oam[k].toString(16) + ">" + c.oam[k].toString(16)); }
  console.log(label, "hash", h, "wramDiffBytes", tot, "groups", groups, "oamDiff", od, oidx.join(" "));
  for (const L of lines) console.log(" ", L);
  return h;
}
// 1 direct
runV(false);
const ref = capWRAM(); const href = curHash();
console.log("DIRECT hash", href);
// 2 speculative replay after advancing 37 dummy frames
for (let i = 0; i < 37; i++) step(0, 0);
if (ex.bb_net_load(snapX, nX) !== 1) throw Error("load fail");
runV(true);
compare("SPEC_REPLAY(after37)", ref);
// 3 nospec replay after advancing 37 dummy frames
for (let i = 0; i < 37; i++) step(0, 0);
if (ex.bb_net_load(snapX, nX) !== 1) throw Error("load fail");
runV(false);
compare("NOSPEC_REPLAY(after37)", ref);
// 4 nospec immediate replay (statics at X+10)
if (ex.bb_net_load(snapX, nX) !== 1) throw Error("load fail");
runV(false);
compare("NOSPEC_REPLAY(immediate)", ref);
// 5 spec immediate replay
if (ex.bb_net_load(snapX, nX) !== 1) throw Error("load fail");
runV(true);
compare("SPEC_REPLAY(immediate)", ref);
console.log("MINI3_DONE refHash", href);
