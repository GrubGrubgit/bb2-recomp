// probe24: wall band (0x1C rows 1-3 cols 2-6 -> C2) + read-hunt + regs, one run.
// Shows exactly which cells/values the east check consults when walled.
import fs from "node:fs";
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,N=0x10,D=0x20,R=0x80,E=0x80,W=0x40;
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1500,1515,S]];
var custom=[];
(function(){var f=1750;var seq=[D,D,R,R,D,R,R,S];
seq.forEach(function(p){custom.push([f,f+8,p]);f+=20;});})();
var tail=[[2010,2022,R],[2130,2142,R],[2250,2262,R],[2370,2382,D],[2430,2442,R],[2550,2562,R],[2670,2682,D],[3090,3102,D],[3150,3162,R],[3300,3315,S]];
var menuSched=sched.concat(custom,tail);
function menuPad(f){for(var k=0;k<menuSched.length;k++){var s=menuSched[k];if(f>=s[0]&&f<s[1])return s[2];}return 0;}
var mod=new WebAssembly.Module(wasmBuf);
var env={};
WebAssembly.Module.imports(mod).filter(function(i){return i.kind==="function";}).forEach(function(imp,idx){
var s=importSigs[idx];var r=(s!==undefined)?typeResult[sigToType[s]]:0;
env[imp.name]=function(){if(r===2)return 0n;return 0;};});
var ex=new WebAssembly.Instance(mod,{env:env}).exports;
var mem=function(){return new Uint8Array(ex.memory.buffer);};
if(ex.__wasm_call_ctors)ex.__wasm_call_ctors();
var rp=ex.malloc(romBuf.length+64);mem().set(romBuf,rp);
console.log("boot rc="+ex.bb_boot(rp,romBuf.length));
for(var f=1;f<3450;f++){ex.bb_set_pad(0,menuPad(f));ex.bb_set_pad(1,0);ex.bb_run_frame();}
ex.bb_dbg_wram_set(0x1ccd,5);
for(var g=3450;g<=3465;g++){ex.bb_set_pad(0,S);ex.bb_set_pad(1,0);ex.bb_run_frame();}
for(var h=3466;h<=4920;h++){ex.bb_set_pad(0,0);ex.bb_set_pad(1,0);ex.bb_run_frame();}
function step(pad,n){for(var i=0;i<n;i++){ex.bb_set_pad(0,pad);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
function rx(){return ex.bb_dbg_wram_byte(0x2320)&0xff;}
function ry(){return ex.bb_dbg_wram_byte(0x2321)&0xff;}
step(0,300);
console.log("spawn "+rx()+","+ry());
// wall band rows 1-3 cols 2-6 (0x1C) -> C2
for(var r=1;r<=3;r++) for(var c=2;c<=6;c++){var a=115072+r*128+c*2;ex.bb_dbg_wram_set(a,0xC2);ex.bb_dbg_wram_set(a+1,0);}
console.log("band set; spawncell check: r2c1="+(ex.bb_dbg_wram_byte(115072+2*128+1*2)|ex.bb_dbg_wram_byte(115072+2*128+1*2+1)<<8).toString(16));
// wlog 0x1C-0x1E WRAM + push east 6f with regs
ex.bb_wlog_clear();
ex.bb_wlog_start(0, 0, 0x1C000, 0x1E000);
var trail="";
for(var i=0;i<6;i++){step(E,10);trail+="("+rx()+","+ry()+")";}
ex.bb_wlog_stop();
console.log("trail "+trail+" len="+ex.bb_wlog_len());
function hx(x){ return (x>>>0).toString(16); }
var hist={};
for (var k=0;k<ex.bb_wlog_len();k++) {
  var off=ex.bb_wlog_off(k)>>>0, v=ex.bb_wlog_val(k)&0xff, bus=0, pc=0;
  try{bus=ex.bb_wlog_bus(k)>>>0;}catch(e){}
  try{pc=ex.bb_wlog_pc(k)>>>0;}catch(e){}
  var key=hx(bus)+"="+hx(v)+"@"+hx(pc);
  hist[key]=(hist[key]||0)+1;
}
Object.keys(hist).sort().forEach(function(key){ console.log(key+" x"+hist[key]); });
console.log("DONE probe24");
process.exit(0);
