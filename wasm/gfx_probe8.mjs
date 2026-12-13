// GFX probe8: headless proof that VRAM/CGRAM overrides render.
// Settle stage 5, shot A; then (1) invert top-used BG tile pixels,
// (2) rotate OBJ pal 8 (P1 costume), (3) smiley into free BG tile 0x280 +
// repoint one floor cell at it. Shot B. Report map census top-5.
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
var mem=function(){return new Uint8Array(ex.memory.buffer);};
if(ex.__wasm_call_ctors)ex.__wasm_call_ctors();
var rp=ex.malloc(romBuf.length+64);mem().set(romBuf,rp);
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
function shot(tag){
  var m=mem();var ptr=ex.bb_video_ptr();
  var px=Buffer.from(m.subarray(ptr,ptr+256*224*4));
  var rgb=Buffer.alloc(256*224*3);
  for(var i=0,j=0;i<px.length;i+=4,j+=3){rgb[j]=px[i];rgb[j+1]=px[i+1];rgb[j+2]=px[i+2];}
  fs.writeFileSync(outDir+'/gfx_p8_'+tag+'.ppm',Buffer.from('P6\n256 224\n255\n','ascii')?Buffer.concat([Buffer.from('P6\n256 224\n255\n','ascii'),rgb]):rgb);
}
step(0,250);
// census BG2 map
var counts={};
for(var k=0;k<0x400;k++){var t=vrd(0x4000+k)&0x3ff;counts[t]=(counts[t]||0)+1;}
var arr=Object.keys(counts).map(function(x){return[+x,counts[x]];});
arr.sort(function(a,b){return b[1]-a[1];});
console.log('top5='+arr.slice(0,5).map(function(e){return 't'+e[0]+'x'+e[1];}).join(' '));
var floorT=arr[0][0];
shot('A');
// (1) invert floor tile pixels (BG base 0x0000)
var B=0x0000+floorT*16;
for(var y=0;y<8;y++){
  var w0=vrd(B+y),w1=vrd(B+8+y);
  var b0=w0&255,b1=(w0>>8)&255,b2=w1&255,b3=(w1>>8)&255;
  var p0=[],p1=[],p2=[],p3=[];
  for(var x=0;x<8;x++){var bit=7-x;
    var v=((b0>>bit)&1)|(((b1>>bit)&1)<<1)|(((b2>>bit)&1)<<2)|(((b3>>bit)&1)<<3);
    v=15-v;
    p0.push((v&1)?bit:0);p1.push((v&2)?bit:0);p2.push((v&4)?bit:0);p3.push((v&8)?bit:0);
  }
  function bits(a){var r=0;for(var q=0;q<8;q++)if(a[q]!==0&&a[q]!==undefined)r|=(1<<a[q]);return r;}
  vrw(B+y,bits(p0)|(bits(p1)<<8));
  vrw(B+8+y,bits(p2)|(bits(p3)<<8));
}
// (2) rotate P1 palette (obj pal 8 = cgram 128-143): swap slots 1..7
var pal=[];
for(var s2=0;s2<16;s2++)pal.push(cgr(128+s2));
var rot=pal.slice();
for(var s3=1;s3<8;s3++)rot[s3]=pal[1+((s3-1+3)%7)];
for(var s4=0;s4<16;s4++)cgw(128+s4,rot[s4]);
console.log('pal8 was: '+pal.map(function(v){return v.toString(16);}).join(','));
// (3) smiley into free BG tile 0x280 + repoint first floor cell
var F=0x0000+0x280*16;
var sm=[0,0,1,1,1,1,0,0,
        0,1,0,0,0,0,1,0,
        1,0,1,0,0,1,0,1,
        1,0,0,0,0,0,0,1,
        1,0,1,0,0,1,0,1,
        1,0,0,1,1,0,0,1,
        0,1,0,0,0,0,1,0,
        0,0,1,1,1,1,0,0];
for(var yy=0;yy<8;yy++){
  var q0=0,q1=0,q2=0,q3=0;
  for(var xx=0;xx<8;xx++){var vv=sm[yy*8+xx]&15,bb2=7-xx;
    if(vv&1)q0|=(1<<bb2);if(vv&2)q1|=(1<<bb2);if(vv&4)q2|=(1<<bb2);if(vv&8)q3|=(1<<bb2);}
  vrw(F+yy,q0|(q1<<8));vrw(F+8+yy,q2|(q3<<8));
}
var cell=-1,oldw=0;
for(var k2=0;k2<0x400;k2++){var w=vrd(0x4000+k2);if((w&0x3ff)===floorT){cell=k2;oldw=w;break;}}
console.log('floor cell +'+cell.toString(16)+' word '+oldw.toString(16));
if(cell>=0)vrw(0x4000+cell,(oldw&0xfc00)|0x280);
step(0,5);
shot('B');
console.log('DONE gfx_probe8');
