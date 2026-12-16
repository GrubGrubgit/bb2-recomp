import fs from "node:fs";
import vm from "node:vm";
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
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
if(ex.bb_boot(rp,romBuf.length)!==0)throw Error("boot failed");
function step(pad,n){ for(var i=0;i<n;i++){ ex.bb_set_pad(0,pad); ex.bb_set_pad(1,0); ex.bb_run_frame(); } }
function press(pad){ step(pad,15); step(0,150); }
function D(){ var v = ex.bb_menu_dbg9()>>>0; return "blk="+(v&15)+" itm="+((v>>4)&15)+" sud="+((v>>8)&15)+" live="+((v>>12)&1)+" wait="+((v>>13)&1)+" sqz="+((v>>14)&7); }
function oamLive(){ var n=0; for(var e=0;e<128;e++){ var w0=ex.bb_dbg_oam_word(e*2)&0xffff, w1=ex.bb_dbg_oam_word(e*2+1)&0xffff; if(w0===0&&w1===0) continue; var x=w0&0xff, y=(w0>>8)&0xff; if(x===255&&y===224) continue; n++; } return n; }
function pocket(){ var s=""; for(var r=0;r<5;r++){ for(var c=0;c<5;c++){ var a=0x1a0c0+r*0x40+c*2; s+=HX(ex.bb_dbg_wram_byte(a)&0xff,2); } s+="|"; } return s; }
function t12(){ return (ex.bb_dbg_wram_byte(0x5e12)&0xff)|((ex.bb_dbg_wram_byte(0x5e13)&0xff)<<8); }

import {createHash} from 'node:crypto';
import {join} from 'node:path';
const setupIdle=Number(process.env.BB_SETUP_IDLE||0);
if(!Number.isInteger(setupIdle)||setupIdle<0||setupIdle>1000)throw Error("invalid BB_SETUP_IDLE");
const stage=Number(process.argv[4]), out=process.argv[5], offset=Number(process.argv[6]||0);
if (!Number.isInteger(stage)||stage<0||stage>7||!out||!Number.isInteger(offset)||offset<0||offset>1000) throw Error('usage: node stock_arena_probe.mjs WASM ROM STAGE OUTPUT_DIR [idle frames]');
fs.mkdirSync(out,{recursive:true});
const rb=a=>ex.bb_dbg_wram_byte(a)&255;
const rw=a=>rb(a)|(rb(a+1)<<8);
const hex=x=>x.toString(16).padStart(4,'0');
const hash=x=>createHash('sha256').update(x).digest('hex').slice(0,16);
const seats=()=>Array.from({length:4},(_,i)=>rb(0x14050+i*2));
// Optional BB_TRACE=first-last:hexLo-hexHi (comma-separated); WRAM ranges are half-open.
const trace=(process.env.BB_TRACE||'').split(',').filter(Boolean).map(s=>{
 const m=/^(\d+)-(\d+):([0-9a-f]+)-([0-9a-f]+)$/i.exec(s);
 if(!m)throw Error('BB_TRACE expects first-last:hexLo-hexHi');
 const w=[+m[1],+m[2],parseInt(m[3],16),parseInt(m[4],16)];
 if(w[0]>w[1]||w[2]>=w[3]||w[3]>0x20000)throw Error('invalid BB_TRACE range');
 return w;
});
const traceFile=trace.length?fs.openSync(join(out,'access.tsv'),'w'):null;
function traceStart(f){
 const w=trace.find(w=>f>=w[0]&&f<=w[1]);
 if(w){ex.bb_wlog_clear();ex.bb_wlog_start(0,0,w[2],w[3]);}
 return w;
}
function traceEnd(f){
 ex.bb_wlog_stop();const n=ex.bb_wlog_len();
 if(n===8192)console.log('TRACE_RING_FULL',f);
 let text='';for(let i=0;i<n;i++)text += [f,ex.bb_wlog_kind(i),hex(ex.bb_wlog_off(i)),hex(ex.bb_wlog_val(i)),hex(ex.bb_wlog_pc(i))].join('\t')+'\n';
 fs.writeSync(traceFile,text);
}
let frame=0;
function run(n,pad=0,seat=0){for(let i=0;i<n;i++){for(let k=0;k<5;k++)ex.bb_set_pad(k,k===seat?pad:0);const w=traceStart(frame+1);ex.bb_run_frame();frame++;if(w)traceEnd(frame);arenaAfterFrame();}}
function tap(p){run(5,p);run(125);}
function check(ok,why){if(!ok)throw Error('f'+frame+' '+why);}
function shot(tag){const bytes=mem().subarray(ex.bb_video_ptr(),ex.bb_video_ptr()+256*224*4);const rgb=Buffer.alloc(256*224*3);for(let i=0,j=0;i<bytes.length;i+=4,j+=3){rgb[j]=bytes[i];rgb[j+1]=bytes[i+1];rgb[j+2]=bytes[i+2];}fs.writeFileSync(join(out,tag+'.ppm'),Buffer.concat([Buffer.from('P6\n256 224\n255\n'),rgb]));return hash(rgb);}
function grid(){const base=ex.bb_dbg_bg2map()&0x7fff;return Array.from({length:221},(_,i)=>{const r=Math.floor(i/17),c=i%17;return [rw(0x1a0c0+r*64+c*2),rw(0x1c180+r*128+c*2),ex.bb_dbg_vram_word(base+(r+3)*32+c)&65535];});}
function pos(){const out=[[],[],[],[]];for(let i=0;i<128;i++){const p=ex.bb_dbg_oam_word(i*2)&65535,a=ex.bb_dbg_oam_word(i*2+1)&65535;if(p===0xe0ff||!p||(a&0xf900)!==0x2000)continue;out[(a>>9)&3].push([p&255,p>>8]);}return out.map(a=>a.length?[Math.min(...a.map(p=>p[0])),Math.min(...a.map(p=>p[1]))]:null);}

