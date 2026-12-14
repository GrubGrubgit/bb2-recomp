// romtrace_probe v2: short-window (20f) + position-confirmed legs, 256B bins.
// Usage: node romtrace_probe2.mjs <wasm> <rom> <leg>   leg = idle | east | west
import fs from "node:fs";
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var leg = process.argv[4] || "idle";
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20,R=0x80,E=0x80,W=0x40;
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
function oam(e0){var x=0,y=0;for(var e=e0;e<=e0+1;e++){var w=ex.bb_dbg_oam_word(e*2)&0xffff;x+=w&0xff;y+=(w>>8)&0xff;}return{x:Math.round(x/2),y:Math.round(y/2)};}
step(0,250);
var pad = leg==="east" ? E : leg==="west" ? W : 0;
step(pad, 10); // transient: get moving / get blocked
var r0=rx(), y0=ry(), p0=oam(72);
ex.bb_romtrace_clear();
ex.bb_romtrace_start(0, 0x100000);
step(pad, 20); // measurement window
ex.bb_romtrace_stop();
var r1=rx(), y1=ry(), p1=oam(72);
console.log("leg="+leg+" pos rx "+r0+"->"+r1+" ry "+y0+"->"+y1+" oam ("+p0.x+","+p0.y+")->("+p1.x+","+p1.y+")");
console.log("total="+ex.bb_romtrace_total()+" all="+ex.bb_romtrace_all());
var bins=[];
for(var b=0;b<4096;b++){var n=ex.bb_romtrace_bin(b);if(n>0)bins.push([b,n]);}
bins.sort(function(a,c){return c[1]-a[1];});
console.log("nonzero="+bins.length);
for(var k=0;k<Math.min(40,bins.length);k++){
  var off=bins[k][0]*256;
  console.log("bin "+bins[k][0]+" off="+off.toString(16)+" n="+bins[k][1]);
}
console.log("DONE romtrace_probe2 "+leg);
process.exit(0);
