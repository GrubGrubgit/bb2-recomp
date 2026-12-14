// Item158: s7 6a/64 step-on v2. Same route to row9, E-align x138-143
// (=(9,9) center), settle, N20 (=(8,9)=6a?), N20, N20 (=(6,9)=64?).
import fs from "node:fs";
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20,R=0x80,L=0x40,U=0x10;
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
function oamPair(e0){var x=0,y=0;for(var e=e0;e<=e0+1;e++){var w=ex.bb_dbg_oam_word(e*2)&0xffff;x+=w&0xff;y+=(w>>8)&0xff;}return{x:x/2,y:y/2};}
function step(pad,n){for(var i=0;i<n;i++){ex.bb_set_pad(0,pad);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
function bright(){var mem=new Uint8Array(ex.memory.buffer),ptr=ex.bb_video_ptr(),s=0;for(var i=0;i<256*224*4;i+=4*16)s+=mem[ptr+i]+mem[ptr+i+1]+mem[ptr+i+2];return Math.round(s/(256*224/16));}
var X0=55,Y0=50,DX=17.1,DY=18.8;
function cellOf(p){return{r:Math.round((p.y-Y0)/DY+3),c:Math.round((p.x-X0)/DX+4)};}
var mem0=function(){return new Uint8Array(ex.memory.buffer);};
if(ex.__wasm_call_ctors)ex.__wasm_call_ctors();
var rp=ex.malloc(1048576+64);mem0().set(fs.readFileSync(process.argv[3]),rp);
ex.bb_boot(rp,1048576);
for(var f=1;f<3450;f++){ex.bb_set_pad(0,menuPad(f));ex.bb_set_pad(1,0);ex.bb_run_frame();}
ex.bb_dbg_wram_set(0x1ccd,7);
for(var g=3450;g<=3465;g++){ex.bb_set_pad(0,S);ex.bb_set_pad(1,0);ex.bb_run_frame();}
for(var h=3466;h<=4920;h++){ex.bb_set_pad(0,0);ex.bb_set_pad(1,0);ex.bb_run_frame();}
step(0,250);
step(D,20);
function snap(tag){var p=oamPair(72);console.log(tag+" x="+p.x.toFixed(0)+" y="+p.y.toFixed(0)+" cell="+JSON.stringify(cellOf(p))+" b="+bright());}
for(var k=0;k<14;k++)step(R,10);
snap("E140");
for(var w=0;w<10;w++){step(L,10);var pw=oamPair(72);if(pw.x>=186&&pw.x<=194)break;}
step(0,20);snap("SET");
step(D,20);step(0,5);snap("S1");
step(D,40);step(0,5);snap("S40");
for(var w2=0;w2<10;w2++){step(L,10);var pw2=oamPair(72);if(pw2.x>=135&&pw2.x<=145)break;}
step(0,20);snap("SET2");
for(var e=0;e<8;e++){step(R,10);var pe=oamPair(72);snap("E"+((e+1)*10));if(pe.x>=138&&pe.x<=143)break;}
step(0,20);snap("SET3");
step(U,20);step(0,5);snap("N1-6a?");
step(U,20);step(0,5);snap("N2");
step(U,20);step(0,5);snap("N3-64?");
console.log("DONE item158");
process.exit(0);
