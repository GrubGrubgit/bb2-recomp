import fs from 'node:fs';
var wasmPath=process.argv[2],romPath=process.argv[3];
var wasmBuf=fs.readFileSync(wasmPath),romBuf=fs.readFileSync(romPath);
var s2t={0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var tr={0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var sigs=[0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var mod=new WebAssembly.Module(wasmBuf),env={};
WebAssembly.Module.imports(mod).filter(function(i){return i.kind==='function';}).forEach(function(imp,idx){
var s=sigs[idx],r=(s!==undefined)?tr[s2t[s]]:0;env[imp.name]=function(){if(r===2)return 0n;return 0;};});
var inst=new WebAssembly.Instance(mod,{env:env}),ex=inst.exports;
if(ex.__wasm_call_ctors)ex.__wasm_call_ctors();
var mem=function(){return new Uint8Array(ex.memory.buffer);};
var rp=ex.malloc(romBuf.length+64);mem().set(romBuf,rp);
ex.bb_boot(rp,romBuf.length);
function padFor(f){if(f>=380&&f<395)return 0x08;if(f>=650&&f<662)return 0x20;if(f>=750&&f<765)return 0x08;if(f>=1150&&f<1165)return 0x08;if(f>=1500&&f<1515)return 0x08;if(f>=1750&&f<1765)return 0x08;return 0;}
function shot(tag){var p=ex.bb_video_ptr()>>>0;var m=mem();var lv=' .o#';var out=['== '+tag];for(var y=0;y<224;y+=8){var l='';for(var x=0;x<256;x+=4){var s=0,n=0;for(var dy=0;dy<8;dy+=2)for(var dx=0;dx<4;dx+=2){var o=(p+((y+dy)*256+(x+dx))*4)>>>0;var lum=(m[o]*3+m[o+1]*6+m[o+2])/10;s+=lum;n++;}l+=lv[(s/n/64)|0];}out.push(l);}console.log(out.join('\n'));}
for(var f=1;f<=600;f++){ex.bb_set_pad(0,0);ex.bb_run_frame();}
shot('f600');
for(var g=601;g<=2000;g++){ex.bb_set_pad(0,padFor(g));ex.bb_run_frame();}
shot('f2000');
for(var h=0;h<300;h++){ex.bb_set_pad(0,0);ex.bb_run_frame();}
shot('f2300');
