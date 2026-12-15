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
function HX(x,n){ var s=(x>>>0).toString(16); while(s.length<n) s="0"+s; return HX2(x,n); }
function HX2(x,n){ var s=(x>>>0).toString(16); while(s.length<n) s="0"+s; return s; }
function B(a){ return HX2(ex.bb_dbg_wram_byte(a)&0xff,2); }
function step(pad,n){ for(var i=0;i<n;i++){ ex.bb_set_pad(0,pad); ex.bb_set_pad(1,0); ex.bb_run_frame(); } }
function cell(x0,y0){ var rows=[]; for(var r=0;r<8;r++){ var s=""; for(var x=0;x<8;x++) s+=(ex.bb_menu_px(x0+x,y0+r)&0xFFFF)?"#":"."; rows.push(s); } return rows.join(" "); }
function rowText(x0,y0,n){ var out=[]; for(var k=0;k<n;k++) out.push(cell(x0+k*8,y0)); var lines=[]; for(var r=0;r<8;r++) lines.push(out.map(function(c){return c.split(" ")[r];}).join(" ")); return lines.join(" | "); }
var D=0x20,R=0x80,L=0x40,RR=0x800,LL=0x400,A=0x100,S=0x08;
step(0,950); step(A,5); step(0,20);
var f=0; while(ex.bb_launcher_state()!==3&&f<2400){ step(0,20); f+=20; }
step(0,150);
console.log("abi="+ex.bb_menu_abi()+" takeover="+ex.bb_menu_takeover()+" pg="+ex.bb_menu_page());
console.log("PG0r0: "+rowText(16,2,17));
console.log("PG0title: "+rowText(16,35,13));
step(RR,12); step(0,150);
console.log("afterR pg="+ex.bb_menu_page()+" cur="+B(0x1ccb));
console.log("PG1r0: "+rowText(16,2,6));
console.log("PG1title: "+rowText(16,35,13));
step(R,12); step(0,150); step(R,12); step(0,150);
console.log("com+2: 1ca5="+B(0x1ca5));
step(D,12); step(0,150); step(R,12); step(0,150);
console.log("time+1: 1ca9="+B(0x1ca9));
step(RR,12); step(0,150);
console.log("afterR2 pg="+ex.bb_menu_page());
console.log("PG2r0: "+rowText(16,2,7));
step(R,12); step(0,150); step(R,12); step(0,150);
console.log("cnt (no byte, round test later)");
step(D,12); step(0,150); step(A,12); step(0,150);
console.log("gbomb flip: 1cab="+B(0x1cab));
step(LL,12); step(0,150);
console.log("afterL pg="+ex.bb_menu_page());
step(LL,12); step(0,150);
console.log("afterL2 pg="+ex.bb_menu_page()+" cur="+B(0x1ccb));
console.log("PG0r0again: "+rowText(16,2,17));
step(S,12); step(0,250); step(0,100); step(S,12); step(0,600);
console.log("round 80f1="+B(0x80f1)+" (want 03: cnt granted 3)");
console.log("DONE v7_verify"); process.exit(0);
