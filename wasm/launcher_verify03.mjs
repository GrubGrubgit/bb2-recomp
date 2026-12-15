// launcher_verify03: ExtraObject-panel verification (pixel-based).
// V1 arm + panel pixels on screen, V2 greyed-ignore, V3 drive to setup,
// V4 overlay cleared. Compares against a stock boot (deterministic).
import fs from "node:fs";
function boot(romBuf, wasmBuf) {
  var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
  var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
  var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
  var mod = new WebAssembly.Module(wasmBuf);
  var env = {};
  WebAssembly.Module.imports(mod).filter(function(i){return i.kind==="function";}).forEach(function(imp,idx){
    var s = importSigs[idx]; var r = (s!==undefined)?typeResult[sigToType[s]]:0;
    env[imp.name] = function(){if(r===2)return 0n;return 0;};
  });
  var ex = new WebAssembly.Instance(mod,{env:env}).exports;
  var mem = function(){return new Uint8Array(ex.memory.buffer);};
  if (ex.__wasm_call_ctors) ex.__wasm_call_ctors();
  var rp = ex.malloc(romBuf.length+64); mem().set(romBuf,rp);
  ex.bb_boot(rp,romBuf.length);
  return {ex:ex, mem:mem};
}
function step(ex,pad,n){for(var i=0;i<n;i++){ex.bb_set_pad(0,pad);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
function grab(ex,mem){var p=ex.bb_video_ptr();return Buffer.from(mem().subarray(p,p+256*224*4));}
function diffn(a,b){var n=0;for(var i=0;i<a.length;i+=4){if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])n++;}return n;}
function brightRect(f,x0,y0,w,h){var n=0;for(var y=y0;y<y0+h;y++){for(var x=x0;x<x0+w;x++){var o=(y*256+x)*4;if(f[o]+f[o+1]+f[o+2]>150)n++;}}return n;}
function HX(x,n){var s=(x>>>0).toString(16);while(s.length<n)s="0"+s;return s;}
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var U=0x10,D=0x20,A=0x100;
// Stock boot: idle 300 + B cancel + 2 (f307-ish reference for panel region)
var s = boot(romBuf, wasmBuf);
step(s.ex,0,300); step(s.ex,0x200,5); step(s.ex,0,2);
var stock = grab(s.ex,s.mem);
// Launcher boot
var L = boot(romBuf, wasmBuf);
var ex = L.ex;
step(ex,0,300);
console.log("V1 state="+ex.bb_launcher_state()+" (want 1) sel="+ex.bb_launcher_sel()+" abi="+ex.bb_launcher_abi());
var active = grab(ex,L.mem);
console.log("V1 panel-diff-vs-stock="+diffn(active,stock)+" (want >1000)");
console.log("V1 text-bright-rect="+brightRect(active,0,140,256,72)+" stock-rect="+brightRect(stock,0,140,256,72));
// px getter sanity: header 'S' top-left pixel area should be lit
console.log("V1 px-sample="+HX(ex.bb_launcher_px(84,4),4)+" (want fc1f)");
function snap(tag,buf){
  var rgb=Buffer.alloc(256*224*3);
  for(var i=0,j=0;i<buf.length;i+=4,j+=3){rgb[j]=buf[i];rgb[j+1]=buf[i+1];rgb[j+2]=buf[i+2];}
  fs.writeFileSync("lverify3_"+tag+".ppm",Buffer.concat([Buffer.from("P6\n256 224\n255\n","ascii"),rgb]));
}
snap("active",active);
// V2
step(ex,D,5); step(ex,0,20); step(ex,D,5); step(ex,0,20);
console.log("V2 sel-after-DD="+ex.bb_launcher_sel()+" (want 2)");
step(ex,A,5); step(ex,0,20);
console.log("V2 state-after-greyA="+ex.bb_launcher_state()+" (want 1)");
// V3
step(ex,0,500);
step(ex,U,5); step(ex,0,20); step(ex,U,5); step(ex,0,20);
console.log("V3 sel-back="+ex.bb_launcher_sel()+" (want 0)");
step(ex,A,5);
console.log("V3 state-after-BB2A="+ex.bb_launcher_state()+" (want 2)");
step(ex,0,20);
var firstA5=-1;
for(var f=20;f<=2400;f+=20){
  step(ex,0,20);
  var a5=ex.bb_dbg_wram_byte(0x1CA5)&0xff;
  if(a5!==0&&firstA5<0)firstA5=f;
  if(ex.bb_launcher_state()===3)break;
}
console.log("V3 first-1ca5 f+"+firstA5+" final-state="+ex.bb_launcher_state()+" 1ca5="+HX(ex.bb_dbg_wram_byte(0x1CA5)&0xff,2));
step(ex,0,400);
console.log("V3 settled 1ca5="+HX(ex.bb_dbg_wram_byte(0x1CA5)&0xff,2)+" 1ccb="+HX(ex.bb_dbg_wram_byte(0x1CCB)&0xff,2));
var done = grab(ex,L.mem);
snap("done",done);
console.log("V4 done-vs-active-diff="+diffn(done,active)+" (want >1000, overlay gone)");
console.log("V4 done-rect-bright="+brightRect(done,0,140,256,72)+" (want near stock)");
console.log("DONE launcher_verify03");
process.exit(0);
