// Item79: real-pickup DOUBLE with ALIGNED starts (closes count claim).
// Stock arena, 1P+1COM. Prefix (bomb1 -> item, escape, fuse-wait 200f,
// return-N collect, back S). Then: press N into north wall 40f (ALIGN at
// spur), step S20 back (aligned start), A @ spur, N20 north (aligned end at
// (8,14)), settle 60f, B. mapdiff PQ: two bomb words (366+398) = real-pickup
// count+1 PROVEN beyond alignment doubt. Fuse watch: two spikes.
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
function p1key(){
  var w0=ex.bb_dbg_oam_word(72*2)&0xffff,w1=ex.bb_dbg_oam_word(73*2)&0xffff;
  return H(w0)+'/'+H(w1);
}
var bgBase=0;
function snapMap(){
  if(!bgBase)bgBase=ex.bb_dbg_bg2map()&0x7fff;
  var a=new Uint16Array(1024);
  for(var k=0;k<1024;k++)a[k]=ex.bb_dbg_vram_word(bgBase+k)&0xffff;
  return a;
}
function diffMap(label,A,B){
  var ch=[];
  for(var k=0;k<1024;k++)if(A[k]!==B[k])ch.push(k+':'+H(A[k])+'->'+H(B[k]));
  console.log('mapdiff_'+label+' n='+ch.length+' '+ch.slice(0,24).join(' '));
}
function step(d0,frames){for(var k=0;k<frames;k++){ex.bb_set_pad(0,d0);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
var frame=0;
function adv(d0,frames,label){step(d0,frames);frame+=frames;console.log('f'+frame+' '+label+' bright='+bright()+' p1='+p1key());}
adv(0,250,'settle');
adv(D,45,'south'); adv(R,200,'east'); adv(U,15,'north'); adv(R,10,'enter');
adv(E,60,'spur'); adv(N,140,'climb'); adv(0,40,'align');
adv(0x100,30,'bomb1');
adv(D,60,'escapeS');
for(var w=0;w<5;w++){step(0,40);frame+=40;console.log('f'+frame+' fuse bright='+bright());}
console.log('f'+frame+' 80f1 pre='+H(ex.bb_dbg_wram_byte(0x80f1)&0xff));
adv(N,60,'collect');
console.log('f'+frame+' 80f1 post='+H(ex.bb_dbg_wram_byte(0x80f1)&0xff)+' (expect 02)');
adv(D,60,'backS');
// ALIGN: press N into wall (grind to cell center), step back to spur aligned
adv(N,40,'grindN');
adv(D,20,'backSpur'); adv(0,40,'settleAB');
console.log('f'+frame+' aligned p1='+p1key());
var P=snapMap();
adv(0x100,30,'bombA');
adv(N,20,'stepN'); adv(0,60,'settle60');
console.log('f'+frame+' preB p1='+p1key());
adv(0x100,30,'bombB');
var Q=snapMap(); diffMap('countPQ',P,Q);
for(var q=0;q<8;q++){step(0,40);frame+=40;console.log('f'+frame+' fuseAB bright='+bright());}
console.log('CLOSE-TEST-2: PQ has 366+398 bomb words AND two spikes = CLOSED');
console.log('DONE item79 frames='+frame);
