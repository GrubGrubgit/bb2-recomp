// Font-map correction probe (device): dump VRAM tiles 256-319 + correlate
// with the known battle-options strings so bb_menu_glyph_fix() can correct
// any non-linear Hudson ordering.
// Usage: node font_map_probe.mjs <bb2.wasm> <rom.sfc> <outdir>
// (Requires a bb2.wasm built WITH bb_menu.c; uses only pre-existing
// bb_dbg_* readers + the new bb_menu_* getters for cross-check.)
import fs from "node:fs";
import path from "node:path";
const wasmPath = process.argv[2];
const romPath = process.argv[3];
const outDir = process.argv[4] || ".";
const wasmBuf = fs.readFileSync(wasmPath);
const romBuf = fs.readFileSync(romPath);
const sigToType = { 0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22 };
const typeResult = { 0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0 };
const importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
const mod = new WebAssembly.Module(wasmBuf);
const env = {};
WebAssembly.Module.imports(mod).filter(i => i.kind === "function").forEach((imp, idx) => {
  const sig = importSigs[idx];
  const res = sig !== undefined ? typeResult[sigToType[sig]] : 0;
  env[imp.name] = (...a) => { if (res === 2) return 0n; return 0; };
});
const inst = new WebAssembly.Instance(mod, { env });
const ex = inst.exports;
const mem = () => new Uint8Array(ex.memory.buffer);
if (ex.__wasm_call_ctors) ex.__wasm_call_ctors();
const romPtr = ex.malloc(romBuf.length + 64);
mem().set(romBuf, romPtr);
console.log("boot rc=" + ex.bb_boot(romPtr, romBuf.length));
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
console.log("bgmode=" + ex.bb_dbg_bgmode() + " bg1map=0x" + ex.bb_dbg_bg1map().toString(16) +
  " bg1chr=0x" + ex.bb_dbg_bg1chr().toString(16));
// Dump tiles 256..319 (64 tiles x 16 words) for offline correlation.
const chrBase = ex.bb_dbg_bg1chr() >>> 0;
const out = Buffer.alloc(64 * 16 * 2);
for (let t = 0; t < 64; t++) for (let wI = 0; wI < 16; wI++) {
  const v = ex.bb_dbg_vram_word(chrBase + 256 * 16 + t * 16 + wI) >>> 0;
  out[(t * 16 + wI) * 2] = v & 0xff; out[(t * 16 + wI) * 2 + 1] = (v >> 8) & 0xff;
}
fs.writeFileSync(path.join(outDir, "font_tiles_256_319.bin"), out);
// Tilemap rows at bg1map for string correlation.
const mapBase = ex.bb_dbg_bg1map() >>> 0;
let rows = [];
for (let r = 0; r < 16; r++) {
  let row = [];
  for (let c = 0; c < 32; c++) row.push(ex.bb_dbg_vram_word(mapBase + r * 32 + c) >>> 0);
  rows.push(row);
}
fs.writeFileSync(path.join(outDir, "font_map_rows.json"), JSON.stringify(rows));
// Menu getters cross-check (closed state).
try {
  console.log("menu_open=" + ex.bb_menu_is_open() + " com=" + ex.bb_menu_com() +
    " bat=" + ex.bb_menu_battle() + " time=" + ex.bb_menu_time() +
    " gb=" + ex.bb_menu_gbomber() + " cur=" + ex.bb_menu_cursor());
} catch (e) { console.log("menu getters missing: " + e.message); }
console.log("DONE fontmap");
