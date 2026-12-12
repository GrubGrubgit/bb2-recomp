// Persistence: set all four options with wide spacing, start match, verify values + effects.
// COM LEVEL 8 (R3), BATTLE 5 (R2), TIME inf (R3), G-BOMBER OFF (R1).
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
const R = 0x80, L = 0x40, D = 0x20, S = 0x08;
const sched = [
  [380, 395, S], [650, 662, D], [750, 765, S], [1150, 1165, S], [1500, 1515, S], [1750, 1765, S],
  // row0: 3x Right -> LEVEL 8
  [1910, 1922, R], [2030, 2042, R], [2150, 2162, R],
  // down to row1
  [2270, 2282, D],
  // row1: 2x Right -> BATTLE 5
  [2330, 2342, R], [2450, 2462, R],
  // down to row2
  [2570, 2582, D],
  // row2: 3x Right -> TIME inf
  [2630, 2642, R], [2750, 2762, R], [2870, 2882, R],
  // down to row3
  [2990, 3002, D],
  // row3: 1x Right -> G-BOMBER OFF
  [3050, 3062, R],
  // Start -> stage select, Start -> match
  [3200, 3215, S], [3400, 3415, S],
];
const END = 3700;
function padFor(f) {
  for (const [a, b, p] of sched) if (f >= a && f < b) return p;
  return 0;
}
for (let f = 1; f <= END; f++) {
  ex.bb_set_pad(0, padFor(f));
  ex.bb_run_frame();
}
for (const a of [0x1ca5, 0x1ca7, 0x1ca9, 0x1cab, 0x1ccb]) {
  console.log(a.toString(16) + "=" + (ex.bb_dbg_wram_byte(a) & 0xff));
}
{
  const ptr = ex.bb_video_ptr();
  const px = Buffer.from(mem().subarray(ptr, ptr + 256 * 224 * 4));
  const rgb = Buffer.alloc(256 * 224 * 3);
  for (let i = 0, j = 0; i < px.length; i += 4, j += 3) { rgb[j] = px[i]; rgb[j+1] = px[i+1]; rgb[j+2] = px[i+2]; }
  fs.writeFileSync(path.join(outDir, "persist_match.ppm"), Buffer.concat([Buffer.from("P6\n256 224\n255\n", "ascii"), rgb]));
}
console.log("DONE persist");
