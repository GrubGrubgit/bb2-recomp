// Device probe G2: caged-COM single-tile + belt-enter tests (runs on device).
// Usage: node gimmick_cage2.mjs <wasm> <rom>
// Fixes vs gimmick_cage.mjs:
//   (1) clear-then-cage order (v1 wrote cage 0x04 first, then the clear loop
//       saw 0x04 in its own cage cells and erased them to floor - self-erasing cage).
//   (2) cage written to BOTH grid copies 0x1A0C0 and 0x1B0C0 (mirror semantics open).
//   (3) shot tags use t[6] label (v1 used t[5] col index, overwriting shots).
//   (4) cage readback verified + logged before each test; mirror match logged.
// Cages 3 COM corners with hard blocks, measures bbox, then per test:
// goto adj (closed loop), push into target, drift. Flags discontinuous jumps.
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
  function wBoth(r,c,v){ex.bb_dbg_wram_set(G1+r*0x40+c*2,v);ex.bb_dbg_wram_set(G2+r*0x40+c*2,v);}
  // mirror check: compare a few cells between copies BEFORE any writes
  var mirrorMatch=true;
  [[1,1],[6,8],[0,0],[12,16]].forEach(function(rc){
    if(rd(G1,rc[0],rc[1])!==rd(G2,rc[0],rc[1]))mirrorMatch=false;
  });
  // FIRST clear soft/hard/item interior (keep 0x2x/0x40 families + floor/wall)
  for(var rr=1;rr<=11;rr++)for(var cc=1;cc<=15;cc++){
    var t=rd(G1,rr,cc);
    if(t===0x02||t===0x04||t===0x08||t===0x0a||t===0x0c){
      ex.bb_dbg_wram_set(G1+rr*0x40+cc*2,0x20);
      ex.bb_dbg_wram_set(G2+rr*0x40+cc*2,0x20);
    }
  }
  // THEN cage 3 COM corners with unbreakable hard blocks (keep P1 corner open)
  // TR (1,15): left (1,14) + below (2,15); BL (11,1): right (11,2) + above (10,1);
  // BR (11,15): left (11,14) + above (10,15).
  wBoth(1,14,0x04);wBoth(2,15,0x04);wBoth(11,2,0x04);wBoth(10,1,0x04);wBoth(11,14,0x04);wBoth(10,15,0x04);
  for(var w2=0;w2<30;w2++){ex.bb_set_pad(0,0);ex.bb_run_frame();}
  // verify cage readback on both copies
  var cageCells=[[1,14],[2,15],[11,2],[10,1],[11,14],[10,15]];
  var cageOk=cageCells.every(function(rc){return rd(G1,rc[0],rc[1])===0x04&&rd(G2,rc[0],rc[1])===0x04;});
  var cageState=cageCells.map(function(rc){return rd(G1,rc[0],rc[1]).toString(16)+'/'+rd(G2,rc[0],rc[1]).toString(16);}).join(',');
  // measure bbox
  var m=mem();var ptr=ex.bb_video_ptr();var px=Buffer.from(m.subarray(ptr,ptr+256*224*4));
  var l=255,r=0,t=223,b=0;
  for(var y=24;y<224;y++)for(var x=0;x<256;x++){var o=(y*256+x)*4;
    if(px[o]>8||px[o+1]>8||px[o+2]>8){if(x<l)l=x;if(x>r)r=x;if(y<t)t=y;if(y>b)b=y;}}
  function tileAt(rr2,cc2){return rd(G1,rr2,cc2);}
  return {ex:ex,mem:mem,tileAt:tileAt,BBX:{l:l,r:r,t:t,b:b},mirrorMatch:mirrorMatch,cageOk:cageOk,cageState:cageState};
}
function fb(st){var m=st.mem();var ptr=st.ex.bb_video_ptr();return Buffer.from(m.subarray(ptr,ptr+256*224*4));}
function centroid(st,prev){
  var px=fb(st);var pts=[];
  for(var y=28;y<224;y++)for(var x=0;x<256;x++){var o=(y*256+x)*4;
    if(px[o]>200&&px[o+1]>200&&px[o+2]>200)pts.push([x,y]);}
  if(!pts.length)return null;
  var use=pts;
  if(prev){var near=pts.filter(function(p){return Math.abs(p[0]-prev.x)<40&&Math.abs(p[1]-prev.y)<40;});if(near.length>3)use=near;}
  var sx=0,sy=0;use.forEach(function(p){sx+=p[0];sy+=p[1];});
  return {x:sx/use.length,y:sy/use.length,n:pts.length};
}
function shot(st,tag){
  var px=fb(st);var rgb=Buffer.alloc(256*224*3);
  for(var i=0,j=0;i<px.length;i+=4,j+=3){rgb[j]=px[i];rgb[j+1]=px[i+1];rgb[j+2]=px[i+2];}
  fs.writeFileSync(SHOTHOME+'/cage2_'+tag+'.ppm',Buffer.concat([Buffer.from('P6\n256 224\n255\n','ascii'),rgb]));
}
function cellpx(BBX,r,c){return [BBX.l+(c+0.5)*(BBX.r-BBX.l+1)/17,BBX.t+(r+0.5)*(BBX.b-BBX.t+1)/13];}
function step(st,dir,frames){for(var k=0;k<frames;k++){st.ex.bb_set_pad(0,dir);st.ex.bb_run_frame();}}
var DIRC={R:R,L:L,D:D,U:U};
// [stage, adjR,adjC, pushDir, tgtR,tgtC, label]
var TESTS=[
  [6, 6,7, 'R', 6,8, 's6-center-4a'],
  [7, 5,7, 'R', 5,8, 's7-center-64'],
  [7, 7,7, 'R', 7,8, 's7-center-6a'],
  [5, 3,3, 'R', 3,4, 's5-single-46'],
  [1, 4,3, 'R', 4,4, 's1-lattice-6c'],
  [3, 4,7, 'U', 3,7, 's3-belt-enter'],
  [3, 1,5, 'R', 1,9, 's3-floor-ctrl']
];
TESTS.forEach(function(t){
  var st=boot(t[0]);
  var tp=cellpx(st.BBX,t[1],t[2]);
  var pos=centroid(st,null), ok=false, suspect=false, dead=false;
  for(var it=0;it<40;it++){
    var p=centroid(st,pos);
    if(p){if(pos&&Math.hypot(p.x-pos.x,p.y-pos.y)>40)suspect=true;pos=p;}
    else {dead=true;break;}
    var dx=tp[0]-pos.x, dy=tp[1]-pos.y;
    if(Math.abs(dx)<7&&Math.abs(dy)<7){ok=true;break;}
    if(Math.abs(dx)>=Math.abs(dy))step(st,dx>0?R:L,5);
    else step(st,dy>0?D:U,5);
  }
  var pa=centroid(st,pos);if(pa)pos=pa; else dead=true;
  shot(st,t[6]+'_pre');
  var d={R:[1,0],L:[-1,0],D:[0,1],U:[0,-1]}[t[3]];
  var x0=pos?pos.x:NaN,y0=pos?pos.y:NaN,maxj=0,px=x0,py=y0;
  step(st,DIRC[t[3]],25);
  var pb=centroid(st,pos);
  if(pb){maxj=Math.max(maxj,Math.hypot(pb.x-px,pb.y-py));pos=pb;} else dead=true;
  shot(st,t[6]+'_post');
  var penx=pos?pos.x-x0:NaN, peny=pos?pos.y-y0:NaN;
  var qx=pos?pos.x:NaN,qy=pos?pos.y:NaN;
  for(var k2=0;k2<40;k2++){st.ex.bb_set_pad(0,0);st.ex.bb_run_frame();}
  var pc=centroid(st,pos);if(pc)pos=pc; else dead=true;
  console.log(t[6]+' s='+t[0]+' tile=0x'+st.tileAt(t[4],t[5]).toString(16)+
    ' mirror='+st.mirrorMatch+' cageOk='+st.cageOk+' ['+st.cageState+']'+
    ' adjok='+ok+(suspect?' SUSPECT':'')+(dead?' DEAD':'')+
    ' penAlong='+(penx*d[0]+peny*d[1]).toFixed(1)+
    ' drift40=('+(pos.x-qx).toFixed(1)+','+(pos.y-qy).toFixed(1)+') maxj='+maxj.toFixed(1));
});
console.log('DONE cage2');
