// launcher_probe01: title-screen fingerprint. Boot, NO input to f600,
// every 20f log OAM live count + menu bytes + WRAM 0x1C00-0x1CFF block.
// Goal: bytes stable on title but different elsewhere (launcher arm detector)
// + title timing (first/last stable frame).
import fs from "node:fs";
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var mod=new WebAssembly.Module(wasmBuf);
var env={};
WebAssembly.Module.imports(mod).filter(function(i){return i.kind==="function";}).forEach(function(imp,idx){
var s=importSigs[idx];var r=(s!==undefined)?typeResult[sigToType[s]]:0;
env[imp.name]=function(){if(r===2)return 0n;return 0;};});
var ex=new WebAssembly.Instance(mod,{env:env}).exports;
var mem=function(){return new Uint8Array(ex.memory.buffer);};
if(ex.__wasm_call_ctors)ex.__wasm_call_ctors();
var rp=ex.malloc(romBuf.length+64);mem().set(romBuf,rp);
console.log("boot rc="+ex.bb_boot(rp,romBuf.length));
function HX(x,n){ var s=(x>>>0).toString(16); while(s.length<n) s="0"+s; return s; }
function oamLive(){
  var n=0;
  for(var e=0;e<128;e++){
    var w0=ex.bb_dbg_oam_word(e*2), w1=ex.bb_dbg_oam_word(e*2+1);
    var x=w0&0xff, y=(w0>>8)&0xff;
    if(x===0&&y===0) continue;
    if(x===255&&y===224) continue;
    n++;
  }
  return n;
}
for(var f=1;f<=600;f++){
  ex.bb_set_pad(0,0);ex.bb_set_pad(1,0);ex.bb_run_frame();
  if(f>=60&&(f%20)===0){
    var bytes=[];
    for(var o=0x1C00;o<0x1D00;o++) bytes.push(HX(ex.bb_dbg_wram_byte(o)&0xff,2));
    console.log("f"+f+" oam="+oamLive()+" 1ca5="+HX(ex.bb_dbg_wram_byte(0x1CA5)&0xff,2)+" 1ca7="+HX(ex.bb_dbg_wram_byte(0x1CA7)&0xff,2)+" 1ca9="+HX(ex.bb_dbg_wram_byte(0x1CA9)&0xff,2)+" 1ccb="+HX(ex.bb_dbg_wram_byte(0x1CCB)&0xff,2)+" mem="+bytes.join(""));
  }
}
console.log("DONE launcher_probe01");
process.exit(0);
