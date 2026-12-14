// Item64: bomb virgin-02s from (5,14) + per-40f dual detection.
// Stock arena, 1P+1COM. P1: RED-enter -> spur -> climb col14 to (5,14) stall ->
// settle 40f -> bomb1 (arms W(5,13)=02-virgin, S(6,14)=02-virgin) -> escape S to
// (10,14) -> fuse with staging+BG2hash+OAM every 40f -> dumps + shots.
// Clears CONFIRMED by staging bytes; items = new OAM sprite OR BG2 map delta.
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
var SHOTHOME='/data/data/com.termux/files/home/ai-bridge/session-homes/sess-20261212-105310-e204';
var G1=0x1a0c0;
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
function fb(){var m=mem();var ptr=ex.bb_video_ptr();return Buffer.from(m.subarray(ptr,ptr+256*224*4));}
function shot(tag){
  var px=fb();var rgb=Buffer.alloc(256*224*3);
  for(var i=0,j=0;i<px.length;i+=4,j+=3){rgb[j]=px[i];rgb[j+1]=px[i+1];rgb[j+2]=px[i+2];}
  fs.writeFileSync(SHOTHOME+'/item64_'+tag+'.ppm',Buffer.concat([Buffer.from('P6\n256 224\n255\n','ascii'),rgb]));
}
function bright(){
  var px=fb();var n=0;
  for(var y=30;y<220;y++)for(var x=8;x<248;x++){
    var o=(y*256+x)*4;
    if(px[o]>200&&px[o+1]>200&&px[o+2]>150)n++;
  }
  return n;
}
function H(x){return ('0000'+(x&0xffff).toString(16)).slice(-4);}
function stageTile(r,c){return ex.bb_dbg_wram_byte(G1+r*0x40+c*2)&0xff;}
function dumpCells(label,cells){
  console.log('stage_'+label+': '+cells.map(function(cc){return '('+cc[0]+','+cc[1]+')='+H(stageTile(cc[0],cc[1]));}).join(' '));
}
function oamLive(){
  var out=[];
  for(var e=0;e<128;e++){
    var w0=ex.bb_dbg_oam_word(e*2)&0xffff,w1=ex.bb_dbg_oam_word(e*2+1)&0xffff;
    var x=w0&0xff,y=(w0>>8)&0xff,t=w1&0xff,a=(w1>>8)&0xff;
    if(x===0&&y===0&&t===0&&a===0)continue;
    if(x===255&&y===224)continue;
    out.push({i:e,x:x,y:y,t:t,a:a});
  }
  return out;
}
var bgBase=0, bgPrev=null;
function bgHash(){
  if(!bgBase)bgBase=ex.bb_dbg_bg2map()&0x7fff;
  var hsh=0x811c9dc5;
  for(var k=0;k<1024;k++){
    var w=ex.bb_dbg_vram_word(bgBase+k)&0xffff;
    hsh^=w&0xff;hsh=Math.imul(hsh,0x01000193)>>>0;
    hsh^=(w>>8)&0xff;hsh=Math.imul(hsh,0x01000193)>>>0;
  }
  return ('00000000'+hsh.toString(16)).slice(-8);
}
function watch(label){
  var o=oamLive();
  console.log('watch_'+label+' bright='+bright()+' bghash='+bgHash()+' oam_n='+o.length+' '+o.map(function(s){return s.i+':'+s.x+','+s.y+',t'+s.t;}).join(' ').slice(0,300));
}
function step(d0,frames){for(var k=0;k<frames;k++){ex.bb_set_pad(0,d0);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
var frame=0;
function adv(d0,frames,label){step(d0,frames);frame+=frames;console.log('f'+frame+' '+label+' bright='+bright());}
var ARMS=[[5,13],[6,14],[4,14],[5,14]];
adv(0,250,'settle'); shot('f'+frame+'_settled');
dumpCells('presettle',ARMS); watch('settle');
adv(D,45,'south'); adv(R,200,'east'); adv(U,15,'north'); adv(R,10,'enter');
adv(E,60,'spur');
adv(N,80,'climb1'); adv(N,60,'climb2');
shot('f'+frame+'_top'); dumpCells('preb1',ARMS); watch('preb1');
adv(0,40,'align');
adv(0x100,30,'bomb1'); shot('f'+frame+'_bomb1'); watch('placed');
adv(D,60,'escapeS'); shot('f'+frame+'_escape');
for(var w=0;w<6;w++){step(0,40);frame+=40;watch('fuse'+frame);}
dumpCells('postb1',ARMS); shot('f'+frame+'_postblast');
console.log('DONE item64 frames='+frame);
