// Item81: X-reg E/W probe (companion to item77 Y-find).
// Stock stage 5, 1P+1COM, NO bombs, COM passive window.
// Path: settle 250f, D45 south (to row2 corridor, X constant), then
// R60 east / L60 back / R60 east again. Snaps S0/S1/S2/S3 full WRAM.
// Position-like: S0==S2 & S1==S3 & S0!=S1. OAM-72/73 x/y per snap.
// Focus report: 0x2320-0x2327 block + full position-like list (40 max).
import fs from 'node:fs';
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20,R=0x80,L=0x40,U=0x10,W=0x40,N=0x10,E=0x80;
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
function H8(x){return ('00000000'+(x>>>0).toString(16)).slice(-8);}
function p1yx(){
  var ox=0,oy=0;
  for(var e=72;e<=73;e++){var w0=ex.bb_dbg_oam_word(e*2)&0xffff;ox+=w0&0xff;oy+=(w0>>8)&0xff;}
  return Math.round(ox/2)+','+Math.round(oy/2);
}
var WSIZE=131072;
function snapWram(){
  var a=new Uint8Array(WSIZE);
  for(var k=0;k<WSIZE;k++)a[k]=ex.bb_dbg_wram_byte(k)&0xff;
  return a;
}
function step(d0,frames){for(var k=0;k<frames;k++){ex.bb_set_pad(0,d0);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
var frame=0;
step(0,250);frame+=250;console.log('f'+frame+' settle p1='+p1yx());
step(D,45);frame+=45;console.log('f'+frame+' south45 p1='+p1yx());
var S0=snapWram(); console.log('f'+frame+' S0 p1='+p1yx());
step(R,60);frame+=60;
var S1=snapWram(); console.log('f'+frame+' S1 p1='+p1yx());
step(L,60);frame+=60;
var S2=snapWram(); console.log('f'+frame+' S2 p1='+p1yx());
step(R,60);frame+=60;
var S3=snapWram(); console.log('f'+frame+' S3 p1='+p1yx());
var pos=[],chg=0;
for(var k=0;k<WSIZE;k++){
  if(S0[k]!==S1[k])chg++;
  if(S0[k]===S2[k]&&S1[k]===S3[k]&&S0[k]!==S1[k])pos.push(H8(k)+':'+H(S0[k])+'<->'+H(S1[k]));
}
console.log('changed-any-leg='+chg+' position-like n='+pos.length);
pos.slice(0,60).forEach(function(l){console.log('XY '+l);});
// focus block 0x2300-0x2330
var focus=[];
for(var a=0x2300;a<0x2330;a++){
  focus.push(H8(a)+':'+H(S0[a])+'/'+H(S1[a])+'/'+H(S2[a])+'/'+H(S3[a]));
}
console.log('FOCUS 2300-2330:');
focus.forEach(function(l){console.log('F '+l);});
console.log('DONE item81 frames='+frame);
