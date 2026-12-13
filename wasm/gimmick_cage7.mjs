// Device probe G7: warp-pair confirmation with intro-end timing (runs on device).
// Model: collision snapshots staging at intro end (~f5000); pre-start staging writes
// (clear+cage) take effect for movement only after that. So: write @4730, burn ~400f,
// THEN open-loop drive on cleared floor, push into gimmick tile, shots.
// Stage 5 (stock spawns corners, col-1 open): clear all soft/hard/item interior,
// cage 3 COM corners. Path is open-loop on cleared floor.
// Boot A (RED forward): D45 -> R45 to adj (3,3)-area, push R into (3,4)=0x46.
// Boot B (BLUE forward): D45 -> R~165 to adj (3,11)-area, push R into (3,12)=0x2a.
// Boot C (cage validation, stage 7): clear+cage, burn 600f, shot (COMs in corners?).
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
function boot(stage){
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
  ex.bb_dbg_wram_set(0x1ccd,stage);
  for(var g=3400;g<=3415;g++){ex.bb_set_pad(0,S);ex.bb_run_frame();}
  for(var h=3416;h<=4700;h++){ex.bb_set_pad(0,0);ex.bb_run_frame();}
  function rd(base,r,c){return ex.bb_dbg_wram_byte(base+r*0x40+c*2)&0xff;}
  // clear soft/hard/item interior (both copies)
  for(var rr=1;rr<=11;rr++)for(var cc=1;cc<=15;cc++){
    var t=rd(G1,rr,cc);
    if(t===0x02||t===0x04||t===0x08||t===0x0a||t===0x0c){
      ex.bb_dbg_wram_set(G1+rr*0x40+cc*2,0x20);
      ex.bb_dbg_wram_set(G2+rr*0x40+cc*2,0x20);
    }
  }
  // cage COM corners
  [[1,14],[2,15],[11,2],[10,1],[11,14],[10,15]].forEach(function(rc){
    ex.bb_dbg_wram_set(G1+rc[0]*0x40+rc[1]*2,0x04);
    ex.bb_dbg_wram_set(G2+rc[0]*0x40+rc[1]*2,0x04);
  });
  for(var w2=0;w2<30;w2++){ex.bb_set_pad(0,0);ex.bb_run_frame();}
  return {ex:ex,mem:mem};
}
function fb(st){var m=st.mem();var ptr=st.ex.bb_video_ptr();return Buffer.from(m.subarray(ptr,ptr+256*224*4));}
function shot(st,tag){
  var px=fb(st);var rgb=Buffer.alloc(256*224*3);
  for(var i=0,j=0;i<px.length;i+=4,j+=3){rgb[j]=px[i];rgb[j+1]=px[i+1];rgb[j+2]=px[i+2];}
  fs.writeFileSync(SHOTHOME+'/cage7_'+tag+'.ppm',Buffer.concat([Buffer.from('P6\n256 224\n255\n','ascii'),rgb]));
}
function step(st,dir,frames){for(var k=0;k<frames;k++){st.ex.bb_set_pad(0,dir);st.ex.bb_run_frame();}}
function burn(st,frames){for(var k=0;k<frames;k++){st.ex.bb_set_pad(0,0);st.ex.bb_run_frame();}}
function whiteC(st){
  var px=fb(st);var sx=0,sy=0,n=0;
  for(var y=28;y<224;y++)for(var x=0;x<256;x++){var o=(y*256+x)*4;
    if(px[o]>200&&px[o+1]>200&&px[o+2]>200){sx+=x;sy+=y;n++;}}
  return n?{x:sx/n,y:sy/n,n:n}:null;
}
// Boot A: RED forward
(function(){
  var st=boot(5);
  burn(st,400);                       // pass intro end (collision <- staging)
  var p0=whiteC(st);
  step(st,D,45);step(st,R,45);        // (1,1) -> row3 -> col3 area on cleared floor
  var p1=whiteC(st);
  shot(st,'A_adj');
  step(st,R,25);                      // push into (3,4) red tile
  var p2=whiteC(st);
  shot(st,'A_post');
  burn(st,40);
  var p3=whiteC(st);
  function f(p){return p?('('+p.x.toFixed(0)+','+p.y.toFixed(0)+'#'+p.n+')'):'null';}
  console.log('A RED: start'+f(p0)+' adj'+f(p1)+' postPush'+f(p2)+' postDrift'+f(p3));
})();
// Boot B: BLUE forward
(function(){
  var st=boot(5);
  burn(st,400);
  var p0=whiteC(st);
  step(st,D,45);step(st,R,165);       // -> (3,11)-area
  var p1=whiteC(st);
  shot(st,'B_adj');
  step(st,R,25);                      // push into (3,12) blue tile
  var p2=whiteC(st);
  shot(st,'B_post');
  function f(p){return p?('('+p.x.toFixed(0)+','+p.y.toFixed(0)+'#'+p.n+')'):'null';}
  console.log('B BLUE: start'+f(p0)+' adj'+f(p1)+' postPush'+f(p2));
})();
// Boot C: cage validation on stage 7
(function(){
  var st=boot(7);
  burn(st,600);
  shot(st,'C_caged');
  console.log('C shot taken (COMs in corners?)');
})();
console.log('DONE cage7');
