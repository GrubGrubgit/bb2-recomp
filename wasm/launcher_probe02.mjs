// launcher_probe02: title-screen video state. Boot, no input to f320,
// log BG mode/map/chr bases + inidisp, dump VRAM map windows + OAM head +
// CGRAM head. Goal: locate title text cells (glyph map) + map bases.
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
console.log("bgmode="+ex.bb_dbg_bgmode()+" bg1map="+HX(ex.bb_dbg_bg1map(),4)+" bg1chr="+HX(ex.bb_dbg_bg1chr(),4)+" bg2map="+HX(ex.bb_dbg_bg2map(),4)+" bg2chr="+HX(ex.bb_dbg_bg2chr(),4)+" bg3map="+HX(ex.bb_dbg_bg3map(),4)+" bg3chr="+HX(ex.bb_dbg_bg3chr(),4)+" inidisp="+HX(ex.bb_dbg_inidisp(),2));
var oam=[];
for(var e=0;e<16;e++) oam.push(HX(ex.bb_dbg_oam_word(e)&0xffff,4));
console.log("oam0-15:"+oam.join(" "));
var cg=[];
for(var c=0;c<32;c++) cg.push(HX(ex.bb_dbg_cgram_word(c)&0xffff,4));
console.log("cgram0-31:"+cg.join(" "));
function dump(tag,base,n){
  var words=[];
  for(var i=0;i<n;i++) words.push(HX(ex.bb_dbg_vram_word(base+i)&0xffff,4));
  for(var r=0;r<n;r+=32){
    console.log(tag+"+"+HX(r,3)+":"+words.slice(r,r+32).join(" "));
  }
}
dump("v2k",0x2000,1024);
dump("v3k",0x3000,1024);
dump("v4k",0x4000,1024);
dump("v5k",0x5800,1024);
console.log("DONE launcher_probe02");
process.exit(0);
