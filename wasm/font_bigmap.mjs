import fs from 'node:fs';
import path from 'node:path';
var wasmPath=process.argv[2],romPath=process.argv[3],outDir=process.argv[4]||'out/fontdump';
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
var m1=ex.bb_dbg_bg1map()>>>0,m2=ex.bb_dbg_bg2map()>>>0,m3=ex.bb_dbg_bg3map()>>>0;
console.log('bases bg1=0x'+m1.toString(16)+' bg2=0x'+m2.toString(16)+' bg3=0x'+m3.toString(16));
function big(base){var a=[];for(var i=0;i<2048;i++)a.push(ex.bb_dbg_vram_word(base+i)>>>0);return a;}
var g1=big(m1),g2=big(m2),g3=big(m3);
fs.mkdirSync(outDir,{recursive:true});
fs.writeFileSync(path.join(outDir,'o64.bg1.json'),JSON.stringify(g1));
fs.writeFileSync(path.join(outDir,'o64.bg2.json'),JSON.stringify(g2));
fs.writeFileSync(path.join(outDir,'o64.bg3.json'),JSON.stringify(g3));
[['bg1',g1],['bg2',g2],['bg3',g3]].forEach(function(L){
console.log('== '+L[0]);
for(var r=0;r<32;r++){var any=false;for(var c=0;c<64;c++)if(L[1][r*64+c]!==0){any=true;break;}
if(any){var line=[];for(var c2=0;c2<64;c2++)line.push(L[1][r*64+c2].toString(16).padStart(4,'0'));console.log('r'+r+': '+line.join(' '));}}});
var vr=Buffer.alloc(65536);for(var w=0;w<32768;w++){var v=ex.bb_dbg_vram_word(w)>>>0;vr[w*2]=v&0xff;vr[w*2+1]=(v>>8)&0xff;}
fs.writeFileSync(path.join(outDir,'options2.vram.bin'),vr);
function g4(t){var o=[];for(var r=0;r<8;r++){var l='';for(var x=0;x<8;x++){var b0=vr[t*32+r*2],b1=vr[t*32+r*2+1],b2=vr[t*32+16+r*2],b3=vr[t*32+16+r*2+1];var px=((b0>>(7-x))&1)|(((b1>>(7-x))&1)<<1)|(((b2>>(7-x))&1)<<2)|(((b3>>(7-x))&1)<<3);l+=' .oO#'.charAt(px>4?4:px);}o.push(l);}return o;}
for(var t=0x15c;t<=0x172;t++){console.log('T4_0x'+t.toString(16)+':');g4(t).forEach(function(l){console.log(' '+l);});}
console.log('done');
