import fs from "node:fs";
var wasmBuf=fs.readFileSync(process.argv[2]);
var romBuf=fs.readFileSync(process.argv[3]);
var sigToType={0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult={0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs=[0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var U=0x10,D=0x20,A=0x100;
var mod=new WebAssembly.Module(wasmBuf);
var env={};
WebAssembly.Module.imports(mod).filter(function(i){return i.kind==="function";}).forEach(function(imp,idx){
var s=importSigs[idx];var r=(s!==undefined)?typeResult[sigToType[s]]:0;
env[imp.name]=function(){if(r===2)return 0n;return 0;};});
var ex=new WebAssembly.Instance(mod,{env:env}).exports;
var mem=function(){return new Uint8Array(ex.memory.buffer);};
if(ex.__wasm_call_ctors)ex.__wasm_call_ctors();
var rp=ex.malloc(romBuf.length+64);mem().set(romBuf,rp);
ex.bb_boot(rp,romBuf.length);
function step(pad,n){for(var i=0;i<n;i++){ex.bb_set_pad(0,pad);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
function HX(x,n){var s=(x>>>0).toString(16);while(s.length<n)s="0"+s;return s;}
step(0,300);
var live=[];
for(var c=0;c<32;c++){live.push(HX(ex.bb_dbg_vram_word(0x4000+20*32+c)&0xffff,4));}
console.log("active-row20-live="+live.join(" "));
var sh=[];
for(var c=0;c<32;c++){sh.push(HX(ex.bb_launcher_cell(2*32+c)&0xffff,4));}
console.log("active-row20-shadow="+sh.join(" "));
var match=0;
for(var c=0;c<32;c++){if((ex.bb_dbg_vram_word(0x4000+20*32+c)&0xffff)===(ex.bb_launcher_cell(2*32+c)&0xffff))match++;}
console.log("active-match32="+match+" (want 32)");
step(A,5);step(0,20);
step(0,1500);
console.log("done state="+ex.bb_launcher_state()+" 1ca5="+HX(ex.bb_dbg_wram_byte(0x1CA5)&0xff,2));
var res=[];
for(var r=18;r<27;r++){var nz=0;for(var c2=0;c2<32;c2++){if((ex.bb_dbg_vram_word(0x4000+r*32+c2)&0xffff)!==0)nz++;}res.push("r"+r+":"+nz);}
console.log("done-nonzero-per-row="+res.join(" "));
var residue=0;
for(var i=0;i<9*32;i++){var vram=ex.bb_dbg_vram_word(0x4000+18*32+i)&0xffff;var sh2=ex.bb_launcher_cell(i)&0xffff;if(sh2!==0&&vram===sh2)residue++;}
console.log("done-shadow-residue="+residue+" (want 0)");
console.log("DONE v4");process.exit(0);
