// launcher_probe03: relative menu-nav timing + resource survey.
// Boot, idle to f400 (title ready), then relative sched (S/D/S/D/S/D/S
// with menu-style gaps), log options-triple first-hit + menu bytes every
// 20f to f2600. At end: CHR zero-run survey (free tiles for font upload)
// + full CGRAM dump (palette pick for launcher text).
import fs from "node:fs";
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20;
var seq=[[0,15,S],[255,255,0],[267,267,0]];
var nav=[];
(function(){
  var f=400;
  var steps=[[15,S],[240,0],[12,D],[90,0],[15,S],[370,0],[12,D],[90,0],[15,S],[370,0],[12,D],[90,0],[15,S],[400,0]];
  steps.forEach(function(st){ nav.push([f,f+st[0],st[1]]); f+=st[0]; });
})();
function navPad(f){ for(var k=0;k<nav.length;k++){ var s=nav[k]; if(f>=s[0]&&f<s[1]) return s[2]; } return 0; }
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
var firstHit=-1;
for(var f=1;f<=2600;f++){
  var p = f<400 ? 0 : navPad(f);
  ex.bb_set_pad(0,p);ex.bb_set_pad(1,0);ex.bb_run_frame();
  if((f%20)===0){
    var t1=(ex.bb_dbg_wram_byte(0x1C82)&0xff), t2=(ex.bb_dbg_wram_byte(0x1C84)&0xff);
    var hit=(t1===0xD2&&t2===0x98)?1:0;
    if(hit&&firstHit<0) firstHit=f;
    console.log("f"+f+" opts="+hit+" tb82="+HX(t1,2)+" tb84="+HX(t2,2)+" 1ca5="+HX(ex.bb_dbg_wram_byte(0x1CA5)&0xff,2)+" 1ca7="+HX(ex.bb_dbg_wram_byte(0x1CA7)&0xff,2)+" 1ca9="+HX(ex.bb_dbg_wram_byte(0x1CA9)&0xff,2)+" 1cab="+HX(ex.bb_dbg_wram_byte(0x1CAB)&0xff,2)+" 1ccb="+HX(ex.bb_dbg_wram_byte(0x1CCB)&0xff,2)+" pad="+HX(p,3));
  }
}
console.log("first-options-hit f="+firstHit);
var runs=[], curStart=-1, curLen=0;
for(var w=0;w<0x1000;w++){
  if((ex.bb_dbg_vram_word(w)&0xffff)===0){ if(curStart<0){curStart=w;curLen=1;} else curLen++; }
  else { if(curLen>=256) runs.push(HX(curStart,4)+":"+curLen); curStart=-1; curLen=0; }
}
if(curLen>=256) runs.push(HX(curStart,4)+":"+curLen);
console.log("chr-zero-runs(>=256w): "+runs.slice(0,6).join(" "));
var cg=[];
for(var c=0;c<256;c++) cg.push(HX(ex.bb_dbg_cgram_word(c)&0xffff,4));
console.log("cgram:"+cg.join(" "));
console.log("DONE launcher_probe03");
process.exit(0);