// Drive the actual browser editor handlers and collision frame hook headlessly.
const custom=process.env.BB_CUSTOM_ARENA;
let arenaAfterFrame=()=>{};
function pool(){return Array.from({length:65},(_,i)=>rw(0x3c48+2*i));}
function poolInfo(){const p=pool();return {ordered:hash(JSON.stringify(p)),mix:hash(JSON.stringify(p.slice().sort((a,b)=>a-b))),spent:p.filter(v=>v===0).length,items:p.filter(v=>v>0&&v<0x8000).length,head:p.slice(0,4).map(hex),hist:Object.fromEntries([...new Set(p)].sort((a,b)=>a-b).map(v=>[hex(v),p.filter(x=>x===v).length])),end:hex(p[64])};}
function mapCell(){return grid()[2*17+4].map(hex).join('/');}
function applyEditor(){
 const nodes=Object.fromEntries(['netStartBtn','netStopBtn','netConnBtn','netListBtn','netCreateBtn','netJoinBtn','netLaunchBtn','arenaDumpBtn','arenaApplyBtn','arenaBox','arenaInfo'].map(id=>[id,{dataset:{},events:{},addEventListener(n,f){this.events[n]=f;}}]));
 const timers=[], box={document:{readyState:'complete',getElementById:id=>nodes[id]||null,addEventListener(n,f){if(n==='DOMContentLoaded')f();}},setInterval:f=>timers.push(f),setTimeout:f=>timers.push(f),localStorage:{getItem:()=>null},BB:{ex},BBFrameHooks:[]}; box.window=box;
 const base=new URL('www/',import.meta.url);
 for(const f of ['collision_packs.js','bb_net.js'])vm.runInNewContext(fs.readFileSync(new URL(f,base),'utf8'),box,{filename:f});
 box.BBNet.ex=ex;
 for(const f of timers.slice())f();
 nodes.arenaDumpBtn.events.click();
 const original=nodes.arenaBox.value, before=grid();
 check(typeof original==='string', 'Dump failed: '+nodes.arenaInfo.textContent);
 nodes.arenaApplyBtn.events.click();
 check(JSON.stringify(grid())===JSON.stringify(before),'no-op Dump/Apply changed staging, collision or BG2');
 check(nodes.arenaInfo.textContent==='no changes','expected no changes: '+nodes.arenaInfo.textContent);
 arenaAfterFrame=()=>{for(const hook of box.BBFrameHooks)hook();};
 run(2);
 check(JSON.stringify(grid())===JSON.stringify(before),'no-op changed the arena after two frames');
 console.log('EDITOR_NOOP',stage,hash(JSON.stringify(before)));
 if(custom==='noop')return;
 const rows=original.split('\n').map(s=>s.split(' '));
 check(rows[2][4]==='02','expected stock soft block at (2,4)');
 rows[2][4]='20';
 rows[2][5]='xx';nodes.arenaBox.value=rows.map(r=>r.join(' ')).join('\n');
 nodes.arenaApplyBtn.events.click();
 check(JSON.stringify(grid())===JSON.stringify(before),'malformed grid partially applied');
 rows[2][5]=original.split('\n')[2].split(' ')[5];
 nodes.arenaBox.value=rows.map(r=>r.join(' ')).join('\n');
 nodes.arenaApplyBtn.events.click();
 console.log('EDITOR',nodes.arenaInfo.textContent);
 check(grid().every((v,i)=>i===38 ? v[0]===0x1820&&v[1]===0 : v.every((w,j)=>w===before[i][j])), 'one-cell edit changed other cells or failed');
 nodes.arenaApplyBtn.events.click();
 check(rw(0x1c288)===0,'repeat Apply dropped the edit');
}
run(950);run(5,0x100);run(20);for(let i=0;i<120&&ex.bb_launcher_state()!==3;i++)run(20);run(150);
console.log('ENTRY',frame,ex.bb_launcher_state(),ex.bb_menu_takeover(),ex.bb_menu_myrow(),seats());
check(ex.bb_menu_takeover(),'expected setup takeover');
for(let i=0;i<4&&ex.bb_menu_myrow()<4;i++)tap(0x20);
check(ex.bb_menu_myrow()===4,'expected BATTLE seat row');
for(let i=0;i<4;i++){if(seats()[i])tap(0x100); if(i<3)tap(0x80);}
check(seats().every(v=>v===0),'expected four human seats');
tap(0x20);check(ex.bb_menu_myrow()===5,'stage row');
for(let i=0;i<8&&(rb(0x1ccd)&7)!==stage;i++)tap(0x80);
check((rb(0x1ccd)&7)===stage,'wrong displayed stage latch');
console.log('SETUP',JSON.stringify({stage,frame,seats:seats(),image:shot('setup')}));
const drops=process.env.BB_DROPS;
if (drops) {
 const modes={stock:340,off:341,half:342,double:343,weighted:360,fireOnly:339,speedOff:276,fullOff:84,speedDouble:404,fullDouble:596};
 check(Object.hasOwn(modes,drops),'invalid BB_DROPS mode');
 tap(0x400);check(ex.bb_menu_page()===4,'L should wrap to PG4');
 if(drops==='off'||drops==='half'||drops==='double'||drops==='fireOnly') {
   if(drops==='off')tap(0x80);
   if(drops==='half'){tap(0x80);tap(0x80);}
   if(drops==='double'||drops==='fireOnly')tap(0x40);
 }
 if(drops==='weighted'||drops==='fireOnly') {
   tap(0x20);tap(drops==='weighted'?0x80:0x40);
   if(drops==='weighted'){tap(0x20);tap(0x80);}
 }
 if(['speedOff','speedDouble','fullOff','fullDouble'].includes(drops)){
   const speed=drops.startsWith('speed');
   if(speed){tap(0x20);tap(0x20);tap(0x20);}else tap(0x10);
   tap(drops.endsWith('Off')?0x40:0x80);
 }
 check(ex.bb_menu_drop_settings()===modes[drops],'wrong DROPS settings');
 shot('drops');
 tap(0x800);check(ex.bb_menu_page()===0&&ex.bb_menu_myrow()===5,'R should restore PG0 stage cursor');
}
run(setupIdle);tap(8);run(350);tap(8);run(300+offset);
shot('first-live-check');
for(let i=0;i<8&&(!pos().every(Boolean)||!(ex.bb_menu_dbg9()&4096));i++){run(60);shot('wait-'+frame);}
console.log('LIVE',JSON.stringify({positions:pos(),sprites:oamLive(),rules:D()}));
check(pos().every(Boolean)&&(ex.bb_menu_dbg9()&4096),'expected four visible human seats and a live round');
const sample=(process.env.BB_SAMPLE||'').split(',').filter(Boolean).map(s=>parseInt(s,16));
if(sample.some(a=>!Number.isInteger(a)||a<0||a>0x1fffe))throw Error("invalid BB_SAMPLE offset");
const sampleState=()=>sample.map(a=>hex(rw(a)));
const initialPool=poolInfo();
console.log('NATIVE_POOL',frame,JSON.stringify(initialPool));
if(drops){
 const reference=process.env.BB_STOCK_REFERENCE;
 check(stage===0||reference,'set BB_STOCK_REFERENCE to a stock probe log for this arena');
 let stockPool;
 if(reference){
  const lines=fs.readFileSync(reference,'utf8').split('\n');
  const setup=lines.find(l=>l.startsWith('SETUP '));
  const arena=lines.find(l=>l.startsWith('ARENA '));
  const poolLine=lines.find(l=>l.startsWith('NATIVE_POOL '));
  check(setup&&arena&&poolLine&&!lines.some(l=>l.startsWith('Error:')),'incomplete stock probe log');
  check(JSON.parse(setup.slice(6)).stage===stage&&JSON.parse(arena.slice(6)).selection===stage,'stock probe arena mismatch');
  stockPool=JSON.parse(poolLine.slice(poolLine.indexOf('{')));
  check(stockPool.spent===0&&stockPool.end==='ffff','invalid stock reference queue');
  if(drops==='stock')check(initialPool.mix===stockPool.mix,'stock queue mix changed');
  check(Object.keys(initialPool.hist).every(v=>v==='8000'||Object.hasOwn(stockPool.hist,v)),'drop mode introduced a nonstock item');
 }
 const n=stockPool?.items??25;
 check(initialPool.items===({off:0,half:Math.ceil(n/2),double:Math.min(64,n*2),fireOnly:Math.min(64,n*2)}[drops]??n),'wrong drop count');
 check(initialPool.spent===0&&initialPool.end==='ffff','invalid fresh queue');
 if(drops==='fireOnly')check(!initialPool.hist['1600']&&initialPool.hist['1602']>0,'bad item eligibility');

 if(drops==='speedOff')check(!initialPool.hist['1622'],'Speed Up still eligible');
 if(drops==='fullOff')check(stockPool?.hist['1606']&&!initialPool.hist['1606'],'Full Fire OFF needs an arena with stock Full Fire');
 if(drops==='speedDouble')check(initialPool.hist['1622']>5,'Speed Up weight did not increase its stock Arena 1 count');
 if(drops==='fullDouble')check(stockPool?.hist['1606']&&initialPool.hist['1606']>stockPool.hist['1606'],'Full Fire weight did not increase its stock count');
 const cap=ex.bb_net_need(), ptr=ex.malloc(cap), sz=ex.bb_net_save(ptr,cap);
 check(sz>0,'drop settings snapshot save');
 const before=ex.bb_menu_drop_settings();
 ex.bb_menu_drop_settings_restore(before===340?341:340);
 check(ex.bb_net_load(ptr,sz)===1&&ex.bb_menu_drop_settings()===before,'drop settings snapshot restore');
 check(poolInfo().ordered===initialPool.ordered,'drop queue changed on restore');
 const prefix=mem().subarray(ptr,ptr+8);
 check(prefix[4]===2&&prefix[5]===(before&255)&&prefix[6]===(before>>8),'wrong drop snapshot header');
 prefix[6]=255;
 check(ex.bb_net_load(ptr,sz)===0&&ex.bb_menu_drop_settings()===before,'accepted invalid drop bits');
 prefix[4]=1;prefix[5]=21;prefix[6]=0;
 check(ex.bb_net_load(ptr,sz)===1&&ex.bb_menu_drop_settings()===341,'legacy drop weights did not default to 1X');
 ex.bb_menu_drop_settings_restore(before);
 ex.free(ptr);
}
if(custom){check(custom==="noop" || (stage===0 && ["edit","stock"].includes(custom)),"BB_CUSTOM_ARENA expects noop on any stage, or edit/stock on stage 0");console.log("POOL_BEFORE",frame,JSON.stringify(initialPool),mapCell());if(custom!=="stock")applyEditor();const after=poolInfo();check(after.ordered===initialPool.ordered,"editor changed pool");console.log("POOL_AFTER_APPLY",frame,JSON.stringify(after),mapCell());}
const init=grid();
if(sample.length)console.log('MEM',frame,JSON.stringify(sampleState()));
console.log('ARENA',JSON.stringify({stage,frame,offset,setupIdle,selection:rb(0x1ccd)&7,positions:pos(),defaults:D(),image:shot('arena'),map:hash(JSON.stringify(init))}));
for(let r=0;r<13;r++)console.log(r,init.slice(r*17,r*17+17).map(a=>a.map(hex).join('/')).join(' '));
// Optional explicit input segments seat:mask(hex):frames, with event telemetry.
let last=init,lastCount=rb(0x80f1),lastSample=sampleState();
for(const segment of process.argv.slice(7)){
 const [seat,mask,n]=segment.split(':');
 for(let i=0;i<Number(n);i++){
  run(1,parseInt(mask,16),Number(seat));
  const cur=grid();
  for(let j=0;j<cur.length;j++)if(cur[j].some((v,k)=>v!==last[j][k]))console.log('CELL',frame,Math.floor(j/17),j%17,last[j].map(hex).join('/'),cur[j].map(hex).join('/'));
  const count=rb(0x80f1);if(count!==lastCount)console.log('P1_BOMBS',frame,lastCount,count);
  const values=sampleState();if(values.some((v,k)=>v!==lastSample[k]))console.log('MEM',frame,JSON.stringify(values));
  last=cur;lastCount=count;lastSample=values;
 }
 console.log('INPUT',frame,segment,JSON.stringify(pos()),'oam',oamLive(),shot('f'+frame));
}

