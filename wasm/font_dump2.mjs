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
console.log('boot rc='+ex.bb_boot(rp,romBuf.length));
function snap(tag,frame){
fs.mkdirSync(outDir,{recursive:true});
var m1=ex.bb_dbg_bg1map()>>>0,c1=ex.bb_dbg_bg1chr()>>>0,m2=ex.bb_dbg_bg2map()>>>0,c2=ex.bb_dbg_bg2chr()>>>0;
var vr=Buffer.alloc(65536);for(var w=0;w<32768;w++){var v=ex.bb_dbg_vram_word(w)>>>0;vr[w*2]=v&0xff;vr[w*2+1]=(v>>8)&0xff;}
var g1=[],g2=[];for(var i=0;i<1024;i++){g1.push(ex.bb_dbg_vram_word(m1+i)>>>0);g2.push(ex.bb_dbg_vram_word(m2+i)>>>0);}
fs.writeFileSync(path.join(outDir,tag+'.vram.bin'),vr);
fs.writeFileSync(path.join(outDir,tag+'.bg1map.json'),JSON.stringify(g1));
fs.writeFileSync(path.join(outDir,tag+'.bg2map.json'),JSON.stringify(g2));
fs.writeFileSync(path.join(outDir,tag+'.meta.json'),JSON.stringify({tag:tag,frame:frame,bgmode:ex.bb_dbg_bgmode(),bg1map:m1,bg1chr:c1,bg2map:m2,bg2chr:c2}));
console.log(tag+' f'+frame+' mode='+ex.bb_dbg_bgmode()+' bg1map=0x'+m1.toString(16)+' bg2map=0x'+m2.toString(16));}
for(var f=1;f<630;f++){ex.bb_set_pad(0,0);ex.bb_run_frame();}
for(var s=630;s<645;s++){ex.bb_set_pad(0,0x08);ex.bb_run_frame();}
for(var g=645;g<=700;g++){ex.bb_set_pad(0,0);ex.bb_run_frame();}
snap('titlemenu',700);
console.log('done');
