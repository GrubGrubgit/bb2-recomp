// GFX probe5: bomb + fire rendering. Spawn bomb (proven cage38a recipe),
// OAM-live + BG2-map + BG1-map diffs at fuse/fire times.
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
function snap(){
  var o=[];for(var e=0;e<256;e++)o.push(ex.bb_dbg_oam_word(e)&0xffff);
  var m2=[];for(var k=0;k<0x400;k++)m2.push(ex.bb_dbg_vram_word(0x4000+k)&0xffff);
  var m1=[];for(var k2=0;k2<0x400;k2++)m1.push(ex.bb_dbg_vram_word(0x5800+k2)&0xffff);
  return {oam:o,map2:m2,map1:m1};
}
function live(o){
  var out=[];
  for(var e=0;e<128;e++){var x=o[e*2]&0xff,y=(o[e*2]>>8)&0xff,t=o[e*2+1]&0xff,a=(o[e*2+1]>>8)&0xff;
    if(x!==255||y!==224)out.push('e'+e+' x='+x+' y='+y+' t='+t+' a='+a.toString(16)+'h');}
  return out;
}
function step(p0,frames){for(var k=0;k<frames;k++){ex.bb_set_pad(0,p0);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
function bright(){
  var m=mem();var ptr=ex.bb_video_ptr();var n=0;
  for(var y=30;y<220;y++)for(var x=8;x<248;x++){var o=(y*256+x)*4;
    if(m[ptr+o]>200&&m[ptr+o+1]>200&&m[ptr+o+2]>150)n++;}
  return n;
}
step(0,250);
var A=snap();
console.log('A live: '+live(A.oam).join(' | '));
step(0x100,30);
console.log('pressed, bright='+bright());
step(0,30);
var B=snap();
console.log('B(+30) live: '+live(B.oam).join(' | ')+' bright='+bright());
var nb=0;
for(var d=0;d<256;d++)if(A.oam[d]!==B.oam[d]){console.log('  oam w'+d+': '+A.oam[d].toString(16)+'->'+B.oam[d].toString(16));nb++;}
console.log('oamdiffs='+nb);
for(var f2=0;f2<6;f2++){
  step(0,20);
  var br=bright();
  console.log('f+'+((f2+1)*20+60)+' bright='+br);
}
var C=snap();
console.log('C(fire?) live: '+live(C.oam).join(' | '));
var nc=0;
for(var d2=0;d2<256;d2++)if(B.oam[d2]!==C.oam[d2]){if(nc<20)console.log('  oam w'+d2+': '+B.oam[d2].toString(16)+'->'+C.oam[d2].toString(16));nc++;}
console.log('oamdiffs='+nc);
var mg=0;
for(var t=0;t<0x400;t++)if(B.map2[t]!==C.map2[t]){if(mg<20)console.log('  map2+'+t.toString(16)+': '+B.map2[t].toString(16)+'->'+C.map2[t].toString(16));mg++;}
console.log('map2diffs='+mg);
var mh=0;
for(var t2=0;t2<0x400;t2++)if(B.map1[t2]!==C.map1[t2]){if(mh<20)console.log('  map1+'+t2.toString(16)+': '+B.map1[t2].toString(16)+'->'+C.map1[t2].toString(16));mh++;}
console.log('map1diffs='+mh);
console.log('DONE gfx_probe5');
