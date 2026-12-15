// launcher_probe05: title-state resource survey (fast, 320f).
// Zero-runs in CHR words 0x0000-0x4000 (>=64w), BG1 rows 16-27 zero check,
// CGRAM BG palettes entry1 brightness ranking (normal/greyed picks).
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
for(var f=1;f<=320;f++){ex.bb_set_pad(0,0);ex.bb_set_pad(1,0);ex.bb_run_frame();}
console.log("inidisp="+HX(ex.bb_dbg_inidisp(),2)+" bg1map="+HX(ex.bb_dbg_bg1map(),4));
var runs=[],cs=-1,cl=0;
for(var w=0;w<0x4000;w++){
  if((ex.bb_dbg_vram_word(w)&0xffff)===0){ if(cs<0){cs=w;cl=1;} else cl++; }
  else { if(cl>=64) runs.push(HX(cs,4)+":"+cl); cs=-1; cl=0; }
}
if(cl>=64) runs.push(HX(cs,4)+":"+cl);
console.log("chr-zero-runs(>=64w): "+runs.slice(0,10).join(" "));
var dirty=[];
for(var r=16;r<28;r++) for(var c=0;c<32;c++){
  var v=ex.bb_dbg_vram_word(0x4000+r*32+c)&0xffff;
  if(v!==0) dirty.push("r"+r+"c"+c+"="+HX(v,4));
}
console.log("bg1-rows16-27-nonzero: "+(dirty.length?dirty.slice(0,20).join(" "):"ALL-ZERO"));
function lum(v){ var r5=v&31, g5=(v>>5)&31, b5=(v>>10)&31; return r5+g5+b5; }
var pals=[];
for(var p=0;p<8;p++){
  var e1=ex.bb_dbg_cgram_word(p*16+1)&0x7fff;
  pals.push("pal"+p+" e1="+HX(e1,4)+" lum="+lum(e1));
}
console.log("bgpal-e1: "+pals.join(" "));
console.log("DONE launcher_probe05");
process.exit(0);
