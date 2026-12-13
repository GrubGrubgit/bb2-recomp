// GFX probe4: full OAM decode + COM-motion diff + bomb-fuse diff.
// Settle, snap A; idle 100 (COM roams) snap B; bomb 30f-hold, fuse 60 snap C.
import fs from 'node:fs';
import path from 'node:path';
var wasmPath = process.argv[2];
var romPath = process.argv[3];
var outDir = process.argv[4] || path.dirname(wasmPath);
var wasmBuf = fs.readFileSync(wasmPath);
var romBuf = fs.readFileSync(romPath);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20,R=0x80,L=0x40,U=0x10;
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1500,1515,S]];
var custom=[];
(function(){var f=1750;var seq=[D,D,R,R,D,R,R,S];seq.forEach(function(p){custom.push([f,f+8,p]);f+=20;});})();
var tail=[[2010,2022,R],[2130,2142,R],[2250,2262,R],[2370,2382,D],[2430,2442,R],[2550,2562,R],[2670,2682,D],[3090,3102,D],[3150,3162,R],[3300,3315,S]];
var menuSched=sched.concat(custom,tail);
function menuPad(f){for(var k=0;k<menuSched.length;k++){var s=menuSched[k];if(f>=s[0]&&f<s[1])return s[2];}return 0;}
var mod=new WebAssembly.Module(wasmBuf);
var env={};
WebAssembly.Module.imports(mod).filter(function(i){return i.kind==='function';}).forEach(function(imp,idx){
  var s=importSigs[idx];var r=(s!==undefined)?typeResult[sigToType[s]]:0;
  env[imp.name]=function(){if(r===2)return 0n;return 0;};
});
var ex=new WebAssembly.Instance(mod,{env:env}).exports;
var mem=function(){return new Uint8Array(ex.memory.buffer);};
if(ex.__wasm_call_ctors)ex.__wasm_call_ctors();
var rp=ex.malloc(romBuf.length+64);mem().set(romBuf,rp);
console.log('boot rc='+ex.bb_boot(rp,romBuf.length));
for(var f=1;f<3450;f++){ex.bb_set_pad(0,menuPad(f));ex.bb_set_pad(1,0);ex.bb_run_frame();}
ex.bb_dbg_wram_set(0x1ccd,5);
for(var g=3450;g<=3465;g++){ex.bb_set_pad(0,S);ex.bb_set_pad(1,0);ex.bb_run_frame();}
for(var h=3466;h<=4920;h++){ex.bb_set_pad(0,0);ex.bb_set_pad(1,0);ex.bb_run_frame();}
function H(x){return ('00000000'+(x>>>0).toString(16)).slice(-8);}
function snap(){
  var o=[];for(var e=0;e<256;e++)o.push(ex.bb_dbg_oam_word(e)&0xffff);
  return o;
}
function dec(o){
  var out=[];
  for(var e=0;e<128;e++){var x=o[e*2]&0xff,y=(o[e*2]>>8)&0xff,t=o[e*2+1]&0xff,a=(o[e*2+1]>>8)&0xff;
    if(x!==255||y!==224)out.push('e'+e+' x='+x+' y='+y+' t='+t+'('+t.toString(16)+'h) a='+a.toString(16)+'h');}
  return out;
}
function step(p0,frames){for(var k=0;k<frames;k++){ex.bb_set_pad(0,p0);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
step(0,250);
var A=snap();
console.log('A live sprites ('+dec(A).length+'):');
dec(A).forEach(function(l){console.log('  '+l);});
step(0,100);
var B=snap();
console.log('B-vs-A diffs:');
var n=0;
for(var d=0;d<256;d++)if(A[d]!==B[d]){var e2=(d>>1);console.log('  w'+d+' e'+e2+(d%2?' tile':' xy')+': '+A[d].toString(16)+' -> '+B[d].toString(16));n++;}
console.log('diffcount='+n);
// bomb: 30f hold, P1 idle at spawn
step(0x100,30);
step(0,60);
var C=snap();
console.log('C-vs-B diffs (bomb fuse):');
var m=0;
for(var d2=0;d2<256;d2++)if(B[d2]!==C[d2]){var e3=(d2>>1);console.log('  w'+d2+' e'+e3+(d2%2?' tile':' xy')+': '+B[d2].toString(16)+' -> '+C[d2].toString(16));m++;}
console.log('diffcount='+m);
console.log('C live sprites ('+dec(C).length+'):');
dec(C).forEach(function(l){console.log('  '+l);});
console.log('obsel='+H(ex.bb_dbg_obsel()));
console.log('DONE gfx_probe4');
