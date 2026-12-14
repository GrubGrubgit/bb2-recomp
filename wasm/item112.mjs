// Item112: s7 (5,2) bomb forensics (COM-gated press + ASCII film).
// Replicates item111 prefix; waits until COM (OAM 64/65) >60px from P1,
// presses 0x100 30f, escapes N, films 40x10f (ASCII 32x28 + bright +
// P1/COM OAM), post mapdiff. Discriminates fizzle vs blast + P1 fate.
import fs from 'node:fs';
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:1,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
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
function dist(a,b){return Math.hypot(a.x-b.x,a.y-b.y);}
var X0=55,Y0=50,DX=17.1,DY=18.8;
function cellOf(p){return{r:Math.round((p.y-Y0)/DY+3),c:Math.round((p.x-X0)/DX+4)};}
function pxOf(r,c){return{x:X0+(c-4)*DX,y:Y0+(r-3)*DY};}
function step(pad,n){for(var i=0;i<n;i++){ex.bb_set_pad(0,pad);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
var CH=' .:+*#@';
function ascii(){
  var m=mem(),ptr=ex.bb_video_ptr(),out=[];
  for(var by=0;by<28;by++){var row='';
    for(var bx=0;bx<32;bx++){var s=0,n=0;
      for(var y=0;y<8;y+=2)for(var x=0;x<8;x+=2){var o=ptr+((by*8+y)*256+(bx*8+x))*4;s+=m[o]+m[o+1]+m[o+2];n+=3;}
      var b=s/n/255;row+=CH[Math.min(6,(b*7)|0)];}
    out.push(row);}
  return out.join('\n');
}
function bright(){var m=mem(),ptr=ex.bb_video_ptr(),s=0;for(var i=0;i<256*224*4;i+=4*16)s+=m[ptr+i]+m[ptr+i+1]+m[ptr+i+2];return Math.round(s/(256*224/16));}
function goto(r,c,pad,maxf){
  var t=pxOf(r,c),p0=p1();
  for(var i=0;i<maxf;i+=5){
    step(pad,5);
    var p=p1(),dx=t.x-p.x,dy=t.y-p.y;
    var done=(pad===D&&dy<=2&&Math.abs(dx)<6)||(pad===0x10&&dy>=-2&&Math.abs(dx)<6)||(pad===0x40&&dx>=-2&&Math.abs(dy)<6)||(pad===R&&dx<=2&&Math.abs(dy)<6);
    if(done)return{ok:true,p:p};
    if(i>=30&&(Math.abs(p.x-p0.x)+Math.abs(p.y-p0.y))<2)return{ok:false,p:p};
  }
  return{ok:false,p:p1()};
}
var N=0x10,W=0x40;
step(0,250);
console.log('spawn p1='+JSON.stringify(p1())+' com='+JSON.stringify(com())+' d='+dist(p1(),com()).toFixed(0));
var gl=goto(5,2,D,120);
console.log('S-leg '+(gl.ok?'OK':'FAIL')+' p1='+JSON.stringify(cellOf(gl.p)));
step(0,40);
var pA=p1(),cA=com();
console.log('aligned p1='+pA.x.toFixed(0)+','+pA.y.toFixed(0)+' cell='+JSON.stringify(cellOf(pA))+' com='+cA.x.toFixed(0)+','+cA.y.toFixed(0)+' d='+dist(pA,cA).toFixed(0));
// COM gate: wait until COM >60px away (max 300f), P1 holds still
var gated=false;
for(var gw=0;gw<60;gw++){step(0,5);if(dist(p1(),com())>60){gated=true;break;}}
console.log('gate '+(gated?'OPEN':'TIMEOUT')+' com='+JSON.stringify(com())+' d='+dist(p1(),com()).toFixed(0));
var cells=[[5,2],[4,2],[6,2],[5,1],[5,3]];
console.log('pre '+cells.map(function(k){return H(stag(k[0],k[1]));}).join(' '));
for(var b=0;b<30;b++){ex.bb_set_pad(0,0x100);ex.bb_set_pad(1,0);ex.bb_run_frame();}
console.log('pressed 80f1='+H(wramB(0x80f1)));
var ge=goto(3,2,N,60);
console.log('escape '+(ge.ok?'OK':'FAIL'));
// film 40x10f
for(var fi=0;fi<40;fi++){
  step(0,10);
  var pp=p1(),cc=com();
  console.log('f'+(fi*10)+' b='+bright()+' p1='+pp.x.toFixed(0)+','+pp.y.toFixed(0)+JSON.stringify(cellOf(pp))+' com='+cc.x.toFixed(0)+','+cc.y.toFixed(0)+' 80f1='+H(wramB(0x80f1)));
  if(fi%5===0){console.log('--- ascii f'+(fi*10)+' ---');console.log(ascii());}
}
console.log('post '+cells.map(function(k){return H(stag(k[0],k[1]))+':'+H(mapW(k[0],k[1]));}).join(' '));
console.log('DONE item112');
process.exit(0);
