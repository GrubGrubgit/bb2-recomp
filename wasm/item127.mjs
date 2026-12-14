// Item127: s0 phantom-collect v2 (earliest collect). Press at spawn (no goto),
// conv-watch, IMMEDIATE S-drive D150 with per-5f checks + COM/bright logs.
// Beats COM-kill (~f260-400 post-press) by starting ~200f earlier than item125.
import fs from "node:fs";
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
WebAssembly.Module.imports(mod).filter(function(i){return i.kind==="function";}).forEach(function(imp,idx){
var s=importSigs[idx];var r=(s!==undefined)?typeResult[sigToType[s]]:0;
env[imp.name]=function(){if(r===2)return 0n;return 0;};});
var ex=new WebAssembly.Instance(mod,{env:env}).exports;
var mem=function(){return new Uint8Array(ex.memory.buffer);};
if(ex.__wasm_call_ctors)ex.__wasm_call_ctors();
var rp=ex.malloc(romBuf.length+64);mem().set(romBuf,rp);
ex.bb_boot(rp,romBuf.length);
for(var f=1;f<3450;f++){ex.bb_set_pad(0,menuPad(f));ex.bb_set_pad(1,0);ex.bb_run_frame();}
ex.bb_dbg_wram_set(0x1ccd,0);
for(var g=3450;g<=3465;g++){ex.bb_set_pad(0,S);ex.bb_set_pad(1,0);ex.bb_run_frame();}
for(var h=3466;h<=4920;h++){ex.bb_set_pad(0,0);ex.bb_set_pad(1,0);ex.bb_run_frame();}
function H(x){return ("0000"+(x&0xffff).toString(16)).slice(-4);}
var G1=0x1a0c0;
function wramB(a){return ex.bb_dbg_wram_byte(a)&0xff;}
function stag(r,c){return wramB(G1+r*0x40+c*2);}
function mapW(r,c){return ex.bb_dbg_vram_word((ex.bb_dbg_bg2map()&0x7fff)+(r+3)*32+c)&0xffff;}
function oamPair(e0){var x=0,y=0;for(var e=e0;e<=e0+1;e++){var w=ex.bb_dbg_oam_word(e*2)&0xffff;x+=w&0xff;y+=(w>>8)&0xff;}return{x:x/2,y:y/2};}
function step(pad,n){for(var i=0;i<n;i++){ex.bb_set_pad(0,pad);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
function bright(){var m=mem(),ptr=ex.bb_video_ptr(),s=0;for(var i=0;i<256*224*4;i+=4*16)s+=m[ptr+i]+m[ptr+i+1]+m[ptr+i+2];return Math.round(s/(256*224/16));}
var X0=55,Y0=50,DX=17.1,DY=18.8;
function cellOf(p){return{r:Math.round((p.y-Y0)/DY+3),c:Math.round((p.x-X0)/DX+4)};}
console.log("atspawn p1="+JSON.stringify(cellOf(oamPair(72)))+" 42="+H(stag(4,2))+" 80f1="+H(wramB(0x80f1)));
for(var b=0;b<30;b++){ex.bb_set_pad(0,0x100);ex.bb_set_pad(1,0);ex.bb_run_frame();}
console.log("pressed");
var convAt=-1;
for(var fi=0;fi<25;fi++){step(0,10);
var cc=oamPair(64);
if(stag(4,2)===0&&convAt<0){convAt=fi*10;console.log("CONV f"+convAt+" 80f1="+H(wramB(0x80f1))+" com="+cc.x.toFixed(0)+","+cc.y.toFixed(0));}}
if(convAt<0){console.log("NOCONV abort");process.exit(0);}
console.log("preS 42="+H(stag(4,2))+" map="+H(mapW(4,2))+" 80f1="+H(wramB(0x80f1)));
var collected=false,voidRun=false;
for(var si=0;si<30;si++){step(D,5);
var st=stag(4,2),pp=cellOf(oamPair(72)),cc2=oamPair(64),br=bright();
if(br>350||br<100)voidRun=true;
if(si%3===0||st!==0||voidRun)console.log("s"+(si*5)+" 42="+H(st)+" p1="+JSON.stringify(pp)+" com="+cc2.x.toFixed(0)+","+cc2.y.toFixed(0)+" b="+br);
if(voidRun){console.log("VOID (blast/dark event)");break;}
if(st!==0){collected=true;break;}}
console.log("postS 42="+H(stag(4,2))+" map="+H(mapW(4,2))+" 80f1="+H(wramB(0x80f1))+" collected="+collected+" void="+voidRun);
console.log("DONE item127");
process.exit(0);