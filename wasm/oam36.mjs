import fs from "node:fs";
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var T4 = process.argv[4] === "t4";
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var mod = new WebAssembly.Module(wasmBuf);
var env = {};
WebAssembly.Module.imports(mod).filter(function(i){return i.kind==="function";}).forEach(function(imp,idx){
  var s = importSigs[idx]; var r = (s!==undefined)?typeResult[sigToType[s]]:0;
  env[imp.name] = function(){ if(r===2) return 0n; return 0; };
});
var ex = new WebAssembly.Instance(mod,{env:env}).exports;
var mem = function(){ return new Uint8Array(ex.memory.buffer); };
if (ex.__wasm_call_ctors) ex.__wasm_call_ctors();
var rp = ex.malloc(romBuf.length+64); mem().set(romBuf,rp);
ex.bb_boot(rp,romBuf.length);
function step(pad,n){ for(var i=0;i<n;i++){ ex.bb_set_pad(0,pad); ex.bb_set_pad(1,0); ex.bb_run_frame(); } }
function ent(e){ var w0=ex.bb_dbg_oam_word(e*2)&0xffff; return [(w0&0xff),((w0>>8)&0xff)]; }
step(0,950); step(0x100,5); step(0,20);
var f=0; while(ex.bb_launcher_state()!==3&&f<2400){ step(0,20); f+=20; }
step(0,150);
if (T4) { ex.bb_dbg_wram_set(0x1ca9,4); step(0,90); }
step(0x08,12); step(0,250); step(0,100); step(0x08,12); step(0,1500);
var pre36=ent(36), pre72=ent(72);
var snapA=[]; for(var e=0;e<128;e++) snapA.push(ex.bb_dbg_oam_word(e*2)&0xffff);
step(0x20,60);
var post36=ent(36), post72=ent(72);
var chg=[]; for(var e2=0;e2<128;e2++) if((ex.bb_dbg_oam_word(e2*2)&0xffff)!==snapA[e2]) chg.push(e2);
console.log((T4?"t4":"ctrl")+" e36 "+pre36+"->"+post36+" e72 "+pre72+"->"+post72+" chg="+chg.slice(0,20).join(","));
console.log("DONE oam36"); process.exit(0);
