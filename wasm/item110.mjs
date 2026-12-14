// Item110: s7 first blood (closed-loop S to (5,2), bomb E at (5,3)).
// s7 SW intel (item109 in-round): spawn (2,2) floor OAM (48,64) regs (24,40);
// N (1,2)=0a blocked, W (2,1)=2a blocked, S col-2 open to (5,2); (5,3)=02.
// Origin from spawn: X0=82.2 Y0=82.8 (pitch 17.1/18.8 engine-constant).
// Bomb E-arm hits (5,3); escape N to (3,2) (2 cells, out of power-1 arms);
// fuse watch; mapdiff 5 arm cells; collect iff fresh item (00/1600).
import fs from 'node:fs';
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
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
for(var f=1;f<3450;f++){ex.bb_set_pad(0,menuPad(f));ex.bb_set_pad(1,0);ex.bb_run_frame();}
ex.bb_dbg_wram_set(0x1ccd,7);
for(var g=3450;g<=3465;g++){ex.bb_set_pad(0,S);ex.bb_set_pad(1,0);ex.bb_run_frame();}
for(var h=3466;h<=4920;h++){ex.bb_set_pad(0,0);ex.bb_set_pad(1,0);ex.bb_run_frame();}
function H(x){return ('0000'+(x&0xffff).toString(16)).slice(-4);}
var G1=0x1a0c0;
function wramB(a){return ex.bb_dbg_wram_byte(a)&0xff;}
function bgBase(){return ex.bb_dbg_bg2map()&0x7fff;}
function mapW(r,c){return ex.bb_dbg_vram_word(bgBase()+(r+3)*32+c)&0xffff;}
function stag(r,c){return wramB(G1+r*0x40+c*2);}
function oam(){var x=0,y=0;for(var e=72;e<=73;e++){var w=ex.bb_dbg_oam_word(e*2)&0xffff;x+=w&0xff;y+=(w>>8)&0xff;}return{x:x/2,y:y/2};}
function regs(){return{x:wramB(0x2320),y:wramB(0x2321)};}
var X0=82.2,Y0=82.8,DX=17.1,DY=18.8;
function cellOf(p){return{r:Math.round((p.y-Y0)/DY+3),c:Math.round((p.x-X0)/DX+4)};}
function pxOf(r,c){return{x:X0+(c-4)*DX,y:Y0+(r-3)*DY};}
function step(pad,n){for(var i=0;i<n;i++){ex.bb_set_pad(0,pad);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
var fails=[];
function check(n,c,x){console.log((c?'PASS ':'FAIL ')+n+(x||''));if(!c)fails.push(n);}
// goto OAM target (closed-loop, stall-guarded); pad: D=0x20 south etc.
function goto(px,py,pad,maxf){
  var t=pxOf(px,py); // (r,c) -> px; caller passes r,c
  var p0=oam();
  for(var i=0;i<maxf;i+=5){
    step(pad,5);
    var p=oam();
    var dx=t.x-p.x, dy=t.y-p.y;
    var done = (pad===D&&dy<=2&&Math.abs(dx)<6)||(pad===0x10&&dy>=-2&&Math.abs(dx)<6)||(pad===0x40&&dx>=-2&&Math.abs(dy)<6)||(pad===0x80&&dx<=2&&Math.abs(dy)<6);
    if(done)return{ok:true,iters:i+5,p:p};
    if(i>=30){
      var moved=Math.abs(p.x-p0.x)+Math.abs(p.y-p0.y);
      if(moved<2)return{ok:false,reason:'stall',p:p};
    }
  }
  return{ok:false,reason:'timeout',p:oam()};
}
var N=0x10,W=0x40,E=0x80; // note: S(0x08) = START/pause in-round; D=0x20 is south
step(0,250);
var pS=oam(),rS=regs();
console.log('spawn oam='+pS.x.toFixed(1)+','+pS.y.toFixed(1)+' cell='+JSON.stringify(cellOf(pS))+' regs='+rS.x+','+rS.y);
check('spawn-cell-22',cellOf(pS).r===2&&cellOf(pS).c===2,' '+JSON.stringify(cellOf(pS)));
// S leg to (5,2)
var t52=pxOf(5,2);
var legs=goto(5,2,D,120);
console.log('S-leg '+(legs.ok?'OK':'FAIL('+(legs.reason||'?')+')')+' iters='+legs.iters+' oam='+legs.p.x.toFixed(1)+','+legs.p.y.toFixed(1)+' cell='+JSON.stringify(cellOf(legs.p)));
step(0,40); // settle (velocity gate)
var pA=oam();
console.log('aligned oam='+pA.x.toFixed(1)+','+pA.y.toFixed(1)+' cell='+JSON.stringify(cellOf(pA))+' regs='+regs().x+','+regs().y);
check('at-52',cellOf(pA).r===5&&cellOf(pA).c===2,' '+JSON.stringify(cellOf(pA)));
// pre-blast snapshot of 5 arm cells around (5,2): bomb@(5,2): N(4,2) S(6,2) W(5,1) E(5,3)
var cells=[[5,2],[4,2],[6,2],[5,1],[5,3]];
var pre=cells.map(function(k){return H(stag(k[0],k[1]))+':'+H(mapW(k[0],k[1]));});
console.log('pre '+pre.join(' '));
// bomb (30f hold), escape N to (3,2)
for(var b=0;b<30;b++){ex.bb_set_pad(0,0x100);ex.bb_set_pad(1,0);ex.bb_run_frame();}
var esc=goto(3,2,N,60);
console.log('escape '+(esc.ok?'OK':'FAIL')+' oam='+esc.p.x.toFixed(1)+','+esc.p.y.toFixed(1));
var peak=0;
for(var w2=0;w2<30;w2++){step(0,10);}
// fuse peak watch via bright? use mapdiff instead: post snapshot
var post=cells.map(function(k){return H(stag(k[0],k[1]))+':'+H(mapW(k[0],k[1]));});
console.log('post '+post.join(' '));
// collect iff (5,3) fresh item
var isItem = stag(5,3)===0x00;
console.log('item53='+(isItem?('YES map='+H(mapW(5,3))):'no (stag='+H(stag(5,3))+')'));
if(isItem){
  var g2=goto(5,3,E,60);
  console.log('collect-leg '+(g2.ok?'OK':'FAIL')+' oam='+g2.p.x.toFixed(1)+','+g2.p.y.toFixed(1));
  step(0,20);
  console.log('after-collect stag53='+H(stag(5,3))+' map53='+H(mapW(5,3))+' 80f1='+H(wramB(0x80f1)));
  var g3=goto(5,2,W,60);
  console.log('return-leg '+(g3.ok?'OK':'FAIL'));
}
var pE=oam(),rE=regs();
console.log('end oam='+pE.x.toFixed(1)+','+pE.y.toFixed(1)+' cell='+JSON.stringify(cellOf(pE))+' regs='+rE.x+','+rE.y+' 80f1='+H(wramB(0x80f1)));
console.log(fails.length===0?'S7 FIRST BLOOD DONE':'FAILURES: '+fails.join(','));
process.exit(fails.length===0?0:1);
