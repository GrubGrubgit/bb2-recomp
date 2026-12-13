// Device probe G8: (1) intro-end hunt - does collision EVER take staging clears?
// s5, clear spawn-E (1,2) pre-start, R-drive 250f from 4730, log white-x every 10f.
// Ramp => collision opens at intro end; flat => staging never affects collision.
// (2) bomb-button brute force: press each candidate bit, wait, watch white-pixel
// count for death-dip (P1 standing on own bomb). COMs far, 150f window each.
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
function bootToRound(st,stage){
  var ex=st.ex;
  for(var f=1;f<3400;f++){ex.bb_set_pad(0,menuPad(f));ex.bb_run_frame();}
  ex.bb_dbg_wram_set(0x1ccd,stage);
  for(var g=3400;g<=3415;g++){ex.bb_set_pad(0,S);ex.bb_run_frame();}
  for(var h=3416;h<=4700;h++){ex.bb_set_pad(0,0);ex.bb_run_frame();}
}
function fb(st){var m=st.mem();var ptr=st.ex.bb_video_ptr();return Buffer.from(m.subarray(ptr,ptr+256*224*4));}
function whiteC(st){
  var px=fb(st);var sx=0,sy=0,n=0;
  for(var y=28;y<224;y++)for(var x=0;x<256;x++){var o=(y*256+x)*4;
    if(px[o]>200&&px[o+1]>200&&px[o+2]>200){sx+=x;sy+=y;n++;}}
  return n?{x:sx/n,y:sy/n,n:n}:{x:0,y:0,n:0};
}
function shot(st,tag){
  var px=fb(st);var rgb=Buffer.alloc(256*224*3);
  for(var i=0,j=0;i<px.length;i+=4,j+=3){rgb[j]=px[i];rgb[j+1]=px[i+1];rgb[j+2]=px[i+2];}
  fs.writeFileSync(SHOTHOME+'/cage8_'+tag+'.ppm',Buffer.concat([Buffer.from('P6\n256 224\n255\n','ascii'),rgb]));
}
// Boot1: intro-end hunt
(function(){
  var st=newEx();bootToRound(st,5);
  var ex=st.ex;
  ex.bb_dbg_wram_set(G1+1*0x40+2*2,0x20);ex.bb_dbg_wram_set(G2+1*0x40+2*2,0x20);
  var e1=(ex.bb_dbg_wram_byte(G1+1*0x40+2*2)&0xff);
  var xs=[];
  for(var k=0;k<25;k++){
    for(var s2=0;s2<10;s2++){ex.bb_set_pad(0,R);ex.bb_run_frame();}
    var w=whiteC(st);
    xs.push(w.x.toFixed(0)+'#'+w.n);
  }
  shot(st,'B1_end');
  console.log('B1 clearE='+e1.toString(16)+' x10f: '+xs.join(' '));
})();
// Boot2: bomb-button brute force
(function(){
  var st=newEx();bootToRound(st,5);
  var ex=st.ex;
  var bits=[0x01,0x02,0x04,0x0100,0x0200,0x0400,0x0800,0x1000,0x2000,0x4000,0x8000,0x0020|0x0100];
  var rep=[];
  bits.forEach(function(b){
    for(var p=0;p<5;p++){ex.bb_set_pad(0,b);ex.bb_run_frame();}
    var min=1e9;
    for(var w2=0;w2<150;w2++){ex.bb_set_pad(0,0);ex.bb_run_frame();
      if(w2%10===0){var n=whiteC(st).n;if(n<min)min=n;}}
    rep.push('0x'+b.toString(16)+'min'+min);
  });
  shot(st,'B2_end');
  console.log('B2 '+rep.join(' '));
})();
console.log('DONE cage8');
