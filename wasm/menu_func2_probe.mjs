// menu_func2_probe (adaptive): launcher drive -> DONE -> navigate to game
// row 3, step into custom row 4, A-toggle seat0, row 5, R stage+1, Start exit.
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
function cur(){ return ex.bb_dbg_wram_byte(0x1CCB)&7; }
function stat(tag){
  console.log(tag+" cur=0"+cur()+" stage="+B(0x1CCD)+" seat0="+B(0x14050)+" seat1="+B(0x14052)+" takeover="+ex.bb_menu_takeover()+" sel="+ex.bb_menu_sel());
}
function snap(tag){
  var p=ex.bb_video_ptr();
  var px=Buffer.from(mem().subarray(p,p+256*224*4));
  var rgb=Buffer.alloc(256*224*3);
  for(var i=0,j=0;i<px.length;i+=4,j+=3){ rgb[j]=px[i]; rgb[j+1]=px[i+1]; rgb[j+2]=px[i+2]; }
  fs.writeFileSync("mf2_"+tag+".ppm",Buffer.concat([Buffer.from("P6\n256 224\n255\n","ascii"),rgb]));
}
var D=0x20,L=0x40,R=0x80,A=0x100,S=0x08;
step(0,950); step(A,5); step(0,20);
var f=0; while(ex.bb_launcher_state()!==3&&f<2400){ step(0,20); f+=20; }
console.log("launcher DONE at drive+"+f);
step(0,100); stat("armed");
for(var k=0;k<8&&cur()!==3;k++){ step(D,12); step(0,150); stat("nav"+k); }
if(cur()!==3){ console.log("FAIL: never reached game row 3"); process.exit(1); }
step(D,12); step(0,150); stat("custom-row4?");
if(cur()!==4){ console.log("FAIL: no custom row 4"); process.exit(1); }
step(A,12); step(0,150); stat("seat0-toggled");
snap("seat0");
step(D,12); step(0,150); stat("row5-stage?");
if(cur()!==5){ console.log("FAIL: no row 5"); process.exit(1); }
step(R,12); step(0,150); stat("stage-plus1");
snap("stage1");
step(S,12); step(0,250); stat("start-exit");
snap("exit");
console.log("DONE menu_func2_probe");
process.exit(0);
