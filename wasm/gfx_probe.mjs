// GFX probe: battle stage 5 settled-round PPU dump (bgmode/maps/chr/scroll/cgram/oam/vram).
// Reuses cage61 menu harness (1P+1COM). Writes dumps next to wasm + logs summary.
import fs from 'node:fs';
import path from 'node:path';
var wasmPath = process.argv[2];
var romPath = process.argv[3];
var outDir = process.argv[4] || path.dirname(wasmPath);
var wasmBuf = fs.readFileSync(wasmPath);
var romBuf = fs.readFileSync(romPath);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20,R=0x80,L=0x40,U=0x10;
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1500,1515,S]];
var custom=[];
(function(){var f=1750;var seq=[D,D,R,R,D,R,R,S];seq.forEach(function(p){custom.push([f,f+8,p]);f+=20;});})();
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
var rc=ex.bb_boot(rp,romBuf.length);
console.log('boot rc='+rc);
for(var f=1;f<3450;f++){ex.bb_set_pad(0,menuPad(f));ex.bb_set_pad(1,0);ex.bb_run_frame();}
ex.bb_dbg_wram_set(0x1ccd,5);
for(var g=3450;g<=3465;g++){ex.bb_set_pad(0,S);ex.bb_set_pad(1,0);ex.bb_run_frame();}
for(var h=3466;h<=4920;h++){ex.bb_set_pad(0,0);ex.bb_set_pad(1,0);ex.bb_run_frame();}
for(var s=0;s<250;s++){ex.bb_set_pad(0,0);ex.bb_set_pad(1,0);ex.bb_run_frame();}
function H(x){return ('00000000'+(x>>>0).toString(16)).slice(-8);}
console.log('bgmode='+ex.bb_dbg_bgmode()+' bg1map='+H(ex.bb_dbg_bg1map())+' bg1chr='+H(ex.bb_dbg_bg1chr())+
 ' bg2map='+H(ex.bb_dbg_bg2map())+' bg2chr='+H(ex.bb_dbg_bg2chr())+
 ' bg3map='+H(ex.bb_dbg_bg3map())+' bg3chr='+H(ex.bb_dbg_bg3chr())+
 ' obsel='+H(ex.bb_dbg_obsel())+' h0='+ex.bb_dbg_hscroll(0)+' v0='+ex.bb_dbg_vscroll(0)+
 ' main='+ex.bb_dbg_screen_main());
// CGRAM 256
var cg=[];for(var i=0;i<256;i++)cg.push(ex.bb_dbg_cgram_word(i)&0x7fff);
fs.writeFileSync(outDir+'/gfx_cgram.bin',Buffer.from(new Uint16Array(cg).buffer));
console.log('cgram[0..15]='+cg.slice(0,16).map(function(v){return v.toString(16);}).join(','));
// OAM 128 entries
var oam=[];
for(var e=0;e<128;e++){var w0=ex.bb_dbg_oam_word(e*2)&0xffff,w1=ex.bb_dbg_oam_word(e*2+1)&0xffff;
  var x=w0&0xff,y=(w0>>8)&0xff,t=w1&0xff,a=(w1>>8)&0xff;
  oam.push([x,y,t,a]);}
var oamLive=oam.map(function(o,i){return {i:i,x:o[0],y:o[1],t:o[2],a:o[3]};}).filter(function(o){return !(o.x===0&&o.y===0&&o.t===0&&o.a===0);});
console.log('oam_live='+oamLive.length);
oamLive.slice(0,64).forEach(function(o){console.log('oam '+o.i+' x='+o.x+' y='+o.y+' tile='+o.t+' attr='+o.a.toString(16));});
fs.writeFileSync(outDir+'/gfx_oam.json',JSON.stringify(oamLive));
// VRAM full 32k words
var vw=new Uint16Array(0x8000);
for(var w=0;w<0x8000;w++)vw[w]=ex.bb_dbg_vram_word(w)&0xffff;
fs.writeFileSync(outDir+'/gfx_vram.bin',Buffer.from(vw.buffer));
function hash(u8){var h=0x811c9dc5;for(var k=0;k<u8.length;k++){h^=u8[k];h=Math.imul(h,0x01000193)>>>0;}return ('00000000'+h.toString(16)).slice(-8);}
console.log('vram_hash='+hash(Buffer.from(vw.buffer)));
// map-area peek: dump bg1map 32x32 words + bg2map
function dumpMap(base,count){var a=[];for(var k=0;k<count;k++)a.push(ex.bb_dbg_vram_word(base+k)&0xffff);return a;}
var m1=ex.bb_dbg_bg1map(),m2=ex.bb_dbg_bg2map();
console.log('bg1map_base='+H(m1)+' words0..31='+dumpMap(m1,32).map(function(v){return v.toString(16);}).join(','));
console.log('bg2map_base='+H(m2)+' words0..31='+dumpMap(m2,32).map(function(v){return v.toString(16);}).join(','));
console.log('DONE gfx_probe');
