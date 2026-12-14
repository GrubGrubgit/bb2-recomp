// Item114: s7 bomb long-fuse + spawn-bomb + COM-bomb watch.
// Q: do s7 P1 bombs detonate late (>250f), never, or only on some cells?
// Does COM's bomb work on s7? One run: press#1@(5,2), escape, watch 500f;
// return, press#2@spawn, watch 300f. Log COM bombs (bright+mapdiff) too.
import fs from 'node:fs';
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
WebAssembly.Module.imports(mod).filter(function(i){return i.kind==='function';}).forEach(function(imp,idx){
  var s=importSigs[idx];var r=(s!==undefined)?typeResult[sigToType[s]]:0;
  env[imp.name]=function(){if(r===2)return 0n;return 0;};
});
var ex=new WebAssembly.Instance(mod,{env:env}).exports;
var mem=function(){return new Uint8Array(ex.memory.buffer);};
if(ex.__wasm_call_ctors)ex.__wasm_call_ctors();
var rp=ex.malloc(romBuf.length+64);mem().set(romBuf,rp);
ex.bb_boot(rp,romBuf.length);
for(var f=1;f<3450;f++){ex.bb_set_pad(0,menuPad(f));ex.bb_set_pad(1,0);ex.bb_run_frame();}
ex.bb_dbg_wram_set(0x1ccd,7);
for(var g=3450;g<=3465;g++){ex.bb_set_pad(0,S);ex.bb_set_pad(1,0);ex.bb_run_frame();}
for(var h=3466;h<=4920;h++){ex.bb_set_pad(0,0);ex.bb_set_pad(1,0);ex.bb_run_frame();}
function H(x){return ('0000'+(x&0xffff).toString(16)).slice(-4);}
var G1=0x1a0c0;
function wramB(a){return ex.bb_dbg_wram_byte(a)&0xff;}
function bgBase(){return ex.bb_dbg_bg2map()&0x7fff;}
function mapW(r,c){return ex.bb_dbg_vram_word(bgBase()+(r+3)*32+c)&0xffff;}
function stag(r,c){return wramB(G1+r*0x40+c*2);}
function oamPair(e0){var x=0,y=0;for(var e=e0;e<=e0+1;e++){var w=ex.bb_dbg_oam_word(e*2)&0xffff;x+=w&0xff;y+=(w>>8)&0xff;}return{x:x/2,y:y/2};}
function p1(){return oamPair(72);}
function com(){return oamPair(64);}
var X0=55,Y0=50,DX=17.1,DY=18.8;
function cellOf(p){return{r:Math.round((p.y-Y0)/DY+3),c:Math.round((p.x-X0)/DX+4)};}
function pxOf(r,c){return{x:X0+(c-4)*DX,y:Y0+(r-3)*DY};}
function step(pad,n){for(var i=0;i<n;i++){ex.bb_set_pad(0,pad);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
function bright(){var m=mem(),ptr=ex.bb_video_ptr(),s=0;for(var i=0;i<256*224*4;i+=4*16)s+=m[ptr+i]+m[ptr+i+1]+m[ptr+i+2];return Math.round(s/(256*224/16));}
function goto(r,c,pad,maxf){
  var t=pxOf(r,c),p0=p1();
  for(var i=0;i<maxf;i+=5){
    step(pad,5);
    var p=p1(),dx=t.x-p.x,dy=t.y-p.y;
    var done=(pad===D&&dy<=2&&Math.abs(dx)<6)||(pad===0x10&&dy>=-2&&Math.abs(dx)<6)||(pad===R&&dx<=2&&Math.abs(dy)<6);
    if(done)return{ok:true,p:p};
    if(i>=30&&(Math.abs(p.x-p0.x)+Math.abs(p.y-p0.y))<2)return{ok:false,p:p};
  }
  return{ok:false,p:p1()};
}
var N=0x10;
function snap5(r,c){return [[r,c],[r-1,c],[r+1,c],[r,c-1],[r,c+1]].map(function(k){return H(stag(k[0],k[1]));}).join(' ');}
step(0,250);
goto(5,2,D,120);step(0,40);
console.log('at52 cell='+JSON.stringify(cellOf(p1())));
console.log('pre1 '+snap5(5,2));
for(var b=0;b<30;b++){ex.bb_set_pad(0,0x100);ex.bb_set_pad(1,0);ex.bb_run_frame();}
console.log('press1 80f1='+H(wramB(0x80f1)));
goto(3,2,N,60);
// watch 500f: per-10f bright + positions + 80f1; flag spikes >400
var spikes=[];
for(var w1=0;w1<50;w1++){step(0,10);var br=bright();if(br>400)spikes.push('+'+(w1*10)+'f:'+br);
  if(w1%10===0)console.log('w1 +'+(w1*10)+'f b='+br+' p1='+JSON.stringify(cellOf(p1()))+' com='+com().x.toFixed(0)+','+com().y.toFixed(0)+' 80f1='+H(wramB(0x80f1)));}
console.log('spikes1='+(spikes.join(' ')||'none'));
console.log('post1 '+snap5(5,2)+' vs pre');
// back to spawn, press at spawn, watch 300f
var g2=goto(2,2,N,80);
console.log('return '+(g2.ok?'OK':'FAIL')+' cell='+JSON.stringify(cellOf(p1())));
step(0,40);
console.log('pre2 '+snap5(2,2));
for(var b2=0;b2<30;b2++){ex.bb_set_pad(0,0x100);ex.bb_set_pad(1,0);ex.bb_run_frame();}
console.log('press2 80f1='+H(wramB(0x80f1)));
var spikes2=[];
for(var w2=0;w2<30;w2++){step(0,10);var br2=bright();if(br2>400)spikes2.push('+'+(w2*10)+'f:'+br2);
  if(w2%10===0)console.log('w2 +'+(w2*10)+'f b='+br2+' p1='+JSON.stringify(cellOf(p1()))+' com='+com().x.toFixed(0)+','+com().y.toFixed(0)+' 80f1='+H(wramB(0x80f1)));}
console.log('spikes2='+(spikes2.join(' ')||'none'));
console.log('post2 '+snap5(2,2));
console.log('DONE item114');
process.exit(0);
