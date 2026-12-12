// Audio drain probe v3: read every frame like a real host (800 @48kHz), track peaks.
import fs from "node:fs";
const wasmPath = process.argv[2];
const romPath = process.argv[3];
const N = parseInt(process.argv[4] || "900", 10);
const wasmBuf = fs.readFileSync(wasmPath);
const romBuf = fs.readFileSync(romPath);
const mod = new WebAssembly.Module(wasmBuf);
const imports = WebAssembly.Module.imports(mod);
const sigToType = { 0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22 };
const typeResult = { 0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0 };
const importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
const env = {};
const fns = imports.filter(i => i.kind === "function");
fns.forEach((imp, idx) => {
  const sig = importSigs[idx];
  const res = sig !== undefined ? typeResult[sigToType[sig]] : 0;
  const nm = imp.name;
  env[nm] = (...a) => {
    if (nm === "snes_runahead_active" || nm === "recomp_worker_busy") return 0;
    if (res === 2) return 0n;
    return 0;
  };
});
const inst = new WebAssembly.Instance(mod, { env });
const ex = inst.exports;
const mem = () => new Uint8Array(ex.memory.buffer);
if (ex.__wasm_call_ctors) ex.__wasm_call_ctors();
const romPtr = ex.malloc(romBuf.length + 64);
mem().set(romBuf, romPtr);
console.log("boot rc=" + ex.bb_boot(romPtr, romBuf.length));
const aptr = ex.malloc(2048 * 4);
let maxPeak = 0;
for (let f = 1; f <= N; f++) {
  ex.bb_set_pad(0, 0);
  ex.bb_run_frame();
  const got = ex.bb_audio_read(aptr, 800);
  const s16 = new Int16Array(ex.memory.buffer, aptr, got * 2);
  let peak = 0;
  for (let i = 0; i < s16.length; i++) { const v = Math.abs(s16[i]); if (v > peak) peak = v; }
  if (peak > maxPeak) maxPeak = peak;
  if (f <= 5 || f % 100 === 0 || peak > 100) {
    console.log("f=" + f + " peak=" + peak + " maxPeak=" + maxPeak + " avail=" + ex.bb_dbg_dsp_avail() + " vol=" + ex.bb_dbg_dsp_vol().toString(16));
  }
}
console.log("DONE maxPeak=" + maxPeak);
