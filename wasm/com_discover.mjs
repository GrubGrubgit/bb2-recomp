import fs from 'node:fs';
var wasmPath = process.argv[2];
var romPath = process.argv[3];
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
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1310,1322,D],[1360,1372,R],[1420,1432,R]];
function padFor(f){for(var k=0;k<sched.length;k++){var s=sched[k];if(f>=s[0]&&f<s[1])return s[2];}return 0;}
var marks=[1300,1350,1400,1470];
var dumps={};
for(var f=1;f<=1500;f++){ex.bb_set_pad(0,padFor(f));ex.bb_run_frame();for(var m=0;m<marks.length;m++){if(f===marks[m]){var d=new Uint8Array(0x2000);for(var a=0;a<0x2000;a++)d[a]=wr(a);dumps['f'+f]=d;console.log('dump f'+f+' cur='+wr(0x1ccb));}}}
var tags=['f1300','f1350','f1400','f1470'];
for(var t=0;t<tags.length-1;t++){var A=dumps[tags[t]],B=dumps[tags[t+1]];var n=0;console.log('--- '+tags[t]+'->'+tags[t+1]+' ---');for(var a2=0;a2<0x2000;a2++){if(A[a2]!==B[a2]){if(n<20)console.log('0x'+a2.toString(16)+': '+A[a2]+'->'+B[a2]);n++;}}console.log('diffs='+n);}
console.log('DONE comdiscover');
