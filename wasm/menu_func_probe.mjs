// menu_func_probe: launcher drive -> DONE -> exercise bb_menu custom rows:
// D x3 (game cursor to row 3), D (enter custom row 4), A (toggle seat0),
// D (row 5 stage), R (stage+1), S (Start -> stage select). Samples + shots.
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
function stat(tag){
  console.log(tag+" cur="+B(0x1CCB)+" stage="+B(0x1CCD)+" seat0="+B(0x14050)+" seat1="+B(0x14052)+" takeover="+ex.bb_menu_takeover()+" sel="+ex.bb_menu_sel());
}
function snap(tag){
  var p=ex.bb_video_ptr();
  var px=Buffer.from(mem().subarray(p,p+256*224*4));
  var rgb=Buffer.alloc(256*224*3);
  for(var i=0,j=0;i<px.length;i+=4,j+=3){ rgb[j]=px[i]; rgb[j+1]=px[i+1]; rgb[j+2]=px[i+2]; }
  fs.writeFileSync("mfun_"+tag+".ppm",Buffer.concat([Buffer.from("P6\n256 224\n255\n","ascii"),rgb]));
}
var D=0x20,U=0x10,L=0x40,R=0x80,A=0x100,S=0x08;
step(0,950); step(A,5); step(0,20);
var f=0; while(ex.bb_launcher_state()!==3&&f<2400){ step(0,20); f+=20; }
console.log("launcher DONE at drive+"+f);
step(0,100); stat("armed");
snap("armed");
step(D,20); step(0,150); stat("d1");
step(D,20); step(0,150); stat("d2");
step(D,20); step(0,150); stat("d3-game-row3");
step(D,20); step(0,150); stat("d4-custom-row4?");
snap("row4");
step(A,20); step(0,150); stat("toggle-seat0");
snap("seat0");
step(D,20); step(0,150); stat("row5-stage");
snap("row5");
step(R,20); step(0,150); stat("stage-plus1");
snap("stage1");
step(S,20); step(0,250); stat("start-exit");
snap("exit");
console.log("DONE menu_func_probe");
process.exit(0);
