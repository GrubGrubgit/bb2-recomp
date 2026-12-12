// Options WRAM hunt: drive to battle options screen, apply one change per mode,
// snapshot full WRAM + VRAM/CGRAM + screenshot.
// Usage: node options_wram_hunt.mjs <bb2.wasm> <rom.sfc> <outdir> <mode>
// modes: base, base2, r0, d1r, d2r, d3r, left0
import fs from "node:fs";
import path from "node:path";

const wasmPath = process.argv[2];
const romPath = process.argv[3];
const outDir = process.argv[4] || ".";
const mode = process.argv[5] || "base";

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
const mem = () => new Uint8Array(ex.memory.buffer);
if (ex.__wasm_call_ctors) ex.__wasm_call_ctors();
const romPtr = ex.malloc(romBuf.length + 64);
mem().set(romBuf, romPtr);
console.log("boot rc=" + ex.bb_boot(romPtr, romBuf.length));

function basePad(f) {
  if (f >= 380 && f < 395) return 0x08;   // title Start
  if (f >= 650 && f < 662) return 0x20;   // title Down -> BATTLE
  if (f >= 750 && f < 765) return 0x08;   // battle Start
  if (f >= 1150 && f < 1165) return 0x08; // single/tag Start
  if (f >= 1500 && f < 1515) return 0x08; // char select Start
  if (f >= 1750 && f < 1765) return 0x08; // -> options screen
  return 0;
}

function modePad(f) {
  const b = basePad(f);
  if (b) return b;
  if (f < 1820 || f >= 2000) return 0;
  // options settled by ~1820. Apply one change per mode.
  if (mode === "r0") {
    if (f >= 1850 && f < 1865) return 0x80; // Right on row 0
    return 0;
  }
  if (mode === "left0") {
    if (f >= 1850 && f < 1865) return 0x40; // Left on row 0
    return 0;
  }
  if (mode === "d1r") {
    if (f >= 1850 && f < 1862) return 0x20; // Down to row 1
    if (f >= 1880 && f < 1895) return 0x80; // Right
    return 0;
  }
  if (mode === "d2r") {
    if (f >= 1850 && f < 1862) return 0x20; // Down
    if (f >= 1870 && f < 1882) return 0x20; // Down to row 2
    if (f >= 1890 && f < 1905) return 0x80; // Right
    return 0;
  }
  if (mode === "d3r") {
    if (f >= 1850 && f < 1862) return 0x20;
    if (f >= 1870 && f < 1882) return 0x20;
    if (f >= 1888 && f < 1900) return 0x20; // row 3
    if (f >= 1910 && f < 1925) return 0x80; // Right
    return 0;
  }
  return 0; // base, base2: no changes
}

const SNAP_F = 2000;
for (let f = 1; f <= SNAP_F; f++) {
  ex.bb_set_pad(0, modePad(f));
  ex.bb_run_frame();
  if (f % 500 === 0) console.log("f=" + f);
}

// screenshot
{
  const ptr = ex.bb_video_ptr();
  const px = Buffer.from(mem().subarray(ptr, ptr + 256 * 224 * 4));
  const rgb = Buffer.alloc(256 * 224 * 3);
  for (let i = 0, j = 0; i < px.length; i += 4, j += 3) { rgb[j] = px[i]; rgb[j+1] = px[i+1]; rgb[j+2] = px[i+2]; }
  fs.writeFileSync(path.join(outDir, "opt_" + mode + ".ppm"), Buffer.concat([Buffer.from("P6\n256 224\n255\n", "ascii"), rgb]));
}

// WRAM full dump via byte reader
{
  const N = 0x20000;
  const out = Buffer.alloc(N);
  for (let i = 0; i < N; i++) out[i] = ex.bb_dbg_wram_byte(i) & 0xff;
  fs.writeFileSync(path.join(outDir, "wram_" + mode + ".bin"), out);
  console.log("wrote wram_" + mode + ".bin");
}

// VRAM + CGRAM (baseline only, for tile hunt)
if (mode === "base") {
  const vram = Buffer.alloc(0x8000 * 2);
  for (let i = 0; i < 0x8000; i++) {
    const w = ex.bb_dbg_vram_word(i) >>> 0;
    vram[i*2] = w & 0xff; vram[i*2+1] = (w >> 8) & 0xff;
  }
  fs.writeFileSync(path.join(outDir, "vram_base.bin"), vram);
  const cg = Buffer.alloc(0x100 * 2);
  for (let i = 0; i < 0x100; i++) {
    const w = ex.bb_dbg_cgram_word(i) >>> 0;
    cg[i*2] = w & 0xff; cg[i*2+1] = (w >> 8) & 0xff;
  }
  fs.writeFileSync(path.join(outDir, "cgram_base.bin"), cg);
  console.log("wrote vram/cgram");
}
console.log("DONE " + mode);
