import fs from "node:fs";
var wasmBuf=fs.readFileSync(process.argv[2]);
var romBuf=fs.readFileSync(process.argv[3]);
var sigToType={0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult={0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs=[0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var A=0x100,BB=0x200;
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
console.log("active state="+ex.bb_launcher_state()+" chrbase="+ex.bb_launcher_chrbase()+" pal="+ex.bb_launcher_pal());
console.log("bgmode="+ex.bb_dbg_bgmode()+" bg1map="+HX(ex.bb_dbg_bg1map(),4)+" bg1chr="+HX(ex.bb_dbg_bg1chr(),4)+" inidisp="+HX(ex.bb_dbg_inidisp(),2)+" screenMain="+ex.bb_dbg_screen_main());
console.log("hscroll="+ex.bb_dbg_hscroll(0)+","+ex.bb_dbg_hscroll(1)+","+ex.bb_dbg_hscroll(2)+" vscroll="+ex.bb_dbg_vscroll(0)+","+ex.bb_dbg_vscroll(1)+","+ex.bb_dbg_vscroll(2));
console.log("cgram pal0e1="+HX(ex.bb_dbg_cgram_word(0*16+1)&0x7fff,4)+" pal6e1="+HX(ex.bb_dbg_cgram_word(6*16+1)&0x7fff,4));
var cb=ex.bb_launcher_chrbase();
console.log("fontcheck S-row0="+HX(ex.bb_dbg_vram_word(cb+20*16+0)&0xffff,4)+" (want 003c) S-row7="+HX(ex.bb_dbg_vram_word(cb+20*16+14)&0xffff,4));
console.log("mapcheck r20c10="+HX(ex.bb_dbg_vram_word(0x4000+20*32+10)&0xffff,4)+" shadow="+HX(ex.bb_launcher_cell(2*32+10)&0xffff,4));
console.log("bright top0-144="+bright(0,144)+" bottom144-224="+bright(144,224));
console.log("DONE diag");process.exit(0);
