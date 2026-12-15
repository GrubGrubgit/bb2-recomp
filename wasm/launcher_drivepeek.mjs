// launcher_drivepeek: boot, idle to f950 (ACTIVE), A (DRIVE), shots at
// +800 (after 2nd S) and +1600 (after 3rd S) to see where autodrive is.
import fs from "node:fs";
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var outDir = process.argv[4] || ".";
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var A=0x100;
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
function snap(tag){
  var p=ex.bb_video_ptr();
  var px=Buffer.from(mem().subarray(p,p+256*224*4));
  var rgb=Buffer.alloc(256*224*3);
  for(var i=0,j=0;i<px.length;i+=4,j+=3){rgb[j]=px[i];rgb[j+1]=px[i+1];rgb[j+2]=px[i+2];}
  fs.writeFileSync(outDir+"/ldrive_"+tag+".ppm",Buffer.concat([Buffer.from("P6\n256 224\n255\n","ascii"),rgb]));
}
function step(pad,n){for(var i=0;i<n;i++){ex.bb_set_pad(0,pad);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
step(0,950);
console.log("preA state="+ex.bb_launcher_state()+" sel="+ex.bb_launcher_sel());
step(A,5); step(0,20);
console.log("drive state="+ex.bb_launcher_state());
step(0,780); snap("p800"); console.log("shot p800 state="+ex.bb_launcher_state());
step(0,800); snap("p1600"); console.log("shot p1600 state="+ex.bb_launcher_state()+" 1ca5="+ex.bb_dbg_wram_byte(0x1CA5));
console.log("DONE launcher_drivepeek");
process.exit(0);
