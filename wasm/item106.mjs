// Item106: virgin-arena census + natural-item mimic (in-round s5, idle P1).
// A. Full 13x17 staging+map dump at round-f~400 (virgin picture).
// B. Mimic natural item at virgin (5,13): staging 00 + map 1600; same-tick,
//    +1f, +10f, +60f readbacks (staging + map). Decides spawnCustom design.
// C. Second mimic at virgin (5,12) with frames between write and first read.
import fs from 'node:fs';
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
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
function H(x){return ('0000'+(x&0xffff).toString(16)).slice(-4);}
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
// A. census: staging bytes + map words, rows 1-11 cols 1-15
var srows=[],mrows=[];
for(var r=1;r<=11;r++){var s='',m='';
  for(var c=1;c<=15;c++){s+=H(stag(r,c)).slice(2);m+=' '+H(mapW(r,c));}
  srows.push(r+':'+s);mrows.push(r+':'+m);}
console.log('A-STAGING(rows1-11, tile bytes):');
srows.forEach(function(l){console.log(l);});
console.log('A-MAP(rows1-11):');
mrows.forEach(function(l){console.log(l);});
// B. mimic at (5,13)
console.log('B pre stag='+H(stag(5,13))+' map='+H(mapW(5,13)));
wramW(G1+5*0x40+13*2,0x00);
vrw(bgBase()+mapIdx(5,13),0x1600);
console.log('B same-tick stag='+H(stag(5,13))+' map='+H(mapW(5,13)));
frames(1);
console.log('B +1f stag='+H(stag(5,13))+' map='+H(mapW(5,13)));
frames(9);
console.log('B +10f stag='+H(stag(5,13))+' map='+H(mapW(5,13)));
frames(50);
console.log('B +60f stag='+H(stag(5,13))+' map='+H(mapW(5,13)));
// C. mimic at (5,12), frames before first read
console.log('C pre stag='+H(stag(5,12))+' map='+H(mapW(5,12)));
wramW(G1+5*0x40+12*2,0x00);
vrw(bgBase()+mapIdx(5,12),0x1600);
frames(10);
console.log('C +10f stag='+H(stag(5,12))+' map='+H(mapW(5,12)));
// restore B/C staging to 02 (leave tidy; maps left as game renders them)
wramW(G1+5*0x40+13*2,0x02);wramW(G1+5*0x40+12*2,0x02);
console.log('DONE item106');
process.exit(0);
