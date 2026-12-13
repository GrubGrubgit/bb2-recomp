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
var S=0x08,D=0x20,R=0x80;
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1500,1515,S],[1750,1765,S]];
function padFor(fr){for(var k=0;k<sched.length;k++){var s=sched[k];if(fr>=s[0]&&fr<s[1])return s[2];}return 0;}
for(var fr=1;fr<=2000;fr++){ex.bb_set_pad(0,padFor(fr));ex.bb_run_frame();}
console.log('takeover='+ex.bb_menu_takeover()+' gly='+ex.bb_menu_glyphs());
for(var g=0;g<14;g++){var gi=[0,2,11,27,28,29,30,31,32,33,34,35,41,42][g];console.log('gi'+gi+' tile='+ex.bb_menu_gtile(gi));}
for(var s=64;s<68;s++){var w0=ex.bb_dbg_oam_word(s*2)>>>0;var w1=ex.bb_dbg_oam_word(s*2+1)>>>0;console.log('oam'+s+' x='+ (w0&0xff) +' y='+((w0>>8)&0xff)+' tile='+(w1&0xff)+' attr='+((w1>>8)&0xff));}
var cg='';for(var c=240;c<256;c++){cg+=ex.bb_dbg_cgram_word(c).toString(16)+',';}
console.log('cgram240='+cg);
console.log('obsel='+ex.bb_dbg_obsel());
console.log('DONE oread');
