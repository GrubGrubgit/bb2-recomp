// Device probe G36: full-stop 40f before bomb (stationary-settle, tests velocity-gating): bomb AT STALL (aligned while grinding N into soft): bomb-assist BLUE. 2-MAN zero-COM stage 5, clear,
// VIDEO-ONLY (no wram reads). RED-enter, E60 spur, N25, W10 (col 13),
// N100 climb-to-stall, S20 retreat, BOMB 0x800, S60 escape, 180f fuse,
// N80 return, N60 climb-through, W60 sweep onto TR-blue (3,12), 10f film.
import fs from 'node:fs';
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20,R=0x80,L=0x40,U=0x10,W=0x40,N=0x10,E=0x80,B=0x800;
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
  fs.writeFileSync(SHOTHOME+'/cage36_'+tag+'.ppm',Buffer.concat([Buffer.from('P6\n256 224\n255\n','ascii'),rgb]));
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
step(D,45);frame+=45;
for(var ri=0;ri<8;ri++){step(R,25);frame+=25;}
step(U,15);frame+=15;
step(R,30);frame+=30;
shot('f'+frame+'_entered');console.log('f'+frame+' entered bright='+bright());
step(E,60);frame+=60;shot('f'+frame+'_espur');console.log('f'+frame+' espur bright='+bright());
step(N,25);frame+=25;shot('f'+frame+'_noff');console.log('f'+frame+' noff bright='+bright());
step(W,10);frame+=10;shot('f'+frame+'_align');console.log('f'+frame+' align bright='+bright());
for(var ni=0;ni<4;ni++){step(N,25);frame+=25;console.log('f'+frame+' climb bright='+bright());}
shot('f'+frame+'_stall');
for(var st=0;st<2;st++){step(0,20);frame+=20;console.log('f'+frame+' settle bright='+bright());}
step(B,5);frame+=5;console.log('f'+frame+' bomb bright='+bright());shot('f'+frame+'_bomb');
step(D,80);frame+=80;console.log('f'+frame+' escape bright='+bright());shot('f'+frame+'_escape');
for(var w=0;w<9;w++){step(0,20);frame+=20;console.log('f'+frame+' fuse bright='+bright());if(w%3===2)shot('f'+frame+'_fuse');}
step(N,80);frame+=80;console.log('f'+frame+' back bright='+bright());shot('f'+frame+'_back');
for(var n2=0;n2<3;n2++){step(N,20);frame+=20;console.log('f'+frame+' climb2 bright='+bright());}
shot('f'+frame+'_top');
for(var ws=0;ws<6;ws++){step(W,10);frame+=10;console.log('f'+frame+' wsweep bright='+bright());shot('f'+frame+'_wsweep');}
console.log('DONE cage36 frames='+frame);
