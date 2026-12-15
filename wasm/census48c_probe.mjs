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
function HX(x,n){ var s=(x>>>0).toString(16); while(s.length<n) s="0"+s; return s; }
function step(pad,n){ for(var i=0;i<n;i++){ ex.bb_set_pad(0,pad); ex.bb_set_pad(1,0); ex.bb_run_frame(); } }
step(0,950); step(0x100,5); step(0,20);
var f=0; while(ex.bb_launcher_state()!==3&&f<2400){ step(0,20); f+=20; }
step(0,120);
var hi = ex.bb_dbg_vram_word(0x4000+42*32+2)&0xFC00;
var slots=[];
for(var c=16;c<32;c++) slots.push([43,c]);
for(var c2=16;c2<32;c2++) slots.push([42,c2]);
slots.push([46,2]); slots.push([46,4]); slots.push([46,6]); slots.push([46,8]);
slots.push([46,10]); slots.push([46,12]); slots.push([46,14]); slots.push([46,16]);
var SLT=[0x150,0x151,0x152,0x153,0x154,0x155,0x156,0x157,0x158,0x159,0x15a,0x15b,0x15c,0x15d,0x15e,0x15f,0x160,0x161,0x162,0x163,0x164,0x165,0x166,0x167,0x168,0x169,0x16a,0x16b,0x16c,0x16d,0x16e,0x16f,0x222,0x282,0x140,0x141,0x142,0x143,0x144,0x145];
console.log("slots="+slots.length+" hi="+HX(hi,4));
for(var t=0;t<slots.length&&t<SLT.length;t++){
  ex.bb_dbg_vram_set(0x4000+slots[t][0]*32+slots[t][1], hi|(SLT[t]));
}
step(0,60);
var p=ex.bb_video_ptr();
var px=Buffer.from(mem().subarray(p,p+256*224*4));
var rgb=Buffer.alloc(256*224*3);
for(var i=0,j=0;i<px.length;i+=4,j+=3){ rgb[j]=px[i]; rgb[j+1]=px[i+1]; rgb[j+2]=px[i+2]; }
fs.writeFileSync("census48c.ppm",Buffer.concat([Buffer.from("P6" + String.fromCharCode(10) + "256 224" + String.fromCharCode(10) + "255" + String.fromCharCode(10), "ascii"),rgb]));
console.log("DONE census48b_probe");
process.exit(0);