if (drops && stage===0 && process.argv.length>7) {
 const spent=poolInfo();
 console.log('DROPS_PLAY',frame,JSON.stringify(spent),JSON.stringify([grid()[22],grid()[38]]));
 check(spent.spent===2,'expected two native eligible breaks');
 if(drops==='off')check([22,38].every(i=>grid()[i][1]===0),'OFF break left a pickup');
}
if ((custom && custom!=="noop") || process.env.BB_DROPS_RESET==='1') {
 const spent=poolInfo();console.log('POOL_AFTER_CLEAR',frame,JSON.stringify(spent),mapCell());
 check(spent.spent===2,'expected two eligible clears before next round');
 if(custom==='edit'){const g=grid();check(g[3*17+4][0]===0x1600&&g[3*17+4][1]===0x44&&g[2*17+4][1]===0,'expected Bomb Up to move to farther block');}

 // Knock out the other three humans at their spawns, leaving P1 in cover.
 for(let seat=1;seat<=3;seat++){run(8,0x100,seat);run(8);}
 let reset=false, players=false, last='';
 for(let i=0;i<145;i++){
  run(15);
  const p=poolInfo(), pp=pos();
  const key=[p.ordered,p.spent,pp.map(Boolean).join(''),mapCell()].join('|');
  if(key!==last){console.log('ROUND_WATCH',frame,JSON.stringify(p),mapCell(),JSON.stringify(pp),D());last=key;}
  if(p.spent===0&&p.items===initialPool.items&&p.end==='ffff')reset=true;
  if(reset&&pp.every(Boolean)&&(ex.bb_menu_dbg9()&4096)){players=true;break;}
 }
 check(reset&&players,'native round reset not observed');
 run(60);
 console.log('POOL_NEXT',frame,JSON.stringify(poolInfo()),mapCell(),JSON.stringify(pos()),shot('next-round'));
 check((custom!=='edit'||mapCell()==='1820/0000/1820'),'expected staging, collision and BG2 after rebuild');
 if(initialPool.items>0)check(poolInfo().ordered!==initialPool.ordered,'expected fresh queue order');
 if(!drops||drops==='stock'||drops==='off')check(poolInfo().mix===initialPool.mix,'unexpected next-round pool mix');
}


