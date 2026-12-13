// Device probe G4: stale-copy test - WHERE does collision read the grid? (runs on device)
// Usage: node gimmick_cage4.mjs <wasm> <rom>
// Theory: collision reads a work-RAM copy made at round entry; 0x1A0C0/0x1B0C0 writes
// post-entry affect render only. Tests on stage 7 (P1 spawn (1,1), E=(1,2)[0a], S=(2,1)[2a]):
//  A baseline: no writes, drive D 30f.
//  B live-clear: clear (1,2)+(2,1) both copies post-entry, drive R15f+D15f.
//  C early-clear: clear (1,2)+(2,1) both copies pre-entry (f 3401..3415), drive R15f+D15f.
// Also D: full 128KB WRAM dump mid-round (s7) -> wram_s7_live.bin for offline copy hunt.
// Verdict by shots (cage4_*); numbers informational only (white track may LOST).
import fs from 'node:fs';
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20,R=0x80,L=0x40,U=0x10;
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1500,1515,S],[1750,1765,S],[1910,1922,R],[2030,2042,R],[2150,2162,R],[2270,2282,D],[2330,2342,R],[2450,2462,R],[2570,2582,D],[2990,3002,D],[3050,3062,R],[3200,3215,S]];
function menuPad(f){for(var k=0;k<sched.length;k++){var s=sched[k];if(f>=s[0]&&f<s[1])return s[2];}return 0;}
var SHOTHOME='/data/data/com.termux/files/home/ai-bridge/session-homes/sess-20261119-185804-32ed';
var G1=0x1a0c0, G2=0x1b0c0;
function boot(stage,early){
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
  function wBoth(r,c,v){ex.bb_dbg_wram_set(G1+r*0x40+c*2,v);ex.bb_dbg_wram_set(G2+r*0x40+c*2,v);}
  for(var f=1;f<3400;f++){ex.bb_set_pad(0,menuPad(f));ex.bb_run_frame();}
  ex.bb_dbg_wram_set(0x1ccd,stage);
  for(var g=3400;g<=3415;g++){
    if(early){wBoth(1,2,0x20);wBoth(2,1,0x20);}
    ex.bb_set_pad(0,S);ex.bb_run_frame();
  }
  for(var h=3416;h<=4700;h++){ex.bb_set_pad(0,0);ex.bb_run_frame();}
  function rd(base,r,c){return ex.bb_dbg_wram_byte(base+r*0x40+c*2)&0xff;}
  return {ex:ex,mem:mem,rd:rd,wBoth:wBoth};
}
function fb(st){var m=st.mem();var ptr=st.ex.bb_video_ptr();return Buffer.from(m.subarray(ptr,ptr+256*224*4));}
function whiteC(st){
  var px=fb(st);var sx=0,sy=0,n=0;
  for(var y=28;y<224;y++)for(var x=0;x<256;x++){var o=(y*256+x)*4;
    if(px[o]>200&&px[o+1]>200&&px[o+2]>200){sx+=x;sy+=y;n++;}}
  return n?{x:sx/n,y:sy/n,n:n}:null;
}
function shot(st,tag){
  var px=fb(st);var rgb=Buffer.alloc(256*224*3);
  for(var i=0,j=0;i<px.length;i+=4,j+=3){rgb[j]=px[i];rgb[j+1]=px[i+1];rgb[j+2]=px[i+2];}
  fs.writeFileSync(SHOTHOME+'/cage4_'+tag+'.ppm',Buffer.concat([Buffer.from('P6\n256 224\n255\n','ascii'),rgb]));
}
function step(st,dir,frames){for(var k=0;k<frames;k++){st.ex.bb_set_pad(0,dir);st.ex.bb_run_frame();}}
// A baseline
(function(){
  var st=boot(7,false);
  var p0=whiteC(st);
  shot(st,'A_pre');
  step(st,D,30);
  var p1=whiteC(st);
  shot(st,'A_post');
  console.log('A base E=(1,2)'+st.rd(G1,1,2).toString(16)+' S=(2,1)'+st.rd(G1,2,1).toString(16)+
    ' dD30=('+((p1?p1.x:NaN)-(p0?p0.x:NaN)).toFixed(1)+','+((p1?p1.y:NaN)-(p0?p0.y:NaN)).toFixed(1)+')');
})();
// B live-clear
(function(){
  var st=boot(7,false);
  st.wBoth(1,2,0x20);st.wBoth(2,1,0x20);
  var e1=st.rd(G1,1,2),s1=st.rd(G1,2,1),e2=st.rd(G2,1,2),s2=st.rd(G2,2,1);
  var p0=whiteC(st);
  step(st,R,15);step(st,D,15);
  var p1=whiteC(st);
  shot(st,'B_post');
  console.log('B live E='+e1.toString(16)+'/'+e2.toString(16)+' S='+s1.toString(16)+'/'+s2.toString(16)+
    ' dR15D15=('+((p1?p1.x:NaN)-(p0?p0.x:NaN)).toFixed(1)+','+((p1?p1.y:NaN)-(p0?p0.y:NaN)).toFixed(1)+')');
})();
// C early-clear
(function(){
  var st=boot(7,true);
  var p0=whiteC(st);
  step(st,R,15);step(st,D,15);
  var p1=whiteC(st);
  shot(st,'C_post');
  console.log('C early E='+st.rd(G1,1,2).toString(16)+' S='+st.rd(G1,2,1).toString(16)+
    ' dR15D15=('+((p1?p1.x:NaN)-(p0?p0.x:NaN)).toFixed(1)+','+((p1?p1.y:NaN)-(p0?p0.y:NaN)).toFixed(1)+')');
})();
// D live WRAM dump
(function(){
  var st=boot(7,false);
  step(st,R,5);
  for(var k=0;k<60;k++){st.ex.bb_set_pad(0,0);st.ex.bb_run_frame();}
  var m=st.mem();
  fs.writeFileSync(SHOTHOME+'/wram_s7_live.bin',Buffer.from(m.subarray(0,131072)));
  console.log('D dumped wram_s7_live.bin');
})();
console.log('DONE cage4');
