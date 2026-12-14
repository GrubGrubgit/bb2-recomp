// Item119: round-1 vs round-2 virgin grid diff (s5, P1 bombs work here).
// Settle, snapshot A (221 staging B), suicide bomb at spawn (sit), ride
// death -> scoreboard -> round 2, snapshot B on round-2 entry, diff.
// Decides: identical rounds vs per-round soft randomization.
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
ex.bb_dbg_wram_set(0x1ccd,5);
for(var g=3450;g<=3465;g++){ex.bb_set_pad(0,S);ex.bb_set_pad(1,0);ex.bb_run_frame();}
for(var h=3466;h<=4920;h++){ex.bb_set_pad(0,0);ex.bb_set_pad(1,0);ex.bb_run_frame();}
function H(x){return ('0000'+(x&0xffff).toString(16)).slice(-4);}
var G1=0x1a0c0;
function wramB(a){return ex.bb_dbg_wram_byte(a)&0xff;}
function oamPair(e0){var x=0,y=0;for(var e=e0;e<=e0+1;e++){var w=ex.bb_dbg_oam_word(e*2)&0xffff;x+=w&0xff;y+=(w>>8)&0xff;}return{x:x/2,y:y/2};}
function step(pad,n){for(var i=0;i<n;i++){ex.bb_set_pad(0,pad);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
function bright(){var m=mem(),ptr=ex.bb_video_ptr(),s=0;for(var i=0;i<256*224*4;i+=4*16)s+=m[ptr+i]+m[ptr+i+1]+m[ptr+i+2];return Math.round(s/(256*224/16));}
function snapGrid(){var a=new Array(221),i=0;for(var r=0;r<13;r++)for(var c=0;c<17;c++,i++)a[i]=wramB(G1+r*0x40+c*2);return a;}
function step2(n){for(var i=0;i<n;i++)ex.bb_run_frame();}
step(0,250);
var A=snapGrid();
console.log('snapA ok');
// suicide bomb at spawn (sit)
for(var b=0;b<30;b++){ex.bb_set_pad(0,0x100);ex.bb_set_pad(1,0);ex.bb_run_frame();}
console.log('pressed');
// ride: wait for P1 death (parked), then scoreboard/fade, then round-2
// (P1 back at spawn + bright normal). Poll every 50f up to 2000f.
var dead=false,r2=false,B=null;
for(var w=0;w<40;w++){
  step2(50);
  var pp=oamPair(72),br=bright();
  var parked=(pp.x>200&&pp.y>200);
  if(!dead&&parked){dead=true;console.log('P1 dead +'+(w*50+50)+'f');}
  if(dead&&!parked&&br>100){
    // candidate round-2: verify stability over 100f (not a flicker)
    step2(100);
    var pp2=oamPair(72);
    if(!(pp2.x>200&&pp2.y>200)){r2=true;B=snapGrid();console.log('round2 entry +'+(w*50+150)+'f oam='+pp2.x.toFixed(0)+','+pp2.y.toFixed(0)+' bright='+bright());break;}
  }
  if(w%4===3)console.log('ride +'+((w+1)*50)+'f p1='+pp.x.toFixed(0)+','+pp.y.toFixed(0)+' b='+br);
}
if(!r2){console.log('NO round2 detected');process.exit(1);}
var diffs=[];
for(var i=0;i<221;i++)if(A[i]!==B[i])diffs.push(((i/17)|0)+','+(i%17)+':'+H(A[i])+'->'+H(B[i]));
console.log('DIFFN='+diffs.length);
console.log(diffs.slice(0,40).join(' '));
// soft-cell-only diff count (tile 02 in either)
var soft=diffs.filter(function(d){return d.indexOf(':02->')>=0||d.indexOf('->02')>=0;});
console.log('SOFTDIFFN='+soft.length+' '+soft.slice(0,20).join(' '));
console.log('DONE item119');
process.exit(0);
