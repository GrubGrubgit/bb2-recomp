import fs from "node:fs";
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var mod = new WebAssembly.Module(wasmBuf);
var env = {};
WebAssembly.Module.imports(mod).filter(function(i){return i.kind==="function";}).forEach(function(imp,idx){
  var s = importSigs[idx]; var r = (s!==undefined)?typeResult[sigToType[s]]:0;
  env[imp.name] = function(){ if(r===2) return 0n; return 0; };
});
var ex = new WebAssembly.Instance(mod,{env:env}).exports;
var mem = function(){ return new Uint8Array(ex.memory.buffer); };
if (ex.__wasm_call_ctors) ex.__wasm_call_ctors();
var rp = ex.malloc(romBuf.length+64); mem().set(romBuf,rp);
ex.bb_boot(rp,romBuf.length);
function step(pad,n){ for(var i=0;i<n;i++){ ex.bb_set_pad(0,pad); ex.bb_set_pad(1,0); ex.bb_run_frame(); } }
function HX(x,n){ var s=(x>>>0).toString(16); while(s.length<n) s="0"+s; return s; }
function drive(){ step(0,950); step(0x100,5); step(0,20); var f=0; while(ex.bb_launcher_state()!==3&&f<2400){ step(0,20); f+=20; } step(0,120); }
function snap(tag){
  var h=0x811c9dc5; function mix(b){ h^=b&0xff; h=Math.imul(h,16777619)>>>0; }
  for(var a=0x1c80;a<0x1d00;a++) mix(ex.bb_dbg_wram_byte(a));
  for(var b=0x14040;b<0x14060;b++) mix(ex.bb_dbg_wram_byte(b));
  console.log(tag+" hash="+HX(h,8)+" cur="+(ex.bb_dbg_wram_byte(0x1ccb)&7)
    +" 1ca5="+HX(ex.bb_dbg_wram_byte(0x1ca5),2)+" 1ca7="+HX(ex.bb_dbg_wram_byte(0x1ca7),2)
    +" 1ca9="+HX(ex.bb_dbg_wram_byte(0x1ca9),2)+" 1cab="+HX(ex.bb_dbg_wram_byte(0x1cab),2)
    +" 1ccd="+HX(ex.bb_dbg_wram_byte(0x1ccd),2));
}
drive();
console.log("takeover="+ex.bb_menu_takeover());
step(0,150); snap("base");
step(0x400,30); snap("afterL");
step(0,150); snap("settleL");
step(0x800,30); snap("afterR");
step(0,150); snap("settleR");
console.log("DONE lr_menu_probe");
process.exit(0);
