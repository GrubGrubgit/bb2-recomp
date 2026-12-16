// bat32: verify bb_menu_players_live / bb_menu_round_winner across a round.
// 2-seat round (poke OFF seats 2,3); suicide seat SEAT_TO_DIE (default 0);
// poll exports every 60f: expect players=2,winner=-1 live; winner=other seat
// at scoreboard; winner=-1 again when round 2 has >=2 players.
import fs from "node:fs";
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var importSigs = [0,4,1,4,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var mod = new WebAssembly.Module(wasmBuf);
var env = {};
WebAssembly.Module.imports(mod).filter(function(i){return i.kind==="function";}).forEach(function(imp,idx){
  var s = importSigs[idx]; var r = (s!==undefined)?typeResult[sigToType[s]]:0;
  env[imp.name] = function(){ if(r===2) return 0n; return 0; };
});
var ex = new WebAssembly.Instance(mod,{env:env}).exports;
if (ex.__wasm_call_ctors) ex.__wasm_call_ctors();
var mem = function(){ return new Uint8Array(ex.memory.buffer); };
var rp = ex.malloc(romBuf.length+64); mem().set(romBuf,rp);
if (ex.bb_boot(rp, romBuf.length) !== 0) throw Error("boot failed");
if (typeof ex.bb_menu_players_live !== "function" || typeof ex.bb_menu_round_winner !== "function") throw Error("missing winner exports");
const rb = a => ex.bb_dbg_wram_byte(a) & 255;
const seats = () => Array.from({length:4}, (_,i) => rb(0x14050 + i*2));
function pos() { const out=[[],[],[],[]]; for (let i=0;i<128;i++){ const p=ex.bb_dbg_oam_word(i*2)&65535, a=ex.bb_dbg_oam_word(i*2+1)&65535; if(p===0xe0ff||!p||(a&0xf900)!==0x2000) continue; out[(a>>9)&3].push([p&255,p>>8]); } return out.map(a=>a.length?[Math.min(...a.map(p=>p[0])),Math.min(...a.map(p=>p[1]))]:null); }
let frame = 0;
function run(n, pad=0, seat=0) { for (let i=0;i<n;i++){ for (let k=0;k<5;k++) ex.bb_set_pad(k, k===seat?pad:0); ex.bb_run_frame(); frame++; } }
function tap(p, seat=0) { run(15, p, seat); run(60, 0, seat); }
const WIN = () => ex.bb_menu_round_winner() | 0;
const PL = () => ex.bb_menu_players_live() | 0;
run(950); run(5, 0x100); run(20);
for (let i=0;i<120 && ex.bb_launcher_state()!==3;i++) run(20);
run(150);
for (let i=0;i<8 && ex.bb_menu_myrow()!==4;i++) tap(0x20);
tap(0x20);
for (let i=0;i<8 && (rb(0x1ccd)&7)!==0;i++) tap(0x80);
ex.bb_dbg_wram_set(0x14050 + 2*2, 2);
ex.bb_dbg_wram_set(0x14050 + 2*3, 2);
run(60);
tap(8); run(350); tap(8); run(300);
let liveFrame = -1;
for (let i=0;i<30;i++) { const p = pos(); if (p[0] && p[1] && !p[2] && !p[3]) { liveFrame = frame; break; } run(60); }
if (liveFrame < 0) throw Error("no live round");
console.log("LIVE", frame, "players", PL(), "winner", WIN(), "posMatch", JSON.stringify(pos()));
const dieSeat = Number(process.env.SEAT_TO_DIE || 0);
run(30, 0x100, dieSeat);
run(60);
let sawWin = -1, clearedAfter = false, seenScore = false;
for (let i=0;i<80;i++) {
  run(60);
  const w = WIN(), pl = PL();
  console.log("POLL", frame, "players", pl, "winner", w, "pos", JSON.stringify(pos()), "5c3e", rb(0x5c3e), "1cad", rb(0x1cad));
  if (w >= 0 && sawWin < 0) sawWin = w;
  if (sawWin >= 0 && w < 0 && pl >= 2) { clearedAfter = true; break; }
}
const expectWin = 1 - dieSeat;
console.log("RESULT dieSeat", dieSeat, "sawWin", sawWin, "expect", expectWin, "clearedAfter", clearedAfter);
if (sawWin !== expectWin) throw Error("wrong winner latched");
if (!clearedAfter) throw Error("winner latch did not clear at round 2");
console.log("WINNER_EXPORT_OK");
