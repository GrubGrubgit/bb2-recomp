import fs from "node:fs";
var wasmBuf=fs.readFileSync(process.argv[2]);
var romBuf=fs.readFileSync(process.argv[3]);
var sigToType={0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult={0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs=[0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var BB=0x200;
var mod=new WebAssembly.Module(wasmBuf);
var env={};
WebAssembly.Module.imports(mod).filter(function(i){return i.kind==="function";}).forEach(function(imp,idx){
var s=importSigs[idx];var r=(s!==undefined)?typeResult[sigToType[s]]:0;
env[imp.name]=function(){if(r===2)return 0n;return 0;};});
var ex=new WebAssembly.Instance(mod,{env:env}).exports;
var mem=function(){return new Uint8Array(ex.memory.buffer);};
if(ex.__wasm_call_ctors)ex.__wasm_call_ctors();
var rp=ex.malloc(romBuf.length+64);mem().set(romBuf,rp);
ex.bb_boot(rp,romBuf.length);
function step(pad,n){for(var i=0;i<n;i++){ex.bb_set_pad(0,pad);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
function grab(){var p=ex.bb_video_ptr();return Buffer.from(mem().subarray(p,p+256*224*4));}
function diffn(a,b){var n=0;for(var i=0;i<a.length;i+=4){if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])n++;}return n;}
function bright(b){var n=0;for(var i=0;i<b.length;i+=4){if(b[i]+b[i+1]+b[i+2]>150)n++;}return n;}
step(0,300);
step(BB,5);step(0,20);
console.log("inidisp-before="+ex.bb_dbg_inidisp().toString(16));
var f0=grab();
ex.bb_dbg_reg_set(0x2100,0x80);
console.log("inidisp-after-set="+ex.bb_dbg_inidisp().toString(16));
step(0,3);
var f1=grab();
console.log("forceblank bright0="+bright(f0)+" bright1="+bright(f1)+" d="+diffn(f0,f1));
console.log("inidisp-after-frames="+ex.bb_dbg_inidisp().toString(16));
console.log("DONE vis6");process.exit(0);
