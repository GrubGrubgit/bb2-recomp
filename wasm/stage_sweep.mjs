// Item 4 stage sweep: per-stage BG1 map captures proving stages differ.
import fs from 'node:fs';
var wasmPath = process.argv[2];
var romPath = process.argv[3];
var outDir = process.argv[4] || '.';
var wasmBuf = fs.readFileSync(wasmPath);
var romBuf = fs.readFileSync(romPath);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20,R=0x80;
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1500,1515,S],[1750,1765,S],[1910,1922,R],[2030,2042,R],[2150,2162,R],[2270,2282,D],[2330,2342,R],[2450,2462,R],[2570,2582,D],[2990,3002,D],[3050,3062,R],[3200,3215,S]];
function menuPad(f){for(var k=0;k<sched.length;k++){var s=sched[k];if(f>=s[0]&&f<s[1])return s[2];}return 0;}
function boot(){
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
  return ex;
}
function fbHash(ex){
  var m=new Uint8Array(ex.memory.buffer);
  var p=ex.bb_video_ptr();
  var fb=m.subarray(p,p+256*224*4);
  var h=0x811c9dc5;
  for(var i=0;i<fb.length;i++){h^=fb[i];h=Math.imul(h,0x01000193);}
  return (h>>>0).toString(16);
}
var stage = parseInt(process.argv[5] || '0', 10) || 0;
var ex = boot();
for(var f=1;f<3400;f++){ex.bb_set_pad(0,menuPad(f));ex.bb_run_frame();}
ex.bb_dbg_wram_set(0x1ccd, stage);
for(var g=3400;g<=3415;g++){ex.bb_set_pad(0,S);ex.bb_run_frame();}
for(var h=3416;h<=4700;h++){ex.bb_set_pad(0,0);ex.bb_run_frame();}
var mapBase = ex.bb_dbg_bg1map();
var map2 = ex.bb_dbg_bg2map();
var map3 = ex.bb_dbg_bg3map();
function layerHash(base) {
  var h = 0x811c9dc5, u = {};
  var ws = [];
  for (var i = 0; i < 1024; i++) {
    var w = ex.bb_dbg_vram_word((base >> 1) + i) & 0xffff;
    ws.push(w); u[w] = 1;
    h ^= (w & 0xff); h = Math.imul(h, 0x01000193);
    h ^= ((w >> 8) & 0xff); h = Math.imul(h, 0x01000193);
  }
  return { h: (h >>> 0).toString(16), u: Object.keys(u).length, ws: ws };
}
var l1 = layerHash(mapBase), l2 = layerHash(map2), l3 = layerHash(map3);
var words = l2.ws;
var mh = l2.h, unique = {};
for (var u2 = 0; u2 < words.length; u2++) unique[words[u2]] = 1;
console.log('stage=' + stage + ' match_hash=' + fbHash(ex) + ' bg1=0x' + mapBase.toString(16) + ':' + l1.h + '/' + l1.u + ' bg2=0x' + map2.toString(16) + ':' + l2.h + '/' + l2.u + ' bg3=0x' + map3.toString(16) + ':' + l3.h + '/' + l3.u);
fs.writeFileSync(outDir + '/stage' + stage + '_bg1.json', JSON.stringify({stage:stage, mapBase:mapBase, hash:mh.toString(16), words:words}));
console.log('DONE stage_sweep ' + stage);
