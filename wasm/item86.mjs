// Item86: closed-loop nav v2 — bit7 semantics + masked return.
// s5 stock, 1P+1COM, COM-passive window. 1f sampling.
// A: R10 free east from spawn (row1 floor), log raw/low7/OAM per frame.
// B: R40 more (grind into row1 east wall), watch bit7.
// C: D45 south + R24 east (item85 replay, catch jump frame if any).
// D: closed-loop west back to x0 using (X&0x7F), proving masking.
import fs from 'node:fs';
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20,R=0x80,L=0x40,U=0x10;
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1500,1515,S]];
var custom=[];
(function(){var f=1750;var seq=[D,D,R,R,D,R,R,S];
  seq.forEach(function(p){custom.push([f,f+8,p]);f+=20;});})();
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
ex.bb_boot(rp,romBuf.length);
for(var f=1;f<3450;f++){ex.bb_set_pad(0,menuPad(f));ex.bb_set_pad(1,0);ex.bb_run_frame();}
ex.bb_dbg_wram_set(0x1ccd,5);
for(var g=3450;g<=3465;g++){ex.bb_set_pad(0,S);ex.bb_set_pad(1,0);ex.bb_run_frame();}
for(var h=3466;h<=4920;h++){ex.bb_set_pad(0,0);ex.bb_set_pad(1,0);ex.bb_run_frame();}
function H(x){return ('0000'+(x&0xffff).toString(16)).slice(-4);}
function XR(){return ex.bb_dbg_wram_byte(0x2320)&0xff;}
function YR(){return ex.bb_dbg_wram_byte(0x2321)&0xff;}
function oam(){
  var ox=0,oy=0;
  for(var e=72;e<=73;e++){var w0=ex.bb_dbg_oam_word(e*2)&0xffff;ox+=w0&0xff;oy+=(w0>>8)&0xff;}
  return Math.round(ox/2)+','+Math.round(oy/2);
}
function step1(d0){ex.bb_set_pad(0,d0);ex.bb_set_pad(1,0);ex.bb_run_frame();}
function sample1(tag,d0,n){
  for(var i=0;i<n;i++){
    step1(d0);
    var x=XR(),y=YR();
    console.log(tag+' i'+i+' x='+H(x)+' x7='+(x&127)+' y='+H(y)+' y7='+(y&127)+' oam='+oam());
  }
}
for(var s=0;s<250;s++)step1(0);
console.log('origin x='+XR()+' y='+YR()+' oam='+oam());
sample1('Afree',R,10);
sample1('Bwall',R,40);
sample1('Csouth',D,45);
sample1('Ceast',R,24);
// masked return west to x0 low7
var x0t=(XR()&127), y0t=(YR()&127);
console.log('pre-return raw x='+H(XR())+' y='+H(YR())+' low7='+x0t+','+y0t+' oam='+oam());
// drive west until low7 x <= 24 (spawn) or 120f cap, 10f logs
for(var i=0;i<120;i++){
  step1(L);
  if(i%10===9)console.log('Dret i'+i+' x='+H(XR())+' x7='+(XR()&127)+' oam='+oam());
  if((XR()&127)<=24){console.log('Dret reached i'+i+' x='+H(XR())+' oam='+oam());break;}
}
console.log('final x='+H(XR())+' y='+H(YR())+' oam='+oam());
console.log('DONE item86');
