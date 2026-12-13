// Device probe C: gimmick behavior classifier (runs on device with node).
// Usage: node gimmick_probe.mjs <wasm> <rom> <stage>
// Enters battle match on <stage>, then teleports P1 onto target cells and
// measures: settle displacement, no-input drift (conveyor), Right-walk delta,
// max per-frame jump (spring/warp). One line per target.
import fs from 'node:fs';
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var STAGE = parseInt(process.argv[4] || '3', 10);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20,R=0x80;
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1500,1515,S],[1750,1765,S],[1910,1922,R],[2030,2042,R],[2150,2162,R],[2270,2282,D],[2330,2342,R],[2450,2462,R],[2570,2582,D],[2990,3002,D],[3050,3062,R],[3200,3215,S]];
// NOTE: proven menu navigation sched (Down presses select rows); stage forced via 0x1ccd.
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
for(var w=0;w<120;w++){ex.bb_set_pad(0,0);ex.bb_run_frame();}
var XA=0x2320, YA=0x2324, XB=10240, YB=6144;
function rd(a){return (ex.bb_dbg_wram_byte(a)&0xff)|((ex.bb_dbg_wram_byte(a+1)&0xff)<<8);}
function wr(a,v){ex.bb_dbg_wram_set(a,v&0xff);ex.bb_dbg_wram_set(a+1,(v>>8)&0xff);}
function tileAt(r,c){return ex.bb_dbg_wram_byte(0x1a0c0+r*0x40+c*2)&0xff;}
function cellCenter(r,c){return [XB+16*c+8,YB+16*r+8];}
var sx=rd(XA), sy=rd(YA);
var sc=Math.round((sx-XB-8)/16), sr=Math.round((sy-YB-8)/16);
console.log('stage '+STAGE+' spawn x='+sx+' y='+sy+' -> cell(r='+sr+',c='+sc+') tile='+tileAt(sr,sc).toString(16));
// targets per stage: [r,c,label]
var T={
  0:[[sr,sc,'spawn-control']],
  1:[[4,4,'6c-lattice'],[5,6,'6e-lattice'],[sr,sc,'spawn-control']],
  2:[[12,8,'2e-band'],[12,3,'40-band'],[12,11,'42-band'],[sr,sc,'spawn-control']],
  3:[[3,7,'40-topband'],[9,7,'40-botband'],[6,4,'2e-side'],[3,4,'2c-corner'],[sr,sc,'spawn-control']],
  4:[[12,8,'40-botband'],[0,8,'2a-topband'],[sr,sc,'spawn-control']],
  5:[[3,4,'46-single'],[9,4,'2a-single'],[9,12,'46-single2'],[sr,sc,'spawn-control']],
  6:[[6,8,'4a-center'],[6,4,'2c-side'],[sr,sc,'spawn-control']],
  7:[[3,8,'46-topband'],[9,8,'4a-botband'],[6,4,'4c-side'],[6,12,'48-side'],[5,8,'64-center'],[7,8,'6a-center'],[sr,sc,'spawn-control']]
}[STAGE]||[[sr,sc,'spawn-control']];
T.forEach(function(t){
  var r=t[0],c=t[1],label=t[2];
  var tv=tileAt(r,c);
  var cc=cellCenter(r,c);
  wr(XA,cc[0]);wr(YA,cc[1]);
  var x0,y0,maxj=0,px=cc[0],py=cc[1];
  for(var i=0;i<10;i++){ex.bb_set_pad(0,0);ex.bb_run_frame();
    x0=rd(XA);y0=rd(YA);
    maxj=Math.max(maxj,Math.abs(x0-px),Math.abs(y0-py));px=x0;py=y0;}
  var auth=(Math.abs(x0-cc[0])+Math.abs(y0-cc[1])<40)?'stick':'SLIP';
  var sx0=x0,sy0=y0;
  for(var k=0;k<60;k++){ex.bb_set_pad(0,0);ex.bb_run_frame();
    x0=rd(XA);y0=rd(YA);
    maxj=Math.max(maxj,Math.abs(x0-px),Math.abs(y0-py));px=x0;py=y0;}
  var dxIdle=x0-sx0, dyIdle=y0-sy0;
  var rx0=x0,ry0=y0;
  for(var m=0;m<30;m++){ex.bb_set_pad(0,R);ex.bb_run_frame();
    x0=rd(XA);y0=rd(YA);
    maxj=Math.max(maxj,Math.abs(x0-px),Math.abs(y0-py));px=x0;py=y0;}
  console.log('  cell('+r+','+c+') tile=0x'+tv.toString(16)+' '+label+
    ' auth='+auth+' settle=('+(sx0-cc[0])+','+(sy0-cc[1])+')'+
    ' idle60=('+dxIdle+','+dyIdle+') right30=('+(x0-rx0)+','+(y0-ry0)+') maxjump='+maxj);
});
console.log('DONE probe '+STAGE);
