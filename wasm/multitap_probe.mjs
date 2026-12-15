import fs from "node:fs";
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
function HX(x,n){ var s=(x>>>0).toString(16); while(s.length<n) s="0"+s; return s; }
var importSigs = [0,4,1,4,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var mod = new WebAssembly.Module(wasmBuf);
var env = {};
WebAssembly.Module.imports(mod).filter(function(i){return i.kind==="function";}).forEach(function(imp,idx){
  var s = importSigs[idx]; var r = (s!==undefined)?typeResult[sigToType[s]]:0;
  env[imp.name] = function(){ if(r===2) return 0n; return 0; };
});
var ex = new WebAssembly.Instance(mod,{env:env}).exports;
if (ex.__wasm_call_ctors) ex.__wasm_call_ctors();
var mem = function(){ return new Uint8Array(ex.memory.buffer); };
var rp = ex.malloc(romBuf.length+64); mem().set(romBuf,rp);
ex.bb_boot(rp,romBuf.length);
function step(pad,n){ for(var i=0;i<n;i++){ ex.bb_set_pad(0,pad); ex.bb_set_pad(1,0); ex.bb_run_frame(); } }
function press(pad){ step(pad,15); step(0,150); }
function D(){ var v = ex.bb_menu_dbg9()>>>0; return "blk="+(v&15)+" itm="+((v>>4)&15)+" sud="+((v>>8)&15)+" live="+((v>>12)&1)+" wait="+((v>>13)&1)+" sqz="+((v>>14)&7); }
function oamLive(){ var n=0; for(var e=0;e<128;e++){ var w0=ex.bb_dbg_oam_word(e*2)&0xffff, w1=ex.bb_dbg_oam_word(e*2+1)&0xffff; if(w0===0&&w1===0) continue; var x=w0&0xff, y=(w0>>8)&0xff; if(x===255&&y===224) continue; n++; } return n; }
function pocket(){ var s=""; for(var r=0;r<5;r++){ for(var c=0;c<5;c++){ var a=0x1a0c0+r*0x40+c*2; s+=HX(ex.bb_dbg_wram_byte(a)&0xff,2); } s+="|"; } return s; }
function t12(){ return (ex.bb_dbg_wram_byte(0x5e12)&0xff)|((ex.bb_dbg_wram_byte(0x5e13)&0xff)<<8); }

const fsnap=()=>Array.from({length:4},(_,i)=>[0,1].map(j=>ex.bb_dbg_wram_byte(0x14050+i*2+j)&255));
const live=()=>Array.from({length:128},(_,i)=>[ex.bb_dbg_oam_word(i*2)&65535,ex.bb_dbg_oam_word(i*2+1)&65535]).filter(([x,y])=>x!==0xe0ff&&(x||y)).map(a=>a.map(x=>x.toString(16)).join(':')).join(' ');
step(0,950); step(0x100,5); step(0,20);
for(let i=0;i<120&&ex.bb_launcher_state()!==3;i++) step(0,20);
step(0,150); console.log('setup',ex.bb_menu_takeover(),ex.RtlPlayerCount(),ex.RtlGetMultitap(1),fsnap());

console.log('seat row',ex.bb_menu_myrow());
for(let i=0;i<4;i++){if(fsnap()[i][0])press(0x100); }
press(0x400); for(let i=0;i<3;i++) press(0x80); console.log('configured',fsnap()); press(0x08); step(0,350); press(0x08); step(0,300);
console.log('arena',oamLive(),fsnap(),live());

function positions(){
 const out=Array.from({length:4},()=>[]);
 for(let n=0;n<128;n++){
  const pos=ex.bb_dbg_oam_word(n*2)&65535, a=ex.bb_dbg_oam_word(n*2+1)&65535;
  if(pos===0xe0ff||pos===0||(a&0xf900)!==0x2000)continue;
  out[(a>>9)&3].push([pos&255,pos>>8]);
 }
 return out.map(a=>a.length?[Math.min(...a.map(p=>p[0])),Math.min(...a.map(p=>p[1]))]:null);
}
function require(ok,msg){if(!ok) throw new Error(msg);}
require(ex.RtlGetMultitap(1)===1&&ex.RtlPlayerCount()===5&&fsnap().every(a=>a[0]===0)&&oamLive()===8,'expected four human players in battle');
for(let i=0;i<4;i++){
 const before=positions();
 const [x,y]=before[i];
 for(let j=0;j<60;j++){
  for(let k=0;k<5;k++)ex.bb_set_pad(k,k===i?(j<30?(x<128?128:64):(y<112?32:16)):0);
  ex.bb_run_frame();
 }
 step(0,12);
 const after=positions();
 const delta=before.map((b,k)=>b&&after[k]?[after[k][0]-b[0],after[k][1]-b[1]]:null);
 console.log('P'+(i+1),JSON.stringify({before,after,delta}));
 require(delta.every((d,k)=>d&&(k===i?Math.abs(d[0])+Math.abs(d[1])>=8:Math.abs(d[0])+Math.abs(d[1])<=2)),'wrong seat movement for P'+(i+1));
}
console.log('PASS: four independent battle seats');
