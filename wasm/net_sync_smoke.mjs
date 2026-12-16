// net_sync_smoke: stub-DOM tests for NET-1 synchronized setup logic in bb_net.js.
import fs from "node:fs";
import vm from "node:vm";
const code = fs.readFileSync(new URL("www/bb_net.js", import.meta.url), "utf8");
let takeoverNow = false, playersNow = 0, winnerNow = -1;
const ex = {
  memory: { buffer: new ArrayBuffer(1024) },
  bb_menu_settings_pack: () => 12345n,
  bb_menu_takeover: () => takeoverNow ? 1 : 0,
  bb_menu_settings_apply: () => {},
  bb_menu_players_live: () => playersNow,
  bb_menu_round_winner: () => winnerNow,
  bb_arena_round: () => 0,
  bb_net_need: () => 0,
  bb_net_bound: () => 0,
  bb_net_save: () => 16,
  bb_run_frame: () => {},
  bb_set_pad: () => {},
  malloc: () => { throw new Error("nomem"); },
};
const el = { dataset: {}, textContent: "", value: "", addEventListener() {}, appendChild() {} };
const box = {
  console,
  setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {},
  document: { readyState: "loading", getElementById: () => el, addEventListener: () => {} },
  localStorage: { getItem: () => null, setItem: () => {} },
};
box.window = box; box.globalThis = box;
vm.runInNewContext(code, box, { filename: "bb_net.js" });
const Net = box.BBNet;
if (!Net) throw new Error("no BBNet");
function ok(cond, msg) { if (!cond) throw new Error("FAIL: " + msg); }
Net.init(ex);
let sent = [];
Net.ws = { readyState: 1, send: (s) => sent.push(s) };

