import fs from 'node:fs';
import path from 'node:path';
var wasmPath = process.argv[2];
var romPath = process.argv[3];
var mode = process.argv[4] || 'z0';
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
var S=0x08,D=0x20,R=0x80,L=0x40;
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1500,1515,S]];
function addS(f0,f1,p){sched.push([f0,f1,p]);}
var snapF=2700, base=null;
if(mode==='z0'){addS(2500,2515,S);}
else if(mode==='z2'){addS(1700,1712,D);addS(1830,1842,R);addS(2500,2515,S);base='z0';}
else if(mode==='y0'){addS(2500,2515,S);addS(3950,3965,S);addS(4150,4165,S);snapF=4600;}
else if(mode==='y2'){addS(1700,1712,D);addS(1830,1842,R);addS(2500,2515,S);addS(3950,3965,S);addS(4150,4165,S);snapF=4600;base='y0';}
else if(mode==='xl'){addS(1700,1712,R);addS(1830,1842,L);snapF=2300;base='SETUP4';}
function padFor(fr){for(var k=0;k<sched.length;k++){var s=sched[k];if(fr>=s[0]&&fr<s[1])return s[2];}return 0;}
for(var fr=1;fr<=snapF;fr++){ex.bb_set_pad(0,padFor(fr));ex.bb_run_frame();}
var N=0x20000;
var dump=Buffer.alloc(N);
for(var a=0;a<N;a++)dump[a]=wr(a);
fs.writeFileSync(path.join(outDir,'setup5_'+mode+'.bin'),dump);
console.log('snap f'+snapF+' 1ca5='+wr(0x1ca5)+' 1ccb='+wr(0x1ccb)+' 1cc7='+wr(0x1cc7)+' 1cc9='+wr(0x1cc9)+' 1ccd='+wr(0x1ccd)+' 14050='+wr(0x14050)+' 14052='+wr(0x14052)+' 14054='+wr(0x14054)+' 14056='+wr(0x14056));
if(base==='z0'||base==='y0'){var bd=fs.readFileSync(path.join(outDir,'setup5_'+base+'.bin'));var cnt=0;for(var a2=0;a2<N;a2++){if(dump[a2]!==bd[a2]){if(cnt<60)console.log('DIFF 0x'+a2.toString(16)+': '+bd[a2]+'->'+dump[a2]);cnt++;}}console.log('total diffs vs '+base+': '+cnt);}
console.log('DONE '+mode);
