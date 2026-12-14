// Item107: framework v2 live soak (headless, stub DOM, real wasm + v2 bb_powerups).
// Fixes vs item103: (1) lazy bgBase (item103 captured 99 pre-boot),
// (2) manual PUP.afterFrame() ticking (wasm exports non-writable; tryWrap
// cannot patch raw exports), (3) v2 spawn writes staging 00 + map word,
// game re-renders map from staging in ~1f (custom art = 0x1c00 for 00-cells).
// Part F exercises the BBFrameHooks bus path (the in-page shell route).
import fs from 'node:fs';
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var PUP_SRC = process.argv[4];
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:1,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20,R=0x80,L=0x40;
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1500,1515,S]];
var custom=[];
(function(){var f=1750;var seq=[D,D,R,R,D,R,R,S];
  seq.forEach(function(p){custom.push([f,f+8,p]);f+=20;});})();
var tail=[[2010,2022,R],[2130,2142,R],[2250,2262,R],[2370,2382,D],[2430,2442,R],[2550,2562,R],[2670,2682,D],[3090,3102,D],[3150,3162,R],[3300,3315,S]];
var menuSched=sched.concat(custom,tail);
function menuPad(f){for(var k=0;k<menuSched.length;k++){var s=menuSched[k];if(f>=s[0]&&f<s[1])return s[2];}return 0;}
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
// ---- stub browser for bb_powerups ----
globalThis.window = {};
globalThis.document = { getElementById: function(){ return null; } };
window.BB = { ex: ex };
eval(fs.readFileSync(PUP_SRC, 'utf8'));
var PUP = window.BBPowerups;
function H(x){return ('0000'+(x&0xffff).toString(16)).slice(-4);}
var G1=0x1a0c0;
function bgBase(){return ex.bb_dbg_bg2map()&0x7fff;}
function mapW(r,c){return ex.bb_dbg_vram_word(bgBase()+(r+3)*32+c)&0xffff;}
function stag(r,c){return ex.bb_dbg_wram_byte(G1+r*0x40+c*2)&0xff;}
var fails=[];
function check(name,cond,extra){
  console.log((cond?'PASS ':'FAIL ')+name+(extra||''));
  if(!cond)fails.push(name);
}
// manual tick driver (framework MANUAL mode: call afterFrame per frame)
function tick(n){for(var i=0;i<n;i++){ex.bb_run_frame();try{PUP.afterFrame();}catch(e){}}}
// menu with framework OFF (no ticks needed pre-round)
PUP.on=false;
for(var f=1;f<3450;f++){ex.bb_set_pad(0,menuPad(f));ex.bb_set_pad(1,0);ex.bb_run_frame();}
ex.bb_dbg_wram_set(0x1ccd,5);
for(var g=3450;g<=3465;g++){ex.bb_set_pad(0,S);ex.bb_set_pad(1,0);ex.bb_run_frame();}
for(var h=3466;h<=4920;h++){ex.bb_set_pad(0,0);ex.bb_set_pad(1,0);ex.bb_run_frame();}
PUP.on=true;
// let tryWrap intervals fire (expect MANUAL mode: no bus yet)
await new Promise(function(r){setTimeout(r,800);});
check('wrap-manual',PUP.mode==='manual',' mode='+PUP.mode+' wrapped='+PUP.wrapped);
tick(250);
var pc = PUP.p1cell();
check('p1cell-nonnull',!!pc,' pc='+(pc?pc.r+','+pc.c:'null'));
// A. spawn + scan (marker visible to stock-observe; art game-derived 1c00)
PUP.spawnCustom(5,14,{word:0x1600,effect:'bomb',label:'soakA'});
tick(6);
check('spawn-staging-00',stag(5,14)===0x00,' stag='+H(stag(5,14)));
var artA = mapW(5,14);
check('spawn-art-sane',(artA===0x1c00||artA===0x1600),' map='+H(artA)+' (1c00=game-derived, 1600=write-held)');
var items = PUP.scan();
var seenA = items.some(function(it){return it.r===5&&it.c===14;});
check('scan-sees-custom',seenA,' n='+items.length);
// C. collect at P1 cell
var c0 = ex.bb_dbg_wram_byte(0x80f1)&0xff;
PUP.spawnCustom(pc.r,pc.c,{word:0x1600,effect:'bomb',label:'soakC'});
tick(12);
var sawCollect = PUP.logLines.some(function(l){return l.indexOf('custom collect')>=0;});
check('custom-collect-logged',sawCollect);
check('custom-cell-staging-08',stag(pc.r,pc.c)===0x08,' stag='+H(stag(pc.r,pc.c)));
check('custom-cell-map-1808',mapW(pc.r,pc.c)===0x1808,' map='+H(mapW(pc.r,pc.c)));
var c1 = ex.bb_dbg_wram_byte(0x80f1)&0xff;
check('bomb-effect-applied',c1===c0+1,' 80f1 '+c0+'->'+c1);
// D. round-change replant (forced: same-tick staging poke is only 1 cell,
// below the >8 auto threshold by design)
PUP.spawnCustom(6,14,{word:0x1600,effect:'bomb',label:'soakD'});
PUP.forceRound();
tick(6);
var sawRound = PUP.logLines.some(function(l){return l.indexOf('round change')>=0;});
check('round-change-detected',sawRound);
check('custom-replanted',stag(6,14)===0x00,' stag='+H(stag(6,14)));
// E. stock flow (mimic natural item exactly: 00+1600, then 08+1808)
var sAddr=G1+6*0x40+6*2, sIdx=bgBase()+(6+3)*32+6;
ex.bb_dbg_wram_set(sAddr,0x00);
ex.bb_dbg_vram_set(sIdx,0x1600);
tick(12);
ex.bb_dbg_wram_set(sAddr,0x08);
ex.bb_dbg_vram_set(sIdx,0x1808);
tick(12);
var sawStock = PUP.logLines.some(function(l){return l.indexOf('stock collect')>=0;});
check('stock-collect-logged',sawStock);
// F. bus path: install BBFrameHooks, wait for 500ms tryWrap to hook it
window.BBFrameHooks=[];
PUP.wrapped=false;PUP.mode='none';PUP.manualLogged=true;
await new Promise(function(r){setTimeout(r,700);});
check('bus-hooked',PUP.wrapped===true&&PUP.mode==='bus',' mode='+PUP.mode);
// drive via bus only (no manual afterFrame): collect must still log
var nLogs0=PUP.logLines.length;
PUP.spawnCustom(pc.r,pc.c,{word:0x1600,effect:'bomb',label:'soakF'});
PUP.seen={};
for(var q=0;q<12;q++){ex.bb_run_frame();var bus=window.BBFrameHooks;for(var b=0;b<bus.length;b++)bus[b]();}
var sawBus=false;
for(var l=nLogs0;l<PUP.logLines.length;l++)if(PUP.logLines[l].indexOf('custom collect')>=0)sawBus=true;
check('bus-collect-logged',sawBus);
console.log('--- log tail ---');
PUP.logLines.slice(-10).forEach(function(l){console.log('LOG '+l);});
console.log(fails.length===0?'SOAK ALL PASS':'SOAK FAILURES: '+fails.join(','));
process.exit(fails.length===0?0:1);
