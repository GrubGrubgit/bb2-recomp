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
function HX(x,n){ var s=(x>>>0).toString(16); while(s.length<n) s="0"+s; return s; }
[0,1,2,3,4,5].forEach(function(v){
  var ex = new WebAssembly.Instance(mod,{env:env}).exports;
  var mem = function(){ return new Uint8Array(ex.memory.buffer); };
  if (ex.__wasm_call_ctors) ex.__wasm_call_ctors();
  var rp = ex.malloc(romBuf.length+64); mem().set(romBuf,rp);
  ex.bb_boot(rp,romBuf.length);
  function step(pad,n){ for(var i=0;i<n;i++){ ex.bb_set_pad(0,pad); ex.bb_set_pad(1,0); ex.bb_run_frame(); } }
  function B(a){ return HX(ex.bb_dbg_wram_byte(a)&0xff,2); }
  function oamLive(){ var n=0; for(var e=0;e<128;e++){ var w0=ex.bb_dbg_oam_word(e*2)&0xffff, w1=ex.bb_dbg_oam_word(e*2+1)&0xffff; if(w0===0&&w1===0) continue; var x=w0&0xff, y=(w0>>8)&0xff; if(x===255&&y===224) continue; n++; } return n; }
  function vhash(){ var p=ex.bb_video_ptr(); var px=mem().subarray(p,p+256*224*4); var h=0x811c9dc5; for(var i=0;i<px.length;i+=193){ h^=px[i]; h=Math.imul(h,0x01000193)>>>0; } return HX(h,8); }
  step(0,950); step(0x100,5); step(0,20);
  var f=0; while(ex.bb_launcher_state()!==3&&f<2400){ step(0,20); f+=20; }
  step(0,150);
  ex.bb_dbg_wram_set(0x1ca9,v); step(0,90);
  step(0x08,12); step(0,250); step(0,100); step(0x08,12); step(0,400);
  console.log("TIME"+v+" entered oam="+oamLive()+" 5e0e="+B(0x5e0e));
  var odd=0;
  for(var k=1;k<=40;k++){
    step(0,300);
    var o=oamLive();
    if(k%2===0||o!==8) console.log("TIME"+v+" t+"+(k*300)+" oam="+o+" 5e08="+B(0x5e08)+" 5e0e="+B(0x5e0e)+" vh="+vhash());
    if(o!==8){ odd++; if(odd>=3){ console.log("TIME"+v+" ROUND-OVER at t+"+(k*300)); break; } } else odd=0;
  }
  console.log("TIME"+v+" done");
});
console.log("DONE endurance"); process.exit(0);
