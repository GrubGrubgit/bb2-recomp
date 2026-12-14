// probe28: zero the entire 0x1D maze, then (a) N-push (0x1C C6 stock must
// still block if 0x1C authoritative), (b) row-1 bomb flow identical to
// probe26 (blast-clear pattern must match if 0x1D doesn't gate explosions),
// (c) dump both tables (does the game rewrite/maintain 0x1D live?).
import fs from "node:fs";
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,N=0x10,D=0x20,R=0x80,E=0x80,W=0x40,BOMB=0x100;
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
step(0,300);
function HW(x){ var s=x.toString(16); while(s.length<4) s="0"+s; return s; }
function WW(base,r,c){ var a=base+r*0x80+c*2; var lo=ex.bb_dbg_wram_byte(a)&0xff, hi=ex.bb_dbg_wram_byte(a+1)&0xff; return (hi<<8)|lo; }
function zero1D(){ for(var r=0;r<13;r++) for(var c=0;c<17;c++){ var a=0x1D180+r*0x80+c*2; ex.bb_dbg_wram_set(a,0); ex.bb_dbg_wram_set(a+1,0); } }
zero1D();
var zchk=WW(0x1D180,0,0)+WW(0x1D180,6,8)+WW(0x1D180,12,16);
console.log("zero1d-checksum "+zchk+" (expect 0)");
console.log("1c-row0-stock "+HW(WW(0x1C180,0,0))+HW(WW(0x1C180,0,8))+HW(WW(0x1C180,0,16)));
var trail=[];
for(var i=0;i<6;i++){ step(N,10); trail.push((ex.bb_dbg_wram_byte(0x2320)&0xff)+","+(ex.bb_dbg_wram_byte(0x2321)&0xff)); }
console.log("N-trail(rx,ry/10f): "+trail.join(" "));
zero1D();
step(N,60); step(0,40); step(E,60); step(0,40);
step(BOMB,30);
step(W,80); step(0,300);
function dump(tag,base){ for(var r=0;r<13;r++){ var w=[]; for(var c=0;c<17;c++) w.push(HW(WW(base,r,c))); console.log(tag+"r"+r+":"+w.join(" ")); } }
console.log("POST-1C"); dump("post1c",0x1C180);
console.log("POST-1D"); dump("post1d",0x1D180);
console.log("DONE probe28");
process.exit(0);
