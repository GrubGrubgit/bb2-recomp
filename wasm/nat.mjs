import fs from "node:fs";
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
function HX(x,n){ var s=(x>>>0).toString(16); while(s.length<n) s="0"+s; return s; }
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
function D(){ var v = ex.bb_menu_dbg9()>>>0; return "blk="+(v&15)+" itm="+((v>>4)&15)+" sud="+((v>>8)&15)+" live="+((v>>12)&1)+" wait="+((v>>13)&1)+" sqz="+((v>>14)&7); }
function oamLive(){ var n=0; for(var e=0;e<128;e++){ var w0=ex.bb_dbg_oam_word(e*2)&0xffff, w1=ex.bb_dbg_oam_word(e*2+1)&0xffff; if(w0===0&&w1===0) continue; var x=w0&0xff, y=(w0>>8)&0xff; if(x===255&&y===224) continue; n++; } return n; }
function pocket(){ var s=""; for(var r=0;r<5;r++){ for(var c=0;c<5;c++){ var a=0x1a0c0+r*0x40+c*2; s+=HX(ex.bb_dbg_wram_byte(a)&0xff,2); } s+="|"; } return s; }
function t12(){ return (ex.bb_dbg_wram_byte(0x5e12)&0xff)|((ex.bb_dbg_wram_byte(0x5e13)&0xff)<<8); }
var mode = process.argv[4] || "stock";
step(0,950); step(0x100,5); step(0,20);
var f=0; while(ex.bb_launcher_state()!==3&&f<2400){ step(0,20); f+=20; }
step(0,150);
if(mode==="stock"){
  press(0x08); step(0,250); step(0,100); press(0x08);
  for(var k=0;k<8;k++){ step(0,50); if(oamLive()>=6&&oamLive()<=64) break; }
  console.log("round oam="+oamLive()+" "+D());
  for(var k2=0;k2<6;k2++){ step(0,100); console.log("t+"+((k2+1)*100)+" oam="+oamLive()+" t12="+t12()+" pocket="+pocket()); }
} else {
  press(0x800); press(0x800); press(0x800);
  press(0x80); press(0x80); press(0x80);
  press(0x20); press(0x20); press(0x80);
  press(0x08);
  console.log("dis "+D());
  step(0,250); step(0,100); press(0x08);
  var f2=0;
  for(var k3=0;k3<30;k3++){ step(0,100); f2+=100; console.log("f+"+f2+" oam="+oamLive()+" t12="+t12()+" "+D()); if(oamLive()!==8&&oamLive()!==128) break; }
}
console.log("DONE nat"); process.exit(0);
