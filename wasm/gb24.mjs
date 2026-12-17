// gb1: Golden Bomber research. Modes: flyover | matchend
// flyover: 4 MAN, GB ON (default), TIME=INF; idle; census extra OAM sprites + wall-code changes during GB pass.
// matchend: 4 MAN, BATTLE first-to-1 (PG1), GB ON; staggered slot suicides leave seat4 winner;
//           film scoreboard->match-end screens passively, then button presses (winner slot, then slot0);
//           log vh/oam/winner/seat-struct heart+slow fields; BG2 dumps at screen changes; shots on vh change.
import fs from "node:fs";
import {createHash} from "node:crypto";
import {join} from "node:path";
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var MODE = process.argv[4] || "matchend";
var OUT = process.argv[5] || ("gb1-"+MODE);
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
function oamEntries(){ const out=[]; for(var e=0;e<128;e++){ var w0=ex.bb_dbg_oam_word(e*2)&0xffff, w1=ex.bb_dbg_oam_word(e*2+1)&0xffff; if(w0===0&&w1===0) continue; var x=w0&0xff, y=(w0>>8)&0xff; if(x===255&&y===224) continue; out.push({e,x,y,tile:w1&0xff,attr:(w1>>8)&0xff}); } return out; }
function pos(){const out=[[],[],[],[]];for(let i=0;i<128;i++){const p=ex.bb_dbg_oam_word(i*2)&65535,a=ex.bb_dbg_oam_word(i*2+1)&65535;if(p===0xe0ff||!p||(a&0xf900)!==0x2000)continue;out[(a>>9)&3].push([p&255,p>>8]);}return out.map(a=>a.length?[Math.min(...a.map(p=>p[0])),Math.min(...a.map(p=>p[1]))]:null);}
function t12(){ return rw(0x5e12); }
function vh(){ var b=mem().subarray(ex.bb_video_ptr(),ex.bb_video_ptr()+256*224*4); return createHash('sha256').update(b).digest('hex').slice(0,10); }
function seatStruct(s){ const b=0x80e0+s*0x100; const f=[0,1,2,4,5,9,0x10,0x11,0x12,0x13,0x1e,0x1f].map(o=>rb(b+o)); return "s"+s+"[00="+f[0]+" 01="+f[1]+" 02="+f[2]+" 04="+f[3]+" 05e5="+f[4]+" 09e9="+f[5]+" 10="+f[6]+" 11cnt="+f[7]+" 12="+f[8]+" 13f3="+f[9]+" 1e="+f[10]+" 1f="+f[11]+"]"; }
let frame=0;
const pads=[0,0,0,0,0];
function run(n){for(let i=0;i<n;i++){for(let k=0;k<5;k++)ex.bb_set_pad(k,pads[k]||0);ex.bb_run_frame();frame++;}}
function runPad(n,pad,seat){ pads[seat]=pad; run(n); pads[seat]=0; }
function tap(p,seat=0){runPad(15,p,seat);run(135);}
function tap5(p,seat=0){runPad(5,p,seat);run(125);}
function shot(tag){const bytes=mem().subarray(ex.bb_video_ptr(),ex.bb_video_ptr()+256*224*4);const rgb=Buffer.alloc(256*224*3);for(let i=0,j=0;i<bytes.length;i+=4,j+=3){rgb[j]=bytes[i];rgb[j+1]=bytes[i+1];rgb[j+2]=bytes[i+2];}fs.writeFileSync(join(OUT,tag+'.ppm'),Buffer.concat([Buffer.from('P6\n256 224\n255\n'),rgb]));console.log('SHOT',tag,'f'+frame,'vh='+vh());}
function check(ok,why){console.log((ok?'OK  ':'FAIL')+why); if(!ok) throw Error('f'+frame+' '+why);}
function bg2dump(tag){ const base=ex.bb_dbg_bg2map()&0x7fff; const words=[]; for(let i=0;i<1024;i++) words.push(ex.bb_dbg_vram_word(base+i)&0xffff); fs.writeFileSync(join(OUT,tag+'.bg2.txt'), words.map(w=>w.toString(16).padStart(4,'0')).join(' ')+'\n'); const hist={}; for(const w of words) hist[w]=(hist[w]||0)+1; const top=Object.entries(hist).sort((a,b)=>b[1]-a[1]).slice(0,18).map(([k,v])=>k+':'+v).join(' '); console.log('BG2',tag,'base='+base.toString(16),'top='+top); }
function wallRow(r){ let s=''; for(let c=0;c<17;c++) s+=hex4(rw(0x1c180+r*0x80+c*2)).slice(2); return s; }

