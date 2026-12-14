// BBSoak: release-time live acceptance soak for the powerup framework.
// Park P1 (hands off), then in console: await window.BBSoak.run()
// or click run soak in the Powerups devSec.
// Checks: boot(ex) -> hook-bus fires -> framework wrapped -> spawn at
// P1's feet -> s-claim collect -> 80f1+1 effect. No shell edits.
// Best on stage 5 (80f1 = bomb count there; elsewhere read raw numbers).
(function () {
'use strict';
var S = { fires: 0 };
function sleep(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }
function hasBB() { try { return !!(window.BB && window.BB.ex); } catch (e) { return false; } }
function hasPUP() { try { return !!window.BBPowerups; } catch (e) { return false; } }
async function run(opt) {
  opt = opt || {};
  var tBoot = (opt.tBoot !== undefined) ? opt.tBoot : 120000;
  var tWrap = (opt.tWrap !== undefined) ? opt.tWrap : 8000;
  var rep = { t: new Date().toISOString(), checks: {}, pass: false };
  var t0 = Date.now();
  while (!hasBB() && Date.now() - t0 < tBoot) await sleep(500);
  rep.checks.boot = hasBB();
  if (!rep.checks.boot) { rep.note = 'no BB.ex (load ROM + boot first)'; return rep; }
  rep.checks.framework = hasPUP();
  if (!rep.checks.framework) { rep.note = 'bb_powerups.js not loaded'; return rep; }
  var PUP = window.BBPowerups;
  try { if (!PUP.ex) PUP.ex = window.BB.ex; } catch (e) {}
  try {
    window.BBFrameHooks = window.BBFrameHooks || [];
    var before = S.fires;
    var ctr = function () { S.fires++; };
    window.BBFrameHooks.push(ctr);
    await sleep((opt.tBus !== undefined) ? opt.tBus : 2000);
    var arr = window.BBFrameHooks, ix = arr.indexOf(ctr);
    if (ix >= 0) arr.splice(ix, 1);
    rep.checks.busFires = S.fires - before;
  } catch (e) { rep.checks.busFires = 0; rep.checks.busErr = String(e && e.message || e); }
  var t1 = Date.now();
  while (!PUP.wrapped && Date.now() - t1 < tWrap) await sleep(500);
  rep.checks.wrapped = !!PUP.wrapped;
  rep.checks.mode = PUP.mode;
  var c1 = null, c2 = null;
  try { c1 = PUP.p1cell(); } catch (e) {}
  await sleep((opt.tStill !== undefined) ? opt.tStill : 1500);
  try { c2 = PUP.p1cell(); } catch (e) {}
  rep.checks.still = !!(c1 && c2 && c1.r === c2.r && c1.c === c2.c);
  rep.checks.cell = c2;
  if (!rep.checks.still) { rep.note = 'park P1 first (stillness gate)'; return rep; }
  var pre = null, post = null;
  try { pre = PUP.candRead(0x80f1); } catch (e) {}
  try { PUP.spawnCustom(c2.r, c2.c, { effect: 'bomb', label: 'soak' }); }
  catch (e) { rep.note = 'spawn threw ' + e; return rep; }
  var listed = false;
  try {
    var items = PUP.census() || [];
    for (var i = 0; i < items.length; i++)
      if (items[i].r === c2.r && items[i].c === c2.c) listed = true;
  } catch (e) {}
  rep.checks.spawnListed = listed;
  var n0 = (PUP.logLines || []).length, claimed = false, tw = Date.now();
  var tClaim = (opt.tClaim !== undefined) ? opt.tClaim : 10000;
  while (Date.now() - tw < tClaim) {
    var lines = PUP.logLines || [], j;
    for (j = n0; j < lines.length; j++)
      if (lines[j].indexOf('custom collect') >= 0) claimed = true;
    if (claimed) break;
    await sleep(500);
  }
  rep.checks.claimed = claimed;
  try { post = PUP.candRead(0x80f1); } catch (e) {}
  rep.checks.f1pre = pre; rep.checks.f1post = post;
  rep.checks.effectPlus1 = (pre !== null && post === pre + 1);
  try { PUP.clearCustom(c2.r, c2.c); } catch (e) {}
  rep.pass = !!(rep.checks.boot && rep.checks.framework &&
    rep.checks.busFires > 0 && rep.checks.wrapped && rep.checks.still &&
    rep.checks.spawnListed && rep.checks.claimed && rep.checks.effectPlus1);
  try { console.log('[soak] ' + JSON.stringify(rep)); } catch (e) {}
  return rep;
}
function status() {
  return { bb: hasBB(), pup: hasPUP(), fires: S.fires };
}
try { window.BBSoak = { run: run, status: status }; } catch (e) {}
var wiredSoak = false;
function wireSoak() {
  if (wiredSoak) return;
  try {
    var b = document.getElementById('pupSoakBtn');
    if (!b) return;
    wiredSoak = true;
    b.onclick = function () {
      var info = document.getElementById('pupSoakInfo');
      try { if (info) info.textContent = 'soak running (park P1)...'; } catch (e) {}
      run().then(function (rep) {
        try {
          if (info) info.textContent = rep.pass ? 'SOAK PASS' : 'SOAK FAIL (' + (rep.note || 'see pupLog') + ')';
        } catch (e2) {}
        try {
          var PUP = window.BBPowerups;
          if (PUP) PUP.log('soak ' + (rep.pass ? 'PASS' : 'FAIL') + ': ' + JSON.stringify(rep.checks));
        } catch (e3) {}
      });
    };
  } catch (e) {}
}
try { setInterval(wireSoak, 500); } catch (e) {}
})();
