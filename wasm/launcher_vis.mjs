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
function bright(y0,y1){var p=ex.bb_video_ptr();var m=mem();var n=0;for(var y=y0;y<y1;y++){for(var x=0;x<256;x++){var o=p+(y*256+x)*4;if(m[o]+m[o+1]+m[o+2]>150)n++;}}return n;}
step(0,300);
console.log("launcher state="+ex.bb_launcher_state());
step(BB,5);step(0,20);
console.log("after B state="+ex.bb_launcher_state()+" (want 3)");
var W=0,nz=0;
for(var r=0;r<16;r++){for(var c=0;c<32;c++){var v=ex.bb_dbg_vram_word(0x4000+r*32+c)&0xffff;if(v!==0){if(nz===0)W=v;nz++;}}}
console.log("title-nonzero-above16="+nz+" sampleW="+HX(W,4));
console.log("stock bright bottom="+bright(144,224)+" top="+bright(0,144));
for(var c2=0;c2<32;c2++){ex.bb_dbg_vram_set(0x4000+20*32+c2,W);}
step(0,3);
console.log("row20-filled bright bottom="+bright(144,224)+" top="+bright(0,144));
for(var c3=0;c3<32;c3++){ex.bb_dbg_vram_set(0x4000+5*32+c3,W);}
step(0,3);
console.log("row5-filled bright bottom="+bright(144,224)+" top="+bright(0,144));
console.log("DONE vis");process.exit(0);
