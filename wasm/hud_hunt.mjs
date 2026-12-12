import fs from 'node:fs';
import path from 'node:path';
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
var S=0x08,D=0x20,R=0x80;
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1500,1515,S],[1750,1765,S],[1910,1922,R],[2030,2042,R],[2150,2162,R],[2270,2282,D],[2330,2342,R],[2450,2462,R],[2570,2582,D],[2990,3002,D],[3050,3062,R],[3200,3215,S],[3400,3415,S]];
function padFor(f){for(var k=0;k<sched.length;k++){var s=sched[k];if(f>=s[0]&&f<s[1])return s[2];}return 0;}
var DIGS={0x160:1,0x162:1,0x164:1,0x166:1,0x168:1,0x16a:1,0x16c:1,0x16e:1,0x180:1,0x246:1,0x248:1};
var F0=4700,F1=5200;
var bases=null,prev=null;
function snap(){var m1=ex.bb_dbg_bg1map()>>>0,m2=ex.bb_dbg_bg2map()>>>0,m3=ex.bb_dbg_bg3map()>>>0;if(!bases)bases=[m1,m2,m3];var out=[];var bs=[m1,m2,m3];for(var L=0;L<3;L++){var a=[];for(var i=0;i<2048;i++)a.push(ex.bb_dbg_vram_word(bs[L]+i)>>>0);out.push(a);}return out;}
for(var f=1;f<=F1;f++){ex.bb_set_pad(0,padFor(f));ex.bb_run_frame();if(f>=F0&&((f-F0)%30)===0){var cur=snap();if(prev){for(var L2=0;L2<3;L2++){for(var i2=0;i2<2048;i2++){if(cur[L2][i2]!==prev[L2][i2]){var nt=cur[L2][i2]&0x3ff;var ot=prev[L2][i2]&0x3ff;var mark=DIGS[nt]?' DIGITILE':'';console.log('f'+f+' bg'+(L2+1)+' idx'+i2+' 0x'+ot.toString(16)+'->0x'+nt.toString(16)+mark);}}}prev=cur;}else prev=cur;}}
console.log('bases='+bases.map(function(b){return '0x'+b.toString(16);}).join(','));
console.log('DONE hud');
