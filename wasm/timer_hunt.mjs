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
function B(a){ return HX(ex.bb_dbg_wram_byte(a)&0xff,2); }
function oamLive(){ var n=0; for(var e=0;e<128;e++){ var w0=ex.bb_dbg_oam_word(e*2)&0xffff, w1=ex.bb_dbg_oam_word(e*2+1)&0xffff; if(w0===0&&w1===0) continue; var x=w0&0xff, y=(w0>>8)&0xff; if(x===255&&y===224) continue; n++; } return n; }
step(0,950); step(0x100,5); step(0,20);
var f=0; while(ex.bb_launcher_state()!==3&&f<2400){ step(0,20); f+=20; }
step(0,100); step(0x08,12); step(0,250); step(0,100); step(0x08,12); step(0,600);
console.log("in-round? oam="+oamLive());
function snap(){ var a=new Uint8Array(0x20000); for(var i=0;i<0x20000;i++) a[i]=ex.bb_dbg_wram_byte(i)&0xff; return a; }
function bcdDown(prev,cur){ var plo=prev&15, phi=(prev>>4)&15, clo=cur&15, chi=(cur>>4)&15; if(plo>0) return (chi===phi&&clo===plo-1); if(phi>0) return (chi===phi-1&&clo===9); return false; }
var A=snap(); step(0,70); var B2=snap();
var cand=[];
for(var i=0;i<0x20000;i++){ if(B2[i]===((A[i]-1)&0xff)||bcdDown(A[i],B2[i])) cand.push(i); }
console.log("cands AB="+cand.length+" oam="+oamLive());
step(0,70); var C=snap();
var surv=cand.filter(function(i){ return (C[i]===((B2[i]-1)&0xff)||bcdDown(B2[i],C[i])); });
console.log("surv ABC="+surv.length+" oam="+oamLive());
surv.slice(0,40).forEach(function(i){ console.log(HX(i,5)+": "+HX(A[i],2)+"->"+HX(B2[i],2)+"->"+HX(C[i],2)); });
console.log("DONE timer_hunt"); process.exit(0);
