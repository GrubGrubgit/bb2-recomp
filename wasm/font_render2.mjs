import fs from 'node:fs';
var wasmPath=process.argv[2],romPath=process.argv[3];
var wasmBuf=fs.readFileSync(wasmPath),romBuf=fs.readFileSync(romPath);
var rom=romBuf;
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
var vr=Buffer.alloc(65536);for(var w=0;w<32768;w++){var v=ex.bb_dbg_vram_word(w)>>>0;vr[w*2]=v&0xff;vr[w*2+1]=(v>>8)&0xff;}
function g4(t){var o=[];for(var r=0;r<8;r++){var l='';for(var x=0;x<8;x++){var b0=vr[t*32+r*2],b1=vr[t*32+r*2+1],b2=vr[t*32+16+r*2],b3=vr[t*32+16+r*2+1];var px=((b0>>(7-x))&1)|(((b1>>(7-x))&1)<<1)|(((b2>>(7-x))&1)<<2)|(((b3>>(7-x))&1)<<3);l+=' .oO#'.charAt(px>4?4:px);}o.push(l);}return o;}
var list=[0x0ce,0x142,0x144,0x146,0x148,0x14a,0x14c,0x14e,0x202,0x2ec,0x224,0x222,0x1e6,0x1e8,0x1ea,0x1ec,0x1ee,0x1a6,0x1a8,0x1aa,0x1ac,0x1ae,0x1c0,0x1c2,0x1c4,0x1c6,0x1c8,0x1ca,0x280,0x282,0x264,0x266,0x268,0x26a,0x26c,0x26e];
list.forEach(function(t){console.log('T4_0x'+t.toString(16)+':');g4(t).forEach(function(l){console.log(' '+l);});});
function tbytes(t){return vr.slice(t*32,t*32+32);}
function search(name,tiles){var run=Buffer.concat(tiles.map(tbytes));var blank=true;for(var i=0;i<run.length;i++)if(run[i]!==0){blank=false;break;}if(blank){console.log(name+': SKIP all-blank');return;}var at=rom.indexOf(run);console.log(name+': '+(at>=0?('HIT file 0x'+at.toString(16)):'miss'));}
search('row17strip',[0x280,0x282,0x142,0x144,0x146,0x148,0x14a,0x14c,0x14e,0x202]);
search('row18strip',[0x222,0x202,0x2ec,0x1e6,0x1e8,0x1ea,0x1ec,0x1ee]);
search('row19strip',[0x222,0x202,0x2ec,0x2ec,0x1a6,0x1a8,0x1aa,0x1ac]);
search('row20strip',[0x222,0x202,0x1ae,0x1c0,0x1c2,0x1c4,0x1c6,0x1c8,0x1ca]);
search('digits',[0x160,0x162,0x164,0x166,0x168,0x16a,0x16c,0x16e,0x180]);
console.log('done');
