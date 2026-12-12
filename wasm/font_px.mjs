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
for(var f=1;f<=2000;f++){ex.bb_set_pad(0,padFor(f));ex.bb_run_frame();}
var p=ex.bb_video_ptr()>>>0,m=mem();
function px(x,y){var o=(p+(y*256+x)*4)>>>0;return m[o]+','+m[o+1]+','+m[o+2];}
function tile(x0,y0){var cnt={},cells=[];for(var y=0;y<8;y++){var l='';for(var x=0;x<8;x++){var c=px(x0+x,y0+y);cnt[c]=(cnt[c]||0)+1;cells.push(c);}l='';}var top=Object.keys(cnt).sort(function(a,b){return cnt[b]-cnt[a];}).slice(0,4);console.log('tile @'+x0+','+y0+' topcolors:'+top.map(function(c){return c+'x'+cnt[c];}).join(' '));var grid=[];for(var yy=0;yy<8;yy++){var ll='';for(var xx=0;xx<8;xx++){var cc=px(x0+xx,y0+yy);ll+=(cc===top[0]?'#':(cc===top[1]?'o':(cc===top[2]?'.':'+')));;}grid.push(ll);}grid.forEach(function(g){console.log(' '+g);});}
console.log('row17 label c3 (expect letter):');tile(3*8,17*8);
console.log('row17 digit c12 (expect digit 5):');tile(12*8,17*8);
console.log('row17 pad c11:');tile(11*8,17*8);
console.log('row19 c11 (expect 2):');tile(11*8,19*8);
console.log('row20 c11 gb=1 (expect ON first tile):');tile(11*8,20*8);
console.log('panel bg sample row16 c8:');tile(8*8,16*8);
