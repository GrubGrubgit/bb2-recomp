// CGRAM summary at options screen: brightest + greenest entries.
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
const pal = [];
for (let i = 0; i < 256; i++) {
  const w = ex.bb_dbg_cgram_word(i) >>> 0;
  const r = (w & 31) * 8, g = ((w >> 5) & 31) * 8, b = ((w >> 10) & 31) * 8;
  pal.push([i, r, g, b]);
}
const bright = pal.filter((p) => p[1] + p[2] + p[3] > 600).slice(0, 12);
console.log("bright: " + bright.map((p) => p[0] + "=rgb(" + p[1] + "," + p[2] + "," + p[3] + ")").join(" "));
const green = pal.filter((p) => p[2] > p[1] + 40 && p[2] > p[3] + 40 && p[2] > 80).slice(0, 12);
console.log("green: " + green.map((p) => p[0] + "=rgb(" + p[1] + "," + p[2] + "," + p[3] + ")").join(" "));
console.log("c0-15: " + pal.slice(0, 16).map((p) => p[1] + "," + p[2] + "," + p[3]).join(" | "));
console.log("DONE pal");
