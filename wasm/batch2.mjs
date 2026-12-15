import fs from "node:fs";
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var mode = process.argv[4] || "t0";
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
function HX(x,n){ var s=(x>>>0).toString(16); while(s.length<n) s="0"+s; return s; }
function B(a){ return HX(ex.bb_dbg_wram_byte(a)&0xff,2); }
function step(pad,n){ for(var i=0;i<n;i++){ ex.bb_set_pad(0,pad); ex.bb_set_pad(1,0); ex.bb_run_frame(); } }
function oamLive(){ var n=0; for(var e=0;e<128;e++){ var w0=ex.bb_dbg_oam_word(e*2)&0xffff, w1=ex.bb_dbg_oam_word(e*2+1)&0xffff; if(w0===0&&w1===0) continue; var x=w0&0xff, y=(w0>>8)&0xff; if(x===255&&y===224) continue; n++; } return n; }
function vhash(){ var p=ex.bb_video_ptr(); var px=mem().subarray(p,p+256*224*4); var h=0x811c9dc5; for(var i=0;i<px.length;i+=193){ h^=px[i]; h=Math.imul(h,0x01000193)>>>0; } return HX(h,8); }
function wallring(){ var h=0x811c9dc5; function rd(a){ h^=ex.bb_dbg_wram_byte(a)&0xff; h=Math.imul(h,16777619)>>>0; } for(var c=0;c<17;c++){ var a0=0x1c180+c*2, a1=0x1c180+12*0x80+c*2; rd(a0);rd(a0+1);rd(a1);rd(a1+1); } for(var r=1;r<12;r++){ var b0=0x1c180+r*0x80, b1=0x1c180+r*0x80+16*2; rd(b0);rd(b0+1);rd(b1);rd(b1+1); } return HX(h,8); }
step(0,950); step(0x100,5); step(0,20);
var f=0; while(ex.bb_launcher_state()!==3&&f<2400){ step(0,20); f+=20; }
step(0,150);
if(mode==="t4"){ ex.bb_dbg_wram_set(0x1ca9,4); step(0,90); }
if(mode==="c5"){ step(0,0); }
step(0x08,12); step(0,250); step(0,100); step(0x08,12); step(0,400);
if(mode==="c5"){
  ex.bb_dbg_wram_set(0x80f1,5); step(0,40);
  console.log("c5 grant 80f1="+B(0x80f1));
  for(var i=0;i<30;i++){ ex.bb_set_pad(0,0x100); ex.bb_set_pad(1,0); ex.bb_run_frame(); }
  step(0,20);
  console.log("c5 afterA 80f1="+B(0x80f1)+" oam="+oamLive());
  step(0,250);
  console.log("c5 postfuse 80f1="+B(0x80f1)+" oam="+oamLive());
  console.log("DONE batch2 c5"); process.exit(0);
}
var cap = (mode==="t4") ? 40 : 20;
console.log(mode+" entered oam="+oamLive()+" wr="+wallring());
var odd=0;
for(var k=1;k<=cap;k++){
  step(0,300);
  var o=oamLive();
  console.log(mode+" t+"+(k*300)+" oam="+o+" 5e0e="+B(0x5e0e)+" wr="+wallring()+" vh="+vhash());
  if(o!==8){ odd++; if(odd>=3){ console.log(mode+" ROUND-OVER at t+"+(k*300)); break; } } else odd=0;
}
console.log("DONE batch2 "+mode); process.exit(0);
