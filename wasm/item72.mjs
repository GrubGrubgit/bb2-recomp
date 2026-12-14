// Item70: pickup-byte isolation via out-and-back (movement cancels, pickup persists).
// Same prefix (bomb1 -> (7,14) item, escape S, fuse). S1, idle 60f, S2 (churn),
// step N onto item, S3, step S BACK to escape cell, S4. Report offsets where
// S1==S2 (quiet baseline), S3 differs (event), S4==S3 (persistent, not movement).
// Movement bytes return to S1 values on step-back and are excluded.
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
function bright(){
  var m=mem();var ptr=ex.bb_video_ptr();var px=Buffer.from(m.subarray(ptr,ptr+256*224*4));var n=0;
  for(var y=30;y<220;y++)for(var x=8;x<248;x++){
    var o=(y*256+x)*4;
    if(px[o]>200&&px[o+1]>200&&px[o+2]>150)n++;
  }
  return n;
}
function H(x){return ('0000'+(x&0xffff).toString(16)).slice(-4);}
function H8(x){return ('00000000'+(x>>>0).toString(16)).slice(-8);}
var WSIZE=131072;
function snapWram(){
  var a=new Uint8Array(WSIZE);
  for(var k=0;k<WSIZE;k++)a[k]=ex.bb_dbg_wram_byte(k)&0xff;
  return a;
}
function step(d0,frames){for(var k=0;k<frames;k++){ex.bb_set_pad(0,d0);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
var frame=0;
function adv(d0,frames,label){step(d0,frames);frame+=frames;console.log('f'+frame+' '+label+' bright='+bright());}
adv(0,250,'settle');
adv(D,45,'south'); adv(R,200,'east'); adv(U,15,'north'); adv(R,10,'enter');
adv(E,60,'spur'); adv(N,140,'climb'); adv(0,40,'align');
adv(0x100,30,'bomb1');
adv(D,60,'escapeS');
for(var w=0;w<3;w++){step(0,40);frame+=40;}
var S1=snapWram(); console.log('f'+frame+' S1');
step(0,60);frame+=60;
var S2=snapWram(); console.log('f'+frame+' S2');
var churn=0;
for(var c=0;c<WSIZE;c++)if(S1[c]!==S2[c])churn++;
console.log('baseline churn='+churn);
adv(N,60,'stepOn');
var S3=snapWram(); console.log('f'+frame+' S3');
adv(D,60,'stepBack');
var S4=snapWram(); console.log('f'+frame+' S4');
var persist=[],trans=[];
for(var k=0;k<WSIZE;k++){
  if(S1[k]===S2[k]&&S2[k]!==S3[k]){
    if(S4[k]===S3[k])persist.push(H8(k)+':'+H(S1[k])+'->'+H(S3[k]));
    else trans.push(H8(k)+':'+H(S1[k])+'->'+H(S3[k])+'->'+H(S4[k]));
  }
}
console.log('PERSIST n='+persist.length);
persist.slice(0,60).forEach(function(l){console.log('P '+l);});
console.log('TRANSIENT n='+trans.length);
trans.slice(0,20).forEach(function(l){console.log('T '+l);});
// COUNT retest (60f settle, generous): A, move 2 cells, settle, B.
if(bright()>20){
  adv(0x100,30,'bombA2');
  adv(N,20,'stepA'); adv(0,60,'settle60');
  adv(0x100,30,'bombB2');
  for(var t2=0;t2<10;t2++){step(0,20);frame+=20;console.log('f'+frame+' countwatch bright='+bright());}
  console.log('COUNT-TEST: two blast spikes (~400+) = count+1 CONFIRMED; one spike = count 1');
}else{console.log('P1 dead, no count test');}
console.log('DONE item72 frames='+frame);
