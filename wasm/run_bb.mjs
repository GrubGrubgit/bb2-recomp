// Headless BB2 wasm boot/frame test (node, device-side).
// Usage: node run_bb.mjs <bb2.wasm> <rom.sfc> <frames> <outdir>
import fs from "node:fs";
import path from "node:path";

const wasmPath = process.argv[2];
const romPath = process.argv[3];
const N = parseInt(process.argv[4] || "600", 10);
const outDir = process.argv[5] || ".";

const wasmBuf = fs.readFileSync(wasmPath);
const romBuf = fs.readFileSync(romPath);
const mod = new WebAssembly.Module(wasmBuf);
const imports = WebAssembly.Module.imports(mod);

const sigToType = {
  0: 0, 1: 1, 3: 3, 4: 4, 6: 6, 7: 7, 10: 10,
  13: 13, 14: 14, 17: 17, 19: 19, 20: 20, 21: 21, 22: 22
};
const typeResult = {
  0: 0, 1: 0, 3: 1, 4: 0, 6: 1, 7: 0, 10: 0,
  13: 1, 14: 0, 17: 2, 19: 1, 20: 2, 21: 0, 22: 0
};
const importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];

const callLog = {};
const env = {};
const fns = imports.filter(i => i.kind === "function");
fns.forEach((imp, idx) => {
  const sig = importSigs[idx];
  const res = typeResult[sigToType[sig]];
  const nm = imp.name;
  env[nm] = (...a) => {
    callLog[nm] = (callLog[nm] || 0) + 1;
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

function dbg(tag) {
  if (!ex.bb_dbg_ppu) return;
  ex.bb_dbg_frames();
  console.log(tag + " ppu=" + ex.bb_dbg_ppu().toString(16) +
    " render=" + ex.bb_dbg_render_ptr().toString(16) +
    " pitch=" + ex.bb_dbg_pitch() +
    " pxreq=" + ex.bb_dbg_pixels_req() +
    " fc=" + ex.bb_dbg_frame_counter() +
    " gfail=" + ex.bb_dbg_gfail() +
    " inidisp=" + ex.bb_dbg_inidisp().toString(16) +
    " px0=" + ex.bb_dbg_px_word(0).toString(16) +
    " px1000=" + ex.bb_dbg_px_word(1000).toString(16) +
    " px30000=" + ex.bb_dbg_px_word(30000).toString(16) +
    " cy=" + ex.bb_dbg_cy_hi().toString(16) + ":" + ex.bb_dbg_cy_lo().toString(16) +
    " rpc=" + ex.bb_dbg_resume_pc().toString(16) +
    " A=" + ex.bb_dbg_a().toString(16) + " S=" + ex.bb_dbg_sp().toString(16) +
    " nmiEn=" + ex.bb_dbg_nmien() + " inNmi=" + ex.bb_dbg_innmi() +
    " inVb=" + ex.bb_dbg_invblank() + " vPos=" + ex.bb_dbg_vpos() +
    " wr=" + ex.bb_dbg_wram_hash(0, 256).toString(16) + "," +
    ex.bb_dbg_wram_hash(4096, 4096).toString(16) + "," +
    ex.bb_dbg_wram_hash(32768, 32768).toString(16));
}

let rc;
try {
  rc = ex.bb_boot(romPtr, romBuf.length);
} catch (e) {
  console.log("BOOT TRAP: " + (e && e.message));
  process.exit(2);
}
console.log("bb_boot rc=" + rc);
if (rc !== 0) process.exit(3);
dbg("post-boot");

function fnv(bytes) {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) { h ^= bytes[i]; h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, "0");
}
function stats(u8) {
  let nz = 0;
  const seen = new Set();
  for (let i = 0; i < u8.length; i += 4) {
    const r = u8[i], g = u8[i+1], b = u8[i+2];
    if (r || g || b) nz++;
    if ((i & 1023) === 0) seen.add((r << 16) | (g << 8) | b);
  }
  return { nz, colors: seen.size };
}
function dumpPPM(frameNo) {
  const ptr = ex.bb_video_ptr();
  const px = Buffer.from(mem().subarray(ptr, ptr + 256 * 224 * 4));
  const rgb = Buffer.alloc(256 * 224 * 3);
  for (let i = 0, j = 0; i < px.length; i += 4, j += 3) { rgb[j] = px[i]; rgb[j+1] = px[i+1]; rgb[j+2] = px[i+2]; }
  const head = Buffer.from("P6\n256 224\n255\n", "ascii");
  fs.writeFileSync(path.join(outDir, "f" + String(frameNo).padStart(5, "0") + ".ppm"), Buffer.concat([head, rgb]));
  return px;
}

const totalT0 = Date.now();
function padFor(f) {
  if ((f >= 300 && f < 360) || (f >= 900 && f < 960) || (f >= 1500 && f < 1560)) return 8;
  return 0;
}
for (let f = 1; f <= N; f++) {
  ex.bb_set_pad(0, padFor(f));
  let r;
  try {
    r = ex.bb_run_frame();
  } catch (e) {
    console.log("FRAME TRAP at f=" + f + ": " + (e && e.message));
    process.exit(4);
  }
  if (r < 0) { console.log("bb_run_frame failed at f=" + f); process.exit(5); }
  if (f <= 3 || f % 120 === 0 || f === N) {
    const ptr = ex.bb_video_ptr();
    const px = Buffer.from(mem().subarray(ptr, ptr + 256 * 224 * 4));
    const h = fnv(px);
    const st = stats(px);
    console.log("f=" + f + " rc=" + r + " hash=" + h + " nonzero=" + st.nz + " colors~" + st.colors);
    if (f === 3 || f === 60 || f === N) dbg("f" + f);
  }
  if (f === 1 || f === 60 || f === 300 || f === 600 || f === 1200 || f === N) dumpPPM(f);
}
console.log("ms_total=" + (Date.now() - totalT0) + " fps~" + (N * 1000 / (Date.now() - totalT0)).toFixed(1));
try {
  const rn = ex.bb_dbg_reg_n();
  let rs = "regwrites[" + rn + "]:";
  for (let i = 0; i < Math.min(rn, 256); i++) rs += " " + ex.bb_dbg_reg_entry(i).toString(16);
  console.log(rs);
} catch (e) { console.log("reglog missing: " + e.message); }
try {
  const aptr = ex.malloc(4096 * 4);
  const got = ex.bb_audio_read(aptr, 512);
  const s16 = new Int16Array(ex.memory.buffer, aptr, got * 2);
  let peak = 0, sum = 0;
  for (let i = 0; i < s16.length; i++) { const v = Math.abs(s16[i]); if (v > peak) peak = v; sum += v; }
  console.log("audio frames=" + got + " peak=" + peak + " mean=" + (s16.length ? (sum / s16.length).toFixed(1) : 0));
} catch (e) { console.log("audio probe trap (non-fatal): " + (e && e.message)); }
function dumpLog() {
  if (!ex.bb_log_ptr) return;
  const ptr = ex.bb_log_ptr();
  const len = ex.bb_log_len_get();
  if (!len) { console.log("engine_log: (empty)"); return; }
  const bytes = Buffer.from(mem().subarray(ptr, ptr + len));
  console.log("engine_log[" + len + "]:\n" + bytes.toString("utf8").slice(-6000));
}
dumpLog();
console.log("stub_calls=" + JSON.stringify(callLog));
