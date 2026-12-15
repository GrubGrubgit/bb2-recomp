// launcher_verify02: fixed-drive verification with dbgad sampling.
// V1 arm, V2 grey-ignore, V3 drive with per-window dbgad + menu bytes.
import fs from "node:fs";
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var U=0x10,D=0x20,A=0x100,S=0x08;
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
function step(pad,n){for(var i=0;i<n;i++){ex.bb_set_pad(0,pad);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
function snap(tag){
  var p=ex.bb_video_ptr();
  var px=Buffer.from(mem().subarray(p,p+256*224*4));
  var rgb=Buffer.alloc(256*224*3);
  for(var i=0,j=0;i<px.length;i+=4,j+=3){rgb[j]=px[i];rgb[j+1]=px[i+1];rgb[j+2]=px[i+2];}
  fs.writeFileSync("lverify2_"+tag+".ppm",Buffer.concat([Buffer.from("P6\n256 224\n255\n","ascii"),rgb]));
}
step(0,300);
console.log("V1 state="+ex.bb_launcher_state()+" sel="+ex.bb_launcher_sel()+" chrbase="+ex.bb_launcher_chrbase()+" pal="+ex.bb_launcher_pal());
snap("active");
step(D,5); step(0,20); step(D,5); step(0,20);
console.log("V2 sel-after-DD="+ex.bb_launcher_sel());
step(A,5); step(0,20);
console.log("V2 state-after-greyA="+ex.bb_launcher_state()+" sel="+ex.bb_launcher_sel());
step(0,500);
step(U,5); step(0,20); step(U,5); step(0,20);
console.log("V3 sel-back="+ex.bb_launcher_sel());
step(A,5);
console.log("V3 state-after-BB2A="+ex.bb_launcher_state()+" (want 2)");
step(0,20);
console.log("drive-enter dbgad="+HX(ex.bb_launcher_dbgad(),8)+" 1ca5="+HX(ex.bb_dbg_wram_byte(0x1CA5)&0xff,2));
// sample through drive: every 20f log dbgad + menu bytes
var firstA5=-1;
for(var f=20;f<=1500;f+=20){
  step(0,20);
  var dbg=ex.bb_launcher_dbgad()>>>0;
  var st=(dbg>>>28)&0xf, pad=(dbg>>>16)&0xfff, ad=dbg&0xffff;
  var a5=ex.bb_dbg_wram_byte(0x1CA5)&0xff, cb=ex.bb_dbg_wram_byte(0x1CCB)&0xff;
  var t2=ex.bb_dbg_wram_byte(0x1C82)&0xff, t4=ex.bb_dbg_wram_byte(0x1C84)&0xff;
  if(a5!==0&&firstA5<0)firstA5=f;
  if((f%100)===0||a5!==0||pad!==0)
    console.log("f+"+f+" st="+st+" ad="+ad+" pad="+HX(pad,3)+" 1ca5="+HX(a5,2)+" 1ccb="+HX(cb,2)+" tb82="+HX(t2,2)+" tb84="+HX(t4,2));
  if(st===3&&a5!==0)break;
}
console.log("first-1ca5 f+"+firstA5+" final-state="+ex.bb_launcher_state()+" 1ca5="+HX(ex.bb_dbg_wram_byte(0x1CA5)&0xff,2)+" 1ccb="+HX(ex.bb_dbg_wram_byte(0x1CCB)&0xff,2));
snap("done");
console.log("DONE launcher_verify02");
process.exit(0);
