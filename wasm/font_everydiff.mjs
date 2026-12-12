import fs from 'node:fs';
var wasmPath=process.argv[2],romPath=process.argv[3];
var wasmBuf=fs.readFileSync(wasmPath),romBuf=fs.readFileSync(romPath);
var s2t={0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var tr={0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var sigs=[0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var mod=new WebAssembly.Module(wasmBuf),env={};
WebAssembly.Module.imports(mod).filter(function(i){return i.kind==='function';}).forEach(function(imp,idx){
var s=sigs[idx],r=(s!==undefined)?tr[s2t[s]]:0;env[imp.name]=function(){if(r===2)return 0n;return 0;};});
var inst=new WebAssembly.Instance(mod,{env:env}),ex=inst.exports;
if(ex.__wasm_call_ctors)ex.__wasm_call_ctors();
var mem=function(){return new Uint8Array(ex.memory.buffer);};
var rp=ex.malloc(romBuf.length+64);mem().set(romBuf,rp);
ex.bb_boot(rp,romBuf.length);
function padFor(f){if(f>=380&&f<395)return 0x08;if(f>=650&&f<662)return 0x20;if(f>=750&&f<765)return 0x08;if(f>=1150&&f<1165)return 0x08;if(f>=1500&&f<1515)return 0x08;if(f>=1750&&f<1765)return 0x08;return 0;}
for(var f=1;f<=2000;f++){ex.bb_set_pad(0,padFor(f));ex.bb_run_frame();}
function fnv(str){var h=0x811c9dc5;for(var i=0;i<str.length;i++){h^=str.charCodeAt(i);h=(h*0x01000193)>>>0;}return h.toString(16);}
function state(){
var m1=ex.bb_dbg_bg1map()>>>0,m2=ex.bb_dbg_bg2map()>>>0,m3=ex.bb_dbg_bg3map()>>>0;
var s1='',s2='',s3='';for(var i=0;i<1024;i++){s1+=String.fromCharCode(ex.bb_dbg_vram_word(m1+i)&0xffff);s2+=String.fromCharCode(ex.bb_dbg_vram_word(m2+i)&0xffff);s3+=String.fromCharCode(ex.bb_dbg_vram_word(m3+i)&0xffff);}
var vv='';for(var w=0;w<32768;w+=4)vv+=String.fromCharCode(ex.bb_dbg_vram_word(w)&0xffff);
var cc='';for(var q=0;q<256;q++)cc+=String.fromCharCode(ex.bb_dbg_cgram_word(q)&0xffff);
var oo='';for(var k=0;k<256;k++)oo+=String.fromCharCode(ex.bb_dbg_oam_word(k)&0xffff);
var fb='';var p=ex.bb_video_ptr()>>>0;var m=mem();for(var b=0;b<256*224*4;b+=64)fb+=String.fromCharCode(m[p+b]);
return {bg1:m1.toString(16)+':'+fnv(s1),bg2:m2.toString(16)+':'+fnv(s2),bg3:m3.toString(16)+':'+fnv(s3),vram:fnv(vv),cg:fnv(cc),oam:fnv(oo),fb:fnv(fb),com:ex.bb_dbg_wram_byte(0x1ca5)&0xff};}
var a=state();console.log('pre : '+JSON.stringify(a));
for(var k=0;k<6;k++){ex.bb_set_pad(0,0x80);ex.bb_run_frame();}
for(var w=0;w<150;w++){ex.bb_set_pad(0,0);ex.bb_run_frame();}
var b=state();console.log('post: '+JSON.stringify(b));
console.log('done');
