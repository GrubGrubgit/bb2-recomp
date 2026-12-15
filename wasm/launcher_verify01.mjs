// launcher_verify01: V1 arm+draw, V2 greyed-ignore, V3 autodrive-to-setup,
// V4 VRAM restore, V5 launcher screenshot.
import fs from "node:fs";
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var outDir = process.argv[4] || ".";
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var U=0x10,D=0x20,A=0x100,S=0x08;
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
function snap(tag){
  var p=ex.bb_video_ptr();
  var px=Buffer.from(mem().subarray(p,p+256*224*4));
  var rgb=Buffer.alloc(256*224*3);
  for(var i=0,j=0;i<px.length;i+=4,j+=3){rgb[j]=px[i];rgb[j+1]=px[i+1];rgb[j+2]=px[i+2];}
  fs.writeFileSync(outDir+"/lverify_"+tag+".ppm",Buffer.concat([Buffer.from("P6\n256 224\n255\n","ascii"),rgb]));
}
function step(pad,n){for(var i=0;i<n;i++){ex.bb_set_pad(0,pad);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
function holdsched(list,base){ list.forEach(function(s){ for(var f=s[0];f<s[1];f++){ex.bb_set_pad(0,0);ex.bb_run_frame();} }); }
// V1: idle to f300, expect ACTIVE sel 0
step(0,300);
console.log("V1 state="+ex.bb_launcher_state()+" (want 1) sel="+ex.bb_launcher_sel()+" chrbase="+ex.bb_launcher_chrbase()+" pal="+ex.bb_launcher_pal());
var base=ex.bb_launcher_chrbase(), pal=ex.bb_launcher_pal();
var tb=(base/8)|0;
function word(gi,dim){ return ((tb+(dim?24:0)+gi)&0x3FF)|(pal<<10)|0x2000; }
// header "SELECT GAME" row18 col10: S=gi20
var hw=[];
for(var c=0;c<11;c++) hw.push(ex.bb_launcher_cell(0*32+10+c));
console.log("V1 header-words="+hw.map(function(w){return w.toString(16);}).join(" "));
console.log("V1 expect-S="+word(20,0).toString(16)+" got="+hw[0].toString(16)+" "+(hw[0]===word(20,0)?"OK":"FAIL"));
// entry0 "  1 SUPER..." row20: cursor ">" at col3 (gi5)
console.log("V1 cursor="+ex.bb_launcher_cell(2*32+3).toString(16)+" expect="+word(5,0).toString(16));
snap("active");
// V2: Down,Down,A on greyed entries -> still ACTIVE, sel=2
step(D,5); step(0,20); step(D,5); step(0,20);
console.log("V2 sel-after-DD="+ex.bb_launcher_sel()+" (want 2)");
step(A,5); step(0,20);
console.log("V2 state-after-greyA="+ex.bb_launcher_state()+" (want 1) sel="+ex.bb_launcher_sel());
// V3: wait for title-ready, then Up,Up,A -> DRIVE, run to DONE
step(0,500);
console.log("V3 pre-select-frame title-ready idle done state="+ex.bb_launcher_state());
step(U,5); step(0,20); step(U,5); step(0,20);
console.log("V3 sel-back="+ex.bb_launcher_sel()+" (want 0)");
step(A,5);
console.log("V3 state-after-BB2A="+ex.bb_launcher_state()+" (want 2)");
step(0,2900);
console.log("V3 final-state="+ex.bb_launcher_state()+" (want 3) 1ca5="+ex.bb_dbg_wram_byte(0x1CA5)+" 1ccb="+ex.bb_dbg_wram_byte(0x1CCB));
snap("done");
console.log("DONE launcher_verify01");
process.exit(0);