// boot + launcher
run(950);runPad(5,0x100,0);run(20);
for(let i=0;i<120&&ex.bb_launcher_state()!==3;i++)run(20);
run(150);
console.log('ENTRY f='+frame,'state='+ex.bb_launcher_state(),'tk='+ex.bb_menu_takeover(),'myrow='+ex.bb_menu_myrow(),'page='+ex.bb_menu_page(),'seats='+seats().join(','),'1ca5='+rb(0x1ca5),'1ca7='+rb(0x1ca7),'1ca9='+rb(0x1ca9),'1cab='+rb(0x1cab));
check(ex.bb_menu_takeover(),'expected takeover');
// seats 4 MAN (default; fix only if needed) + stage 0
for(let i=0;i<4&&ex.bb_menu_myrow()<4;i++)tap(0x20);
check(ex.bb_menu_myrow()===4,'expected SEATS row myrow='+ex.bb_menu_myrow());
for(let i=0;i<4;i++){if(seats()[i])tap(0x100); if(i<3)tap(0x80);}
check(seats().every(v=>v===0),'expected 4 MAN seats='+seats());
tap(0x20);check(ex.bb_menu_myrow()===5,'expected STAGE row');
for(let i=0;i<8&&(rb(0x1ccd)&7)!==0;i++)tap(0x80);
check((rb(0x1ccd)&7)===0,'expected stage0 latch');
if(process.env.GB_OFF){
  tap(0x10);tap(0x10); // myrow 5->3 stock GBOMB row
  check(ex.bb_menu_myrow()===3,'expected GBOMB row myrow='+ex.bb_menu_myrow());
  tap(0x40);
  console.log('GB_OFF byte='+rb(0x1cab)+' (want 0)');
  check(rb(0x1cab)===0,'GB not OFF');
}
// PG1: BATTLE first-to-1 (matchend) or TIME INF (flyover)
tap(0x800);check(ex.bb_menu_page()===1,'expected PG1 page='+ex.bb_menu_page());
if(MODE==='matchend'){
  tap(0x20);tap(0x20); // prow[1]: COM(0)->TIME(1)->BATL(2)
  tap(0x40);tap(0x40); // Left x2: batV 2->0 (first-to-1)
  console.log('BAT byte='+rb(0x1ca7)+' (want 0)');
  check(rb(0x1ca7)===0,'BATTLE not first-to-1');
} else {
  tap(0x20); // -> TIME row
  tap(0x80);tap(0x80);tap(0x80); // Right x3: timeV 1->4 INF
  console.log('TIME byte='+rb(0x1ca9)+' (want 4)');
  check(rb(0x1ca9)===4,'TIME not INF');
}
console.log('GB byte='+rb(0x1cab)+' (want 1 ON)');
check(rb(0x1cab)===(process.env.GB_OFF?0:1),'GB byte mismatch '+rb(0x1cab));
shot('setup-'+MODE);
for(let i=0;i<8&&ex.bb_menu_page()!==0;i++) tap(0x800); // PG1->...->PG0 (6 pages)
check(ex.bb_menu_page()===0,'expected PG0 page='+ex.bb_menu_page());

// start round
tap(8);run(350);tap(8);run(300);
for(let i=0;i<8&&(!pos().every(Boolean)||!(ex.bb_menu_dbg9()&4096));i++)run(60);
console.log('LIVE f='+frame,'pos='+JSON.stringify(pos()),'seats='+seats().join(','),'t12='+t12());
check(pos().every(Boolean)&&(ex.bb_menu_dbg9()&4096),'expected 4 bombers live');
shot('live');
for(let s=0;s<4;s++) console.log('STRUCT',seatStruct(s));




