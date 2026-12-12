// font_dump.mjs: full VRAM + CGRAM + BG1/BG2 maps + WRAM text buffer at title + options.
import fs from 'node:fs';
import path from 'node:path';
var wasmPath = process.argv[2], romPath = process.argv[3], outDir = process.argv[4] || 'out/fontdump';
var wasmBuf = fs.readFileSync(wasmPath);
var romBuf = fs.readFileSync(romPath);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var mod = new WebAssembly.Module(wasmBuf);
var env = {};
WebAssembly.Module.imports(mod).filter(function(i){return i.kind==='function';}).forEach(function(imp,idx){
  var sig = importSigs[idx]; var res = (sig!==undefined)?typeResult[sigToType[sig]]:0;
  env[imp.name] = function(){ if(res===2) return 0n; return 0; };
});
var inst = new WebAssembly.Instance(mod,{env:env});
var ex = inst.exports;
if (ex.__wasm_call_ctors) ex.__wasm_call_ctors();
var mem = function(){ return new Uint8Array(ex.memory.buffer); };
var romPtr = ex.malloc(romBuf.length+64);
mem().set(romBuf, romPtr);
console.log('boot rc='+ex.bb_boot(romPtr, romBuf.length));
function dumpVRAM(){ var b=Buffer.alloc(65536); for(var w=0;w<32768;w++){ var v=ex.bb_dbg_vram_word(w)>>>0; b[w*2]=v&0xff; b[w*2+1]=(v>>8)&0xff; } return b; }
function dumpMap(base,n){ var a=[]; for(var i=0;i<n;i++) a.push(ex.bb_dbg_vram_word(base+i)>>>0); return a; }
function dumpCgram(){ var b=Buffer.alloc(512); for(var i=0;i<256;i++){ var v=ex.bb_dbg_cgram_word(i)>>>0; b[i*2]=v&0xff; b[i*2+1]=(v>>8)&0xff; } return b; }
function dumpWram(off,len){ var b=Buffer.alloc(len); for(var i=0;i<len;i++) b[i]=ex.bb_dbg_wram_byte(off+i)&0xff; return b; }
function snap(tag,frame){
  fs.mkdirSync(outDir,{recursive:true});
  var m1=ex.bb_dbg_bg1map()>>>0, c1=ex.bb_dbg_bg1chr()>>>0, m2=ex.bb_dbg_bg2map()>>>0, c2=ex.bb_dbg_bg2chr()>>>0;
  var meta={tag:tag,frame:frame,bgmode:ex.bb_dbg_bgmode(),bg1map:m1,bg1chr:c1,bg2map:m2,bg2chr:c2};
  fs.writeFileSync(path.join(outDir,tag+'.vram.bin'),dumpVRAM());
  fs.writeFileSync(path.join(outDir,tag+'.cgram.bin'),dumpCgram());
  fs.writeFileSync(path.join(outDir,tag+'.bg1map.json'),JSON.stringify(dumpMap(m1,1024)));
  fs.writeFileSync(path.join(outDir,tag+'.bg2map.json'),JSON.stringify(dumpMap(m2,1024)));
  fs.writeFileSync(path.join(outDir,tag+'.wram1c.bin'),dumpWram(0x1c00,256));
  fs.writeFileSync(path.join(outDir,tag+'.meta.json'),JSON.stringify(meta));
  console.log(tag+' f'+frame+' mode='+meta.bgmode+' bg1map=0x'+m1.toString(16)+' bg1chr=0x'+c1.toString(16)+' bg2map=0x'+m2.toString(16)+' bg2chr=0x'+c2.toString(16));
}
for(var f=1;f<=600;f++){ ex.bb_set_pad(0,0); ex.bb_run_frame(); }
snap('title',600);
function padFor(g){ if(g>=380&&g<395) return 0x08; if(g>=650&&g<662) return 0x20; if(g>=750&&g<765) return 0x08; if(g>=1150&&g<1165) return 0x08; if(g>=1500&&g<1515) return 0x08; if(g>=1750&&g<1765) return 0x08; return 0; }
for(var g=601;g<=2000;g++){ ex.bb_set_pad(0,padFor(g)); ex.bb_run_frame(); }
snap('options',2000);
console.log('snapshots done');
