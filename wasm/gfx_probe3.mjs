// GFX probe3: WHERE do moving players live? OAM vs BG2-map diff across D45.
// Settle, snap A (full OAM + hi + BG2 map 0x4000-0x43FF), D45 south, snap B.
// Report: changed OAM word indices (before->after), changed map words.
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
function snap(){
  var o=[];for(var e=0;e<256;e++)o.push(ex.bb_dbg_oam_word(e)&0xffff);
  var hi=[];for(var j=0;j<32;j++)hi.push(ex.bb_dbg_oam_high(j)&0xff);
  var mp=[];for(var k=0;k<0x400;k++)mp.push(ex.bb_dbg_vram_word(0x4000+k)&0xffff);
  return {oam:o,hi:hi,map:mp};
}
function step(p0,frames){for(var k=0;k<frames;k++){ex.bb_set_pad(0,p0);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
function shot(tag){
  var m=mem();var ptr=ex.bb_video_ptr();
  var px=Buffer.from(m.subarray(ptr,ptr+256*224*4));
  var rgb=Buffer.alloc(256*224*3);
  for(var i=0,j=0;i<px.length;i+=4,j+=3){rgb[j]=px[i];rgb[j+1]=px[i+1];rgb[j+2]=px[i+2];}
  fs.writeFileSync(outDir+'/gfx_p3_'+tag+'.ppm',Buffer.concat([Buffer.from('P6\n256 224\n255\n','ascii'),rgb]));
}
step(0,250);
var A=snap();shot('A_settled');
step(D,45);
var B=snap();shot('B_south');
var oc=0;
for(var d=0;d<256;d++){if(A.oam[d]!==B.oam[d]){var e2=(d>>1);var isX=(d&1)===0;
  console.log('oam w'+d+' (entry'+e2+(isX?' xy':' tile')+'): '+A.oam[d].toString(16)+' -> '+B.oam[d].toString(16));oc++;}}
console.log('oamChanged='+oc);
var hc=0;
for(var q=0;q<32;q++)if(A.hi[q]!==B.hi[q]){console.log('hi '+q+': '+A.hi[q].toString(16)+' -> '+B.hi[q].toString(16));hc++;}
console.log('hiChanged='+hc);
var mc=0;
for(var t=0;t<0x400;t++){if(A.map[t]!==B.map[t]){if(mc<40)console.log('map+'+t.toString(16)+': '+A.map[t].toString(16)+' -> '+B.map[t].toString(16));mc++;}}
console.log('mapChanged='+mc);
console.log('DONE gfx_probe3');
