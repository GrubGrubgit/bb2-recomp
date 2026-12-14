// coltest.mjs: headless reconciler unit test with stubbed window/document.
import fs from "node:fs";
var src = fs.readFileSync("/data/data/com.termux/files/home/storage/AiAgent/bb/wasm/www/collision_packs.js", "utf8");
var mem = {};
global.window = {};
global.document = { getElementById: function () { return null; } };
global.setInterval = function () { return 0; };
eval(src);
var C = global.window.BBCollision;
if (!C) { console.log("FAIL no BBCollision"); process.exit(1); }
// fake ex over a small wram map
var ram = new Uint8Array(0x20000);
function ex() {
  return {
    bb_dbg_wram_byte: function (o) { return ram[o & 0x1ffff]; },
    bb_dbg_wram_set: function (o, v) { ram[o & 0x1ffff] = v & 255; }
  };
}
var E = ex();
// stock s5 row0 = all C6 (198): set bytes accordingly
for (var c = 0; c < 17; c++) { ram[0x1C180 + c * 2] = 0xC6; ram[0x1C180 + c * 2 + 1] = 0; }
// stage a pack opening row0 cols 0-1
C.stagePack({ game: "x", kind: "collision-pack", stage: 5, table: { base: 115072, stride: 128, rows: 13, cols: 17 }, cells: [{ r: 0, c: 0, v: 0 }, { r: 0, c: 1, v: 0 }] });
var n1 = C.reconcile(E);
var v0 = ram[0x1C180] | (ram[0x1C181] << 8);
console.log("first reconcile writes=" + n1 + " cell00=" + v0.toString(16));
// second reconcile: already applied -> 0 writes
var n2 = C.reconcile(E);
console.log("second reconcile writes=" + n2 + (n2 === 0 ? " OK" : " FAIL"));
// blast simulation: cell was stock C6 elsewhere untouched; destroy an open cell (set 0) then reconcile must NOT rewrite
ram[0x1C180] = 0; ram[0x1C180 + 1] = 0;
var n3 = C.reconcile(E);
console.log("post-blast reconcile writes=" + n3 + (n3 === 0 ? " OK (blast stands)" : " FAIL (resurrected!)"));
// new round: restore stock -> reconcile must re-fire (2 cells)
ram[0x1C180] = 0xC6; ram[0x1C180 + 1] = 0; ram[0x1C182] = 0xC6; ram[0x1C182 + 1] = 0;
var n4 = C.reconcile(E);
console.log("round-reset reconcile writes=" + n4 + (n4 === 2 ? " OK" : " FAIL"));
console.log("DONE coltest");
