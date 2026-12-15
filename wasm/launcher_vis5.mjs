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
function regset(reg,v){ex.bb_dbg_reg_set(reg,v);}
function vwrite(word,val){regset(0x2115,0x80);regset(0x2116,word&0xFF);regset(0x2117,(word>>8)&0xFF);regset(0x2118,val&0xFF);regset(0x2119,(val>>8)&0xFF);}
step(0,300);
step(BB,5);step(0,20);
var f0=grab();
for(var c=0;c<32;c++){vwrite(0x4000+20*32+c,0x2028);}
console.log("map-readback="+ex.bb_dbg_vram_word(0x4000+20*32+5).toString(16));
step(0,1);var f1=grab();
console.log("regpath-maprow d="+diffn(f0,f1));
regset(0x2121,1);regset(0x2122,0x1F);regset(0x2122,0x7C);
step(0,1);var f2=grab();
console.log("regpath-cgram d="+diffn(f1,f2));
console.log("DONE vis5");process.exit(0);
