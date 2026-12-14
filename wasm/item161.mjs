// Item161: bb_soak + bb_powerups integration test (node, stub shell).
// Fake ex RAM (sane grid: all-floor 0x20) + fixed OAM (P1=(2,2)),
// shell-sim interval (bb_run_frame + bus fire @16ms). Loads REAL www
// files via vm. Expects full PASS: boot/wrap-bus/spawn/s-claim/80f1+1.
import fs from "node:fs";
import vm from "node:vm";
var WWW = "/data/data/com.termux/files/home/storage/AiAgent/bb/wasm/www/";
var wram = new Uint8Array(0x200000);
var vramWords = {};
var G1 = 0x1a0c0, rr, cc;
for (rr = 0; rr < 13; rr++) for (cc = 0; cc < 17; cc++) wram[G1 + rr * 0x40 + cc * 2] = 0x20;
wram[0x80f1] = 1;
var P1W = (32 << 8) | 24;
var fakeEx = {};
Object.defineProperty(fakeEx, "bb_run_frame", { value: function () { return 0; }, writable: false, configurable: false });
fakeEx.bb_dbg_wram_byte = function (a) { return wram[a & 0x1fffff]; };
fakeEx.bb_dbg_wram_set = function (a, v) { wram[a & 0x1fffff] = v & 0xff; };
fakeEx.bb_dbg_vram_word = function (a) { return vramWords[a] || 0; };
fakeEx.bb_dbg_vram_set = function (a, v) { vramWords[a] = v & 0xffff; };
fakeEx.bb_dbg_bg2map = function () { return 0x4000; };
fakeEx.bb_dbg_oam_word = function (a) { return P1W; };
globalThis.window = { BB: { ex: fakeEx }, BBFrameHooks: [] };
globalThis.document = { getElementById: function () { return null; } };
vm.runInThisContext(fs.readFileSync(WWW + "bb_powerups.js", "utf8"), { filename: "bb_powerups.js" });
vm.runInThisContext(fs.readFileSync(WWW + "bb_soak.js", "utf8"), { filename: "bb_soak.js" });
var PUP = globalThis.window.BBPowerups;
console.log("loaded PUP=" + !!PUP + " SOAK=" + !!globalThis.window.BBSoak);
var sim = setInterval(function () {
  try { fakeEx.bb_run_frame(); } catch (e) {}
  var bus = globalThis.window.BBFrameHooks || [];
  for (var i = 0; i < bus.length; i++) { try { bus[i](); } catch (e2) {} }
}, 16);
var rep = await globalThis.window.BBSoak.run({ tBoot: 2000, tWrap: 3000, tBus: 1000, tStill: 300, tClaim: 6000 });
clearInterval(sim);
console.log("wrapMode=" + PUP.mode + " wrapped=" + PUP.wrapped);
console.log("80f1=" + wram[0x80f1] + " staging22=" + wram[G1 + 2 * 0x40 + 2 * 2]);
console.log("PASS=" + rep.pass);
if (!rep.pass) process.exit(1);
console.log("DONE item161");
process.exit(0);
