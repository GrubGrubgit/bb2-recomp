// Audio probe v2: proven run_bb stubs + DSP/audio telemetry.
import fs from "node:fs";
const wasmPath = process.argv[2];
const romPath = process.argv[3];
const N = parseInt(process.argv[4] || "800", 10);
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
let rc = ex.bb_boot(romPtr, romBuf.length);
console.log("boot rc=" + rc);
function audioState(tag) {
  let s = tag;
  try { s += " avail=" + ex.bb_dbg_dsp_avail(); } catch (e) { s += " avail=missing"; }
  try { s += " wr=" + ex.bb_dbg_dsp_wr() + " rd=" + ex.bb_dbg_dsp_rd(); } catch (e) { s += " dsp_rw_missing"; }
  try { s += " apu=" + ex.bb_dbg_apu_hi().toString(16) + ":" + ex.bb_dbg_apu_lo().toString(16); } catch (e) { s += " apu_missing"; }
  try { s += " ports=" + ex.bb_dbg_apu_ports().toString(16); } catch (e) {}
  try { s += " vol=" + ex.bb_dbg_dsp_vol().toString(16); } catch (e) {}
  console.log(s);
}
function readAudio(n) {
  const aptr = ex.malloc(n * 4);
  const got = ex.bb_audio_read(aptr, n);
  const s16 = new Int16Array(ex.memory.buffer, aptr, got * 2);
  let peak = 0, sum = 0;
  for (let i = 0; i < s16.length; i++) { const v = Math.abs(s16[i]); if (v > peak) peak = v; sum += v; }
  console.log("audio_read n=" + n + " got=" + got + " peak=" + peak + " mean=" + (s16.length ? (sum / s16.length).toFixed(2) : "0"));
}
audioState("post-boot");
for (let f = 1; f <= N; f++) {
  ex.bb_set_pad(0, 0);
  ex.bb_run_frame();
  if (f <= 10 || f % 100 === 0 || f === N) {
    audioState("f" + f);
    if (f % 200 === 0) readAudio(800);
  }
}
readAudio(512);
readAudio(2048);
audioState("final");
