// round_entry_probe: launcher drive -> DONE -> Start (stage select) ->
// settle -> Start (confirm) -> film 1500f for round signature + shots.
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
console.log("boot rc="+ex.bb_boot(rp,romBuf.length));
function HX(x,n){ var s=(x>>>0).toString(16); while(s.length<n) s="0"+s; return s; }
function B(a){ return HX(ex.bb_dbg_wram_byte(a)&0xff,2); }
function step(pad,n){ for(var i=0;i<n;i++){ ex.bb_set_pad(0,pad); ex.bb_set_pad(1,0); ex.bb_run_frame(); } }
function oamLive(){
  var n=0;
  try{
    for(var e=0;e<128;e++){
      var w0=ex.bb_dbg_oam_word(e*2)&0xffff, w1=ex.bb_dbg_oam_word(e*2+1)&0xffff;
      var x=w0&0xff, y=(w0>>8)&0xff;
      if(w0===0&&w1===0) continue;
      if(x===255&&y===224) continue;
      n++;
    }
  }catch(err){ return -1; }
  return n;
}
function vhash(){
  var p=ex.bb_video_ptr();
  var px=mem().subarray(p,p+256*224*4);
  var h=0x811c9dc5;
  for(var i=0;i<px.length;i+=97){ h^=px[i]; h=Math.imul(h,0x01000193)>>>0; }
  return HX(h,8);
}
function snap(tag){
  var p=ex.bb_video_ptr();
  var px=Buffer.from(mem().subarray(p,p+256*224*4));
  var rgb=Buffer.alloc(256*224*3);
  for(var i=0,j=0;i<px.length;i+=4,j+=3){ rgb[j]=px[i]; rgb[j+1]=px[i+1]; rgb[j+2]=px[i+2]; }
  fs.writeFileSync("rent_"+tag+".ppm",Buffer.concat([Buffer.from("P6\n256 224\n255\n","ascii"),rgb]));
}
var A=0x100,S=0x08;
step(0,950); step(A,5); step(0,20);
var f=0; while(ex.bb_launcher_state()!==3&&f<2400){ step(0,20); f+=20; }
console.log("launcher DONE at drive+"+f+" takeover="+ex.bb_menu_takeover());
step(0,100);
step(S,12); step(0,250);
console.log("after Start1: takeover="+ex.bb_menu_takeover()+" cur="+(ex.bb_dbg_wram_byte(0x1CCB)&7));
snap("stagesel");
step(0,100);
step(S,12);
for(var k=0;k<30;k++){
  step(0,50);
  console.log("c+"+((k+1)*50)+" 1ca5="+B(0x1CA5)+" 1ca7="+B(0x1CA7)+" 1ca9="+B(0x1CA9)+" 1cab="+B(0x1CAB)+" 1ccb="+B(0x1CCB)+" 1ccd="+B(0x1CCD)+" oam="+oamLive()+" vh="+vhash());
}
snap("round");
console.log("DONE round_entry_probe");
process.exit(0);
