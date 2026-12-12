// Audio probe for BB2 wasm: tracks DSP ring + APU clock + audio output over frames.
import fs from "node:fs";
const wasmPath = process.argv[2];
const romPath = process.argv[3];
const N = parseInt(process.argv[4] || "800", 10);
const wasmBuf = fs.readFileSync(wasmPath);
const romBuf = fs.readFileSync(romPath);
const mod = new WebAssembly.Module(wasmBuf);
const imports = WebAssembly.Module.imports(mod);
const env = {};
for (const imp of imports.filter(i => i.kind === "function")) {
  const nm = imp.name;
  env[nm] = (...a) => {
    if (nm === "snes_runahead_active" || nm === "recomp_worker_busy") return 0;
    // i64 results
    try {
      const t = WebAssembly.Module.imports(mod).find(x => x.name === nm);
    } catch (e) {}
    return 0;
  };
}
// Fix i64-returning imports to return 0n
for (const imp of imports.filter(i => i.kind === "function")) {
  if (imp.name === "audio_trace_wall_ms" || imp.name === "audio_trace_get_stats") {
    env[imp.name] = () => 0n;
  }
}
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
  try { s += " wr=" + ex.bb_dbg_dsp_wr() + " rd=" + ex.bb_dbg_dsp_rd(); } catch (e) {}
  try { s += " apu=" + ex.bb_dbg_apu_hi().toString(16) + ":" + ex.bb_dbg_apu_lo().toString(16); } catch (e) {}
  try { s += " ports=" + ex.bb_dbg_apu_ports().toString(16) + " in=" + ex.bb_dbg_apu_inports().toString(16); } catch (e) {}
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
  return { peak, mean: s16.length ? sum / s16.length : 0 };
}
audioState("post-boot");
for (let f = 1; f <= N; f++) {
  ex.bb_set_pad(0, 0);
  ex.bb_run_frame();
  if (f <= 5 || f % 100 === 0 || f === N) {
    audioState("f" + f);
    if (f % 200 === 0) readAudio(800);
  }
}
readAudio(512);
readAudio(2048);
audioState("final");
