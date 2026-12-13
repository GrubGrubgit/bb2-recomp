// Device probe A: find player X/Y in WRAM via movement diff (runs on device).
// Enter stage 0 match, snapshot, Right 60f, snapshot, Left 60f, snapshot.
// Reports 16-bit LE addresses that track the movement.
import fs from 'node:fs';
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20,R=0x80,L=0x40;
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
ex.bb_dbg_wram_set(0x1ccd, 0);
for(var g=3400;g<=3415;g++){ex.bb_set_pad(0,S);ex.bb_run_frame();}
for(var h=3416;h<=4700;h++){ex.bb_set_pad(0,0);ex.bb_run_frame();}
// Open floor: clear interior rows 1..3 (cols 1..15) to floor 0x20 (tile byte only).
for(var rr=1;rr<=3;rr++){var bb=0x1a0c0+rr*0x40;for(var cc=1;cc<=15;cc++){ex.bb_dbg_wram_set(bb+cc*2,0x20);}}
// Settle through READY/GO + AI.
for(var w=0;w<240;w++){ex.bb_set_pad(0,0);ex.bb_run_frame();}
function snap(){
  var m=mem();var n=0x20000;var out=new Uint8Array(n);
  for(var a=0;a<n;a++){out[a]=ex.bb_dbg_wram_byte(a)&0xff;}
  return out;
}
var A=snap();
for(var i=0;i<90;i++){ex.bb_set_pad(0,R);ex.bb_run_frame();}
var B=snap();
for(var j=0;j<90;j++){ex.bb_set_pad(0,L);ex.bb_run_frame();}
var C=snap();
function s16d(x,y){var d=(y-x)&0xffff;return d>=0x8000?d-0x10000:d;}
function u16(buf,a){return buf[a]|(buf[a+1]<<8);}
var cands=[];
for(var a=0;a<0x1fffe;a+=1){
  var d1=s16d(u16(A,a),u16(B,a)), d2=s16d(u16(B,a),u16(C,a)), net=s16d(u16(A,a),u16(C,a));
  // true position: moved right then back left, net near zero, plausible walk speed
  if(d1>10&&d1<400&&d2<-10&&d2>-400&&net>-12&&net<12){cands.push([a,u16(A,a),u16(B,a),u16(C,a),d1,d2]);}
}
cands.sort(function(x,y){return Math.abs(y[4])-Math.abs(x[4]);});
console.log('pos-like 16bit cands: '+cands.length);
cands.slice(0,15).forEach(function(c){
  console.log('  0x'+c[0].toString(16)+' A='+c[1]+' B='+c[2]+' C='+c[3]+' d1=+'+c[4]+' d2='+c[5]);
});
