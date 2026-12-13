// Device probe D: vision-grounded P1 XY identification (runs on device).
// Boot stage 0, clear rows 1-3, then bursts of R/L/D/U with screenshots.
// Track the white P1 blob centroid (continuity from spawn) per shot, print
// centroid deltas alongside WRAM candidate deltas.
import fs from 'node:fs';
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20,R=0x80,L=0x40,U=0x10;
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
ex.bb_dbg_wram_set(0x1ccd,0);
for(var g=3400;g<=3415;g++){ex.bb_set_pad(0,S);ex.bb_run_frame();}
for(var h=3416;h<=4700;h++){ex.bb_set_pad(0,0);ex.bb_run_frame();}
for(var rr=1;rr<=3;rr++){var bb=0x1a0c0+rr*0x40;for(var cc=1;cc<=15;cc++){ex.bb_dbg_wram_set(bb+cc*2,0x20);}}
for(var w=0;w<240;w++){ex.bb_set_pad(0,0);ex.bb_run_frame();}
var SHOTHOME='/data/data/com.termux/files/home/ai-bridge/session-homes/sess-20261119-185804-32ed';
function shot(n){
  var ptr=ex.bb_video_ptr();var px=Buffer.from(mem().subarray(ptr,ptr+256*224*4));
  var rgb=Buffer.alloc(256*224*3);
  for(var i=0,j=0;i<px.length;i+=4,j+=3){rgb[j]=px[i];rgb[j+1]=px[i+1];rgb[j+2]=px[i+2];}
  fs.writeFileSync(SHOTHOME+'/vxy_'+n+'.ppm',Buffer.concat([Buffer.from('P6\n256 224\n255\n','ascii'),rgb]));
}
function u16(a){return (ex.bb_dbg_wram_byte(a)&0xff)|((ex.bb_dbg_wram_byte(a+1)&0xff)<<8);}
var ADDR=[0x2320,0x2324,0x7a76,0x784f,0x785c,0x785a,0x8010,0x8082,0x410];
var bursts=[[R,'R'],[R,'R'],[L,'L'],[D,'D'],[U,'U'],[L,'L']];
shot('s0');
var prev=ADDR.map(u16);
console.log('t0: '+prev.map(function(v,i){return '0x'+ADDR[i].toString(16)+'='+v;}).join(' '));
bursts.forEach(function(b,bi){
  for(var k=0;k<15;k++){ex.bb_set_pad(0,b[0]);ex.bb_run_frame();}
  var cur=ADDR.map(u16);
  var d=cur.map(function(v,i){var dd=(v-prev[i])&0xffff;return dd>=0x8000?dd-0x10000:dd;});
  console.log('burst'+bi+' '+b[1]+': d=['+d.join(',')+']');
  prev=cur;
  shot('s'+(bi+1));
});
console.log('DONE vision-xy');
