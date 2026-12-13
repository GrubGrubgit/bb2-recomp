// Device probe E: gimmick write-test with vision centroid (runs on device).
// Usage: node gimmick_test.mjs <wasm> <rom> <stage> <tilehex>
// Boot stage, screenshot bbox->cellmap, clear interior, write strip (1,3..7)=tile,
// walk Right across it, release (drift test), centroid-track throughout.
import fs from 'node:fs';
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var STAGE = parseInt(process.argv[4] || '0', 10);
var TILEV = parseInt(process.argv[5] || '40', 16);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20,R=0x80;
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1500,1515,S],[1750,1765,S],[1910,1922,R],[2030,2042,R],[2150,2162,R],[2270,2282,D],[2330,2342,R],[2450,2462,R],[2570,2582,D],[2990,3002,D],[3050,3062,R],[3200,3215,S]];
function menuPad(f){for(var k=0;k<sched.length;k++){var s=sched[k];if(f>=s[0]&&f<s[1])return s[2];}return 0;}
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
for(var f=1;f<3400;f++){ex.bb_set_pad(0,menuPad(f));ex.bb_run_frame();}
ex.bb_dbg_wram_set(0x1ccd,STAGE);
for(var g=3400;g<=3415;g++){ex.bb_set_pad(0,S);ex.bb_run_frame();}
for(var h=3416;h<=4700;h++){ex.bb_set_pad(0,0);ex.bb_run_frame();}
function fb(){
  var m=mem();var ptr=ex.bb_video_ptr();
  return Buffer.from(m.subarray(ptr,ptr+256*224*4));
}
function centroid(px, prev){
  var pts=[];
  for(var y=28;y<224;y++)for(var x=0;x<256;x++){
    var o=(y*256+x)*4;
    if(px[o]>200&&px[o+1]>200&&px[o+2]>200)pts.push([x,y]);
  }
  if(!pts.length)return {n:0};
  var use=pts;
  if(prev){var near=pts.filter(function(p){return Math.abs(p[0]-prev[0])<40&&Math.abs(p[1]-prev[1])<40;});if(near.length>3)use=near;}
  var sx=0,sy=0;use.forEach(function(p){sx+=p[0];sy+=p[1];});
  return {n:pts.length,cx:sx/use.length,cy:sy/use.length};
}
function bbox(px){
  var t=0,b=223,l=255,r=0;
  for(var y=0;y<224;y++)for(var x=0;x<256;x++){var o=(y*256+x)*4;
    if(px[o]>8||px[o+1]>8||px[o+2]>8){if(y<28&&x>200)continue;if(y<t)t=y;if(y>b)b=y;if(x<l)l=x;if(x>r)r=x;}}
  return {t:t,b:b,l:l,r:r};
}
// clear interior to floor, write test strip row1 cols3..7 = TILEV
for(var rr=1;rr<=11;rr++){var bb=0x1a0c0+rr*0x40;for(var cc=1;cc<=15;cc++){ex.bb_dbg_wram_set(bb+cc*2,0x20);}}
var sb=0x1a0c0+1*0x40;for(var sc=3;sc<=7;sc++){ex.bb_dbg_wram_set(sb+sc*2,TILEV);}
for(var w=0;w<30;w++){ex.bb_set_pad(0,0);ex.bb_run_frame();}
var p0=fb();
var bb0=bbox(p0);
console.log('stage '+STAGE+' tile=0x'+TILEV.toString(16)+' arenabbox t='+bb0.t+' b='+bb0.b+' l='+bb0.l+' r='+bb0.r);
var prev=null;
function snap(tag){
  var c=centroid(fb(),prev);
  if(c.cx!==undefined)prev=[c.cx,c.cy];
  console.log('  '+tag+': n='+c.n+(c.cx!==undefined?(' cx='+c.cx.toFixed(1)+' cy='+c.cy.toFixed(1)):' none'));
}
snap('t0-settled');
// walk right across strip
for(var sgm=1;sgm<=2;sgm++){for(var k=0;k<20;k++){ex.bb_set_pad(0,R);ex.bb_run_frame();}snap('R'+(sgm*20));}
// release: drift test
for(var sg2=1;sg2<=3;sg2++){for(var k2=0;k2<20;k2++){ex.bb_set_pad(0,0);ex.bb_run_frame();}snap('idle'+(sg2*20));}
console.log('DONE gtest s='+STAGE+' v='+TILEV.toString(16));
