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
tap(0x80);tap(0x80); // MODE: STOCK->FIXED->MAP
tap(0x20);tap(0x20);tap(0x20);tap(0x20); // prow5 0->4 SLOT BR
tap(0x80);tap(0x80); // SLOT BR: punch(2)->kick(3)->heart(4)
console.log('PRIZE dbg9 mode='+((ex.bb_menu_dbg9()>>>17)&3)+' fixed='+((ex.bb_menu_dbg9()>>>19)&7)+' (want mode=2 MAP)');
shot('gb22-pg5');
for(let i=0;i<8&&ex.bb_menu_page()!==0;i++) tap(0x800);
check(ex.bb_menu_page()===0,'expected PG0 page='+ex.bb_menu_page());

// start round
tap(8);run(350);tap(8);run(300);
for(let i=0;i<8&&(!pos().every(Boolean)||!(ex.bb_menu_dbg9()&4096));i++)run(60);
console.log('LIVE f='+frame,'pos='+JSON.stringify(pos()),'seats='+seats().join(','),'t12='+t12());
check(pos().every(Boolean)&&(ex.bb_menu_dbg9()&4096),'expected 4 bombers live');
shot('live');
for(let s=0;s<4;s++) console.log('STRUCT',seatStruct(s));



// gb22 tail: verify prize customization (head sets PG5 MODE=MAP SLOT BR=HEART).
// Flow: suicide round -> roulette (natural BR=2, expect MAP rewrite to 4 via slotMap[2]=4) -> nav -> M2 roundstart (expect f0f3=1).
function hubPresent(){ return oamEntries().some(e=>e.x===120&&e.y===84); }
function hiSlot(){
  const es=oamEntries();
  const L=[['T',120,84,0],['TR',150,101,2],['BR',150,141,4],['B',120,157,6],['BL',91,141,8],['TL',91,101,10]];
  for(const [n,x,y,t] of L){ const e=es.find(e=>e.x===x&&e.y===y&&e.tile===t); if(e&&e.attr===0) return n; }
  return '-';
}
console.log('GB22 start dbg9mode='+((ex.bb_menu_dbg9()>>>17)&3)+' fixed='+((ex.bb_menu_dbg9()>>>19)&7)+' latch='+((ex.bb_menu_dbg9()>>>22)&7));
let stage=0; const at=[100,550,1000];
const t1=frame;
let rondeOk=false;
while(frame-t1<25000){
  run(25);
  const rel=frame-t1;
  if(stage<3 && rel>=at[stage]){ console.log('GB22 SUICIDE slot'+stage+' rel='+rel); runPad(30,0x100,stage); stage++; }
  const alive=pos().filter(Boolean).length;
  if(stage>=3 && alive===1 && pos()[3]){ run(100); if(pos().filter(Boolean).length===1 && pos()[3]){ rondeOk=true; break; } }
  if(alive===0){ run(100); if(pos().filter(Boolean).length===0){ const w=rw(0x5c3e); console.log('GB22 ALLDEAD win='+hex4(w)+' sb='+rb(0x1cad)); rondeOk=(w===3); break; } }
}
console.log('GB22 roundWin='+rondeOk+' prizeByteNow='+rb(0x1cb1)+' dbgLatch='+((ex.bb_menu_dbg9()>>>22)&7));
// roulette watch
let seen=false, rstart=-1, hubAbsent=0, stopLogged=false;
const lateHi=new Set();
const t0=frame;
while(frame-t0<30000){
  run(5);
  const rel=frame-t0;
  const hub=hubPresent();
  if(hub && !seen){ seen=true; rstart=rel; console.log('GB22 ROULETTE-START rel='+rel+' prizeByte='+rb(0x1cb1)); }
  if(seen){
    const rrel=rel-rstart;
    const h=hiSlot();
    if(rrel>750 && h!=='-') lateHi.add(h);
    if(!stopLogged && rb(0x1cb1)!==0xff){ stopLogged=true; console.log('GB22 STOPWRITE-SEEN prizeByte='+rb(0x1cb1)+' latch='+((ex.bb_menu_dbg9()>>>22)&7)+' lateHi='+[...lateHi].join(',')); }
    if(!hub){ if(++hubAbsent>=20){ console.log('GB22 ROULETTE-END dur='+(rel-rstart)+' prizeByte='+rb(0x1cb1)+' latch='+((ex.bb_menu_dbg9()>>>22)&7)+' lateHi='+[...lateHi].join(',')); break; } }
    else hubAbsent=0;
  }
}
console.log('GB22 rouletteSeen='+seen+' prizeByteFinal='+rb(0x1cb1)+' dbgMode='+((ex.bb_menu_dbg9()>>>17)&3)+' dbgFixed='+((ex.bb_menu_dbg9()>>>19)&7)+' dbgLatch='+((ex.bb_menu_dbg9()>>>22)&7)+' word1caf='+hex4(rw(0x1caf)));
shot('gb22-roulette-end');
// nav to next round
let live=false;
for(let i=0;i<16 && !live;i++){
  const btn=(i%3===2)?0x100:0x08;
  runPad(15,btn,3);
  for(let k=0;k<28;k++) run(25);
  const n=pos().filter(Boolean).length;
  console.log('GB22 NAV'+i+' posN='+n+' livebit='+!!(ex.bb_menu_dbg9()&4096)+' prizeByte='+rb(0x1cb1));
  if(n===4 && (ex.bb_menu_dbg9()&4096)) live=true;
}
console.log('GB22 NAV-LIVE='+live);
run(120);
console.log('GB22 M2ROUND struct3='+seatStruct(3)+' f0f3='+rb(0x80e0+0x300+0xf)+' (want f0f3=1 HEART armed)');
shot('gb22-m2');
console.log('GB22 DONE');
process.exit(0);
