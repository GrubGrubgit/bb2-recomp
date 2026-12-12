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
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1500,1515,S],[1750,1765,S]];
function padFor(fr){for(var k=0;k<sched.length;k++){var s=sched[k];if(fr>=s[0]&&fr<s[1])return s[2];}return 0;}
for(var fr=1;fr<=2000;fr++){ex.bb_set_pad(0,padFor(fr));ex.bb_run_frame();}
console.log('mode='+ex.bb_dbg_bgmode()+' bg1map=0x'+ex.bb_dbg_bg1map().toString(16)+' bg1chr=0x'+ex.bb_dbg_bg1chr().toString(16)+' bg2map=0x'+ex.bb_dbg_bg2map().toString(16)+' bg3map=0x'+ex.bb_dbg_bg3map().toString(16));
var tb='';
for(var a=0x1c80;a<0x1d00;a++){tb+=wr(a).toString(16)+',';}
console.log('textbuf='+tb);
console.log('1ccb='+wr(0x1ccb)+' 1cc9='+wr(0x1cc9)+' spr24='+wr(0x24)+' spr3e='+wr(0x3e));
var base=ex.bb_dbg_bg1map();
var wi=base/2;
var row='';
for(var c=0;c<32;c++){row+=ex.bb_dbg_vram_word(wi+16*32+c).toString(16)+',';}
console.log('maprow16='+row);
var row2='';
for(var c2=0;c2<32;c2++){row2+=ex.bb_dbg_vram_word(wi+17*32+c2).toString(16)+',';}
console.log('maprow17='+row2);
console.log('DONE mapinfo');
