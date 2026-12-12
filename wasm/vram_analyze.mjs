// VRAM analyze at battle options screen: BG bases, tilemap text runs, tile->ROM matches.
import fs from "node:fs";
const wasmPath = process.argv[2];
const romPath = process.argv[3];
const wasmBuf = fs.readFileSync(wasmPath);
const romBuf = fs.readFileSync(romPath);
const sigToType = { 0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22 };
const typeResult = { 0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0 };
const importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
const mod = new WebAssembly.Module(wasmBuf);
const imports = WebAssembly.Module.imports(mod);
const env = {};
imports.filter(i => i.kind === "function").forEach((imp, idx) => {
  const sig = importSigs[idx];
  const res = sig !== undefined ? typeResult[sigToType[sig]] : 0;
  env[imp.name] = (...a) => { if (res === 2) return 0n; return 0; };
});
const inst = new WebAssembly.Instance(mod, { env });
const ex = inst.exports;
if (ex.__wasm_call_ctors) ex.__wasm_call_ctors();
const mem = () => new Uint8Array(ex.memory.buffer);
const romPtr = ex.malloc(romBuf.length + 64);
mem().set(romBuf, romPtr);
ex.bb_boot(romPtr, romBuf.length);
function padFor(f) {
  if (f >= 380 && f < 395) return 0x08;
  if (f >= 650 && f < 662) return 0x20;
  if (f >= 750 && f < 765) return 0x08;
  if (f >= 1150 && f < 1165) return 0x08;
  if (f >= 1500 && f < 1515) return 0x08;
  if (f >= 1750 && f < 1765) return 0x08;
  return 0;
}
for (let f = 1; f <= 2000; f++) { ex.bb_set_pad(0, padFor(f)); ex.bb_run_frame(); }
const hx = (v) => "0x" + (v >>> 0).toString(16);
console.log("bgmode=" + ex.bb_dbg_bgmode());
console.log("bg1map=" + hx(ex.bb_dbg_bg1map()) + " bg1chr=" + hx(ex.bb_dbg_bg1chr()));
console.log("bg2map=" + hx(ex.bb_dbg_bg2map()) + " bg2chr=" + hx(ex.bb_dbg_bg2chr()));
// tilemap rows at bg1map: print 8 rows of 32 words as hex (low byte focus)
const mapBase = ex.bb_dbg_bg1map() >>> 0;
console.log("tilemap rows at " + hx(mapBase) + " (tile# = word&0x3ff):");
for (let r = 0; r < 10; r++) {
  let row = [];
  for (let c = 0; c < 32; c++) {
    const w = ex.bb_dbg_vram_word(mapBase + r * 32 + c) >>> 0;
    row.push((w & 0x3ff).toString(16).padStart(3, "0") + ((w & 0x1c00) ? "'" : " "));
  }
  console.log("r" + r + ": " + row.join(" "));
}
// tile->ROM exact matches: reconstruct 32 LE bytes per tile, search ROM
const rom = Buffer.from(romBuf);
let checked = 0, matched = 0;
let firstHits = [];
const chrBase = ex.bb_dbg_bg1chr() >>> 0;
// check tiles 0..512
for (let t = 0; t < 512; t++) {
  const bytes = Buffer.alloc(32);
  for (let w = 0; w < 16; w++) {
    const v = ex.bb_dbg_vram_word(chrBase + t * 16 + w) >>> 0;
    bytes[w * 2] = v & 0xff; bytes[w * 2 + 1] = (v >> 8) & 0xff;
  }
  // skip blank tiles
  let nz = 0;
  for (let i = 0; i < 32; i++) if (bytes[i]) nz++;
  if (nz === 0) continue;
  checked++;
  const idx = rom.indexOf(bytes);
  if (idx >= 0) {
    matched++;
    if (firstHits.length < 10) firstHits.push("tile" + t + "@rom" + hx(idx));
  }
}
console.log("tiles checked=" + checked + " exactROMmatch=" + matched);
console.log("hits: " + firstHits.join(" "));
console.log("DONE vram");
