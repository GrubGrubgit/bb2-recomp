// GFX probe2: OAM/highOam dynamics + VRAM nonzero histogram + bg3map.
// Same boot/menu as probe1 (stage 5, 1P+1COM via 3P/4P-OFF tail).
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
console.log('boot rc='+ex.bb_boot(rp,romBuf.length));
for(var f=1;f<3450;f++){ex.bb_set_pad(0,menuPad(f));ex.bb_set_pad(1,0);ex.bb_run_frame();}
ex.bb_dbg_wram_set(0x1ccd,5);
for(var g=3450;g<=3465;g++){ex.bb_set_pad(0,S);ex.bb_set_pad(1,0);ex.bb_run_frame();}
for(var h=3466;h<=4920;h++){ex.bb_set_pad(0,0);ex.bb_set_pad(1,0);ex.bb_run_frame();}
function H(x){return ('00000000'+(x>>>0).toString(16)).slice(-8);}
function oamSnap(){
  var a=[];
  for(var e=0;e<128;e++){a.push(ex.bb_dbg_oam_word(e*2)&0xffff, ex.bb_dbg_oam_word(e*2+1)&0xffff);}
  var hi=[];
  for(var j=0;j<32;j++)hi.push(ex.bb_dbg_oam_high(j)&0xff);
  return {oam:a,hi:hi};
}
function step(p0,frames){for(var k=0;k<frames;k++){ex.bb_set_pad(0,p0);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
step(0,250);
var s0=oamSnap();
console.log('hi0='+s0.hi.map(function(v){return v.toString(16);}).join(','));
console.log('raw0..7='+s0.oam.slice(0,8).map(function(v){return v.toString(16);}).join(','));
step(R,100);
var s1=oamSnap();
var diff=0;
for(var d=0;d<256;d++)if(s0.oam[d]!==s1.oam[d])diff++;
var hid=0;
for(var q=0;q<32;q++)if(s0.hi[q]!==s1.hi[q])hid++;
console.log('after R100: oamWordsChanged='+diff+' hiChanged='+hid);
console.log('raw0..7='+s1.oam.slice(0,8).map(function(v){return v.toString(16);}).join(','));
console.log('hi0='+s1.hi.map(function(v){return v.toString(16);}).join(','));
// VRAM histogram per 0x400-word block
var blocks=[];
for(var b=0;b<32;b++){var n=0;for(var w2=0;w2<0x400;w2++){if((ex.bb_dbg_vram_word(b*0x400+w2)&0xffff)!==0)n++;}blocks.push(n);}
console.log('vramNZper1K='+blocks.join(','));
// bg3map + neighbors
var m3=ex.bb_dbg_bg3map();
var mw=[];
for(var k=0;k<32;k++)mw.push((ex.bb_dbg_vram_word(m3+k)&0xffff).toString(16));
console.log('bg3map='+H(m3)+' w0..31='+mw.join(','));
// scan for tilemap-like dense region: any 32-word window with >24 nonzero in upper VRAM
var cands=[];
for(var base=0;base<0x8000-32;base+=32){var c=0;for(var t=0;t<32;t++){if((ex.bb_dbg_vram_word(base+t)&0xffff)!==0)c++;}if(c>24)cands.push(base.toString(16)+':'+c);}
console.log('dense32cands='+cands.slice(0,20).join(' '));
// screenshot to confirm P1 moved
function shot(tag){
  var m=mem();var ptr=ex.bb_video_ptr();
  var px=Buffer.from(m.subarray(ptr,ptr+256*224*4));
  var rgb=Buffer.alloc(256*224*3);
  for(var i=0,j=0;i<px.length;i+=4,j+=3){rgb[j]=px[i];rgb[j+1]=px[i+1];rgb[j+2]=px[i+2];}
  fs.writeFileSync(outDir+'/gfx_p2_'+tag+'.ppm',Buffer.concat([Buffer.from('P6\n256 224\n255\n','ascii'),rgb]));
}
shot('moved');
console.log('DONE gfx_probe2');
