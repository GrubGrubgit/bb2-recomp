// Item108: full-round ride (P1-death -> scoreboard -> round 2).
// Proves AUTO round-change detection + custom refill with NO forceRound.
// Bomb at spawn (aligned idle, 30f hold), no escape; tick through death,
// scoreboard, fade, round 2; assert auto 'round change (N cells)' + refill.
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
globalThis.window = {};
globalThis.document = { getElementById: function(){ return null; } };
window.BB = { ex: ex };
eval(fs.readFileSync(PUP_SRC, 'utf8'));
var PUP = window.BBPowerups;
function H(x){return ('0000'+(x&0xffff).toString(16)).slice(-4);}
var G1=0x1a0c0;
function stag(r,c){return ex.bb_dbg_wram_byte(G1+r*0x40+c*2)&0xff;}
var fails=[];
function check(name,cond,extra){
  console.log((cond?'PASS ':'FAIL ')+name+(extra||''));
  if(!cond)fails.push(name);
}
function tick(n){for(var i=0;i<n;i++){ex.bb_run_frame();try{PUP.afterFrame();}catch(e){}}}
PUP.on=false;
for(var f=1;f<3450;f++){ex.bb_set_pad(0,menuPad(f));ex.bb_set_pad(1,0);ex.bb_run_frame();}
ex.bb_dbg_wram_set(0x1ccd,5);
for(var g=3450;g<=3465;g++){ex.bb_set_pad(0,S);ex.bb_set_pad(1,0);ex.bb_run_frame();}
for(var h=3466;h<=4920;h++){ex.bb_set_pad(0,0);ex.bb_set_pad(1,0);ex.bb_run_frame();}
PUP.on=true;
await new Promise(function(r){setTimeout(r,800);});
check('wrap-manual',PUP.mode==='manual',' mode='+PUP.mode);
tick(250);
check('p1cell-r1',!!PUP.p1cell(),' pc='+JSON.stringify(PUP.p1cell()));
// arm custom marker, then suicide bomb at spawn (aligned idle)
PUP.spawnCustom(5,14,{word:0x1600,effect:'bomb',label:'rideA'});
tick(6);
check('marker-set',stag(5,14)===0x00,' stag='+H(stag(5,14)));
for(var b=0;b<30;b++){ex.bb_set_pad(0,0x100);ex.bb_set_pad(1,0);ex.bb_run_frame();try{PUP.afterFrame();}catch(e){}}
console.log('bomb placed, riding death/scoreboard/round2...');
for(var w=0;w<16;w++){tick(100);console.log('ride +'+((w+1)*100)+'f p1cell='+JSON.stringify(PUP.p1cell()));}
// asserts: auto round event(s), refill, P1 back alive
var autoEvts = PUP.logLines.filter(function(l){return l.indexOf('round change (')>=0 && l.indexOf('forced')<0;});
check('auto-round-event',autoEvts.length>=1,' n='+autoEvts.length);
check('refilled',stag(5,14)===0x00,' stag='+H(stag(5,14)));
check('p1cell-r2',!!PUP.p1cell(),' pc='+JSON.stringify(PUP.p1cell()));
console.log('--- round events ---');
autoEvts.forEach(function(l){console.log('EVT '+l);});
console.log(fails.length===0?'RIDE ALL PASS':'RIDE FAILURES: '+fails.join(','));
process.exit(fails.length===0?0:1);
