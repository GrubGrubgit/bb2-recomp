// GFX probe7: is the bomb a BG tile? Map snaps around press/fuse/blast.
// Settle, snap map; hold BOMB; snaps at +0/+40/+80/+120/+160; diff each.
import fs from 'node:fs';
var wasmPath = process.argv[2];
var romPath = process.argv[3];
var mod = new WebAssembly.Module(fs.readFileSync(wasmPath));
var romBuf = fs.readFileSync(romPath);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20,R=0x80;
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1500,1515,S]];
var custom=[];
(function(){var f=1750;var seq=[D,D,R,R,D,R,R,S];seq.forEach(function(p){custom.push([f,f+8,p]);f+=20;});})();
var tail=[[2010,2022,R],[2130,2142,R],[2250,2262,R],[2370,2382,D],[2430,2442,R],[2550,2562,R],[2670,2682,D],[3090,3102,D],[3150,3162,R],[3300,3315,S]];
var menuSched=sched.concat(custom,tail);
function menuPad(f){for(var k=0;k<menuSched.length;k++){var s=menuSched[k];if(f>=s[0]&&f<s[1])return s[2];}return 0;}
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
function mapSnap(base){var m=[];for(var k=0;k<0x400;k++)m.push(ex.bb_dbg_vram_word(base+k)&0xffff);return m;}
function step(p0,frames){for(var k=0;k<frames;k++){ex.bb_set_pad(0,p0);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
function diff(A,B){
  var out=[];
  for(var t=0;t<0x400;t++)if(A[t]!==B[t])out.push('+'+t.toString(16)+':'+A[t].toString(16)+'->'+B[t].toString(16));
  return out;
}
step(0,250);
var M0=mapSnap(0x4000);
step(0x100,30);
var M1=mapSnap(0x4000);
console.log('press+0 diffs: '+diff(M0,M1).join(' '));
var prev=M1;
for(var s2=1;s2<=5;s2++){
  step(0,s2===5?40:30);
  var cur=mapSnap(0x4000);
  console.log('press+'+(s2*30)+' diffs: '+diff(prev,cur).join(' '));
  prev=cur;
}
console.log('DONE gfx_probe7');
