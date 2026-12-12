// Micro-probe: direct game_pad swallow behavior around open/close.
import fs from 'node:fs';
const wasmPath = process.argv[2];
const romPath = process.argv[3];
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
console.log('abi=' + (typeof ex.bb_menu_abi === 'function' ? ex.bb_menu_abi() : 'missing'));
function mask() { try { return ex.bb_menu_dbg_mask(); } catch (e) { return 'missing'; } }
function padFor(f) {
  if (f >= 100 && f < 115) return 0x0c;
  if (f >= 200 && f < 215) return 0x08;
  return 0;
}
for (let f = 1; f <= 300; f++) {
  ex.bb_set_pad(0, padFor(f));
  ex.bb_run_frame();
  if (f === 120) console.log('f120 open=' + ex.bb_menu_is_open() + ' mask=' + mask() + ' gp80=' + ex.bb_menu_game_pad(0, 0x80));
  if (f === 199) console.log('f199 open=' + ex.bb_menu_is_open() + ' mask=' + mask());
  if (f === 200) console.log('f200 open=' + ex.bb_menu_is_open() + ' mask=' + mask() + ' gp8=' + ex.bb_menu_game_pad(0, 0x08) + ' gp80=' + ex.bb_menu_game_pad(0, 0x80));
  if (f === 205) console.log('f205 open=' + ex.bb_menu_is_open() + ' mask=' + mask() + ' gp8=' + ex.bb_menu_game_pad(0, 0x08));
  if (f === 214) console.log('f214 open=' + ex.bb_menu_is_open() + ' mask=' + mask() + ' gp8=' + ex.bb_menu_game_pad(0, 0x08));
  if (f === 220) console.log('f220 open=' + ex.bb_menu_is_open() + ' mask=' + mask() + ' gp8=' + ex.bb_menu_game_pad(0, 0x08) + ' gp80=' + ex.bb_menu_game_pad(0, 0x80));
}
console.log('DONE micro');
