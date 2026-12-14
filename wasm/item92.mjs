// Item92: BLUE v2 — corrected spur (x>=225, cage40 geometry) + climb + bomb1.
// item88 under-drove E (x=200, sat on warp cell, west-arm clear). This drives
// E to x>=225 (true spur col14), climbs N closed-loop, bombs, escapes S,
// fuse + mapdiff + 00/1600 scan. Avoids spur-south corner (lethal, item90/91).
import fs from 'node:fs';
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20,R=0x80,L=0x40,U=0x10,E=0x80,BOMB=0x100;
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
function oamPair(a,b){
  var ox=0,oy=0;
  for(var e=a;e<=b;e++){var w0=ex.bb_dbg_oam_word(e*2)&0xffff;ox+=w0&0xff;oy+=(w0>>8)&0xff;}
  return Math.round(ox/2)+','+Math.round(oy/2);
}
function p1(){return oamPair(72,73);}
function com(){return oamPair(64,65);}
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
function snapMap(){
  var a=new Uint16Array(1024);
  for(var k=0;k<1024;k++)a[k]=ex.bb_dbg_vram_word(bgBase+k)&0xffff;
  return a;
}
function stage00(){
  var out=[];
  for(var r=0;r<13;r++)for(var c=0;c<17;c++)
    if((ex.bb_dbg_wram_byte(G1+r*0x40+c*2)&0xff)===0x00)out.push('('+r+','+c+')');
  return out;
}
function map1600(M){
  var out=[];
  for(var k=0;k<1024;k++)if(M[k]===0x1600){
    var r=Math.floor(k/32)-3,c=k%32;
    if(r>=0&&r<13&&c>=0&&c<17)out.push('('+r+','+c+')');
  }
  return out;
}
console.log('booted s5');
for(var s=0;s<250;s++)step1(0);
var x0=XR(),y0=YR();
console.log('origin x='+x0+' y='+y0+' p1='+p1()+' com='+com());
for(var i=0;i<150 && XR()<x0+30;i++)step1(R);
for(var j=0;j<150 && YR()<y0+25;j++)step1(D);
var warped=false;
for(var k=0;k<30;k++){
  var px=XR(),py=YR();step1(L);
  if(Math.abs(XR()-px)>16||Math.abs(YR()-py)>16){warped=true;console.log('WARPDET k'+k+' p1='+p1());break;}
}
if(!warped){console.log('DONE item92 nowarp');process.exit(0);}
for(var w=0;w<20;w++)step1(0);
console.log('atBR x='+XR()+' y='+YR()+' p1='+p1()+' com='+com());
// corrected spur: E until x>=225 (cage40 spur col14)
var ei=0;
for(ei=0;ei<120 && XR()<225;ei++)step1(E);
console.log('spur ei='+ei+' x='+XR()+' y='+YR()+' p1='+p1()+' com='+com());
for(var a=0;a<40;a++)step1(0);
// climb N until p1-y<=100 or 260f
var ci=0;
for(ci=0;ci<260;ci++){
  step1(U);
  if(ci%20===19)console.log('climb i'+ci+' p1='+p1()+' com='+com()+' n='+oamN());
  if(parseInt(p1().split(',')[1],10)<=100){console.log('climb-done i'+ci+' p1='+p1());break;}
}
console.log('stall p1='+p1()+' com='+com()+' n='+oamN());
for(var a2=0;a2<40;a2++)step1(0);
var pre=snapMap();
console.log('bomb1 p1='+p1()+' com='+com());
for(var b=0;b<30;b++)step1(BOMB);
for(var e2=0;e2<60;e2++)step1(D);
console.log('escaped p1='+p1()+' com='+com()+' b='+bright());
var peak=0;
for(var f2=0;f2<5;f2++){
  for(var q=0;q<40;q++)step1(0);
  var bb=bright();if(bb>peak)peak=bb;
  console.log('fuse'+f2+' p1='+p1()+' com='+com()+' n='+oamN()+' b='+bb);
}
var post=snapMap();
var ch=[];
for(var k2=0;k2<1024;k2++)if(pre[k2]!==post[k2])ch.push(k2+':'+H(pre[k2])+'->'+H(post[k2]));
console.log('bomb1 peak='+peak+' diffn='+ch.length+' '+(ch.slice(0,16).join(' ')||'-'));
console.log('00=['+(stage00().join(' ')||'-')+'] 1600=['+(map1600(post).join(' ')||'-')+']');
console.log('DONE item92');
