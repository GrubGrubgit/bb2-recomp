// Item109: virgin census for stages 0,1,2,3,4,6,7 (s5 done item106).
// Per stage: fresh boot, standard menu, 0x1ccd=N, S-confirm, idle 500f
// (COM passive window), then staging rows 1-11 + map rows 1-11 + soft/0a/0c
// counts + P1 OAM/regs (spawn intel for later nav). No movement, no bombs.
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
function H(x){return ('0000'+(x&0xffff).toString(16)).slice(-4);}
var G1=0x1a0c0;
var stages=[0,1,2,3,4,6,7];
for(var si=0;si<stages.length;si++){
  var N=stages[si];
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
  ex.bb_dbg_wram_set(0x1ccd,N);
  for(var g=3450;g<=3465;g++){ex.bb_set_pad(0,S);ex.bb_set_pad(1,0);ex.bb_run_frame();}
  for(var h=3466;h<=5420;h++){ex.bb_set_pad(0,0);ex.bb_set_pad(1,0);ex.bb_run_frame();}
  var bgBase=ex.bb_dbg_bg2map()&0x7fff;
  var n02=0,n0a=0,n0c=0;
  var srows=[];
  for(var r=1;r<=11;r++){var s='';
    for(var c=1;c<=15;c++){var v=ex.bb_dbg_wram_byte(G1+r*0x40+c*2)&0xff;
      if(v===0x02)n02++;else if(v===0x0a)n0a++;else if(v===0x0c)n0c++;
      s+=H(v).slice(2);}
    srows.push(r+':'+s);}
  var mrows=[];
  for(var r2=1;r2<=11;r2++){var m='';
    for(var c2=1;c2<=15;c2++){m+=' '+H(ex.bb_dbg_vram_word(bgBase+(r2+3)*32+c2));}
    mrows.push(r2+':'+m);}
  var ox=0,oy=0;
  for(var e=72;e<=73;e++){var w0=ex.bb_dbg_oam_word(e*2)&0xffff;ox+=w0&0xff;oy+=(w0>>8)&0xff;}
  var rx=ex.bb_dbg_wram_byte(0x2320)&0xff, ry=ex.bb_dbg_wram_byte(0x2321)&0xff;
  console.log('STAGE '+N+' soft02='+n02+' 0a='+n0a+' 0c='+n0c+' oam='+ox.toFixed(0)+','+oy.toFixed(0)+' regs='+rx+','+ry);
  srows.forEach(function(l){console.log('S'+N+'-STAG '+l);});
  mrows.forEach(function(l){console.log('S'+N+'-MAP '+l);});
}
console.log('DONE item109');
process.exit(0);
