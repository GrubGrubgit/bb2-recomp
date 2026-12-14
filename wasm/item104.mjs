// Item104: post-boot VRAM/staging write-path diagnostic (in-round, s5).
// TEST1 bg2map stability across frames; TEST2 vram write same-tick/+1f/+6f
// readback (map word + CHR word); TEST3 staging-00 -> map derivation
// (a: with intermediate vram reads, b: zero reads during window);
// TEST4 gridHash cost; TEST5 p1cell/OAM sanity.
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
ex.bb_dbg_wram_set(0x1ccd,5);
for(var g=3450;g<=3465;g++){ex.bb_set_pad(0,S);ex.bb_set_pad(1,0);ex.bb_run_frame();}
for(var h=3466;h<=4920;h++){ex.bb_set_pad(0,0);ex.bb_set_pad(1,0);ex.bb_run_frame();}
function frames(n){for(var i=0;i<n;i++)ex.bb_run_frame();}
function H(x){return ('0000'+(x&0xffff)).slice(-4);}
var G1=0x1a0c0;
function wramB(a){return ex.bb_dbg_wram_byte(a)&0xff;}
function wramW(a,v){ex.bb_dbg_wram_set(a,v&0xff);}
function vrd(w){return ex.bb_dbg_vram_word(w)&0xffff;}
function vrw(w,v){ex.bb_dbg_vram_set(w,v&0xffff);}
function bgBase(){return ex.bb_dbg_bg2map()&0x7fff;}
function mapIdx(r,c){return (r+3)*32+c;}
function mapW(r,c){return vrd(bgBase()+mapIdx(r,c));}
function stag(r,c){return wramB(G1+r*0x40+c*2);}
frames(250);
// TEST1: base stability
var bases=[];
for(var b=0;b<5;b++){frames(1);bases.push(bgBase().toString(16));}
console.log('T1 bases='+bases.join(','));
// TEST2: map-word write round-trip (cell (5,14))
var mwPre=mapW(5,14), stPre=stag(5,14);
console.log('T2 pre map='+H(mwPre)+' stag='+H(stPre));
vrw(bgBase()+mapIdx(5,14),0x1234);
console.log('T2 same-tick='+H(mapW(5,14)));
frames(1);
console.log('T2 +1f='+H(mapW(5,14)));
frames(5);
console.log('T2 +6f='+H(mapW(5,14)));
vrw(bgBase()+mapIdx(5,14),mwPre);
frames(2);
console.log('T2 restored='+H(mapW(5,14)));
// TEST2b: CHR word round-trip (arbitrary CHR word 0x10)
var chPre=vrd(0x10);
vrw(0x10,0x1234);
console.log('T2b ch pre='+H(chPre)+' same-tick='+H(vrd(0x10)));
frames(1);
console.log('T2b +1f='+H(vrd(0x10)));
vrw(0x10,chPre);
frames(1);
console.log('T2b restored='+H(vrd(0x10)));
// TEST3a: staging 00 at (5,14), map sampled every 10f
console.log('T3a stag-pre='+H(stag(5,14))+' map-pre='+H(mapW(5,14)));
wramW(G1+5*0x40+14*2,0x00);
for(var t=0;t<3;t++){frames(10);console.log('T3a +'+((t+1)*10)+'f map='+H(mapW(5,14)));}
console.log('T3a stag-final='+H(stag(5,14)));
// TEST3b: staging 00 at (5,13), ZERO reads during 30f window
console.log('T3b stag-pre='+H(stag(5,13)));
wramW(G1+5*0x40+13*2,0x00);
frames(30);
console.log('T3b +30f map='+H(mapW(5,13))+' stag='+H(stag(5,13)));
// restore both staging cells to 02 (leave arena tidy)
wramW(G1+5*0x40+14*2,0x02);wramW(G1+5*0x40+13*2,0x02);
// TEST4: gridHash cost
function gridHash(){var hh=0x811c9dc5;for(var r=0;r<13;r++)for(var c=0;c<17;c++){hh^=wramB(G1+r*0x40+c*2);hh=Math.imul(hh,0x01000193)>>>0;}return hh>>>0;}
var t0=Date.now();for(var q=0;q<200;q++)gridHash();var ms=Date.now()-t0;
console.log('T4 gridHash200='+ms+'ms');
// TEST5: p1cell + oam
var ox=0,oy=0;
for(var e=72;e<=73;e++){var w0=ex.bb_dbg_oam_word(e*2)&0xffff;ox+=w0&0xff;oy+=(w0>>8)&0xff;}
ox/=2;oy/=2;
var cc=Math.round((ox-55)/17.1+4), rr=Math.round((oy-50)/18.8+3);
console.log('T5 p1xy='+ox.toFixed(1)+','+oy.toFixed(1)+' cell='+rr+','+cc);
console.log('DONE item104');
process.exit(0);
