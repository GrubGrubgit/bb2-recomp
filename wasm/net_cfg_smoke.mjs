import fs from "node:fs";
import vm from "node:vm";
const code = fs.readFileSync(new URL("www/bb_net.js", import.meta.url), "utf8");
let applied = null, takeoverNow = false;
const ex = {
  memory: { buffer: new ArrayBuffer(1024) },
  bb_menu_settings_pack: () => 12345n,
  bb_menu_takeover: () => takeoverNow ? 1 : 0,
  bb_menu_settings_apply: (v) => { applied = v; },
  bb_net_need: () => 0,
  bb_net_bound: () => 0,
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
Net.init(ex);
Net.isHost = true;
let sent = [];
Net.ws = { readyState: 1, send: (s) => sent.push(s) };
if (!Net.sendCfg()) throw new Error("sendCfg returned false");
if (!sent.some((s) => s.includes("cfg:12345"))) throw new Error("cfg not sent: " + sent.join("|"));
Net.onSignal({ text: "cfg:999" });
if (Net.pendingCfg !== "999") throw new Error("pending not set: " + Net.pendingCfg);
Net.active = true;
Net.step(0);
if (applied !== null) throw new Error("applied while menu not armed");
if (Net.pendingCfg !== "999") throw new Error("pending cleared before arm");
takeoverNow = true;
Net.step(0);
if (applied !== 999n) throw new Error("cfg not applied in setup: " + applied);
if (Net.pendingCfg !== null) throw new Error("pending not cleared after apply");
Net.onRtcInput({ cfg: "777" });
if (Net.pendingCfg !== "777") throw new Error("rtc pending not set");
Net.step(0);
if (applied !== 777n) throw new Error("rtc cfg not applied: " + applied);
Net.onServer({ op: "cfg", v: 555 });
Net.step(0);
if (applied !== 555n) throw new Error("relay cfg not applied: " + applied);
console.log("NET_CFG_SMOKE_OK");
