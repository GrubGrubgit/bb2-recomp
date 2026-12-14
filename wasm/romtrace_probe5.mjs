// romtrace_probe v5: bus->file mapping spot checks (no menu drive needed).
import fs from "node:fs";
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var mod=new WebAssembly.Module(wasmBuf);
var env={};
WebAssembly.Module.imports(mod).filter(function(i){return i.kind==="function";}).forEach(function(imp,idx){
var s=importSigs[idx];var r=(s!==undefined)?typeResult[sigToType[s]]:0;
env[imp.name]=function(){if(r===2)return 0n;return 0;};});
var ex=new WebAssembly.Instance(mod,{env:env}).exports;
var mem=function(){return new Uint8Array(ex.memory.buffer);};
if(ex.__wasm_call_ctors)ex.__wasm_call_ctors();
var rp=ex.malloc(romBuf.length+64);mem().set(romBuf,rp);
console.log("boot rc="+ex.bb_boot(rp,romBuf.length));
for(var f=0;f<120;f++){ex.bb_set_pad(0,0);ex.bb_run_frame();}
var spots=[[0xC0,0x8000],[0xC1,0xAB00],[0xC0,0x0000],[0x80,0x8000],[0xC0,0xFFFF],[0xCF,0xFFFF],[0xC2,0x5000],[0x00,0x8000]];
for(var k=0;k<spots.length;k++){
  console.log("bus "+spots[k][0].toString(16)+":"+spots[k][1].toString(16)+" -> "+ex.bb_dbg_bus2rom(spots[k][0],spots[k][1]).toString(16));
}
console.log("DONE romtrace_probe5");
process.exit(0);
