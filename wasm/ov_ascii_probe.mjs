import fs from "node:fs";
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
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
function cell(x0,y0){
  var rows=[];
  for(var r=0;r<8;r++){ var s=""; for(var x=0;x<8;x++) s+=(ex.bb_menu_px(x0+x,y0+r)&0xFFFF)?"#":"."; rows.push(s); }
  return rows.join(" ");
}
function rowText(x0,y0,n){
  var out=[];
  for(var k=0;k<n;k++) out.push(cell(x0+k*8,y0));
  var lines=[];
  for(var r=0;r<8;r++) lines.push(out.map(function(c){return c.split(" ")[r];}).join(" "));
  return lines.join(" | ");
}
var D=0x20,A=0x100;
step(0,950); step(A,5); step(0,20);
var f=0; while(ex.bb_launcher_state()!==3&&f<2400){ step(0,20); f+=20; }
step(0,120);
console.log("takeover="+ex.bb_menu_takeover());
console.log("ROW1: "+rowText(16,2,17));
for(var k=0;k<5;k++){ step(D,12); step(0,150); }
console.log("cur="+(ex.bb_dbg_wram_byte(0x1CCB)&7));
[5,6,7].forEach(function(st){
  ex.bb_dbg_wram_set(0x1CCD, st);
  step(0,150);
  console.log("STAGErow st="+st+": "+rowText(16,13,7));
});
console.log("DONE ov_ascii_probe");
process.exit(0);
