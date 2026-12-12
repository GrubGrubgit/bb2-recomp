// Menu probe: title -> Down (BATTLE GAME) -> Start -> run, with PPM dumps.
import fs from "node:fs";
import path from "node:path";
const wasmPath = process.argv[2];
const romPath = process.argv[3];
const outDir = process.argv[4] || ".";
const wasmBuf = fs.readFileSync(wasmPath);
const romBuf = fs.readFileSync(romPath);
const mod = new WebAssembly.Module(wasmBuf);
const imports = WebAssembly.Module.imports(mod);
const sigToType = { 0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22 };
const typeResult = { 0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0 };
const importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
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
function fnv(bytes) {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) { h ^= bytes[i]; h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, "0");
}
function dump(f) {
  const ptr = ex.bb_video_ptr();
  const px = Buffer.from(mem().subarray(ptr, ptr + 256 * 224 * 4));
  const rgb = Buffer.alloc(256 * 224 * 3);
  for (let i = 0, j = 0; i < px.length; i += 4, j += 3) { rgb[j] = px[i]; rgb[j+1] = px[i+1]; rgb[j+2] = px[i+2]; }
  fs.writeFileSync(path.join(outDir, "m" + String(f).padStart(5, "0") + ".ppm"), Buffer.concat([Buffer.from("P6\n256 224\n255\n", "ascii"), rgb]));
  return fnv(px);
}
// Script: title by ~f240. Down tap 300-312, settle, Start tap 380-395, then free-run.
function padFor(f) {
  if (f >= 300 && f < 312) return 0x20;   // Down
  if (f >= 380 && f < 395) return 0x08;   // Start
  return 0;
}
const N = 1200;
for (let f = 1; f <= N; f++) {
  ex.bb_set_pad(0, padFor(f));
  ex.bb_run_frame();
  if (f % 60 === 0 || f === 312 || f === 395) {
    const ptr = ex.bb_video_ptr();
    const px = Buffer.from(mem().subarray(ptr, ptr + 256 * 224 * 4));
    console.log("f=" + f + " hash=" + fnv(px));
  }
  if ([240, 312, 395, 480, 600, 720, 900, 1200].includes(f)) dump(f);
}
console.log("DONE");
