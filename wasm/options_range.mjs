// Options range hunt: drive to options, tap one direction N times on one row, snapshot.
// Usage: node options_range.mjs <wasm> <rom> <outdir> <row> <dir> <taps>
// row: 0..3, dir: L/R
import fs from "node:fs";
import path from "node:path";
const wasmPath = process.argv[2];
const romPath = process.argv[3];
const outDir = process.argv[4] || ".";
const row = parseInt(process.argv[5] || "0", 10);
const dir = process.argv[6] || "R";
const taps = parseInt(process.argv[7] || "10", 10);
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

// Build tap schedule after options settle (~1820).
// Downs to reach row, then taps spaced 40 frames apart (15f press + 25f release).
const sched = [];
for (let d = 0; d < row; d++) {
  const s = 1850 + d * 40;
  sched.push([s, s + 12, 0x20]);
}
const t0 = 1850 + row * 40 + 30;
for (let t = 0; t < taps; t++) {
  const s = t0 + t * 40;
  sched.push([s, s + 12, dir === "R" ? 0x80 : 0x40]);
}
const END = t0 + taps * 40 + 60;
function padFor(f) {
  if (f >= 380 && f < 395) return 0x08;
  if (f >= 650 && f < 662) return 0x20;
  if (f >= 750 && f < 765) return 0x08;
  if (f >= 1150 && f < 1165) return 0x08;
  if (f >= 1500 && f < 1515) return 0x08;
  if (f >= 1750 && f < 1765) return 0x08;
  for (const [a, b, p] of sched) if (f >= a && f < b) return p;
  return 0;
}
for (let f = 1; f <= END; f++) {
  ex.bb_set_pad(0, padFor(f));
  ex.bb_run_frame();
}
const tag = "row" + row + dir + taps;
{
  const ptr = ex.bb_video_ptr();
  const px = Buffer.from(mem().subarray(ptr, ptr + 256 * 224 * 4));
  const rgb = Buffer.alloc(256 * 224 * 3);
  for (let i = 0, j = 0; i < px.length; i += 4, j += 3) { rgb[j] = px[i]; rgb[j+1] = px[i+1]; rgb[j+2] = px[i+2]; }
  fs.writeFileSync(path.join(outDir, "rng_" + tag + ".ppm"), Buffer.concat([Buffer.from("P6\n256 224\n255\n", "ascii"), rgb]));
}
{
  const N = 0x20000;
  const out = Buffer.alloc(N);
  for (let i = 0; i < N; i++) out[i] = ex.bb_dbg_wram_byte(i) & 0xff;
  fs.writeFileSync(path.join(outDir, "wram_rng_" + tag + ".bin"), out);
}
// print the 4 candidate addresses + cursor
for (const a of [0x1ca5, 0x1ca7, 0x1ca9, 0x1cab, 0x1ccb]) {
  console.log(a.toString(16) + "=" + (ex.bb_dbg_wram_byte(a) & 0xff));
}
console.log("DONE " + tag);
