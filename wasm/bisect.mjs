import fs from "node:fs";
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var importSigs = [0,4,1,4,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var mod = new WebAssembly.Module(wasmBuf);
var env = {};
WebAssembly.Module.imports(mod).filter(function(i){return i.kind==="function";}).forEach(function(imp,idx){
  var s = importSigs[idx]; var r = (s!==undefined)?typeResult[sigToType[s]]:0;
  env[imp.name] = function(){ if(r===2) return 0n; return 0; };
});
var ex = new WebAssembly.Instance(mod,{env:env}).exports;
if (ex.__wasm_call_ctors) ex.__wasm_call_ctors();
var mem = function(){ return new Uint8Array(ex.memory.buffer); };
var rp = ex.malloc(romBuf.length+64); mem().set(romBuf,rp);
ex.bb_boot(rp,romBuf.length);
function step(pad,n){ for(var i=0;i<n;i++){ ex.bb_set_pad(0,pad); ex.bb_set_pad(1,0); ex.bb_run_frame(); } }
function press(pad){ step(pad,15); step(0,150); }
function oamLive(){ var n=0; for(var e=0;e<128;e++){ var w0=ex.bb_dbg_oam_word(e*2)&0xffff, w1=ex.bb_dbg_oam_word(e*2+1)&0xffff; if(w0===0&&w1===0) continue; var x=w0&0xff, y=(w0>>8)&0xff; if(x===255&&y===224) continue; n++; } return n; }
step(0,950); step(0x100,5); step(0,20);
var f=0; while(ex.bb_launcher_state()!==3&&f<2400){ step(0,20); f+=20; }
step(0,150);
press(0x800); press(0x800);
console.log("page=" + ex.bb_menu_page() + " (want 2)");
press(0x80); press(0x80);
console.log("cnt x2 (want 3)");
press(0x800);
console.log("page=" + ex.bb_menu_page() + " (want 3)");
press(0x80); press(0x80); press(0x80);
console.log("blk x3 (want OPEN)");
press(0x08); step(0,250); step(0,100); press(0x08); step(0,400);
console.log("round oam=" + oamLive() + " tk=" + ex.bb_menu_takeover());
console.log("80f1=" + (ex.bb_dbg_wram_byte(0x80f1)&0xff) + " (want 3 if edge+grant ran)");
var c02=0;
for(var r=0;r<13;r++) for(var c=0;c<17;c++){ if((ex.bb_dbg_wram_byte(0x1a0c0+r*0x40+c*2)&0xff)===0x02) c02++; }
console.log("staging soft02=" + c02 + " (want 0 if OPEN applied)");
console.log("DONE bisect");
process.exit(0);
