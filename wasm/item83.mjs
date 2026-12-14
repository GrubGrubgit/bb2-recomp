// Item83: XY write test (do 0x2320/0x2321 drive P1?).
// Boot s5, settle, read regs + OAM. Write 0x2320/0x2321 (+mirrors 0x2324/0x2325)
// to shifted values, step 60f, read OAM (teleport?) + regs (held?).
// Also try X-only and Y-only writes. OAM-72/73 is ground truth.
import fs from 'node:fs';
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20,R=0x80;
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
function regs(){
  return 'x='+H(ex.bb_dbg_wram_byte(0x2320)&0xff)+' y='+H(ex.bb_dbg_wram_byte(0x2321)&0xff)+' x2='+H(ex.bb_dbg_wram_byte(0x2324)&0xff)+' y2='+H(ex.bb_dbg_wram_byte(0x2325)&0xff);
}
function oam(){
  var ox=0,oy=0;
  for(var e=72;e<=73;e++){var w0=ex.bb_dbg_oam_word(e*2)&0xffff;ox+=w0&0xff;oy+=(w0>>8)&0xff;}
  return 'oam='+Math.round(ox/2)+','+Math.round(oy/2);
}
function step(d0,frames){for(var k=0;k<frames;k++){ex.bb_set_pad(0,d0);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
step(0,250);
console.log('settle '+regs()+' '+oam());
var x0=ex.bb_dbg_wram_byte(0x2320)&0xff, y0=ex.bb_dbg_wram_byte(0x2321)&0xff;
console.log('base x0='+x0+' y0='+y0);
// Try Y+40 write (both + mirror)
ex.bb_dbg_wram_set(0x2321,(y0+40)&0xff);
ex.bb_dbg_wram_set(0x2325,(y0+40)&0xff);
step(0,10);
console.log('after Y+40 write+10f '+regs()+' '+oam()+' (held? moved?)');
step(0,50);
console.log('after +60f '+regs()+' '+oam());
// restore Y, try X+40
ex.bb_dbg_wram_set(0x2321,y0&0xff);
ex.bb_dbg_wram_set(0x2325,y0&0xff);
ex.bb_dbg_wram_set(0x2320,(x0+40)&0xff);
ex.bb_dbg_wram_set(0x2324,(x0+40)&0xff);
step(0,10);
console.log('after X+40 write+10f '+regs()+' '+oam());
step(0,50);
console.log('after +60f '+regs()+' '+oam());
console.log('DONE item83');
