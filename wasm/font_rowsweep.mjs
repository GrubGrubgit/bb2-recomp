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
function snap(){var m1=ex.bb_dbg_bg1map()>>>0,m3=ex.bb_dbg_bg3map()>>>0;var a=[],b=[];for(var i=0;i<2048;i++){a.push(ex.bb_dbg_vram_word(m1+i)>>>0);b.push(ex.bb_dbg_vram_word(m3+i)>>>0);}return {a:a,b:b};}
function wr(o){return ex.bb_dbg_wram_byte(o)&0xff;}
function st(){return 'com='+wr(0x1ca5)+' bat='+wr(0x1ca7)+' time='+wr(0x1ca9)+' gb='+wr(0x1cab)+' cur='+wr(0x1ccb);}
function fmt(row64,r){var l=[];for(var c=0;c<64;c++)l.push(row64[r*64+c].toString(16).padStart(4,'0'));return l.join(' ');}
var s0=snap();
console.log('t0 '+st());
[17,18,19,20].forEach(function(r){console.log('bg1.r'+r+': '+fmt(s0.a,r));});
function diff(p,c,label){var n=0;for(var i=0;i<2048;i++){if(p.a[i]!==c.a[i]||p.b[i]!==c.b[i]){var w=p.a[i]!==c.a[i]?'bg1':'bg3';var r=((i/64)|0),cc=i%64;var o=p.a[i]!==c.a[i]?p.a[i]:p.b[i];var nn=p.a[i]!==c.a[i]?c.a[i]:c.b[i];console.log(label+' '+w+' r'+r+' c'+cc+': 0x'+o.toString(16)+'->0x'+nn.toString(16)+' (t 0x'+(o&0x3ff).toString(16)+'->0x'+(nn&0x3ff).toString(16)+')');n++;}}console.log(label+' diffs='+n);}
function press(bit,hold,wait){for(var k=0;k<hold;k++){ex.bb_set_pad(0,bit);ex.bb_run_frame();}for(var w2=0;w2<wait;w2++){ex.bb_set_pad(0,0);ex.bb_run_frame();}}
var prev=s0;
for(var d=0;d<9;d++){press(0x80,6,150);var c=snap();console.log('com'+(d+1)+' '+st());diff(prev,c,'com');prev=c;}
press(0x20,6,150);console.log('dn1 '+st());
for(var b2=0;b2<5;b2++){press(0x80,6,150);var c2=snap();console.log('bat'+(b2+1)+' '+st());diff(prev,c2,'bat');prev=c2;}
press(0x20,6,150);console.log('dn2 '+st());
for(var t=0;t<5;t++){press(0x80,6,150);var c3=snap();console.log('time'+(t+1)+' '+st());diff(prev,c3,'time');prev=c3;}
press(0x20,6,150);console.log('dn3 '+st());
for(var g=0;g<2;g++){press(0x80,6,150);var c4=snap();console.log('gb'+(g+1)+' '+st());diff(prev,c4,'gb');prev=c4;}
console.log('done');
