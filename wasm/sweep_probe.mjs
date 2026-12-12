// Sweep Down/Start timings to find battle-mode branch by hash.
import fs from "node:fs";
const wasmPath = process.argv[2];
const romPath = process.argv[3];
const wasmBuf = fs.readFileSync(wasmPath);
const romBuf = fs.readFileSync(romPath);
const sigToType = { 0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22 };
const typeResult = { 0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0 };
const importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
function boot() {
  const mod = new WebAssembly.Module(wasmBuf);
  const imports = WebAssembly.Module.imports(mod);
  const env = {};
  imports.filter(i => i.kind === "function").forEach((imp, idx) => {
    const sig = importSigs[idx];
    const res = sig !== undefined ? typeResult[sigToType[sig]] : 0;
    env[imp.name] = (...a) => { if (res === 2) return 0n; return 0; };
  });
  const inst = new WebAssembly.Instance(mod, { env });
  if (inst.exports.__wasm_call_ctors) inst.exports.__wasm_call_ctors();
  const mem = () => new Uint8Array(inst.exports.memory.buffer);
  const romPtr = inst.exports.malloc(romBuf.length + 64);
  mem().set(romBuf, romPtr);
  inst.exports.bb_boot(romPtr, romBuf.length);
  return inst.exports;
}
function fnv(ex) {
  const ptr = ex.bb_video_ptr();
  const px = Buffer.from(new Uint8Array(ex.memory.buffer, ptr, 256 * 224 * 4));
  let h = 0x811c9dc5;
  for (let i = 0; i < px.length; i++) { h ^= px[i]; h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, "0");
}
// combos: [downStart, downEnd, startStart, startEnd]
const combos = [
  ["A-none", null],
  ["B-start380", [380, 395]],
  ["C-down500+start600", [500, 512, 600, 615]],
  ["D-down700+start800", [700, 712, 800, 815]],
  ["E-downdown500+start600", [500, 508, 520, 528, 600, 615]],
];
for (const [name, spec] of combos) {
  const ex = boot();
  const t0 = Date.now();
  const marks = {};
  for (let f = 1; f <= 1200; f++) {
    let p = 0;
    if (spec) {
      if (spec.length === 2 && f >= spec[0] && f < spec[1]) p = 0x08;
      else if (spec.length === 4 && f >= spec[0] && f < spec[1]) p = 0x20;
      else if (spec.length === 4 && f >= spec[2] && f < spec[3]) p = 0x08;
      else if (spec.length === 6) {
        if (f >= spec[0] && f < spec[1]) p = 0x20;
        else if (f >= spec[2] && f < spec[3]) p = 0x20;
        else if (f >= spec[4] && f < spec[5]) p = 0x08;
      }
    }
    ex.bb_set_pad(0, p);
    ex.bb_run_frame();
    if (f % 200 === 0 || f === 1200) marks["f" + f] = fnv(ex);
  }
  console.log(name + " ms=" + (Date.now() - t0) + " " + Object.entries(marks).map(([k, v]) => k + "=" + v).join(" "));
}
console.log("DONE");
