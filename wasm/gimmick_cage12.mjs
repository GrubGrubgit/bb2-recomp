// Device probe G12: solo setup (1P MAN, 2-4P OFF) then round shot. If the game
// refuses solo, screenshot will show it. Custom sched: original to 1750, setup block,
// shifted tail. Stage 5 (0x1ccd=5).
import fs from 'node:fs';
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20,R=0x80,L=0x40,U=0x10;
function P(f0,f1,p){return [f0,f1,p];}
// custom: D R R D R R D R R S  (2P OFF, 3P OFF, 4P OFF, confirm), 5f presses +10f gaps
var custom=[];
(function(){var f=1750;var seq=[D,R,R,D,R,R,D,R,R,S];
  seq.forEach(function(p){custom.push([f,f+5,p]);f+=15;});})();
var tail=[[2060,2072,R],[2180,2192,R],[2300,2312,R],[2420,2432,D],[2480,2492,R],[2600,2612,R],[2720,2732,D],[3140,3152,D],[3200,3212,R],[3350,3365,S]];
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1500,1515,S]].concat(custom,tail);
function menuPad(f){for(var k=0;k<sched.length;k++){var s=sched[k];if(f>=s[0]&&f<s[1])return s[2];}return 0;}
var SHOTHOME='/data/data/com.termux/files/home/ai-bridge/session-homes/sess-20261119-185804-32ed';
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
function shot(tag){
  var m=mem();var ptr=ex.bb_video_ptr();
  var px=Buffer.from(m.subarray(ptr,ptr+256*224*4));var rgb=Buffer.alloc(256*224*3);
  for(var i=0,j=0;i<px.length;i+=4,j+=3){rgb[j]=px[i];rgb[j+1]=px[i+1];rgb[j+2]=px[i+2];}
  fs.writeFileSync(SHOTHOME+'/cage12_'+tag+'.ppm',Buffer.concat([Buffer.from('P6\n256 224\n255\n','ascii'),rgb]));
}
for(var f=1;f<3380;f++){ex.bb_set_pad(0,menuPad(f));ex.bb_run_frame();if(f===1900)shot('setup');}
ex.bb_dbg_wram_set(0x1ccd,5);
for(var g=3380;g<=3395;g++){ex.bb_set_pad(0,S);ex.bb_run_frame();}
for(var h=3396;h<=4850;h++){ex.bb_set_pad(0,0);ex.bb_run_frame();}
shot('round');
console.log('DONE cage12');
