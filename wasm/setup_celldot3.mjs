import fs from 'node:fs';
import path from 'node:path';
var wasmPath = process.argv[2];
var romPath = process.argv[3];
var outDir = process.argv[4] || '.';
var wasmBuf = fs.readFileSync(wasmPath);
var romBuf = fs.readFileSync(romPath);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var mod = new WebAssembly.Module(wasmBuf);
var env = {};
WebAssembly.Module.imports(mod).filter(function(i){return i.kind==='function';}).forEach(function(imp,idx){var s=importSigs[idx];var r=(s!==undefined)?typeResult[sigToType[s]]:0;env[imp.name]=function(){if(r===2)return 0n;return 0;};});
var inst=new WebAssembly.Instance(mod,{env:env});
var ex=inst.exports;
var mem=function(){return new Uint8Array(ex.memory.buffer);};
if(ex.__wasm_call_ctors)ex.__wasm_call_ctors();
var rp=ex.malloc(romBuf.length+64);mem().set(romBuf,rp);
console.log('boot rc='+ex.bb_boot(rp,romBuf.length));
var S=0x08,D=0x20,R=0x80;
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1500,1515,S],[1750,1765,S]];
function padFor(fr){for(var k=0;k<sched.length;k++){var s=sched[k];if(fr>=s[0]&&fr<s[1])return s[2];}return 0;}
var L1=[[18,5],[22,5],[26,5]];
var L2=[[18,7],[22,7],[26,7]];
for(var fr=1;fr<=2000;fr++){ex.bb_set_pad(0,padFor(fr));ex.bb_run_frame();if(fr>=1900){var k2;for(k2=0;k2<3;k2++){ex.bb_dbg_vram_set(0x4000/2+L1[k2][0]*32+L1[k2][1],0x07c1);ex.bb_dbg_vram_set(0x5000/2+L2[k2][0]*32+L2[k2][1],0x07c2);ex.bb_dbg_vram_set(0x5c00/2+18*32+11,0x07c3);}}}
var p=ex.bb_video_ptr();
fs.writeFileSync(path.join(outDir,'fb_dot3.bin'),Buffer.from(mem().subarray(p,p+256*224*4)));
console.log('DONE dot3');
