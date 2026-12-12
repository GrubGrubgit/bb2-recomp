// In-match EX SETUP hook probe: battle path -> live match -> open/filter/nav/persist/close.
// Usage: node menu_inmatch.mjs <wasm> <rom> <outDir>
import fs from 'node:fs';
import path from 'node:path';
const wasmPath = process.argv[2];
const romPath = process.argv[3];
const outDir = process.argv[4] || '.';
const wasmBuf = fs.readFileSync(wasmPath);
const romBuf = fs.readFileSync(romPath);
const sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
const typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
const importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
const mod = new WebAssembly.Module(wasmBuf);
const env = {};
WebAssembly.Module.imports(mod).filter(i => i.kind === 'function').forEach((imp, idx) => {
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
console.log('boot rc=' + ex.bb_boot(romPtr, romBuf.length));
console.log('exports menu: is_open=' + (typeof ex.bb_menu_is_open) + ' toggle=' + (typeof ex.bb_menu_toggle) + ' game_pad=' + (typeof ex.bb_menu_game_pad));

function fnv() {
  const ptr = ex.bb_video_ptr();
  const px = Buffer.from(mem().subarray(ptr, ptr + 256*224*4));
  let h = 0x811c9dc5;
  for (let i = 0; i < px.length; i++) { h ^= px[i]; h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}
function shot(name) {
  const ptr = ex.bb_video_ptr();
  const px = Buffer.from(mem().subarray(ptr, ptr + 256*224*4));
  const rgb = Buffer.alloc(256*224*3);
  for (let i = 0, j = 0; i < px.length; i += 4, j += 3) { rgb[j]=px[i]; rgb[j+1]=px[i+1]; rgb[j+2]=px[i+2]; }
  fs.writeFileSync(path.join(outDir, name + '.ppm'), Buffer.concat([Buffer.from('P6\n256 224\n255\n','ascii'), rgb]));
}
function wr(a){ return ex.bb_dbg_wram_byte(a) & 0xff; }
function show(tag){
  let open = 'na';
  try { open = ex.bb_menu_is_open(); } catch(e) {}
  console.log(tag + ' hash=' + fnv() + ' com=' + wr(0x1ca5) + ' bat=' + wr(0x1ca7) + ' time=' + wr(0x1ca9) + ' gb=' + wr(0x1cab) + ' cur=' + wr(0x1ccb) + ' open=' + open);
}
function gamePad(seat, raw){
  try { return ex.bb_menu_game_pad(seat, raw); } catch(e) { return -1; }
}

// Battle-entry schedule (identical to options_persist2.mjs through f3400).
const baseSched = [
  [380,395,0x08],[650,662,0x20],[750,765,0x08],[1150,1165,0x08],[1500,1515,0x08],[1750,1765,0x08],
  [1910,1922,0x80],[2030,2042,0x80],[2150,2162,0x80],
  [2270,2282,0x20],
  [2330,2342,0x80],[2450,2462,0x80],
  [2570,2582,0x20],
  [2630,2642,0x80],[2750,2762,0x80],[2870,2882,0x80],
  [2990,3002,0x20],
  [3050,3062,0x80],
  [3200,3215,0x08],[3400,3415,0x08],
];
// In-match menu sequence (12f lock; 25f+ gaps).
const menuSched = [
  [4810,4825,0x0c],   // Select+Start chord -> open
  [4860,4872,0x20],   // Down: cursor +1
  [4910,4922,0x80],   // Right: step value at cursor row
  [4950,4962,0x80],   // Right again
  [5000,5012,0x20],   // Down: next row
  [5040,5052,0x40],   // Left: step back
  [5090,5105,0x08],   // Start: close
  [5150,5600,0x80],   // hold Right after close: prove match still drives
];
function padFor(f){
  for (const s of baseSched) if (f >= s[0] && f < s[1]) return s[2];
  for (const s of menuSched) if (f >= s[0] && f < s[1]) return s[2];
  return 0;
}
for (let f = 1; f <= 5600; f++) {
  ex.bb_set_pad(0, padFor(f));
  ex.bb_run_frame();
  if (f === 4700) { show('f4700-match'); shot('inmatch_nomenu'); }
  if (f === 4830) {
    show('f4830-open');
    console.log('filter-open game_pad(0,0x80)=' + gamePad(0,0x80) + ' game_pad(0,0)=' + gamePad(0,0));
  }
  if (f === 4875) show('f4875-down');
  if (f === 4925) show('f4925-right1');
  if (f === 4965) show('f4965-right2');
  if (f === 5015) show('f5015-down2');
  if (f === 5055) { show('f5055-left'); shot('inmatch_overlay'); }
  if (f === 5110) {
    show('f5110-closed');
    console.log('filter-closed game_pad(0,0x80)=' + gamePad(0,0x80));
  }
  if (f === 5600) { show('f5600-final'); shot('inmatch_final'); }
}
console.log('DONE inmatch');