// gb24 tail: slow-prize hunt. POKEV env (5=slow candidate, 0=bombup control).
// At M2 live: full-WRAM snapshot, save-state, speed slopes at lvl1/3/4/2 (restore between), fuse test.
function wb(a,v){ ex.bb_dbg_wram_set(a,v); }
function hubPresent(){ return oamEntries().some(e=>e.x===120&&e.y===84); }
const POKEV = parseInt(process.env.POKEV||'5',10);
const liveF=frame;
console.log('GB24 start POKEV='+POKEV);
let stage=0; const suicideAt=[100,550,1000];
while(frame-liveF<25000 && rb(0x1cad)!==1){
  run(25);
  const rel=frame-liveF;
  if(stage<3 && rel>=suicideAt[stage]){ console.log('GB24 SUICIDE slot'+stage+' rel='+rel); runPad(30,0x100,stage); stage++; }
}
console.log('GB24 SCOREBOARD rel='+(frame-liveF)+' win='+hex4(rw(0x5c3e)));
let rouletteSeen=false, hubAbsent=0;
const wStart=frame;
while(frame-wStart<30000){
  run(5);
  const hub=hubPresent();
  if(hub && !rouletteSeen){ rouletteSeen=true; console.log('GB24 ROULETTE-START f='+frame); }
  if(rouletteSeen && !hub){ if(++hubAbsent>=20){ console.log('GB24 ROULETTE-END natural='+rb(0x1cb1)); break; } }
  else if(rouletteSeen) hubAbsent=0;
}
for(let i=0;i<40;i++){ wb(0x1cb1,POKEV); run(25); }
let roundLive=false;
for(let i=0;i<16 && !roundLive;i++){
  const btn=(i%3===2)?0x100:0x08;
  wb(0x1cb1,POKEV);
  runPad(15,btn,3);
  for(let k=0;k<28;k++) run(25);
  wb(0x1cb1,POKEV);
  const n=pos().filter(Boolean).length;
  console.log('GB24 NAV'+i+' posN='+n+' livebit='+!!(ex.bb_menu_dbg9()&4096)+' prizeByte='+rb(0x1cb1));
  if(n===4 && (ex.bb_menu_dbg9()&4096)) roundLive=true;
}
console.log('GB24 ROUND-LIVE='+roundLive+' POKEV='+POKEV);
for(let s=0;s<4;s++) console.log('GB24 STRUCT-LIVE',seatStruct(s));
// full WRAM snapshot (cross-run diff is the slow-flag hunt)
const wbuf=Buffer.alloc(0x20000);
for(let a=0;a<0x20000;a++) wbuf[a]=rb(a);
fs.writeFileSync(join(OUT,'wram-poke'+POKEV+'.bin'),wbuf);
console.log('GB24 WRAMSNAP poke'+POKEV+' bytes=131072 f='+frame);
// save-state for restores
const cap=ex.bb_net_need(); const snapPtr=ex.malloc(cap); const snapSz=ex.bb_net_save(snapPtr,cap);
console.log('GB24 SAVE cap='+cap+' sz='+snapSz);
function restore(label){ pads.fill(0); const r=ex.bb_net_load(snapPtr,snapSz); run(5); console.log('GB24 RESTORE '+label+' rc='+r+' pos3='+JSON.stringify(pos()[3])); }
function driveSample(label,maxF,pad,seat){
  pads[seat]=pad; const xs=[]; const ys=[];
  for(let i=0;i<maxF;i++){ run(1); const p=pos()[seat]; xs.push(p?p[0]:-1); ys.push(p?p[1]:-1); }
  pads[seat]=0;
  console.log('GB24 DRIVE '+label+' xs='+xs.join(','));
  console.log('GB24 DRIVE '+label+' ys='+ys.join(','));
  return xs;
}
function setSpeed(lvl){
  const b=0x80e0+3*0x100;
  wb(b+0x00,lvl); wb(b+0x10,lvl);
  console.log('GB24 SETSPEED lvl='+lvl+' readback 00='+rb(b)+' 10='+rb(b+0x10));
}
restore('base');
driveSample('lvl1-asapplied',90,0x80,3);
restore('spd4');
setSpeed(4);
driveSample('lvl4',90,0x80,3);
restore('spd3');
setSpeed(3);
driveSample('lvl3',90,0x80,3);
restore('spd2');
setSpeed(2);
driveSample('lvl2',90,0x80,3);
restore('fuse');
console.log('GB24 FUSE pre pos3='+JSON.stringify(pos()[3])+' row11walls='+[0,1,2,3].map(c=>hex4(rw(0x1c180+11*0x80+c*2))).join(','));
const pressStartF=frame;
runPad(30,0x100,3);
let bc=-1;
for(let c=0;c<4;c++){ if(rw(0x1c180+11*0x80+c*2)===0x0043){ bc=c; break; } }
console.log('GB24 FUSE placed bombcell col='+bc+' row11walls='+[0,1,2,3].map(c=>hex4(rw(0x1c180+11*0x80+c*2))).join(','));
let fuseF=-1;
if(bc>=0){
  const cell=0x1c180+11*0x80+bc*2;
  for(let i=0;i<500;i++){
    run(1);
    const w=rw(cell);
    if(w!==0x0043){ fuseF=i+30; console.log('GB24 FUSE blast at press+'+fuseF+'f (postpress+'+i+') wall='+hex4(w)+' pos3='+JSON.stringify(pos()[3])); break; }
  }
}
console.log('GB24 FUSE result framesFromPress='+fuseF+' POKEV='+POKEV);
restore('final');
for(let s=0;s<4;s++) console.log('GB24 STRUCT-FINAL',seatStruct(s));
console.log('GB24 DONE POKEV='+POKEV);
process.exit(0);
