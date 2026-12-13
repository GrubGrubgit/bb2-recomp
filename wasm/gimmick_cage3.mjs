// Device probe G3: motion-locked tracking + warp detection (runs on device).
// Usage: node gimmick_cage3.mjs <wasm> <rom>
// Fixes vs G2: (1) no more arena-mean lock - P1 seed at spawn (1,1) + motion-diff
// lock (frame difference while driving discriminates P1 from tile whites and
// caged-COM animation); (2) LOST reported instead of silent arena-mean fallback;
// (3) greedy nav with visited-cell penalty (escapes wall-hug); (4) push trail
// sampled every 2f with jump detection; warp relock after big jumps; (5) 3x3 tile
// dump around adj/target so guesses are verifiable; (6) mirror full-diff summary.
// Cage: clear-then-cage, both grid copies, verified by readback.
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
  var mirrorMatch=true;
  [[1,1],[6,8],[0,0],[12,16]].forEach(function(rc){
    if(rd(G1,rc[0],rc[1])!==rd(G2,rc[0],rc[1]))mirrorMatch=false;
  });
  for(var rr=1;rr<=11;rr++)for(var cc=1;cc<=15;cc++){
    var t=rd(G1,rr,cc);
    if(t===0x02||t===0x04||t===0x08||t===0x0a||t===0x0c){
      ex.bb_dbg_wram_set(G1+rr*0x40+cc*2,0x20);
      ex.bb_dbg_wram_set(G2+rr*0x40+cc*2,0x20);
    }
  }
  wBoth(1,14,0x04);wBoth(2,15,0x04);wBoth(11,2,0x04);wBoth(10,1,0x04);wBoth(11,14,0x04);wBoth(10,15,0x04);
  for(var w2=0;w2<30;w2++){ex.bb_set_pad(0,0);ex.bb_run_frame();}
  var cageCells=[[1,14],[2,15],[11,2],[10,1],[11,14],[10,15]];
  var cageOk=cageCells.every(function(rc){return rd(G1,rc[0],rc[1])===0x04&&rd(G2,rc[0],rc[1])===0x04;});
  var m=mem();var ptr=ex.bb_video_ptr();var px=Buffer.from(m.subarray(ptr,ptr+256*224*4));
  var l=255,r=0,t=223,b=0;
  for(var y=24;y<224;y++)for(var x=0;x<256;x++){var o=(y*256+x)*4;
    if(px[o]>8||px[o+1]>8||px[o+2]>8){if(x<l)l=x;if(x>r)r=x;if(y<t)t=y;if(y>b)b=y;}}
  var BBX={l:l,r:r,t:t,b:b};
  function cellpx(r2,c2){return [BBX.l+(c2+0.5)*(BBX.r-BBX.l+1)/17,BBX.t+(r2+0.5)*(BBX.t+BBX.b+1)/13];}
  function pxcell(x,y){
    var c=Math.floor((x-BBX.l)/((BBX.r-BBX.l+1)/17)), r=Math.floor((y-BBX.t)/((BBX.b-BBX.t+1)/13));
    return [Math.max(0,Math.min(12,r)),Math.max(0,Math.min(16,c))];
  }
  function tileAt(rr2,cc2){return rd(G1,rr2,cc2);}
  function dump3(r2,c2){
    var out=[];
    for(var dr=-1;dr<=1;dr++){var row=[];
      for(var dc=-1;dc<=1;dc++){var a=r2+dr,b2=c2+dc;
        row.push((a<0||a>12||b2<0||b2>16)?'..':tileAt(a,b2).toString(16));}
      out.push(row.join(','));}
    return out.join('|');
  }
  return {ex:ex,mem:mem,tileAt:tileAt,BBX:BBX,cellpx:cellpx,pxcell:pxcell,dump3:dump3,
    mirrorMatch:mirrorMatch,cageOk:cageOk,rd:rd};
}
function fb(st){var m=st.mem();var ptr=st.ex.bb_video_ptr();return Buffer.from(m.subarray(ptr,ptr+256*224*4));}
function whitePts(px){
  var pts=[];
  for(var y=28;y<224;y++)for(var x=0;x<256;x++){var o=(y*256+x)*4;
    if(px[o]>200&&px[o+1]>200&&px[o+2]>200)pts.push([x,y]);}
  return pts;
}
// motion-diff lock: drive from assumed-known P1 area, diff-cluster outside COM zones
function lockP1(st,seed){
  var DIRS=[D,R,L,U];
  for(var di=0;di<DIRS.length;di++){
    var f0=fb(st);
    for(var k=0;k<10;k++){st.ex.bb_set_pad(0,DIRS[di]);st.ex.bb_run_frame();}
    var f1=fb(st);
    var bins={};
    for(var y=28;y<224;y++)for(var x=0;x<256;x++){var o=(y*256+x)*4;
      if(Math.abs(f1[o]-f0[o])>50||Math.abs(f1[o+1]-f0[o+1])>50||Math.abs(f1[o+2]-f0[o+2])>50){
        var cell=st.pxcell(x,y), key=cell[0]+','+cell[1];
        // exclude COM corner zones (TR/BL/BR 3x3)
        if((cell[0]<=2&&cell[1]>=14)||(cell[0]>=10&&cell[1]<=2)||(cell[0]>=10&&cell[1]>=14))continue;
        if(!bins[key])bins[key]={sx:0,sy:0,n:0};
        bins[key].sx+=x;bins[key].sy+=y;bins[key].n++;
      }
    }
    var best=null,bk=null;
    Object.keys(bins).forEach(function(k2){
      if(bins[k2].n>=15&&(!best||bins[k2].n>best.n)){best=bins[k2];bk=k2;}
    });
    if(best)return {x:best.sx/best.n,y:best.sy/best.n,n:best.n,cell:bk,dir:di};
  }
  return null;
}
function track(st,prev){
  var pts=whitePts(fb(st));
  if(!pts.length)return {lost:true};
  var near=pts.filter(function(p){return Math.abs(p[0]-prev.x)<40&&Math.abs(p[1]-prev.y)<40;});
  if(near.length<3)return {lost:true};
  var sx=0,sy=0;near.forEach(function(p){sx+=p[0];sy+=p[1];});
  return {x:sx/near.length,y:sy/near.length,n:near.length};
}
function shot(st,tag){
  var px=fb(st);var rgb=Buffer.alloc(256*224*3);
  for(var i=0,j=0;i<px.length;i+=4,j+=3){rgb[j]=px[i];rgb[j+1]=px[i+1];rgb[j+2]=px[i+2];}
  fs.writeFileSync(SHOTHOME+'/cage3_'+tag+'.ppm',Buffer.concat([Buffer.from('P6\n256 224\n255\n','ascii'),rgb]));
}
function step(st,dir,frames){for(var k=0;k<frames;k++){st.ex.bb_set_pad(0,dir);st.ex.bb_run_frame();}}
var DIRM={R:R,L:L,D:D,U:U};
var DV={R:[0,1],L:[0,-1],D:[1,0],U:[-1,0]};
// [stage, adjR,adjC, pushDir, tgtR,tgtC, label]
var TESTS=[
  [5, 3,3, 'R', 3,4, 's5-warpA'],
  [5, 9,11, 'R', 9,12, 's5-warpB-rev'],
  [7, 2,8, 'D', 3,8, 's7-ring-top'],
  [7, 5,7, 'R', 5,8, 's7-center-64W'],
  [7, 7,7, 'R', 7,8, 's7-center-6aW'],
  [6, 6,7, 'R', 6,8, 's6-center-4aW'],
  [1, 4,3, 'R', 4,4, 's1-lattice-6c']
];
TESTS.forEach(function(t){
  var st=boot(t[0]);
  var seedXY=st.cellpx(1,1);
  var lock=lockP1(st,{x:seedXY[0],y:seedXY[1]});
  if(!lock){console.log(t[6]+' LOCKFAIL dump='+st.dump3(t[1],t[2]));return;}
  var pos={x:lock.x,y:lock.y};
  var tp=st.cellpx(t[1],t[2]);
  var ok=false,suspect=false,lostEv=false;
  var visits={};
  for(var it=0;it<80;it++){
    var p=track(st,pos);
    if(p.lost){lostEv=true;break;}
    if(Math.hypot(p.x-pos.x,p.y-pos.y)>40)suspect=true;
    pos=p;
    var dx=tp[0]-pos.x, dy=tp[1]-pos.y;
    if(Math.abs(dx)<7&&Math.abs(dy)<7){ok=true;break;}
    var pc=st.pxcell(pos.x,pos.y);
    var vk=pc[0]+','+pc[1];visits[vk]=(visits[vk]||0)+1;
    // choose dir minimizing dist-to-target + visited penalty
    var bestD=null,bestS=1e9;
    ['R','L','D','U'].forEach(function(dn){
      var nc=[pc[0]+DV[dn][0],pc[1]+DV[dn][1]];
      var cc=st.cellpx(nc[0],nc[1]);
      var s=Math.hypot(cc[0]-tp[0],cc[1]-tp[1])+3*((visits[nc[0]+','+nc[1]]||0));
      if(s<bestS){bestS=s;bestD=dn;}
    });
    step(st,DIRM[bestD],5);
  }
  var pa=track(st,pos);
  if(!pa.lost)pos=pa; else lostEv=true;
  shot(st,t[6]+'_pre');
  var d=DV[t[3]];
  // push trail every 2f x13
  var trail=[{x:pos.x,y:pos.y}];
  var warpSus=false,maxj=0;
  for(var s2=0;s2<13;s2++){
    step(st,DIRM[t[3]],2);
    var q=track(st,pos);
    if(q.lost){lostEv=true;break;}
    var j=Math.hypot(q.x-pos.x,q.y-pos.y);
    if(j>maxj)maxj=j;
    if(j>40)warpSus=true;
    pos=q;trail.push({x:pos.x,y:pos.y});
  }
  shot(st,t[6]+'_post');
  var qx=pos?pos.x:NaN,qy=pos?pos.y:NaN;
  for(var k2=0;k2<40;k2++){st.ex.bb_set_pad(0,0);st.ex.bb_run_frame();}
  var pc2=track(st,pos);
  var drift=[NaN,NaN],relock=null;
  if(!pc2.lost){pos=pc2;drift=[pos.x-qx,pos.y-qy];}
  else{
    // big jump (warp?) - relock via motion to find destination
    var rl=lockP1(st,pos);
    if(rl){relock=st.pxcell(rl.x,rl.y);pos={x:rl.x,y:rl.y};}
    else lostEv=true;
  }
  var t0=trail[0],t1=trail[trail.length-1];
  console.log(t[6]+' s='+t[0]+' tile=0x'+st.tileAt(t[4],t[5]).toString(16)+
    ' adjdump='+st.dump3(t[1],t[2])+
    ' mirror='+st.mirrorMatch+' cageOk='+st.cageOk+
    ' lockcell='+lock.cell+' adjok='+ok+(suspect?' SUSPECT':'')+(lostEv?' LOSTEV':'')+
    ' trailN='+trail.length+' trailDxDy='+((t1.x-t0.x).toFixed(1))+','+((t1.y-t0.y).toFixed(1))+
    ' maxj='+maxj.toFixed(1)+(warpSus?' WARPSUS':'')+
    ' drift40='+drift[0].toFixed(1)+','+drift[1].toFixed(1)+
    (relock?(' RELOCK='+relock[0]+','+relock[1]):''));
});
console.log('DONE cage3');
