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
function HX(x,n){var s=(x>>>0).toString(16);while(s.length<n)s="0"+s;return s;}
function grab(){var p=ex.bb_video_ptr();return Buffer.from(mem().subarray(p,p+256*224*4));}
function diff(a,b,y0,y1){var n=0;for(var y=y0;y<y1;y++){for(var x=0;x<256;x++){var o=(y*256+x)*4;if(a[o]!==b[o]||a[o+1]!==b[o+1]||a[o+2]!==b[o+2])n++;}}return n;}
step(0,300);
step(BB,5);step(0,20);
console.log("stock state="+ex.bb_launcher_state()+" vscroll="+ex.bb_dbg_vscroll(0)+","+ex.bb_dbg_vscroll(1)+","+ex.bb_dbg_vscroll(2));
var before=grab();
for(var c=0;c<32;c++){ex.bb_dbg_vram_set(0x4000+20*32+c,0x2028);}
for(var t=0;t<16;t++){ex.bb_dbg_vram_set(40*16+t,0xFFFF);}
step(0,3);
var after=grab();
console.log("diff-all="+diff(before,after,0,224)+" diff-top="+diff(before,after,0,144)+" diff-bot="+diff(before,after,144,224));
console.log("DONE vis2");process.exit(0);
