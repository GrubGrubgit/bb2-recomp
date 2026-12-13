// Device probe G13: 1P+1COM setup, then bomb-button brute force (2 boots x 6/5 bits).
// Per bit: press 5f, watch 150f white-min (death-dip = placed+exploded on idle P1).
// Conditional shot if dip (bomb confirm). COM passive early; abort boot if P1 dies.
import fs from 'node:fs';
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20,R=0x80;
var custom=[];
(function(){var f=1750;var seq=[D,R,D,R,R,D,R,R,S];
  seq.forEach(function(p){custom.push([f,f+8,p]);f+=20;});})();
var tail=[[2010,2022,R],[2130,2142,R],[2250,2262,R],[2370,2382,D],[2430,2442,R],[2550,2562,R],[2670,2682,D],[3090,3102,D],[3150,3162,R],[3300,3315,S]];
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1500,1515,S]].concat(custom,tail);
function menuPad(f){for(var k=0;k<sched.length;k++){var s=sched[k];if(f>=s[0]&&f<s[1])return s[2];}return 0;}
var SHOTHOME='/data/data/com.termux/files/home/ai-bridge/session-homes/sess-20261119-185804-32ed';
function newEx(){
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
  return {ex:ex,mem:mem};
}
function bootRound(st,stage){
  var ex=st.ex;
  for(var f=1;f<3450;f++){ex.bb_set_pad(0,menuPad(f));ex.bb_run_frame();}
  ex.bb_dbg_wram_set(0x1ccd,stage);
  for(var g=3450;g<=3465;g++){ex.bb_set_pad(0,S);ex.bb_run_frame();}
  for(var h=3466;h<=4920;h++){ex.bb_set_pad(0,0);ex.bb_run_frame();}
}
function whiteN(st){
  var m=st.mem();var ptr=st.ex.bb_video_ptr();var px=Buffer.from(m.subarray(ptr,ptr+256*224*4));
  var n=0;
  for(var y=28;y<224;y++)for(var x=0;x<256;x++){var o=(y*256+x)*4;
    if(px[o]>200&&px[o+1]>200&&px[o+2]>200)n++;}
  return n;
}
function shot(st,tag){
  var m=st.mem();var ptr=st.ex.bb_video_ptr();
  var px=Buffer.from(m.subarray(ptr,ptr+256*224*4));var rgb=Buffer.alloc(256*224*3);
  for(var i=0,j=0;i<px.length;i+=4,j+=3){rgb[j]=px[i];rgb[j+1]=px[i+1];rgb[j+2]=px[i+2];}
  fs.writeFileSync(SHOTHOME+'/cage13_'+tag+'.ppm',Buffer.concat([Buffer.from('P6\n256 224\n255\n','ascii'),rgb]));
}
[['A',[0x01,0x02,0x04,0x100,0x200,0x400]],['B',[0x800,0x1000,0x2000,0x4000,0x8000]]].forEach(function(grp){
  var st=newEx();bootRound(st,5);
  var rep=[];
  grp[1].forEach(function(b){
    var ex=st.ex;
    for(var p=0;p<5;p++){ex.bb_set_pad(0,b);ex.bb_run_frame();}
    var mn=1e9;
    for(var w=0;w<150;w++){ex.bb_set_pad(0,0);ex.bb_run_frame();
      if(w%10===9){var n=whiteN(st);if(n<mn)mn=n;}}
    rep.push('0x'+b.toString(16)+'min'+mn);
    if(mn<60){shot(st,grp[0]+'_bit'+b.toString(16));rep.push('SHOT');}
    if(whiteN(st)<60){rep.push('P1DEAD-abort');return;}
  });
  console.log(grp[0]+' '+rep.join(' '));
});
console.log('DONE cage13');
