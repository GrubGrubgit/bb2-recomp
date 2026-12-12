import fs from 'node:fs';
import path from 'node:path';
var wasmPath = process.argv[2];
var romPath = process.argv[3];
var mode = process.argv[4] || 'w7';
var outDir = process.argv[5] || '.';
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
function wr(a){return ex.bb_dbg_wram_byte(a)&0xff;}
var S=0x08,D=0x20,R=0x80;
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1500,1515,S],[1750,1765,S],[2050,2065,S]];
function addS(f0,f1,p){sched.push([f0,f1,p]);}
var snapF=3400, n=7;
if(mode==='w10'){n=10;}
else if(mode==='m7'){n=7;snapF=3800;}
for(var k=0;k<n;k++){addS(2180+120*k,2192+120*k,R);}
if(mode==='m7'){addS(3400,3415,S);}
function padFor(fr){for(var k2=0;k2<sched.length;k2++){var s=sched[k2];if(fr>=s[0]&&fr<s[1])return s[2];}return 0;}
for(var fr=1;fr<=snapF;fr++){ex.bb_set_pad(0,padFor(fr));ex.bb_run_frame();}
var N=0x20000;
var dump=Buffer.alloc(N);
for(var a=0;a<N;a++)dump[a]=wr(a);
fs.writeFileSync(path.join(outDir,'setup7_'+mode+'.bin'),dump);
console.log('snap f'+snapF+' 1ccd='+wr(0x1ccd)+' 1ca5='+wr(0x1ca5));
console.log('DONE '+mode);
