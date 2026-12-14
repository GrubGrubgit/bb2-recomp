// Item89: collect (9,11) item (found item88) + effect read.
// Replay item88 prefix (RED-enter/warp/spur/bomb1/escape/fuse), then:
// D60 south to row10, W60 west along row10 to col11, N20 north onto (9,11),
// step-on detect (staging/map/80f1), effect = 80f1 01->02 ? bomb : other.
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
function oamPair(a,b){
  var ox=0,oy=0;
  for(var e=a;e<=b;e++){var w0=ex.bb_dbg_oam_word(e*2)&0xffff;ox+=w0&0xff;oy+=(w0>>8)&0xff;}
  return Math.round(ox/2)+','+Math.round(oy/2);
}
function p1(){return oamPair(72,73);}
function com(){return oamPair(64,65);}
function bright(){
  var m=mem();var ptr=ex.bb_video_ptr();var px=Buffer.from(m.subarray(ptr,ptr+256*224*4));var n=0;
  for(var y=30;y<220;y++)for(var x=8;x<248;x++){
    var o=(y*256+x)*4;
    if(px[o]>200&&px[o+1]>200&&px[o+2]>150)n++;
  }
  return n;
}
function step1(d0){ex.bb_set_pad(0,d0);ex.bb_set_pad(1,0);ex.bb_run_frame();}
function stepN(d0,n,tag){
  for(var i=0;i<n;i++)step1(d0);
  console.log(tag+' x='+XR()+' y='+YR()+' p1='+p1()+' com='+com()+' b='+bright());
}
var bgBase=ex.bb_dbg_bg2map()&0x7fff;
function mapW(r,c){return ex.bb_dbg_vram_word(bgBase+(r+3)*32+c)&0xffff;}
function stTile(r,c){return ex.bb_dbg_wram_byte(G1+r*0x40+c*2)&0xff;}
for(var s=0;s<250;s++)step1(0);
var x0=XR(),y0=YR();
for(var i=0;i<150 && XR()<x0+30;i++)step1(R);
for(var j=0;j<150 && YR()<y0+25;j++)step1(D);
var warped=false;
for(var k=0;k<30;k++){
  var px=XR(),py=YR();step1(L);
  if(Math.abs(XR()-px)>16||Math.abs(YR()-py)>16){warped=true;break;}
}
console.log('warped='+warped+' p1='+p1());
if(!warped){console.log('DONE item89 nowarp');process.exit(0);}
for(var w=0;w<20;w++)step1(0);
for(var e=0;e<80 && XR()<200;e++)step1(E);
console.log('spur p1='+p1());
for(var a=0;a<40;a++)step1(0);
for(var b=0;b<30;b++)step1(BOMB);
for(var e2=0;e2<60;e2++)step1(D);
for(var f2=0;f2<200;f2++)step1(0);
console.log('postfuse (9,11) st='+H(stTile(9,11))+' map='+H(mapW(9,11))+' 80f1='+H(ex.bb_dbg_wram_byte(0x80f1)&0xff)+' p1='+p1());
stepN(D,60,'south-row10');
stepN(W,60,'west-row10');
stepN(N,20,'north-onto-item');
console.log('ontile (9,11) st='+H(stTile(9,11))+' map='+H(mapW(9,11))+' 80f1='+H(ex.bb_dbg_wram_byte(0x80f1)&0xff)+' p1='+p1()+' b='+bright());
for(var s2=0;s2<40;s2++)step1(0);
console.log('settle (9,11) st='+H(stTile(9,11))+' map='+H(mapW(9,11))+' 80f1='+H(ex.bb_dbg_wram_byte(0x80f1)&0xff)+' p1='+p1()+' com='+com());
console.log('DONE item89');
