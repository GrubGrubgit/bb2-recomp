// Bomb sweep: hold each bit (except Start) 50f in-match, dump after each; contact sheet.
import fs from "node:fs";
import path from "node:path";
const wasmPath = process.argv[2];
const romPath = process.argv[3];
const outDir = process.argv[4] || ".";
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
function dump(tag) {
  const ptr = ex.bb_video_ptr();
  const px = Buffer.from(mem().subarray(ptr, ptr + 256 * 224 * 4));
  const rgb = Buffer.alloc(256 * 224 * 3);
  for (let i = 0, j = 0; i < px.length; i += 4, j += 3) { rgb[j] = px[i]; rgb[j+1] = px[i+1]; rgb[j+2] = px[i+2]; }
  fs.writeFileSync(path.join(outDir, tag + ".ppm"), Buffer.concat([Buffer.from("P6\n256 224\n255\n", "ascii"), rgb]));
}
// bits to test in order: 0,1,2,4,5,6,7,8,9,10,11 (skip Start=bit3)
const bits = [0x001, 0x002, 0x004, 0x010, 0x020, 0x040, 0x080, 0x100, 0x200, 0x400, 0x800];
const SWEEP0 = 2800, HOLD = 50, GAP = 30;
function menuPad(f) {
  if (f >= 380 && f < 395) return 0x08;
  if (f >= 650 && f < 662) return 0x20;
  if (f >= 750 && f < 765) return 0x08;
  if (f >= 1150 && f < 1165) return 0x08;
  if (f >= 1500 && f < 1515) return 0x08;
  if (f >= 1750 && f < 1765) return 0x08;
  if (f >= 2050 && f < 2065) return 0x08;
  if (f >= 2400 && f < 2415) return 0x08;
  return 0;
}
const N = SWEEP0 + bits.length * (HOLD + GAP) + 200;
for (let f = 1; f <= N; f++) {
  let p = menuPad(f);
  const si = Math.floor((f - SWEEP0) / (HOLD + GAP));
  const off = (f - SWEEP0) % (HOLD + GAP);
  if (si >= 0 && si < bits.length && off < HOLD) p = bits[si];
  ex.bb_set_pad(0, p);
  ex.bb_run_frame();
  if (si >= 0 && si < bits.length && off === HOLD) {
    dump("q" + si);
    console.log("dumped bit " + bits[si].toString(16) + " at f=" + f);
  }
  if (f === N) dump("qfin");
}
console.log("DONE N=" + N);
