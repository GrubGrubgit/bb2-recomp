// Item152: s7 south-warp 1f mapping. D-trek to (10,2), then single-frame
// S-steps (OAM-delta per frame; warp = >30px jump, no fire). If exit =
// (11,13), single-frame N-steps map the return. Regs logged for record.
import fs from "node:fs";
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20,R=0x80;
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
var G1=0x1a0c0;
function wramB(a){return ex.bb_dbg_wram_byte(a)&0xff;}
function oamPair(e0){var x=0,y=0;for(var e=e0;e<=e0+1;e++){var w=ex.bb_dbg_oam_word(e*2)&0xffff;x+=w&0xff;y+=(w>>8)&0xff;}return{x:x/2,y:y/2};}
function step(pad,n){for(var i=0;i<n;i++){ex.bb_set_pad(0,pad);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
function bright(){var mem=new Uint8Array(ex.memory.buffer),ptr=ex.bb_video_ptr(),s=0;for(var i=0;i<256*224*4;i+=4*16)s+=mem[ptr+i]+mem[ptr+i+1]+mem[ptr+i+2];return Math.round(s/(256*224/16));}
var mem0=function(){return new Uint8Array(ex.memory.buffer);};
if(ex.__wasm_call_ctors)ex.__wasm_call_ctors();
var rp=ex.malloc(1048576+64);mem0().set(fs.readFileSync(process.argv[3]),rp);
ex.bb_boot(rp,1048576);
for(var f=1;f<3450;f++){ex.bb_set_pad(0,menuPad(f));ex.bb_set_pad(1,0);ex.bb_run_frame();}
ex.bb_dbg_wram_set(0x1ccd,7);
for(var g=3450;g<=3465;g++){ex.bb_set_pad(0,S);ex.bb_set_pad(1,0);ex.bb_run_frame();}
for(var h=3466;h<=4920;h++){ex.bb_set_pad(0,0);ex.bb_set_pad(1,0);ex.bb_run_frame();}
step(0,250);
for(var m=0;m<7;m++)step(D,20);
step(0,10);
var fwd="NOWARP",prev=oamPair(72);
console.log("pre x="+prev.x.toFixed(0)+" y="+prev.y.toFixed(0)+" rx="+wramB(0x2320)+" ry="+wramB(0x2321));
for(var k=0;k<14;k++){step(D,1);
var cur=oamPair(72),dd=Math.hypot(cur.x-prev.x,cur.y-prev.y),br=bright();
console.log("s"+k+" x="+cur.x.toFixed(0)+" y="+cur.y.toFixed(0)+" d="+dd.toFixed(0)+" rx="+wramB(0x2320)+" ry="+wramB(0x2321)+" b="+br);
if(br>400||br<60){fwd="VOID";break;}
if(dd>30){fwd="WARP-s"+k;prev=cur;break;}
prev=cur;}
console.log("fwd="+fwd);
var rev="NOWARP";
if(fwd.indexOf("WARP")===0){
for(var j=0;j<14;j++){step(0x10,1);
var cur2=oamPair(72),dd2=Math.hypot(cur2.x-prev.x,cur2.y-prev.y),br2=bright();
console.log("n"+j+" x="+cur2.x.toFixed(0)+" y="+cur2.y.toFixed(0)+" d="+dd2.toFixed(0)+" rx="+wramB(0x2320)+" ry="+wramB(0x2321)+" b="+br2);
if(br2>400||br2<60){rev="VOID";break;}
if(dd2>30){rev="WARP-n"+j;break;}
prev=cur2;}}
console.log("rev="+rev);
console.log("DONE item152");
process.exit(0);
