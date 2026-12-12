import fs from 'node:fs';
import path from 'node:path';
const wasmPath = process.argv[2];
const romPath = process.argv[3];
const outDir = process.argv[4] || '.';
const mode = process.argv[5] || 'closed';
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
function fnv(px) { let h = 0x811c9dc5; for (let i = 0; i < px.length; i++) { h ^= px[i]; h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); }
function snap(f, tag) {
  const ptr = ex.bb_video_ptr();
  const px = Buffer.from(mem().subarray(ptr, ptr + 256 * 224 * 4));
  const h = fnv(px);
  const rgb = Buffer.alloc(256 * 224 * 3);
  for (let i = 0, j = 0; i < px.length; i += 4, j += 3) { rgb[j] = px[i]; rgb[j+1] = px[i+1]; rgb[j+2] = px[i+2]; }
  fs.writeFileSync(path.join(outDir, tag + '.ppm'), Buffer.concat([Buffer.from('P6\n256 224\n255\n', 'ascii'), rgb]));
  console.log(tag + ' hash=' + h);
  return h;
}
function wr(a) { return ex.bb_dbg_wram_byte(a) & 0xff; }
function show(tag) { console.log(tag + ' com=' + wr(0x1ca5) + ' bat=' + wr(0x1ca7) + ' time=' + wr(0x1ca9) + ' gb=' + wr(0x1cab) + ' cur=' + wr(0x1ccb) + ' open=' + (ex.bb_menu_is_open ? ex.bb_menu_is_open() : 'na')); }
const sched = [];
function hold(a, b, pad) { sched.push([a, b, pad]); }
if (mode === 'menu') {
  hold(100, 115, 0x0c);
  hold(130, 145, 0x20);
  hold(260, 275, 0x80);
  hold(380, 395, 0x80);
  hold(500, 515, 0x80);
  hold(620, 635, 0x80);
  hold(740, 755, 0x80);
  hold(860, 875, 0x08);
}
function padFor(f) { for (const s of sched) if (f >= s[0] && f < s[1]) return s[2]; return 0; }
const marks = {};
for (let f = 1; f <= 900; f++) {
  ex.bb_set_pad(0, padFor(f));
  ex.bb_run_frame();
  if (f === 115 || f === 150 || f === 280 || f === 880) show('f' + f);
  if (f === 120 || f === 300 || f === 600 || f === 900) marks[f] = snap(f, mode + '_f' + f);
}
show('final');
console.log('DONE ' + mode);
