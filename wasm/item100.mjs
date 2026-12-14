// Item100: BLUE PROOF — step onto TR-blue (3,12), warp-detect.
// Prefix = item99 through bomb7+escape+fuse. Navigate N col13 row5 -> W to
// (5,12) floor -> N (4,12) floor -> N onto (3,12) with per-frame warp detect
// (reg jump>16 + OAM follow + bright). 30f cap + W/E wiggle. Report exit.
import fs from 'node:fs';
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20,R=0x80,L=0x40,U=0x10,N=0x10,E=0x80,W=0x40,BOMB=0x100;
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1500,1515,S]];
var custom=[];
(function(){var f=1750;var seq=[D,D,R,R,D,R,R,S];
  seq.forEach(function(p){custom.push([f,f+8,p]);f+=20;});})();
var tail=[[2010,2022,R],[2130,2142,R],[2250,2262,R],[2370,2382,D],[2430,2442,R],[2550,2562,R],[2670,2682,D],[3090,3102,D],[3150,3162,R],[3300,3315,S]];
var menuSched=sched.concat(custom,tail);
function menuPad(f){for(var k=0;k<menuSched.length;k++){var s=menuSched[k];if(f>=s[0]&&f<s[1])return s[2];}return 0;}
var G1=0x1a0c0;
function H(x){return ('0000'+(x&0xffff).toString(16)).slice(-4);}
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
function XR(){return ex.bb_dbg_wram_byte(0x2320)&0xff;}
function YR(){return ex.bb_dbg_wram_byte(0x2321)&0xff;}
function p1(){
  var ox=0,oy=0;
  for(var e=72;e<=73;e++){var w0=ex.bb_dbg_oam_word(e*2)&0xffff;ox+=w0&0xff;oy+=(w0>>8)&0xff;}
  return Math.round(ox/2)+','+Math.round(oy/2);
}
function p1y(){return parseInt(p1().split(',')[1],10);}
function p1x(){return parseInt(p1().split(',')[0],10);}
function com(){
  var ox=0,oy=0;
  for(var e=64;e<=65;e++){var w0=ex.bb_dbg_oam_word(e*2)&0xffff;ox+=w0&0xff;oy+=(w0>>8)&0xff;}
  return Math.round(ox/2)+','+Math.round(oy/2);
}
function oamN(){
  var n=0;
  for(var e=0;e<128;e++){
    var w0=ex.bb_dbg_oam_word(e*2)&0xffff,w1=ex.bb_dbg_oam_word(e*2+1)&0xffff;
    var x=w0&0xff,y=(w0>>8)&0xff,t=w1&0xff,a=(w1>>8)&0xff;
    if(x===0&&y===0&&t===0&&a===0)continue;
    if(x===255&&y===224)continue;
    n++;
  }
  return n;
}
function bright(){
  var m=mem();var ptr=ex.bb_video_ptr();var px=Buffer.from(m.subarray(ptr,ptr+256*224*4));var n=0;
  for(var y=30;y<220;y++)for(var x=8;x<248;x++){
    var o=(y*256+x)*4;
    if(px[o]>200&&px[o+1]>200&&px[o+2]>150)n++;
  }
  return n;
}
function step1(d0){ex.bb_set_pad(0,d0);ex.bb_set_pad(1,0);ex.bb_run_frame();}
var bgBase=ex.bb_dbg_bg2map()&0x7fff;
function mapW(r,c){return ex.bb_dbg_vram_word(bgBase+(r+3)*32+c)&0xffff;}
function stTile(r,c){return ex.bb_dbg_wram_byte(G1+r*0x40+c*2)&0xff;}
function cnt(){return ex.bb_dbg_wram_byte(0x80f1)&0xff;}
// === prefix item99 (through bomb7+escape+fuse) ===
for(var s=0;s<250;s++)step1(0);
var x0=XR(),y0=YR();
for(var i=0;i<150 && XR()<x0+30;i++)step1(R);
for(var j=0;j<150 && YR()<y0+25;j++)step1(D);
for(var k=0;k<30;k++){
  var px0=XR(),py0=YR();step1(L);
  if(Math.abs(XR()-px0)>16||Math.abs(YR()-py0)>16)break;
}
for(var w=0;w<20;w++)step1(0);
for(var e3=0;e3<120 && XR()<225;e3++)step1(E);
for(var a=0;a<40;a++)step1(0);
for(var ci=0;ci<260;ci++){step1(U);if(p1y()<=100)break;}
for(var a2=0;a2<40;a2++)step1(0);
for(var b=0;b<30;b++)step1(BOMB);
for(var e2=0;e2<60;e2++)step1(D);
for(var f2=0;f2<200;f2++)step1(0);
for(var c1=0;c1<20;c1++)step1(E);
for(var c2=0;c2<80;c2++)step1(N);
for(var c3=0;c3<20;c3++)step1(N);
for(var s2=0;s2<40;s2++)step1(0);
for(var ni=0;ni<120;ni++){step1(N);if(p1y()<=95)break;}
for(var w20=0;w20<20;w20++)step1(W);
for(var al=0;al<40;al++)step1(0);
for(var b2=0;b2<30;b2++)step1(BOMB);
for(var es=0;es<20;es++)step1(E);
for(var es2=0;es2<60;es2++)step1(D);
for(var f3=0;f3<200;f3++)step1(0);
var n1=0;
for(n1=0;n1<120;n1++){step1(N);if(p1y()<=144)break;}
var e4=0;
for(e4=0;e4<60;e4++){step1(E);if(p1x()>=224)break;}
var n2=0;
for(n2=0;n2<120;n2++){step1(N);if(p1y()<=110)break;}
for(var st=0;st<40;st++)step1(0);
for(var b3=0;b3<30;b3++)step1(BOMB);
for(var esc=0;esc<40;esc++)step1(D);
for(var f4=0;f4<200;f4++)step1(0);
var m1=0;
for(m1=0;m1<100;m1++){step1(N);if(p1y()<=110)break;}
var m2=0;
for(m2=0;m2<60;m2++){step1(E);if(p1x()>=224)break;}
var m3=0;
for(m3=0;m3<80;m3++){step1(N);if(p1y()<=92)break;}
for(var st2=0;st2<40;st2++)step1(0);
for(var b4=0;b4<30;b4++)step1(BOMB);
for(var es3=0;es3<20;es3++)step1(D);
for(var es4=0;es4<40;es4++)step1(D);
for(var f5=0;f5<200;f5++)step1(0);
var q1=0;
for(q1=0;q1<120;q1++){step1(N);if(p1y()<=92)break;}
var q2=0;
for(q2=0;q2<40;q2++){step1(W);if(p1x()<=210)break;}
for(var st3=0;st3<40;st3++)step1(0);
for(var b5=0;b5<30;b5++)step1(BOMB);
for(var e5=0;e5<20;e5++)step1(E);
for(var s5=0;s5<60;s5++)step1(D);
for(var f6=0;f6<200;f6++)step1(0);
var r1=0;
for(r1=0;r1<120;r1++){step1(N);if(p1y()<=92)break;}
var r2=0;
for(r2=0;r2<60;r2++){step1(W);if(p1x()<=194)break;}
for(var st4=0;st4<40;st4++)step1(0);
for(var b6=0;b6<30;b6++)step1(BOMB);
for(var e6=0;e6<20;e6++)step1(E);
for(var s6=0;s6<60;s6++)step1(D);
for(var f7=0;f7<200;f7++)step1(0);
var t1=0;
for(t1=0;t1<120;t1++){step1(N);if(p1y()<=92)break;}
var t2=0;
for(t2=0;t2<60;t2++){step1(W);if(p1x()<=192)break;}
var t3=0;
for(t3=0;t3<60;t3++){step1(N);if(p1y()<=90)break;}
for(var st5=0;st5<40;st5++)step1(0);
for(var b7=0;b7<30;b7++)step1(BOMB);
for(var e7=0;e7<20;e7++)step1(E);
for(var s7=0;s7<60;s7++)step1(D);
for(var f8=0;f8<200;f8++)step1(0);
console.log('prefix99 (4,12) st='+H(stTile(4,12))+' map='+H(mapW(4,12))+' 80f1='+H(cnt())+' p1='+p1()+' com='+com());
// BLUE: N col12/13 to row4, W/E onto col12, N onto (3,12) with warp detect
var u1=0;
for(u1=0;u1<120;u1++){step1(N);if(p1y()<=80)break;}
console.log('urow4 u1='+u1+' p1='+p1()+' com='+com());
var u2=0;
for(u2=0;u2<60;u2++){step1(W);if(p1x()<=192)break;}
console.log('ucol12 u2='+u2+' p1='+p1());
var u3=0;
for(u3=0;u3<80;u3++){step1(N);if(p1y()<=70)break;}
console.log('uapproach u3='+u3+' p1='+p1()+' (3,12) st='+H(stTile(3,12))+' map='+H(mapW(3,12)));
var warped=false;
for(var zk=0;zk<30;zk++){
  var qx=XR(),qy=YR();step1(N);
  if(Math.abs(XR()-qx)>16||Math.abs(YR()-qy)>16){warped=true;console.log('BLUE-WARPDET k'+zk+' p1='+p1()+' com='+com()+' b='+bright());break;}
  if(zk%10===9)console.log('bluehold k'+zk+' x='+XR()+' y='+YR()+' p1='+p1()+' b='+bright());
}
if(!warped){
  console.log('NO-WARP-ON-N, wiggle W/E');
  for(var wz=0;wz<20;wz++){step1(W);if(wz%10===9)console.log('wigW '+wz+' p1='+p1()+' b='+bright());}
  for(var ez=0;ez<20;ez++){step1(E);
    if(Math.abs(XR()-qx)>16||Math.abs(YR()-qy)>16){warped=true;console.log('BLUE-WARPDET-wigE '+ez+' p1='+p1());break;}
  }
}
for(var ps=0;ps<30;ps++)step1(0);
console.log('final warped='+warped+' x='+XR()+' y='+YR()+' p1='+p1()+' com='+com()+' b='+bright());
console.log('DONE item100');