/* Battery 6: 160a passer/disease tests, 1628 pierce, second-placement persistence. */
const DROPBAT_LOG = process.env.DROPBAT_LOG || 'dropbat6.log';
function hlog(...a){ const s=a.join(' '); try{ fs.appendFileSync(DROPBAT_LOG, s+'\n'); }catch(e){} console.log(s); }
try {
  check(stage===0&&!custom&&!drops&&process.argv.length<=7,'drop battery6 needs Arena 1 stock setup');
  const blk=()=>Array.from({length:32},(_,i)=>rb(0x80e0+i));
  const blkDiff=(a,b)=>a.flatMap((v,j)=>v===b[j]?[]:[[hex(0x80e0+j),v,b[j]]]);
  const rootCap=ex.bb_net_need(), rootPtr=ex.malloc(rootCap);
  for(const [mask,n] of [[0x80,80],[0,8],[0x100,30],[0x40,75],[0x20,65]])run(n,mask);
  check(poolInfo().spent===0,'branched too late');
  const rootFrame=frame, rootSz=ex.bb_net_save(rootPtr,rootCap); check(rootSz>0,'root snapshot failure');
  const rootBlk=blk();
  function bombCells(){const g=grid();const out=[];for(let j=0;j<221;j++){const w=g[j][2];if(w>=0x500&&w<=0x5ff)out.push([Math.floor(j/17),j%17,hex(w)]);}return out;}
  function flameCells(){const g=grid();const out=[];for(let j=0;j<221;j++){if(g[j][1]===1)out.push([Math.floor(j/17),j%17]);}return out;}
  function placeBomb(label){
    run(6,0x80); run(25);
    for(let a=0;a<10;a++){
      const b=rb(0x80f1); const p=pos()[0];
      run(20,0x100); run(10);
      const cells=bombCells();
      if(rb(0x80f1)<b){ hlog(label,'PLACED','frame',frame,'pos',JSON.stringify(p),'cells',JSON.stringify(cells)); return {ok:true,px:p?p[0]:0,py:p?p[1]:0,frame,cells}; }
      run(3,0x80); run(20); run(6,0x40); run(20);
    }
    hlog(label,'PLACE_FAIL',frame,JSON.stringify(pos()[0])); return {ok:false};
  }
  function stepTo(label,target,mask){
    for(let i=0;i<60;i++){ run(1,mask); const p=pos()[0]; if(!p)return false; if(mask===0x80&&p[0]>=target)return true; if(mask===0x40&&p[0]<=target)return true; if(mask===0x20&&p[1]>=target)return true; if(mask===0x10&&p[1]<=target)return true; }
    hlog(label,'STEP_TIMEOUT',frame,JSON.stringify(pos()[0])); return false;
  }
  function collectSingle(code){
    check(ex.bb_net_load(rootPtr,rootSz)===1,'restore root'); frame=rootFrame;
    for(const [i,value] of [[0,0x8000],[1,code]]){ex.bb_dbg_wram_set(0x3c48+i*2,value&255);ex.bb_dbg_wram_set(0x3c49+i*2,value>>8);}
    run(5,0x20); run(120);
    if(code!==0x8000)check(grid()[22][0]===code&&grid()[22][1]===0x44,'drop missing '+hex(code));
    run(75,0x10); run(25,0x80);
    let picked=false;
    for(let i=0;i<40;i++){ run(1,0x80); if(code===0x8000){const p=pos()[0]; if(p&&p[0]>=80){picked=true;break;}} else if(grid()[22][1]===0){picked=true;break;} }
    check(picked,'pickup missing '+hex(code));
    run(10);
    return blk();
  }
  const sCap=ex.bb_net_need(), sPtr=ex.malloc(sCap);
  function saveS(){ const sSz=ex.bb_net_save(sPtr,sCap); check(sSz>0,'snap'); return {sz:sSz,frame,blk:blk()}; }
  function restoreS(s){ check(ex.bb_net_load(sPtr,s.sz)===1,'restore S'); frame=s.frame; }
  function cellAtPlayer(){ const p=pos()[0]; if(!p)return 'dead'; const c=Math.round((p[0]-8)/16),r=Math.round((p[1]-8)/16); if(c<0||c>16||r<0||r>12)return 'oob'; return r+','+c+'='+grid()[r*17+c].map(hex).join('/'); }
  function reachMeasure(label){
    // assumes bomb just placed; retreat west (px-31 rel) then south, measure flame.
    const p0=pos()[0]; if(!p0)return null;
    stepTo(label,p0[0]-31,0x40); run(5);
    const py0=pos()[0][1];
    stepTo(label,py0+16,0x20); run(10);
    let refill=null,flameFirst=null; const flameSet=new Set();
    for(let i=0;i<420;i++){
      run(1);
      if(refill===null&&rb(0x80f1)>=1)refill=frame;
      const fl=flameCells();
      if(fl.length&&flameFirst===null)flameFirst=frame;
      for(const c of fl)flameSet.add(c[0]+','+c[1]);
      if(refill!==null&&frame>refill+100)break;
    }
    run(20);
    const g=grid();
    const res={refill,flameFirst,flameCells:[...flameSet].sort(),alive:pos()[0]!==null,fe:rb(0x80fe),e7:rb(0x80e7),e8:rb(0x80e8),f3:rb(0x80f3),e2:rb(0x80e2),post_1_7:g[1*17+7].map(hex).join('/'),post_1_8:g[1*17+8].map(hex).join('/')};
    hlog(label,'RESULT',JSON.stringify(res));
    return res;
  }
  function returnToItemCell(label){
    stepTo(label,24,0x10); run(5);
    stepTo(label,71,0x80); run(10);
  }

  // A: 160a passer/disease/control-direction tests.
  { const postBlk=collectSingle(0x160a); const s=saveS();
    hlog('CODE160a','blkDiff',JSON.stringify(blkDiff(rootBlk,postBlk)));
    // BlockPass: hold south into soft (2,5) from item cell.
    restoreS(s);
    { const p0=pos()[0]; run(40,0x20);
      hlog('BLOCKPASS160a','from',JSON.stringify(p0),'to',JSON.stringify(pos()[0]),'cell',cellAtPlayer()); }
    // BombPass: place, step west off to col4, walk east through bomb cell.
    restoreS(s);
    { const pl=placeBomb('BOMBPASS160a');
      if(pl.ok){
        stepTo('BOMBPASS160a',64,0x40); run(5);
        hlog('BOMBPASS160a','OFF','pos',JSON.stringify(pos()[0]),'cells',JSON.stringify(bombCells()));
        let maxX=pos()[0]?pos()[0][0]:0;
        for(let i=0;i<70;i++){ run(1,0x80); const p=pos()[0]; if(p&&p[0]>maxX)maxX=p[0]; }
        hlog('BOMBPASS160a','RESULT','maxX',maxX,'pos',JSON.stringify(pos()[0]),'cells',JSON.stringify(bombCells()),'(pass if maxX>=96)');
      } }
    // Direction/speed: hold east 20f, hold west 20f (fresh branches).
    for(const [nm,mk] of [['EAST',0x80],['WEST',0x40]]){
      restoreS(s);
      const p0=pos()[0]; run(20,mk); const p1=pos()[0];
      hlog('DIR160a',nm,'from',JSON.stringify(p0),'to',JSON.stringify(p1),'dx',p0&&p1?p1[0]-p0[0]:null);
    }
  }
  { // Control direction measure (no item) for comparison.
    const postBlk=collectSingle(0x8000); const s=saveS();
    restoreS(s);
    const p0=pos()[0]; run(20,0x80); const p1=pos()[0];
    hlog('DIRCTRL','EAST','from',JSON.stringify(p0),'to',JSON.stringify(p1),'dx',p0&&p1?p1[0]-p0[0]:null);
  }
  // B: 1628 pierce test — bomb at (1,6), east (1,7)=soft,(1,8)=floor.
  { const postBlk=collectSingle(0x1628); const s=saveS();
    hlog('CODE1628','blkDiff',JSON.stringify(blkDiff(rootBlk,postBlk)));
    restoreS(s);
    stepTo('PIERCE1628',81,0x80); run(5);
    const pl=placeBomb('PIERCE1628');
    if(pl.ok){
      hlog('PIERCE1628','bombCell',JSON.stringify(pl.cells[0]));
      reachMeasure('PIERCE1628');
    } }
  // C: persistence — place twice (1628, 162a, 1626+punch2).
  for(const code of [0x1628,0x162a,0x1626]){
    const tag=hex(code); const postBlk=collectSingle(code); const s=saveS();
    hlog('CODE',tag,'blkDiff',JSON.stringify(blkDiff(rootBlk,postBlk)));
    restoreS(s);
    const pl1=placeBomb('PERSIST1_'+tag);
    if(pl1.ok){
      hlog('PERSIST1_'+tag,'bombCell',JSON.stringify(pl1.cells[0]));
      reachMeasure('PERSIST1_'+tag);
      returnToItemCell('RETURN_'+tag);
      hlog('RETURN_'+tag,'pos',JSON.stringify(pos()[0]));
      const pl2=placeBomb('PERSIST2_'+tag);
      if(pl2.ok){
        hlog('PERSIST2_'+tag,'bombCell',JSON.stringify(pl2.cells[0]));
        if(code===0x1626){
          // punch bomb2 with A from west adjacency
          const cells=bombCells(); const bc=cells[0]||pl2.cells[0];
          stepTo('PUNCH2_1626',8+16*bc[1]-14,0x40); run(2,0x80); run(3);
          const base=JSON.stringify(bombCells().map(c=>c[0]+','+c[1]));
          run(15,0x100);
          let last=base;
          for(let i=0;i<80;i++){ run(1); const c=JSON.stringify(bombCells().map(c=>c[0]+','+c[1])); if(c!==last)last=c; }
          hlog('PUNCH2_1626','RESULT','base',base,'end',last,'moved',last!==base,'fe',rb(0x80fe));
        } else {
          reachMeasure('PERSIST2_'+tag);
        }
      }
    }
  }
  ex.free(sPtr); ex.free(rootPtr);
  hlog('DROPBAT6_DONE');
} catch(e) {
  hlog('DROPBAT6_ERROR', String(e && e.stack || e));
  process.exit(1);
}
