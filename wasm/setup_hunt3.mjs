import fs from 'node:fs';
import path from 'node:path';
var wasmPath = process.argv[2];
var romPath = process.argv[3];
var mode = process.argv[4] || 'd0';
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
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S]];
function addS(f0,f1,p){sched.push([f0,f1,p]);}
var snapF=2100, base=null;
if(mode==='d0'){}
else if(mode==='d1'){addS(1400,1412,R);}
else if(mode==='d2'){addS(1400,1412,D);addS(1530,1542,R);}
else if(mode==='d3'){addS(1400,1412,D);addS(1530,1542,D);addS(1660,1672,R);}
else if(mode==='d4'){addS(1400,1412,D);addS(1530,1542,D);addS(1660,1672,D);addS(1790,1802,R);}
else if(mode==='toptS'){addS(1500,1515,S);addS(1750,1765,S);}
else if(mode==='toptT'){addS(1000,1012,D);addS(1500,1515,S);addS(1750,1765,S);base='toptS';}
else if(mode==='m0'){addS(1500,1515,S);addS(1750,1765,S);addS(2050,2065,S);addS(2400,2415,S);snapF=2800;}
else if(mode==='m1'){addS(1500,1515,S);addS(1750,1765,S);addS(2050,2065,S);addS(2180,2192,R);addS(2400,2415,S);snapF=2800;base='m0';}
if(mode.indexOf('d')===0&&mode!=='d0'){base='d0';}
function padFor(fr){for(var k=0;k<sched.length;k++){var s=sched[k];if(fr>=s[0]&&fr<s[1])return s[2];}return 0;}
for(var fr=1;fr<=snapF;fr++){ex.bb_set_pad(0,padFor(fr));ex.bb_run_frame();}
var N=0x20000;
var dump=Buffer.alloc(N);
for(var a=0;a<N;a++)dump[a]=wr(a);
fs.writeFileSync(path.join(outDir,'setup3_'+mode+'.bin'),dump);
console.log('snap f'+snapF+' 1ca5='+wr(0x1ca5)+' 1ca7='+wr(0x1ca7)+' 1ca9='+wr(0x1ca9)+' 1cab='+wr(0x1cab)+' 1ccb='+wr(0x1ccb)+' 1cc7='+wr(0x1cc7)+' 1ccd='+wr(0x1ccd));
if(base&&mode!==base){var bd=fs.readFileSync(path.join(outDir,'setup3_'+base+'.bin'));var cnt=0;for(var a2=0;a2<N;a2++){if(dump[a2]!==bd[a2]){if(cnt<60)console.log('DIFF 0x'+a2.toString(16)+': '+bd[a2]+'->'+dump[a2]);cnt++;}}console.log('total diffs vs '+base+': '+cnt);}
console.log('DONE '+mode);
