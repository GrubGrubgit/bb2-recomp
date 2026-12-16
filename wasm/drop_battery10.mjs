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




/* Battery 10: 160a/Skull clean prompt-collection tests. Reuses battery7/9 head+setup. */
const DROPBAT_LOG = process.env.DROPBAT_LOG || 'dropbat10.log';
function hlog(...a){ const s=a.join(' '); try{ fs.appendFileSync(DROPBAT_LOG, s+'\n'); }catch(e){} console.log(s); }
try {
  check(stage===0&&!custom&&!drops&&process.argv.length<=7,'drop battery10 needs Arena 1 stock setup');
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
    for(let i=0;i<200;i++){ run(1,mask); const p=pos()[0]; if(!p)return false; if(mask===0x80&&p[0]>=target)return true; if(mask===0x40&&p[0]<=target)return true; if(mask===0x20&&p[1]>=target)return true; if(mask===0x10&&p[1]<=target)return true; }
    hlog(label,'STEP_TIMEOUT',frame,JSON.stringify(pos()[0])); return false;
  }
  function seedSlots(vals){
    check(ex.bb_net_load(rootPtr,rootSz)===1,'restore root'); frame=rootFrame;
    vals.forEach(([i,value])=>{ex.bb_dbg_wram_set(0x3c48+i*2,value&255);ex.bb_dbg_wram_set(0x3c49+i*2,value>>8);});
  }
  function collectFirst(code){
    run(5,0x20); run(120);
    check(grid()[22][0]===code&&grid()[22][1]===0x44,'drop missing '+hex(code));
    run(75,0x10); run(25,0x80);
    let picked=false;
    for(let i=0;i<40;i++){ run(1,0x80); if(grid()[22][1]===0){picked=true;break;} }
    check(picked,'pickup missing '+hex(code));
    run(5);
    return blk();
  }
  function findItemCell(code){
    const g=grid();
    for(let j=0;j<221;j++) if(g[j][0]===code&&g[j][1]===0x44) return j;
    return -1;
  }
  function collectAtPrompt(code,label){
    let idx=findItemCell(code);
    if(idx<0){ hlog(label,'COLLECT_NOT_FOUND','code',hex(code)); return null; }
    hlog(label,'ITEM_CELL','idx',idx,'r',Math.floor(idx/17),'c',idx%17);
    let ty=8+16*Math.floor(idx/17);
    const p0=pos()[0]; if(!p0)return null;
    if(p0[1]<ty)stepTo(label,ty,0x20); else if(p0[1]>ty)stepTo(label,ty,0x10);
    idx=findItemCell(code); if(idx<0){ run(5); return blk(); }
    let tx=8+16*(idx%17); ty=8+16*Math.floor(idx/17);
    const p1=pos()[0];
    if(p1&&p1[0]<tx)stepTo(label,tx,0x80); else if(p1&&p1[0]>tx)stepTo(label,tx,0x40);
    for(let i=0;i<300;i++){
      if(findItemCell(code)<0){ run(3); return blk(); }
      const p=pos()[0]; if(!p)return null;
      let m=0;
      if(p[0]<tx-3)m|=0x80; else if(p[0]>tx+3)m|=0x40;
      if(p[1]<ty-3)m|=0x20; else if(p[1]>ty+3)m|=0x10;
      run(1,m);
    }
    hlog(label,'COLLECT_TIMEOUT','code',hex(code),'pos',JSON.stringify(pos()[0]));
    return null;
  }
  function retreatSafe(px){
    const py0=pos()[0]?pos()[0][1]:0;
    stepTo('RETREAT',px-47,0x40); run(5);
    stepTo('RETREAT',py0+47,0x20); run(10);
  }
  function watchShort(label,placeFrame){
    let refill=null,flameFirst=null; const snaps={};
    for(let i=0;i<300;i++){
      run(1);
      if(refill===null&&rb(0x80f1)>=1)refill=frame;
      const fl=flameCells();
      if(fl.length&&flameFirst===null){ flameFirst=frame; snaps.atFirst=fl.map(c=>c[0]+','+c[1]).sort(); }
      if(flameFirst!==null&&frame===flameFirst+10)snaps.plus10=fl.map(c=>c[0]+','+c[1]).sort();
      if(flameFirst!==null&&frame===flameFirst+20)snaps.plus20=fl.map(c=>c[0]+','+c[1]).sort();
      if(refill!==null&&frame>refill+30)break;
    }
    const res={placeFrame,refill,fuse:refill===null?null:refill-placeFrame,flameFirst,snaps,alive:pos()[0]!==null,e2:rb(0x80e2),f2:rb(0x80f2),f5:rb(0x80f5),e9:rb(0x80e9)};
    hlog(label,'RESULT',JSON.stringify(res));
    return res;
  }
  function revealNext(code,label){
    const pl=placeBomb(label);
    if(!pl.ok){ hlog(label,'REVEAL_PLACE_FAIL'); return null; }
    retreatSafe(pl.px);
    watchShort(label+'_BLAST',pl.frame);
    if(!pos()[0]){ hlog(label,'REVEAL_DEAD'); return null; }
    const aft=collectAtPrompt(code,label);
    if(!aft){ hlog(label,'REVEAL_COLLECT_FAIL','code',hex(code)); return null; }
    return aft;
  }
  function reachTest(label){
    const p=pos()[0]; if(!p){hlog(label,'REACH_DEAD');return;}
    if(p[0]<88)stepTo(label,88,0x80); else if(p[0]>88)stepTo(label,88,0x40);
    run(5);
    const pl=placeBomb(label);
    if(!pl.ok){ hlog(label,'REACH_PLACE_FAIL'); return; }
    hlog(label,'BOMBCELL',JSON.stringify(pl.cells[0]||null));
    retreatSafe(pl.px);
    watchShort(label,pl.frame);
  }
  function skullCellScan(label){
    const g=grid(); const hits=[];
    for(let j=0;j<221;j++) if(g[j][0]===0x160a) hits.push([Math.floor(j/17),j%17,hex(g[j][1])]);
    hlog(label,'SKULL_CELLS',JSON.stringify(hits));
  }
  function branch2(name,codeA,codeB,withReach){
    seedSlots([[0,0x8000],[1,codeA],[2,codeB]]);
    const aftA=collectFirst(codeA);
    hlog(name,'AFTER_A',hex(codeA),'diff',JSON.stringify(blkDiff(rootBlk,aftA)),'blk',aftA.map(hex).join(' '));
    const aftB=revealNext(codeB,name+'_R2');
    if(!aftB){ hlog(name,'ABORT_AT_B',hex(codeB)); return; }
    hlog(name,'AFTER_B',hex(codeB),'diffVsA',JSON.stringify(blkDiff(aftA,aftB)),'blk',aftB.map(hex).join(' '));
    skullCellScan(name);
    if(withReach)reachTest(name+'_REACH');
    hlog(name,'END','alive',pos()[0]!==null);
  }
  branch2('G_FIRE_SKULL',0x1602,0x160a,true);
  branch2('H_FIRE_FIRE',0x1602,0x1602,true);
  branch2('I_SKULL_FIRE',0x160a,0x1602,false);
  branch2('J_SKULL_BOMBUP',0x160a,0x1600,false);
  // K: expiry sampling after prompt 160a pickup.
  {
    seedSlots([[0,0x8000],[1,0x160a]]);
    const aft=collectFirst(0x160a);
    hlog('K_EXPIRY','PICKED','diff',JSON.stringify(blkDiff(rootBlk,aft)),'frame',frame);
    stepTo('K_PARK',24,0x40); run(10);
    let prev=hex(rb(0x80e9))+','+rb(0x80f0)+','+rb(0x80f2)+','+rb(0x80f5);
    hlog('K_EXPIRY','PARKED','frame',frame,'pos',JSON.stringify(pos()[0]),'e9f0f2f5',prev,'blk',blk().map(hex).join(' '));
    for(let w=1;w<=80;w++){
      run(100);
      if(!pos()[0]){ hlog('K_EXPIRY','DEAD_AT_W',w*100,'frame',frame,'blk',blk().map(hex).join(' ')); break; }
      const cur=hex(rb(0x80e9))+','+rb(0x80f0)+','+rb(0x80f2)+','+rb(0x80f5);
      if(cur!==prev){ hlog('K_EXPIRY','CHANGE_W',w*100,'from',prev,'to',cur,'frame',frame,'blk',blk().map(hex).join(' ')); prev=cur; if(rb(0x80e9)===0)break; }
      else if(w%10===0)hlog('K_EXPIRY','SAME_W',w*100,'e9f0f2f5',cur);
    }
    hlog('K_EXPIRY','DONE','alive',pos()[0]!==null,'blk',blk().map(hex).join(' '));
  }
  ex.free(rootPtr);
  hlog('DROPBAT10_DONE');
} catch(e) {
  hlog('DROPBAT10_ERROR', String(e && e.stack || e));
  process.exit(1);
}