// --- controller (seat 0) waits for ready ack ---
Net.mySeat = 0; Net.autoSeats2P();
ok(Net.beginSetupSync({ mode: "lobby", mySeat: 0, controllerSeat: 0, seats: Net.seats.slice() }), "begin controller");
ok(Net.phase === "setup" && Net.frame === 0 && Net.syncGo === false, "controller holds for rdy");
Net.step(0, [0, 0, 0, 0, 0]);
ok(Net.frame === 0, "controller gated before rdy (frame stays 0)");
Net.onSignal({ text: "rdy" });
ok(Net.syncGo === true, "rdy sets syncGo");
// --- controller sendInput emits full si: vector, follower emits nothing ---
Net.inputs[7] = [1, 2, 3, 4, 5];
sent = [];
ok(Net.sendInput(7, 1) === true, "controller sendInput");
ok(sent.some((s) => s.includes('"type":204') && s.includes("si:7:1:2:3:4:5:")), "controller si text: " + sent.join("|"));
// --- follower (seat 0 view, controller = seat 1): gates + rdy resend ---
Net.controllerSeat = 1; Net.gotFirstSetup = false; Net.lastRdyMs = 0; Net.phase = "setup";
sent = [];
Net.step(0, [0, 0, 0, 0, 0]);
ok(Net.frame === 0, "follower gated before first setup input");
ok(sent.some((s) => s.includes('"type":203') && s.includes("rdy")), "follower sends rdy: " + sent.join("|"));
const rdyCount = sent.length;
Net.step(0, [0, 0, 0, 0, 0]);
ok(sent.length === rdyCount, "rdy not resent within 2s window");
sent = [];
ok(Net.sendInput(7, 9) === false && sent.length === 0, "follower sendInput suppressed");
Net.onSignal({ text: "si:3:10:20:30:40:50:-" });
ok(Net.gotFirstSetup === true, "si sets gotFirstSetup");
ok(JSON.stringify(Net.lastSetupPads) === "[10,20,30,40,50]", "si pads stored: " + Net.lastSetupPads.join(","));
ok(JSON.stringify(Net.remoteQueue[3]) === "[10,20,30,40,50]", "si queued");
Net.step(0, [0, 0, 0, 0, 0]);
ok(Net.frame === 0, "per-frame gate: si:3 does not release frame 1");
Net.onSignal({ text: "si:1:1:2:3:4:5:-" });
Net.step(0, [0, 0, 0, 0, 0]);
ok(Net.frame === 1, "frame 1 steps once si:1 arrived");
ok(JSON.stringify(Net.inputs[1]) === "[1,2,3,4,5]", "frame1 uses controller vector: " + JSON.stringify(Net.inputs[1]));
// --- guest sync start via text ---
Net.mySeat = 1; Net.autoSeats2P(); Net.phase = "live"; Net.frame = 99;
Net._handleSyncText("sync:0:0,1,2,2");
ok(Net.phase === "setup" && Net.controllerSeat === 0 && Net.frame === 0, "sync text begins setup");
ok(Net.mySeat === 1, "guest seat preserved");
ok(JSON.stringify(Net.seats) === "[1,0,2,2]", "sync seats mirrored for receiver: " + Net.seats.join(","));
// --- setup -> live + winner -> next controller ---
playersNow = 2; Net._syncTick();
ok(Net.phase === "live" && Net.roundSeq === 1, "players live flips phase=live");
winnerNow = 0; Net._syncTick();
ok(Net.winnerSeat === 0 && Net.nextControllerSeat === 0, "winner seat0 -> nextController 0");
Net._syncTick();
ok(Net.nextControllerSeat === 0, "winner latch stable within round");
// COM win keeps controller (roundSeq bump via players drop/rise)
Net.controllerSeat = 1; // simulate a prior transfer; COM win must keep this
playersNow = 0;
for (let i = 0; i < 70; i++) Net._syncTick();
winnerNow = -1;
playersNow = 2; Net._syncTick();
ok(Net.roundSeq === 2, "roundSeq bumps on new round");
winnerNow = 2; Net._syncTick();
ok(Net.winnerSeat === 2 && Net.nextControllerSeat === 1, "COM win: nextController unchanged (controllerSeat=1)");
// --- re-enter setup on takeover; controller = nextControllerSeat ---
playersNow = 0;
for (let i = 0; i < 70; i++) Net._syncTick();
takeoverNow = true;
for (let i = 0; i < 40 && Net.phase !== "setup"; i++) Net._syncTick();
ok(Net.phase === "setup" && Net.controllerSeat === 1, "takeover re-enters setup, controller=next (1)");
ok(Net.mySeat === 1 && Net.controllerSeat === 1, "controller is local peer in round-2 setup");
// --- live phase ignores allLocal (shell passes it; remote seats predicted) ---
Net.phase = "live"; Net.mode = "lobby"; Net.remoteQueue = {}; Net.lastRemote = [0, 0, 0, 0, 0];
{
  const frL = Net.frame + 1;
  Net.step(7, [9, 9, 9, 9, 9]);
  ok(Net.inputs[frL] && Net.inputs[frL][1] === 7, "live: mySeat gets localPad");
  ok(Net.inputs[frL] && Net.inputs[frL][0] === 0, "live: remote seat predicted, allLocal ignored: " + JSON.stringify(Net.inputs[frL]));
}
// --- server/rtс sync+riy ops ---
Net.phase = "live"; Net.frame = 5; Net.syncGo = false;
Net.onServer({ op: "sync", c: 0, seats: "0,1,2,2" });
ok(Net.phase === "setup" && Net.controllerSeat === 0, "relay sync op begins setup");
Net.onRtcInput({ sync: 0, seats: "0,1,2,2" });
ok(Net.phase === "setup", "rtc sync op handled (duplicate ignored while frame 0 setup)");
Net.onRtcInput({ rdy: 1 });
ok(Net.syncGo === true, "rtc rdy sets syncGo");
// --- launch as host seat 0 ---
Net.mySeat = 0; Net.autoSeats2P(); Net.phase = "live"; Net.frame = 42;
sent = [];
Net.launch();
ok(Net.phase === "setup" && Net.frame === 0 && Net.controllerSeat === 0, "launch begins controller setup");
ok(sent.some((s) => s.includes("sync:0:") && s.includes('"type":202')), "launch broadcasts sync: " + sent.join("|"));
console.log("NET_SYNC_SMOKE_OK");
