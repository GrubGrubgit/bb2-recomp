// Device probe G41: bomb #2 west from (5,14) + push to TR-blue (3,12).
// Prefix replicates cage40 exactly (enter, E60, N25, W10, N100, bomb#1 30f-hold,
// S80 escape, fuse, N80+N60 return-climb to (5,14) stall), then: settle 40f,
// BOMB#2 0x100 30f-hold at (5,14), S60 retreat, fuse, N60 return, W80 row-5
// push, N40 north probe toward (4,12)->(3,12) BLUE. 1P+1COM, clear+video-only.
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
var G1=0x1a0c0, G2=0x1b0c0;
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
for(var rr=1;rr<=11;rr++)for(var cc=1;cc<=15;cc++){
  var t=ex.bb_dbg_wram_byte(G1+rr*0x40+cc*2)&0xff;
  if(t===0x02||t===0x04||t===0x08||t===0x0a||t===0x0c){
    ex.bb_dbg_wram_set(G1+rr*0x40+cc*2,0x20);
    ex.bb_dbg_wram_set(G2+rr*0x40+cc*2,0x20);
  }
}
function fb(){var m=mem();var ptr=ex.bb_video_ptr();return Buffer.from(m.subarray(ptr,ptr+256*224*4));}
function shot(tag){
  var px=fb();var rgb=Buffer.alloc(256*224*3);
  for(var i=0,j=0;i<px.length;i+=4,j+=3){rgb[j]=px[i];rgb[j+1]=px[i+1];rgb[j+2]=px[i+2];}
  fs.writeFileSync(SHOTHOME+'/cage51_'+tag+'.ppm',Buffer.concat([Buffer.from('P6\n256 224\n255\n','ascii'),rgb]));
}
function bright(){
  var px=fb();var n=0;
  for(var y=30;y<220;y++)for(var x=8;x<248;x++){
    var o=(y*256+x)*4;
    if(px[o]>200&&px[o+1]>200&&px[o+2]>150)n++;
  }
  return n;
}
function step(d0,frames){for(var k=0;k<frames;k++){ex.bb_set_pad(0,d0);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
var frame=0;
function adv(d0,frames,label){step(d0,frames);frame+=frames;console.log('f'+frame+' '+label+' bright='+bright());}
// proven prefix (cage40)
adv(D,45,'south'); for(var ri=0;ri<8;ri++) adv(R,25,'east'+ri);
adv(U,15,'north'); adv(R,30,'enter'); shot('f'+frame+'_entered');
adv(E,60,'spur'); shot('f'+frame+'_espur');
adv(N,25,'noff'); adv(W,10,'align');
for(var ni=0;ni<4;ni++) adv(N,25,'climb'+ni);
shot('f'+frame+'_stall');
// bomb #1 at spur
adv(0,40,'settle1');
adv(0x100,30,'bomb1'); shot('f'+frame+'_bomb1');
adv(D,80,'escape1'); shot('f'+frame+'_escape1');
for(var w=0;w<9;w++){step(0,20);frame+=20;console.log('f'+frame+' fuse1 bright='+bright());if(w%3===2)shot('f'+frame+'_fuse1_'+w);}
adv(N,80,'back1'); shot('f'+frame+'_back1');
for(var n2=0;n2<3;n2++){step(N,20);frame+=20;console.log('f'+frame+' climb2 bright='+bright());}
shot('f'+frame+'_top1');
// bomb #2 at (5,14), blast west along row 5
adv(0,40,'settle2');
adv(0x100,30,'bomb2'); shot('f'+frame+'_bomb2');
adv(D,60,'escape2'); shot('f'+frame+'_escape2');
for(var w2=0;w2<8;w2++){step(0,20);frame+=20;console.log('f'+frame+' fuse2 bright='+bright());if(w2%2===1)shot('f'+frame+'_fuse2_'+w2);}
adv(N,60,'back2'); shot('f'+frame+'_back2');
// bomb (6,13): west arm tests (6,12) soft-vs-hard. Escape N20E20 to safe (5,14).
adv(W,20,'align613');
adv(0,40,'settle3');
adv(0x100,30,'bomb3'); shot('f'+frame+'_bomb3');
step(N,25);frame+=25;step(E,30);frame+=30;console.log('f'+frame+' escape3 bright='+bright());shot('f'+frame+'_escape3');
for(var w3=0;w3<16;w3++){step(0,10);frame+=10;console.log('f'+frame+' fuse3 bright='+bright());if(w3%4===3)shot('f'+frame+'_fuse3');}
// return S to row 6, W to col 12 (cleared by bomb3), N up col 12 toward BLUE
adv(D,20,'rets'); adv(W,20,'retw'); shot('f'+frame+'_back3');
// DODGE: P1 flees SOUTH out of the deathtrap (COM follows), waits out both
// COM blasts down south, returns north alone, sprints the cleared col-12 to BLUE
for(var s=0;s<4;s++){step(D,20);frame+=20;console.log('f'+frame+' dodgeS bright='+bright());shot('f'+frame+'_dodgeS');}
for(var w=0;w<8;w++){step(0,20);frame+=20;console.log('f'+frame+' waitS bright='+bright());if(w%2===1)shot('f'+frame+'_waitS');}
for(var n=0;n<4;n++){step(N,20);frame+=20;console.log('f'+frame+' retN bright='+bright());shot('f'+frame+'_retN');}
for(var w2=0;w2<3;w2++){step(W,20);frame+=20;console.log('f'+frame+' sprintW bright='+bright());shot('f'+frame+'_sprintW');}
for(var n2=0;n2<3;n2++){step(N,20);frame+=20;console.log('f'+frame+' sprintN bright='+bright());shot('f'+frame+'_sprintN');}
step(0,30);frame+=30;shot('f'+frame+'_final');console.log('f'+frame+' final bright='+bright());
console.log('DONE cage51 frames='+frame);
