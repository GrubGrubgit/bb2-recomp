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
for(let i=0;i<8&&ex.bb_menu_page()!==5;i++) tap(0x800);
check(ex.bb_menu_page()===5,'expected PG5 page='+ex.bb_menu_page());
tap(0x80);tap(0x80);tap(0x80);tap(0x80);tap(0x80); // MODE=5 EACH
for(let k=0;k<2;k++){ runPad(6,0x80,1); run(25); } // P2 pick 1->3 KICK
runPad(6,0x40,2); run(25); // P3 pick 2->1 SPEEDUP
for(let k=0;k<3;k++){ runPad(6,0x80,3); run(25); } // P4 pick 3->0 BOMBUP
console.log('GB32CFG e mode='+((ex.bb_menu_dbg9()>>>17)&7)+' (want 5)');
shot('gb32cfg');
for(let i=0;i<8&&ex.bb_menu_page()!==0;i++) tap(0x800); // PG1->...->PG0 (6 pages)
check(ex.bb_menu_page()===0,'expected PG0 page='+ex.bb_menu_page());

// start round
tap(8);run(350);tap(8);run(300);
for(let i=0;i<8&&(!pos().every(Boolean)||!(ex.bb_menu_dbg9()&4096));i++)run(60);
console.log('LIVE f='+frame,'pos='+JSON.stringify(pos()),'seats='+seats().join(','),'t12='+t12());
check(pos().every(Boolean)&&(ex.bb_menu_dbg9()&4096),'expected 4 bombers live');
shot('live');
for(let s=0;s<4;s++) console.log('STRUCT',seatStruct(s));



// gb32 tail: PG5v2 mode verification. Env: EXPECT, DRIVE_SEAT (-1 none), ROUND2 (1 = kill slots, check round2).
function wb(a,v){ ex.bb_dbg_wram_set(a,v); }
function hubPresent(){ return oamEntries().some(e=>e.x===120&&e.y===84); }
const EXPECT = process.env.EXPECT||'randsame';
const DRIVE_SEAT = parseInt(process.env.DRIVE_SEAT||'-1',10);
const ROUND2 = parseInt(process.env.ROUND2||'0',10);
const dbg = ex.bb_menu_dbg9()>>>0;
console.log('GB32 start EXPECT='+EXPECT+' mode='+((dbg>>17)&7)+' fixed='+((dbg>>20)&7)+' kind='+((dbg>>26)&1)+' cycle='+((dbg>>27)&1)+' gbom='+rb(0x1cab));
const liveF=frame;
let stage=0; const suicideAt=[100,550,1000];
let wheelSeen=false;
while(frame-liveF<25000 && rb(0x1cad)!==1){
  run(25);
  const rel=frame-liveF;
  if(stage<3 && rel>=suicideAt[stage]){ console.log('GB32 SUICIDE slot'+stage+' rel='+rel); runPad(30,0x100,stage); stage++; }
}
console.log('GB32 SCOREBOARD rel='+(frame-liveF));
// nav to next match live, watching for wheel hub (suppression check)
let roundLive=false;
for(let i=0;i<24 && !roundLive;i++){
  const btn=(i%3===2)?0x100:0x08;
  runPad(15,btn,3);
  for(let k=0;k<28;k++){ run(5); if(hubPresent()) wheelSeen=true; }
  const n=pos().filter(Boolean).length;
  if(n===4 && (ex.bb_menu_dbg9()&4096)) roundLive=true;
}
console.log('GB32 NAV-LIVE='+roundLive+' wheelSeen='+wheelSeen+' gbom='+rb(0x1cab));
function sig(s){ const b=0x80e0+s*0x100; return [rb(b+1),rb(b+0x11),rb(b),rb(b+0x10),rb(b+0x1e),rb(b+0x1f),rb(b+0x0f)].join(','); }
const DEF='1,1,1,1,0,0,0';
for(let s=0;s<4;s++) console.log('GB32 STRUCT',seatStruct(s),'sig='+sig(s));
function driveEast(seat,label){
  const p0=pos()[seat];
  if(!p0){ console.log('GB32 DRIVE '+label+' NO-POS'); return -1; }
  pads[seat]=0x80;
  let r56=-1;
  for(let i=1;i<=140;i++){
    run(1);
    const p=pos()[seat];
    if(!p) break;
    if(p[0]>=56){ r56=i; break; }
  }
  pads[seat]=0;
  console.log('GB32 DRIVE '+label+' seat='+seat+' from='+p0+' reach56f='+r56);
  return r56;
}
let driveR=-1;
if(DRIVE_SEAT>=0){ run(40); driveR=driveEast(DRIVE_SEAT,'r1'); run(40); }
let verdict=false, detail='';
const sigs=[0,1,2,3].map(sig);
if(EXPECT==='fixedheart'){
  verdict = !wheelSeen && sigs[3]==='1,1,1,1,0,0,1' && sigs[0]===DEF && sigs[1]===DEF && sigs[2]===DEF;
  detail='wheelSeen='+wheelSeen+' sig3='+sigs[3];
} else if(EXPECT==='randsame'){
  verdict = sigs.every(x=>x===sigs[0]) && sigs[0]!==DEF && !wheelSeen;
  detail='sig='+sigs[0]+' wheelSeen='+wheelSeen;
} else if(EXPECT==='randdiff'){
  verdict = new Set(sigs).size===4 && sigs.every(x=>x!==DEF) && !wheelSeen;
  detail='sigs='+sigs.join(' | ')+' wheelSeen='+wheelSeen;
} else if(EXPECT==='p1slow'){
  verdict = sigs.every(x=>x==='1,1,0,0,0,0,0') && driveR>45 && !wheelSeen;
  detail='sig0='+sigs[0]+' driveR='+driveR+' wheelSeen='+wheelSeen;
} else if(EXPECT==='each'){
  verdict = sigs[0]==='2,2,1,1,0,0,0' && sigs[1]==='1,1,1,1,0,1,0' && sigs[2]==='1,1,2,2,0,0,0' && sigs[3]==='2,2,1,1,0,0,0' && !wheelSeen;
  detail='sigs='+sigs.join(' | ')+' wheelSeen='+wheelSeen;
}
console.log('GB32 VERDICT '+EXPECT+'='+verdict+' '+detail);
if(ROUND2){
  for(const s of [0,1,2]){ runPad(30,0x100,s); run(220); }
  let r2=false;
  for(let i=0;i<200 && !r2;i++){ run(25); const p=pos(); if(p[3] && p.filter(Boolean).length===1) break; }
  for(let i=0;i<240 && !r2;i++){ run(25); if(pos().every(Boolean)) r2=true; }
  console.log('GB32 R2-LIVE='+r2);
  const sigs2=[0,1,2,3].map(sig);
  for(let s=0;s<4;s++) console.log('GB32 R2STRUCT',seatStruct(s),'sig='+sigs2[s]);
  const diffOk = new Set(sigs2).size===4;
  const changed = sigs2.join('|')!==sigs.join('|');
  console.log('GB32 R2VERDICT randdiffRound='+(diffOk&&changed)+' distinct='+diffOk+' changed='+changed+' sigs2='+sigs2.join(' | '));
}
console.log('GB32 DONE '+EXPECT);
process.exit(0);
