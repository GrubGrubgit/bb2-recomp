// Input response test: attract vs Start-press trajectories.
import fs from "node:fs";
const wasmPath = process.argv[2];
const romPath = process.argv[3];
const wasmBuf = fs.readFileSync(wasmPath);
const romBuf = fs.readFileSync(romPath);
const sigToType = { 0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22 };
const typeResult = { 0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0 };
const importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
function makeInst() {
  const mod = new WebAssembly.Module(wasmBuf);
  const imports = WebAssembly.Module.imports(mod);
  const env = {};
  imports.filter(i => i.kind === "function").forEach((imp, idx) => {
    const sig = importSigs[idx];
    const res = sig !== undefined ? typeResult[sigToType[sig]] : 0;
    const nm = imp.name;
    env[nm] = (...a) => { if (res === 2) return 0n; return 0; };
  });
  const inst = new WebAssembly.Instance(mod, { env });
  if (inst.exports.__wasm_call_ctors) inst.exports.__wasm_call_ctors();
  const mem = () => new Uint8Array(inst.exports.memory.buffer);
  const romPtr = inst.exports.malloc(romBuf.length + 64);
  mem().set(romBuf, romPtr);
  inst.exports.bb_boot(romPtr, romBuf.length);
  return inst.exports;
}
function fnv(bytes) {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) { h ^= bytes[i]; h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, "0");
}
function run(padFn, N) {
  const ex = makeInst();
  const hashes = [];
  for (let f = 1; f <= N; f++) {
    ex.bb_set_pad(0, padFn(f));
    ex.bb_run_frame();
    if (f % 60 === 0 || f === N) {
      const ptr = ex.bb_video_ptr();
      const px = Buffer.from(new Uint8Array(ex.memory.buffer, ptr, 256 * 224 * 4));
      hashes.push("f" + f + "=" + fnv(px));
    }
  }
  return hashes;
}
const N = 500;
const attract = run(() => 0, N);
const withStart = run((f) => (f >= 300 && f < 360) ? 8 : 0, N);
console.log("attract: " + attract.join(" "));
console.log("start:   " + withStart.join(" "));
let diffAt = -1;
for (let i = 0; i < attract.length; i++) {
  if (attract[i] !== withStart[i]) { diffAt = attract[i].split("=")[0]; break; }
}
console.log("firstDiff=" + diffAt);
