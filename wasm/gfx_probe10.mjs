// GFX probe10: isolate which edit painted the checkerboard dots.
// A -> invert BG tile 0 -> B -> rotate OBJ pal8 -> C -> smiley+repoint -> D.
// Shot after each; diffs computed on-device as changed-pixel counts per
// 8x8 screen cell (32x28 grid) to localize.
import fs from 'node:fs';
var wasmPath = process.argv[2];
var romPath = process.argv[3];
var outDir = process.argv[4];
var mod = new WebAssembly.Module(fs.readFileSync(wasmPath));
var romBuf = fs.readFileSync(romPath);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20,R=0x80;
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1500,1515,S]];
var custom=[];
(function(){var f=1750;var seq=[D,D,R,R,D,R,R,S];seq.forEach(function(p){custom.push([f,f+8,p]);f+=20;});})();
var tail=[[2010,2022,R],[2130,2142,R],[2250,2262,R],[2370,2382,D],[2430,2442,R],[2550,2562,R],[2670,2682,D],[3090,3102,D],[3150,3162,R],[3300,3315,S]];
var menuSched=sched.concat(custom,tail);
function menuPad(f){for(var k=0;k<menuSched.length;k++){var s=menuSched[k];if(f>=s[0]&&f<s[1])return s[2];}return 0;}
var env={};
WebAssembly.Module.imports(mod).filter(function(i){return i.kind==='function';}).forEach(function(imp,idx){
  var s=importSigs[idx];var r=(s!==undefined)?typeResult[sigToType[s]]:0;
  env[imp.name]=function(){if(r===2)return 0n;return 0;};
});
var ex=new WebAssembly.Instance(mod,{env:env}).exports;
var MEM=function(){return new Uint8Array(ex.memory.buffer);};
if(ex.__wasm_call_ctors)ex.__wasm_call_ctors();
var rp=ex.malloc(romBuf.length+64);MEM().set(romBuf,rp);
console.log('boot rc='+ex.bb_boot(rp,romBuf.length));
for(var f=1;f<3450;f++){ex.bb_set_pad(0,menuPad(f));ex.bb_set_pad(1,0);ex.bb_run_frame();}
ex.bb_dbg_wram_set(0x1ccd,5);
for(var g=3450;g<=3465;g++){ex.bb_set_pad(0,S);ex.bb_set_pad(1,0);ex.bb_run_frame();}
for(var h=3466;h<=4920;h++){ex.bb_set_pad(0,0);ex.bb_set_pad(1,0);ex.bb_run_frame();}
function vrd(w){return ex.bb_dbg_vram_word(w)&0xffff;}
function vrw(w,v){ex.bb_dbg_vram_set(w,v&0xffff);}
function cgr(i){return ex.bb_dbg_cgram_word(i)&0x7fff;}
function cgw(i,v){ex.bb_dbg_cgram_set(i,v&0x7fff);}
function step(p0,frames){for(var k=0;k<frames;k++){ex.bb_set_pad(0,p0);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
function fb(){var m=MEM();var ptr=ex.bb_video_ptr();return Buffer.from(m.subarray(ptr,ptr+256*224*4));}
function cellDiff(A,B){
  // per 8x8 screen cell changed fraction; report cells with >10% changed
  var out=[];
  for(var cy=0;cy<28;cy++)for(var cx=0;cx<32;cx++){
    var n=0;
    for(var y=0;y<8;y++)for(var x=0;x<8;x++){
      var o=((cy*8+y)*256+(cx*8+x))*4;
      if(Math.abs(A[o]-B[o])+Math.abs(A[o+1]-B[o+1])+Math.abs(A[o+2]-B[o+2])>24)n++;
    }
    if(n>6)out.push('('+cx+','+cy+':'+n+')');
  }
  return out;
}
step(0,250);
var A=fb();
// edit 1: invert BG tile 0
for(var y=0;y<8;y++){
  var w0=vrd(0+y),w1=vrd(8+y);
  var b0=w0&255,b1=(w0>>8)&255,b2=w1&255,b3=(w1>>8)&255;
  var q0=0,q1=0,q2=0,q3=0;
  for(var x=0;x<8;x++){var bit=7-x;
    var v=((b0>>bit)&1)|(((b1>>bit)&1)<<1)|(((b2>>bit)&1)<<2)|(((b3>>bit)&1)<<3);
    v=15-v;
    if(v&1)q0|=(1<<bit);if(v&2)q1|=(1<<bit);if(v&4)q2|=(1<<bit);if(v&8)q3|=(1<<bit);}
  vrw(y,q0|(q1<<8));vrw(8+y,q2|(q3<<8));
}
step(0,5);
var B=fb();
console.log('A->B cells: '+cellDiff(A,B).join(' '));
// edit 2: rotate pal8
var pal=[];
for(var s2=0;s2<16;s2++)pal.push(cgr(128+s2));
for(var s3=1;s3<8;s3++)cgw(128+s3,pal[1+((s3-1+3)%7)]);
step(0,5);
var C=fb();
console.log('B->C cells: '+cellDiff(B,C).join(' '));
console.log('DONE gfx_probe10');
