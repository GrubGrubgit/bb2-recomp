// Item105diag: post-boot pre-menu VRAM path characterization (fast, no round).
import fs from 'node:fs';
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:1,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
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
for(var i=0;i<120;i++){ex.bb_set_pad(0,0);ex.bb_set_pad(1,0);ex.bb_run_frame();}
console.log('ppu='+ex.bb_dbg_ppu());
console.log('bg2map='+ex.bb_dbg_bg2map());
function raw(w){var v=ex.bb_dbg_vram_word(w);return typeof v+':'+v;}
console.log('r10a='+raw(0x10)+' r10b='+raw(0x10));
console.log('r410Ea='+raw(0x410e));
var vals=[0x0000,0x0001,0x1234,0x4660,0xffff,0x00ff,0x1c02];
for(var q=0;q<vals.length;q++){
  ex.bb_dbg_vram_set(0x10,vals[q]);
  var r1=ex.bb_dbg_vram_word(0x10);
  ex.bb_dbg_vram_set(0x200,vals[q]);
  var r2=ex.bb_dbg_vram_word(0x200);
  console.log('w='+vals[q]+' r10='+r1+'(t:'+typeof r1+') r200='+r2);
}
ex.bb_dbg_vram_set(0x10,0);
console.log('control wram: 80f1 pre='+ex.bb_dbg_wram_byte(0x80f1));
ex.bb_dbg_wram_set(0x80f1,0x42);
console.log('control wram: 80f1 post='+ex.bb_dbg_wram_byte(0x80f1));
console.log('DONE item105diag');
process.exit(0);
