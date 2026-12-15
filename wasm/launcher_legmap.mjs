import fs from "node:fs";
var wasmBuf=fs.readFileSync(process.argv[2]);
var romBuf=fs.readFileSync(process.argv[3]);
var sigToType={0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult={0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs=[0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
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
function grab(tag){var p=ex.bb_video_ptr();var px=Buffer.from(mem().subarray(p,p+256*224*4));var rgb=Buffer.alloc(256*224*3);for(var i=0,j=0;i<px.length;i+=4,j+=3){rgb[j]=px[i];rgb[j+1]=px[i+1];rgb[j+2]=px[i+2];}fs.writeFileSync(tag+".ppm",Buffer.concat([Buffer.from("P6\n256 224\n255\n","ascii"),rgb]));}
function HX(x,n){var s=(x>>>0).toString(16);while(s.length<n)s="0"+s;return s;}
function st(tag){console.log(tag+" 1ca5="+HX(ex.bb_dbg_wram_byte(0x1CA5)&0xff,2)+" 1ca7="+HX(ex.bb_dbg_wram_byte(0x1CA7)&0xff,2)+" 1ccb="+HX(ex.bb_dbg_wram_byte(0x1CCB)&0xff,2)+" 1ccd="+HX(ex.bb_dbg_wram_byte(0x1CCD)&0xff,2)+" s0="+HX(ex.bb_dbg_wram_byte(0x14050)&0xff,2)+" s1="+HX(ex.bb_dbg_wram_byte(0x14052)&0xff,2));}
step(0,300);step(0x200,5);step(0,20);
console.log("canceled-to-stock state="+ex.bb_launcher_state());
var S=0x08,D=0x20;
step(S,15);step(0,400);st("leg1");grab("lm_leg1");
step(D,15);step(0,400);st("leg2");grab("lm_leg2");
step(S,15);step(0,400);st("leg3");grab("lm_leg3");
step(S,15);step(0,400);st("leg4");grab("lm_leg4");
step(S,15);step(0,400);st("leg5");grab("lm_leg5");
step(S,15);step(0,400);st("leg6");grab("lm_leg6");
console.log("DONE");process.exit(0);
