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
console.log('boot rc='+ex.bb_boot(rp,romBuf.length));
function padFor(f){if(f>=380&&f<395)return 0x08;if(f>=650&&f<662)return 0x20;if(f>=750&&f<765)return 0x08;if(f>=1150&&f<1165)return 0x08;if(f>=1500&&f<1515)return 0x08;if(f>=1750&&f<1765)return 0x08;return 0;}
for(var f=1;f<=2000;f++){ex.bb_set_pad(0,padFor(f));ex.bb_run_frame();}
function snap(){var m3=ex.bb_dbg_bg3map()>>>0;var a=[];for(var i=0;i<1024;i++)a.push(ex.bb_dbg_vram_word(m3+i)>>>0);return a;}
function wr(o){return ex.bb_dbg_wram_byte(o)&0xff;}
function state(){return 'com='+wr(0x1ca5)+' bat='+wr(0x1ca7)+' time='+wr(0x1ca9)+' gb='+wr(0x1cab)+' cur='+wr(0x1ccb);}
function diff(a,b,label){var n=0;for(var i=0;i<1024;i++){if(a[i]!==b[i]){var r=(i/32)|0,c=i%32;console.log(label+' r'+r+' c'+c+': 0x'+a[i].toString(16)+'->0x'+b[i].toString(16)+' (tile 0x'+(a[i]&0x3ff).toString(16)+'->0x'+(b[i]&0x3ff).toString(16)+')');n++;}}console.log(label+' diffs='+n);}
function press(bit,hold,wait){for(var k=0;k<hold;k++){ex.bb_set_pad(0,bit);ex.bb_run_frame();}for(var w=0;w<wait;w++){ex.bb_set_pad(0,0);ex.bb_run_frame();}}
var prev=snap();console.log('t0 '+state());
for(var d=0;d<6;d++){press(0x80,6,150);var cur=snap();console.log('t'+(d+1)+' '+state());diff(prev,cur,'step'+(d+1));prev=cur;}
for(var dn=0;dn<3;dn++){press(0x20,6,150);console.log('down '+(dn+1)+' '+state());}
var g0=snap();press(0x80,6,150);var g1=snap();console.log('gb '+state());diff(g0,g1,'gbtoggle');
console.log('done');
