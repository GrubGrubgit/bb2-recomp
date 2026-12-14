// Item136: s0 floor-custom collect. Mimic 00+1600 at ROM-floor (3,1), W-step from
// (3,2) onto it. Q: does step-on flip 00->08 + 80f1+1 on s0 (framework-on-floors)?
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
function wramW(a){return wramB(a)|(wramB(a+1)<<8);}
function stag(r,c){return wramB(G1+r*0x40+c*2);}
function setStag(r,c,v){ex.bb_dbg_wram_set(G1+r*0x40+c*2,v);}
function bgBase(){return ex.bb_dbg_bg2map()&0x7fff;}
function mapW(r,c){return ex.bb_dbg_vram_word(bgBase()+(r+3)*32+c)&0xffff;}
function setMap(r,c,v){ex.bb_dbg_vram_set(bgBase()+(r+3)*32+c,v);}
function oamPair(e0){var x=0,y=0;for(var e=e0;e<=e0+1;e++){var w=ex.bb_dbg_oam_word(e*2)&0xffff;x+=w&0xff;y+=(w>>8)&0xff;}return{x:x/2,y:y/2};}
function step(pad,n){for(var i=0;i<n;i++){ex.bb_set_pad(0,pad);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
function bright(){var m=mem(),ptr=ex.bb_video_ptr(),s=0;for(var i=0;i<256*224*4;i+=4*16)s+=m[ptr+i]+m[ptr+i+1]+m[ptr+i+2];return Math.round(s/(256*224/16));}
var X0=55,Y0=50,DX=17.1,DY=18.8;
function cellOf(p){return{r:Math.round((p.y-Y0)/DY+3),c:Math.round((p.x-X0)/DX+4)};}
function pxOf(r,c){return{x:X0+(c-4)*DX,y:Y0+(r-3)*DY};}
step(0,250);
var t=pxOf(3,2);
for(var i=0;i<16;i++){step(D,5);var p=oamPair(72);if(Math.abs(p.x-t.x)<6&&(t.y-p.y)<=2&&(t.y-p.y)>-8)break;}
step(0,10);
console.log("at32="+JSON.stringify(cellOf(oamPair(72)))+" 31stag="+H(stag(3,1))+" 31map="+H(mapW(3,1)));
setStag(3,1,0);setMap(3,1,0x1600);
step(0,2);
console.log("mimic 31stag="+H(stag(3,1))+" 31map="+H(mapW(3,1))+" (game re-render?)");
var res="TIMEOUT";
for(var si=0;si<30;si++){step(L,5);
var st=stag(3,1),pp=cellOf(oamPair(72)),br=bright();
if(si%3===0||st!==0)console.log("w"+(si*5)+" 31="+H(st)+" map="+H(mapW(3,1))+" p1="+JSON.stringify(pp)+" b="+br);
if(br>350||br<100){res="VOID";break;}
if(st!==0){res="FLIP";break;}
if(pp.c===1){res="ENTERED-NOFLIP";break;}}
console.log("post 31="+H(stag(3,1))+" map="+H(mapW(3,1))+" 80f1="+H(wramB(0x80f1))+" res="+res);
console.log("DONE item136");
process.exit(0);