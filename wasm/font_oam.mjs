import fs from 'node:fs';
import path from 'node:path';
var wasmPath=process.argv[2],romPath=process.argv[3],outDir=process.argv[4]||'out/fontoam';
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
var obs=ex.bb_dbg_obsel()>>>0;
console.log('obsel=0x'+obs.toString(16)+' sizeSel='+(obs>>5)+' nameSel=0x'+(obs&0x18).toString(16)+' base1=0x'+(((obs&7)<<13)>>>0).toString(16));
fs.mkdirSync(outDir,{recursive:true});
var vr=Buffer.alloc(65536);for(var w=0;w<32768;w++){var v=ex.bb_dbg_vram_word(w)>>>0;vr[w*2]=v&0xff;vr[w*2+1]=(v>>8)&0xff;}
fs.writeFileSync(path.join(outDir,'options.vram.bin'),vr);
var hb=Buffer.alloc(32);for(var hh=0;hh<32;hh++)hb[hh]=ex.bb_dbg_oam_high(hh)&0xff;
fs.writeFileSync(path.join(outDir,'oam_high.bin'),hb);
var n=0;for(var i=0;i<128;i++){
var w0=ex.bb_dbg_oam_word(i*2)>>>0,w1=ex.bb_dbg_oam_word(i*2+1)>>>0;
var x=w0&0xff,y=(w0>>8)&0xff,tile=w1&0xff,attr=(w1>>8)&0xff;
var h2=(hb[i>>2]>>((i&3)*2))&3;var xx=x|((h2&1)<<8);if(xx>=256)xx-=512;
if(y>=240&&xx<-64)continue;
var onscreen=(y<232&&xx>-64&&xx<320);
console.log('s'+i+': x='+xx+' y='+y+' tile=0x'+((tile|((attr&1)<<8))>>>0).toString(16)+' pal='+((attr>>1)&7)+' prio='+((attr>>4)&3)+' hv='+(attr>>6)+' sz='+(h2>>1)+(onscreen?' ON':' off'));
n++;}
console.log('slots_printed='+n);
