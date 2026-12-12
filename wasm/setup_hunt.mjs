import fs from 'node:fs';
import path from 'node:path';
var wasmPath = process.argv[2];
var romPath = process.argv[3];
var mode = process.argv[4] || 's_tag0';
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
var sched=[[380,395,S],[650,662,D],[750,765,S]];
function addS(f0,f1,p){sched.push([f0,f1,p]);}
var snapF=0, base=null;
if(mode==='s_tag0'){snapF=1080;}
else if(mode==='s_tag1'){addS(1010,1022,D);snapF=1080;base='s_tag0';}
else if(mode.indexOf('s_com')===0){addS(1150,1165,S);var n=0;if(mode==='s_com2'){n=1;}else if(mode==='s_com3'){n=2;}else if(mode==='s_com4'){n=3;}var f=1300;for(var k=0;k<n;k++){addS(f,f+12,D);f+=50;}if(mode!=='s_com0'){addS(f,f+15,R);}snapF=1600;base='s_com0';}
else if(mode.indexOf('s_st')===0){addS(1150,1165,S);addS(1500,1515,S);addS(1750,1765,S);addS(2050,2065,S);var nr=0;if(mode==='s_st1'){nr=1;}else if(mode==='s_st2'){nr=2;}var f2=2180;for(var k2=0;k2<nr;k2++){addS(f2,f2+12,R);f2+=120;}snapF=2380;base='s_st0';}
else if(mode.indexOf('s_op')===0){addS(1150,1165,S);addS(1500,1515,S);addS(1750,1765,S);snapF=2000;base='s_opb';if(mode==='s_opr0'){addS(1850,1865,R);}else if(mode==='s_opd1'){addS(1850,1862,D);addS(1880,1895,R);}else if(mode==='s_opd2'){addS(1850,1862,D);addS(1870,1882,D);addS(1890,1905,R);}else if(mode==='s_opd3'){addS(1850,1862,D);addS(1870,1882,D);addS(1888,1900,D);addS(1910,1925,R);}}
function padFor(fr){for(var k=0;k<sched.length;k++){var s=sched[k];if(fr>=s[0]&&fr<s[1])return s[2];}return 0;}
for(var fr=1;fr<=snapF;fr++){ex.bb_set_pad(0,padFor(fr));ex.bb_run_frame();}
var N=0x20000;
var dump=Buffer.alloc(N);
for(var a=0;a<N;a++)dump[a]=wr(a);
fs.writeFileSync(path.join(outDir,'setup_'+mode+'.bin'),dump);
console.log('snap f'+snapF+' 1ca5='+wr(0x1ca5)+' 1ca7='+wr(0x1ca7)+' 1ca9='+wr(0x1ca9)+' 1cab='+wr(0x1cab)+' 1ccb='+wr(0x1ccb));
if(base){var bd=fs.readFileSync(path.join(outDir,'setup_'+base+'.bin'));var cnt=0;for(var a2=0;a2<N;a2++){if(dump[a2]!==bd[a2]){if(cnt<80)console.log('DIFF 0x'+a2.toString(16)+': '+bd[a2]+'->'+dump[a2]);cnt++;}}console.log('total diffs vs '+base+': '+cnt);}
console.log('DONE '+mode);
