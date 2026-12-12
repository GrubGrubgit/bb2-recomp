import fs from 'node:fs';
var wasmPath = process.argv[2];
var romPath = process.argv[3];
var wasmBuf = fs.readFileSync(wasmPath);
var romBuf = fs.readFileSync(romPath);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var mod = new WebAssembly.Module(wasmBuf);
var env = {};
WebAssembly.Module.imports(mod).filter(function(i){return i.kind==='function';}).forEach(function(imp,idx){var s=importSigs[idx];var r=(s!==undefined)?typeResult[sigToType[s]]:0;env[imp.name]=function(){if(r===2)return 0n;return 0;};});
var inst=new WebAssembly.Instance(mod,{env:env});
var ex=inst.exports;
var mem=function(){return new Uint8Array(ex.memory.buffer);};
if(ex.__wasm_call_ctors)ex.__wasm_call_ctors();
var rp=ex.malloc(romBuf.length+64);mem().set(romBuf,rp);
console.log('boot rc='+ex.bb_boot(rp,romBuf.length));
function fnv(){var p=ex.bb_video_ptr();var px=Buffer.from(mem().subarray(p,p+256*224*4));var h=0x811c9dc5;for(var i=0;i<px.length;i++){h^=px[i];h=Math.imul(h,0x01000193);}return (h>>>0).toString(16).padStart(8,'0');}
function shot(n){var p=ex.bb_video_ptr();var px=Buffer.from(mem().subarray(p,p+256*224*4));var rgb=Buffer.alloc(256*224*3);for(var i=0,j=0;i<px.length;i+=4,j+=3){rgb[j]=px[i];rgb[j+1]=px[i+1];rgb[j+2]=px[i+2];}fs.writeFileSync(n+'.ppm',Buffer.concat([Buffer.from('P6\n256 224\n255\n','ascii'),rgb]));}
function wr(a){return ex.bb_dbg_wram_byte(a)&0xff;}
var S=0x08,D=0x20,R=0x80;
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1500,1515,S],[1800,1812,D],[1950,1962,R],[2500,2515,S],[2660,2672,R],[2780,2792,R],[2900,2912,R],[3020,3032,D],[3080,3092,R],[3200,3212,R],[3320,3332,D],[3380,3392,R],[3500,3512,R],[3620,3632,R],[3740,3752,D],[3800,3812,R],[3950,3965,S],[4150,4165,S]];
function padFor(f){for(var k=0;k<sched.length;k++){var s=sched[k];if(f>=s[0]&&f<s[1])return s[2];}return 0;}
for(var f=1;f<=6150;f++){ex.bb_set_pad(0,padFor(f));ex.bb_run_frame();if(f===1700)shot('come_1700');if(f===1870)shot('come_1870');if(f===2020)shot('come_2020');if(f===4350)console.log('f4350 cfg com='+wr(0x1ca5)+' bat='+wr(0x1ca7)+' time='+wr(0x1ca9)+' gb='+wr(0x1cab));if(f===5450){console.log('f5450-match hash='+fnv());shot('come_match');}if(f===6150){console.log('f6150 hash='+fnv());shot('come_end');}}
console.log('DONE comexplore');
