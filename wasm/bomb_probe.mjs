// Bomb-button probe v6: cycle face buttons with screenshots to find bomb drop.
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
function fnv() {
  const ptr = ex.bb_video_ptr();
  const px = Buffer.from(mem().subarray(ptr, ptr + 256 * 224 * 4));
  let h = 0x811c9dc5;
  for (let i = 0; i < px.length; i++) { h ^= px[i]; h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, "0");
}
function dump(tag) {
  const ptr = ex.bb_video_ptr();
  const px = Buffer.from(mem().subarray(ptr, ptr + 256 * 224 * 4));
  const rgb = Buffer.alloc(256 * 224 * 3);
  for (let i = 0, j = 0; i < px.length; i += 4, j += 3) { rgb[j] = px[i]; rgb[j+1] = px[i+1]; rgb[j+2] = px[i+2]; }
  fs.writeFileSync(path.join(outDir, tag + ".ppm"), Buffer.concat([Buffer.from("P6\n256 224\n255\n", "ascii"), rgb]));
}
function padFor(f) {
  if (f >= 380 && f < 395) return 0x08;
  if (f >= 650 && f < 662) return 0x20;
  if (f >= 750 && f < 765) return 0x08;
  if (f >= 1150 && f < 1165) return 0x08;
  if (f >= 1500 && f < 1515) return 0x08;
  if (f >= 1750 && f < 1765) return 0x08;
  if (f >= 2050 && f < 2065) return 0x08;
  if (f >= 2400 && f < 2415) return 0x08;
  return 0; // match running by ~2600; P1 stands still (clean bomb test)
}
// At match: hold each face button 40 frames, screenshot right after each.
const buttons = [[2700, 0x01, "B"], [2800, 0x100, "A"], [2900, 0x02, "Y"], [3000, 0x200, "X"]];
let bi = 0;
for (let f = 1; f <= 3300; f++) {
  let p = padFor(f);
  if (bi < buttons.length && f >= buttons[bi][0] && f < buttons[bi][0] + 40) p = buttons[bi][1];
  ex.bb_set_pad(0, p);
  ex.bb_run_frame();
  if (f % 200 === 0) console.log("f=" + f + " hash=" + fnv());
  if (bi < buttons.length && f === buttons[bi][0] + 40) { dump("btn_" + buttons[bi][2]); console.log("dumped " + buttons[bi][2] + " hash=" + fnv()); bi++; }
}
dump("final");
console.log("DONE");
