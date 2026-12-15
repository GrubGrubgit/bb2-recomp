// launcher_probe03c: full-flow screen map. Exact absolute menu sched
// (proven route to round), log options-triple + menu bytes every 20f
// f1..f4920. Goal: seat-screen frame, options arrival, stage screen,
// round start — the launcher autodrive cut points.
import fs from "node:fs";
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20,R=0x80;
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1500,1515,S]];
var custom=[];
(function(){var f=1750;var seq=[D,D,R,R,D,R,R,S];
seq.forEach(function(p){custom.push([f,f+8,p]);f+=20;});})();
var tail=[[2010,2022,R],[2130,2142,R],[2250,2262,R],[2370,2382,D],[2430,2442,R],[2550,2562,R],[2670,2682,D],[3090,3102,D],[3150,3162,R],[3300,3315,S]];
var menuSched=sched.concat(custom,tail);
function menuPad(f){for(var k=0;k<menuSched.length;k++){var s=menuSched[k];if(f>=s[0]&&f<s[1])return s[2];}return 0;}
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
var firstHit=-1, lastHit=-1, hits=0;
for(var f=1;f<=4920;f++){
  ex.bb_set_pad(0,menuPad(f));ex.bb_set_pad(1,0);ex.bb_run_frame();
  if((f%20)===0){
    var t1=(ex.bb_dbg_wram_byte(0x1C82)&0xff), t2=(ex.bb_dbg_wram_byte(0x1C84)&0xff);
    var hit=(t1===0xD2&&t2===0x98)?1:0;
    if(hit){ hits++; if(firstHit<0) firstHit=f; lastHit=f; }
    if((f%100)===0||hit)
      console.log("f"+f+" opts="+hit+" tb82="+HX(t1,2)+" tb84="+HX(t2,2)+" 1ca5="+HX(ex.bb_dbg_wram_byte(0x1CA5)&0xff,2)+" 1ca7="+HX(ex.bb_dbg_wram_byte(0x1CA7)&0xff,2)+" 1ca9="+HX(ex.bb_dbg_wram_byte(0x1CA9)&0xff,2)+" 1cab="+HX(ex.bb_dbg_wram_byte(0x1CAB)&0xff,2)+" 1ccb="+HX(ex.bb_dbg_wram_byte(0x1CCB)&0xff,2)+" 1ccd="+HX(ex.bb_dbg_wram_byte(0x1CCD)&0xff,2));
  }
}
console.log("options-window f="+firstHit+".."+lastHit+" snaps="+hits);
console.log("DONE launcher_probe03c");
process.exit(0);
