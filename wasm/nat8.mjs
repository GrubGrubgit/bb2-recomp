// nat2: BTL-2 natural sudden-death proof. Modes: stock | sudon | sudoff
// stock: stock rows only (TIME->1:00 via stock cursor), no L/R page flips.
// sudon/sudoff: TIME=1:00 on PG1 + SUDDEN on PG3 via normal UI presses; NO timer/WRAM writes after setup.
// 4 MAN seats parked idle; watch t12/wall-hash/sqz/winner to natural expiry and beyond.
import fs from "node:fs";
import {createHash} from "node:crypto";
import {join} from "node:path";
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var MODE = process.argv[4] || "stock";
var OUT = process.argv[5] || ("nat2-"+MODE);
fs.mkdirSync(OUT,{recursive:true});
function HX(x,n){ var s=(x>>>0).toString(16); while(s.length<n) s="0"+s; return s; }
var importSigs = [0,4,1,4,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var mod = new WebAssembly.Module(wasmBuf);
var env = {};
WebAssembly.Module.imports(mod).filter(function(i){return i.kind==="function";}).forEach(function(imp,idx){
  var s = importSigs[idx]; var r = (s!==undefined)?typeResult[sigToType[s]]:0;
  env[imp.name] = function(){ if(r===2) return 0n; return 0; };
});
var ex = new WebAssembly.Instance(mod,{env:env}).exports;
if (ex.__wasm_call_ctors) ex.__wasm_call_ctors();
var mem = function(){ return new Uint8Array(ex.memory.buffer); };
var rp = ex.malloc(romBuf.length+64); mem().set(romBuf,rp);
if(ex.bb_boot(rp,romBuf.length)!==0) throw Error("boot failed");
const rb=a=>ex.bb_dbg_wram_byte(a)&255;
const rw=a=>rb(a)|(rb(a+1)<<8);
const hex4=x=>(x&0xffff).toString(16).padStart(4,'0');
const seats=()=>Array.from({length:4},(_,i)=>rb(0x14050+i*2));
const D=()=>{ var v = ex.bb_menu_dbg9()>>>0; return "blk="+(v&15)+" itm="+((v>>4)&15)+" sud="+((v>>8)&15)+" live="+((v>>12)&1)+" wait="+((v>>13)&1)+" sqz="+((v>>14)&7); };
function oamLive(){ var n=0; for(var e=0;e<128;e++){ var w0=ex.bb_dbg_oam_word(e*2)&0xffff, w1=ex.bb_dbg_oam_word(e*2+1)&0xffff; if(w0===0&&w1===0) continue; var x=w0&0xff, y=(w0>>8)&0xff; if(x===255&&y===224) continue; n++; } return n; }
function pos(){const out=[[],[],[],[]];for(let i=0;i<128;i++){const p=ex.bb_dbg_oam_word(i*2)&65535,a=ex.bb_dbg_oam_word(i*2+1)&65535;if(p===0xe0ff||!p||(a&0xf900)!==0x2000)continue;out[(a>>9)&3].push([p&255,p>>8]);}return out.map(a=>a.length?[Math.min(...a.map(p=>p[0])),Math.min(...a.map(p=>p[1]))]:null);}
function t12(){ return rw(0x5e12); }
function fullwall(){ var h=0x811c9dc5; for(var r=0;r<13;r++) for(var c=0;c<17;c++){ var a=0x1c180+r*0x80+c*2; h^=ex.bb_dbg_wram_byte(a)&0xff; h=Math.imul(h,16777619)>>>0; h^=ex.bb_dbg_wram_byte(a+1)&0xff; h=Math.imul(h,16777619)>>>0; } return HX(h,8); }
function vh(){ var b=mem().subarray(ex.bb_video_ptr(),ex.bb_video_ptr()+256*224*4); return createHash('sha256').update(b).digest('hex').slice(0,10); }
let frame=0;
function run(n,pad=0,seat=0){for(let i=0;i<n;i++){for(let k=0;k<5;k++)ex.bb_set_pad(k,k===seat?pad:0);ex.bb_run_frame();frame++;}}
function tap(p){run(5,p);run(125);}
function shot(tag){const bytes=mem().subarray(ex.bb_video_ptr(),ex.bb_video_ptr()+256*224*4);const rgb=Buffer.alloc(256*224*3);for(let i=0,j=0;i<bytes.length;i+=4,j+=3){rgb[j]=bytes[i];rgb[j+1]=bytes[i+1];rgb[j+2]=bytes[i+2];}fs.writeFileSync(join(OUT,tag+'.ppm'),Buffer.concat([Buffer.from('P6\n256 224\n255\n'),rgb]));console.log('SHOT',tag,'f'+frame,'vh='+vh());}
function check(ok,why){if(!ok)throw Error('f'+frame+' '+why);}

// boot + launcher drive (stock probe pattern)
run(950);run(5,0x100);run(20);
for(let i=0;i<120&&ex.bb_launcher_state()!==3;i++)run(20);
run(150);
console.log('ENTRY f='+frame,'state='+ex.bb_launcher_state(),'tk='+ex.bb_menu_takeover(),'myrow='+ex.bb_menu_myrow(),'page='+ex.bb_menu_page(),'seats='+seats().join(','),'1ca5='+rb(0x1ca5),'1ca7='+rb(0x1ca7),'1ca9='+rb(0x1ca9),'1cab='+rb(0x1cab));
check(ex.bb_menu_takeover(),'expected takeover');

if(MODE==='stock'){
  // stock rows only: myrow 0=COM 1=BATTLE 2=TIME 3=GBOMB. Adjust to TIME row (2) if needed.
  let guard=0;
  while(ex.bb_menu_myrow()!==2 && guard++<6){ tap(0x20); console.log('navD myrow='+ex.bb_menu_myrow()); }
  check(ex.bb_menu_myrow()===2,'expected stock TIME row, myrow='+ex.bb_menu_myrow());
  check(rb(0x1ca9)===1,'expected default TIME 2:00 (1ca9=1), got '+rb(0x1ca9));
  tap(0x40); // Left: TIME 1 -> 0 (1:00)
  console.log('TIME byte='+rb(0x1ca9)+' page='+ex.bb_menu_page()+' (want 0/0)');
  check(rb(0x1ca9)===0,'TIME not 1:00');
  check(ex.bb_menu_page()===0,'page flipped in stock mode!');
  if(process.env.GB_OFF){
    tap(0x20); // stock GBOMB row (3)
    check(ex.bb_menu_myrow()===3,'expected stock GBOMB row myrow='+ex.bb_menu_myrow());
    tap(0x40); // Left: GB 1 -> 0
    console.log('GB byte='+rb(0x1cab)+' (want 0)');
    check(rb(0x1cab)===0,'GB not OFF');
  }
  shot('setup-stock');
} else {
  // custom-page modes: ensure 4 MAN + stage 0 (values unchanged if already default), then PG1 TIME=1:00, PG3 SUDDEN per mode.
  for(let i=0;i<4&&ex.bb_menu_myrow()<4;i++)tap(0x20);
  check(ex.bb_menu_myrow()===4,'expected SEATS row myrow='+ex.bb_menu_myrow());
  for(let i=0;i<4;i++){if(seats()[i])tap(0x100); if(i<3)tap(0x80);}
  check(seats().every(v=>v===0),'expected four MAN seats, got '+seats());
  tap(0x20);check(ex.bb_menu_myrow()===5,'expected STAGE row');
  for(let i=0;i<8&&(rb(0x1ccd)&7)!==0;i++)tap(0x80);
  check((rb(0x1ccd)&7)===0,'expected stage 0 latch');
  tap(0x800);check(ex.bb_menu_page()===1,'expected PG1 page='+ex.bb_menu_page());
  tap(0x20); // prow[1]: COM(0) -> TIME(1)
  tap(0x40); // Left: timeV 1 -> 0
  console.log('TIME byte='+rb(0x1ca9)+' (want 0)');
  check(rb(0x1ca9)===0,'TIME not 1:00 via PG1');
  tap(0x800);tap(0x800);check(ex.bb_menu_page()===3,'expected PG3 page='+ex.bb_menu_page());
  tap(0x20);tap(0x20); // prow[3]: BLOCKS(0) -> SUDDEN(2)
  if(MODE==='sudon'){ tap(0x80); }
  console.log('ARENA '+D()+' (want sud='+(MODE==='sudon'?1:0)+')');
  check(((ex.bb_menu_dbg9()>>>8)&15)===(MODE==='sudon'?1:0),'sudden value mismatch');
  if(process.env.GB_OFF){
    tap(0x800); // PG3 -> PG4
    tap(0x800); // PG4 -> PG0
    tap(0x800); // PG0 -> PG1
    tap(0x800); // PG1 -> PG2
    check(ex.bb_menu_page()===2,'expected PG2 for GB page='+ex.bb_menu_page());
    for(let i=0;i<5;i++)tap(0x20); // prow[2]: CNT(0) -> GBOMB(5)
    tap(0x40); // Left: gbV toggle -> OFF
    console.log('GB byte='+rb(0x1cab)+' (want 0)');
    check(rb(0x1cab)===0,'GB not OFF via PG2');
    tap(0x800);tap(0x800);tap(0x800); // PG2->PG3->PG4->PG0
  }
  shot('setup-'+MODE);
  if(!process.env.GB_OFF){ tap(0x800);tap(0x800); }
  check(ex.bb_menu_page()===0,'expected back to PG0 page='+ex.bb_menu_page());
  console.log('PG0 restore myrow='+ex.bb_menu_myrow()+' (want 5)');
}

// start round (stock probe pattern)
tap(8);run(350);tap(8);run(300);
for(let i=0;i<8&&(!pos().every(Boolean)||!(ex.bb_menu_dbg9()&4096));i++){run(60);}
console.log('LIVE f='+frame,'pos='+JSON.stringify(pos()),'seats='+seats().join(','),'t12='+t12(),'seatsLatch='+JSON.stringify(seats()));
check(pos().every(Boolean)&&(ex.bb_menu_dbg9()&4096),'expected 4 visible bombers + live round');
check(seats().every(v=>v===0),'expected all MAN in round, got '+seats());
shot('live');

// nat8 tail: double-bomb park seats0,3 at (3,3),(9,3) (micro7-proven route). Seats1,2 idle spawns.
// Watch GB sweep survival + natural t12 expiry + sudden rings (sudon) / none (sudoff). TIME=1:00.
let pads=[0,0,0,0];
function stepAll(){ ex.bb_set_pad(0,pads[0]); ex.bb_set_pad(1,pads[1]); ex.bb_set_pad(2,pads[2]); ex.bb_set_pad(3,pads[3]); ex.bb_set_pad(4,0); ex.bb_run_frame(); frame++; }
function wallAt(r,c){ return rw(0x1c180+r*0x80+c*2); }
function cellOfPos(p){ return [Math.round((p[1]-8)/16), Math.round((p[0]-8)/16)]; }
function alignAxis(s,ax,target,label,tol){
  tol = tol||0;
  for(let i=0;i<90;i++){
    const p=pos()[s]; if(!p){console.log('N8 '+label+' GONE');return false;}
    if(Math.abs(p[ax]-target)<=tol){ console.log('N8 '+label+' aligned '+ax+'='+target+'(tol'+tol+') f+'+i+' pos='+JSON.stringify(p)+' relLive='+(frame-liveF0)); return true; }
    pads=[0,0,0,0]; pads[s]= ax===0 ? (p[0]<target?0x80:0x40) : (p[1]<target?0x20:0x10);
    stepAll();
  }
  console.log('N8 '+label+' ALIGNFAIL pos='+JSON.stringify(pos()[s])); return false;
}
function holdSeat(s,pad,maxF,stop,label){
  for(let i=0;i<maxF;i++){
    pads=[0,0,0,0]; pads[s]=pad; stepAll();
    const p=pos()[s];
    if(!p){ console.log('N8 '+label+' GONE f+'+i); return; }
    if(stop&&stop(p)){ console.log('N8 '+label+' STOP f+'+i+' pos='+JSON.stringify(p)); return; }
  }
  console.log('N8 '+label+' TIMEOUT pos='+JSON.stringify(pos()[s]));
}
function fuseWait(s,tr,tc,label){
  for(let i=0;i<320;i++){
    pads=[0,0,0,0]; stepAll();
    if(i%25===0) console.log('N8 '+label+' f+'+i+' pos='+JSON.stringify(pos()[s])+' wall('+tr+','+tc+')='+wallAt(tr,tc).toString(16));
    if(!pos()[s]){ console.log('N8 '+label+' DIED f+'+i); return false; }
    if(i>50 && wallAt(tr,tc)===0){ console.log('N8 '+label+' CLEARED f+'+i); return true; }
  }
  console.log('N8 '+label+' FUSE-TIMEOUT wall='+wallAt(tr,tc).toString(16)); return false;
}
function parkSeat(cfg){
  const s=cfg.seat, sy=cfg.stanceY, ay=cfg.awayY;
  console.log('N8 PARK seat'+s+' stanceY='+sy+' park('+cfg.parkR+',3) start pos='+JSON.stringify(pos()[s]));
  if(!alignAxis(s,1,sy,'s'+s+'-toStance',1)) return false;
  holdSeat(s,0x100,30,null,'s'+s+'-bomb1');
  if(!alignAxis(s,1,ay,'s'+s+'-ret1axis',1)) return false;
  if(!alignAxis(s,0,40,'s'+s+'-ret1off',1)) return false;
  if(!fuseWait(s,cfg.parkR,2,'s'+s+'-fuse1')) return false;
  if(!alignAxis(s,0,24,'s'+s+'-backW1',1)) return false;
  if(!alignAxis(s,1,sy,'s'+s+'-backAxis1',1)) return false;
  holdSeat(s,0x80,60,p=>p&&p[0]>=40,'s'+s+'-E-mid');
  if(!alignAxis(s,0,40,'s'+s+'-midX',1)) return false;
  if(!alignAxis(s,1,sy,'s'+s+'-midY',1)) return false;
  console.log('N8 seat'+s+' at mid pos='+JSON.stringify(pos()[s])+' cell='+(pos()[s]?JSON.stringify(cellOfPos(pos()[s])):'null'));
  holdSeat(s,0x100,30,null,'s'+s+'-bomb2');
  if(!alignAxis(s,0,24,'s'+s+'-ret2W',1)) return false;
  if(!alignAxis(s,1,ay,'s'+s+'-ret2axis',1)) return false;
  if(!alignAxis(s,0,40,'s'+s+'-ret2off',1)) return false;
  if(!fuseWait(s,cfg.parkR,3,'s'+s+'-fuse2')) return false;
  if(!alignAxis(s,0,24,'s'+s+'-backW2',1)) return false;
  if(!alignAxis(s,1,sy,'s'+s+'-backAxis2',1)) return false;
  holdSeat(s,0x80,60,p=>p&&p[0]>=40,'s'+s+'-E-mid2');
  holdSeat(s,0x80,60,p=>p&&p[0]>=56,'s'+s+'-E-park');
  if(!alignAxis(s,0,56,'s'+s+'-parkX',1)) return false;
  if(!alignAxis(s,1,sy,'s'+s+'-parkY',1)) return false;
  const p=pos()[s];
  console.log('N8 PARK seat'+s+' DONE pos='+JSON.stringify(p)+' cell='+(p?JSON.stringify(cellOfPos(p)):'null')+' relLive='+(frame-liveF0));
  return !!p && cellOfPos(p)[0]===cfg.parkR && cellOfPos(p)[1]===3;
}
const liveF0=frame;
console.log('N8 start relLive=0 pos='+JSON.stringify(pos())+' t12='+t12());
shot('n8-live');
const ok0=parkSeat({seat:0,stanceY:56,awayY:24,parkR:3});
console.log('N8 seat0 parked='+ok0+' pos='+JSON.stringify(pos())+' relLive='+(frame-liveF0));
shot('n8-park0');
const ok3=parkSeat({seat:3,stanceY:152,awayY:184,parkR:9});
console.log('N8 seat3 parked='+ok3+' pos='+JSON.stringify(pos())+' cells='+JSON.stringify(pos().map(p=>p?cellOfPos(p):null))+' relLive='+(frame-liveF0));
shot('n8-parked');
if(frame-liveF0>1350) console.log('N8 WARNING parking finished late relLive='+(frame-liveF0));

for(let k=0;k<5;k++) ex.bb_set_pad(k,0);
let prevWall=fullwall(), rings=0, sawT0=false, sawT0Rel=-1, endRel=-1, prevPlayers=pos().filter(Boolean).length, prevT=t12(), prevSqz=0, bannerLogged=false;
console.log('N8 WATCH start t12='+t12()+' wall='+prevWall+' alive='+prevPlayers);
for(let rel=0; rel<14000; rel=frame-liveF0){
  run(25);
  const relNow=frame-liveF0;
  const t=t12();
  const sqz=(ex.bb_menu_dbg9()>>>14)&7;
  const alive=pos().filter(Boolean).length;
  const oamN=oamLive();
  if(!bannerLogged && oamN>12){ bannerLogged=true; console.log('N8 GB-BANNER rel='+relNow+' oamN='+oamN+' t12='+t); }
  if(sqz!==prevSqz){ console.log('N8 SQZ rel='+relNow+' '+prevSqz+'->'+sqz+' t12='+t+' alive='+alive+' cells='+JSON.stringify(pos().map(p=>p?cellOfPos(p):null))); shot('n8-sqz'+sqz); if(!sawT0){ sawT0=true; sawT0Rel=relNow; } prevSqz=sqz; }
  if(!sawT0 && prevT!==0 && t===0 && alive>0){ sawT0=true; sawT0Rel=relNow; console.log('N8 EXPIRY-T12 rel='+relNow+' alive='+alive+' '+D()); shot('n8-tzero'); }
  const wall=fullwall();
  if(wall!==prevWall){ rings++; console.log('N8 WALLCHANGE rel='+relNow+' #'+rings+' t12='+t+' '+D()+' cells='+JSON.stringify(pos().map(p=>p?cellOfPos(p):null))); shot('n8-wallchg'+rings); prevWall=wall; }
  if(alive!==prevPlayers){ console.log('N8 PLAYERS rel='+relNow+' '+prevPlayers+'->'+alive+' pos='+JSON.stringify(pos())); shot('n8-players'+alive); prevPlayers=alive; }
  if(relNow%500===0) console.log('N8 rel='+relNow+' t12='+t+' alive='+alive+' sqz='+sqz+' win='+hex4(rw(0x5c3e))+' sb='+rb(0x1cad)+' '+D());
  prevT=t;
  if(endRel<0&&(rb(0x1cad)===1||alive===0)){ endRel=relNow; console.log('N8 ENDSIG rel='+relNow+' alive='+alive+' win='+hex4(rw(0x5c3e))+' rings='+rings+' sqz='+sqz); shot('n8-ended'); }
  if(endRel>=0&&relNow>endRel+1500){ shot('n8-end1500'); break; }
  if(sawT0 && relNow>sawT0Rel+4000 && sqz>=3 && endRel<0){ console.log('N8 POSTSUDDEN window done rel='+relNow+' (round still live)'); shot('n8-postsudden'); break; }
  if(!sawT0 && alive===0){ console.log('N8 ALLDEAD pre-expiry rel='+relNow); break; }
}
console.log('N8 RESULT mode='+MODE+' ok0='+ok0+' ok3='+ok3+' sawT0='+sawT0+' sawT0Rel='+sawT0Rel+' wallchg='+rings+' endRel='+endRel+' final '+D()+' win='+hex4(rw(0x5c3e))+' sb='+rb(0x1cad)+' pos='+JSON.stringify(pos())+' cells='+JSON.stringify(pos().map(p=>p?cellOfPos(p):null)));
console.log('DONE nat8 '+MODE);
process.exit(0);
