// unify_test.mjs: verify arena tile->wall mapping + pre-write stage detect.
import fs from 'node:fs';
const P = '/data/data/com.termux/files/home/storage/AiAgent/bb/wasm/';
// stub browser globals for collision_packs.js
global.window = {};
global.document = { getElementById: () => null };
global.setInterval = () => 0;
eval(fs.readFileSync(P + 'www/collision_packs.js', 'utf8'));
const C = global.window.BBCollision;
if (!C || !C.BASE_TABLES) { console.log('FAIL no lib'); process.exit(1); }
const map = (t) => {
  if (t === 0x20) return 0x0000;
  if (t === 0x02 || t === 0x04 || t === 0x08 || t === 0x0a || t === 0x0c) return 0x00c2;
  if (t === 0x22) return 0x00c6;
  if (t === 0x46 || t === 0x2a) return 0x0050;
  return -1;
};
// mapping spot checks
const checks = [[0x20, 0], [0x02, 0xc2], [0x04, 0xc2], [0x08, 0xc2], [0x22, 0xc6], [0x46, 0x50], [0x2a, 0x50], [0x0a, 0xc2], [0x0c, 0xc2], [0x07, -1], [0x00, -1], [0x14, -1]];
for (const [t, want] of checks) {
  const got = map(t);
  if (got !== want) { console.log('FAIL map ' + t.toString(16) + ' got ' + got + ' want ' + want); process.exit(1); }
}
console.log('map 12/12 OK');
// fake ex over wall table preloaded with s5 stock
const ram = new Uint8Array(0x20000);
const s5 = C.BASE_TABLES[5];
for (let r = 0; r < 13; r++) for (let c = 0; c < 17; c++) {
  const v = s5[r][c], a = 0x1C180 + r * 0x80 + c * 2;
  ram[a] = v & 255; ram[a + 1] = (v >> 8) & 255;
}
const ex = {
  bb_dbg_wram_byte: (o) => ram[o & 0x1ffff],
  bb_dbg_wram_set: (o, v) => { ram[o & 0x1ffff] = v & 255; }
};
// pre-write fuzzy detect (same loop as patch)
let detected = -1, detectedHit = -1;
for (let s = 0; s < 8; s++) {
  const bt = C.BASE_TABLES[s];
  if (!bt) continue;
  let hit = 0;
  for (let rr = 0; rr < 13; rr++) for (let cc = 0; cc < 17; cc++) {
    const a = 115072 + rr * 128 + cc * 2;
    const cur = (ram[a] & 255) | ((ram[a + 1] & 255) << 8);
    if (cur === bt[rr][cc]) hit++;
  }
  if (hit > detectedHit) { detectedHit = hit; detected = s; }
}
console.log('detect stage=' + detected + ' hit=' + detectedHit + (detected === 5 && detectedHit === 221 ? ' OK' : ' FAIL'));
if (detected !== 5 || detectedHit !== 221) process.exit(1);
// simulate one blast-cleared cell: detect must still pick s5 with 220
ram[0x1C180 + 2 * 0x80 + 3 * 2] = 0x00; ram[0x1C180 + 2 * 0x80 + 3 * 2 + 1] = 0x00;
let d2 = -1, h2 = -1;
for (let s = 0; s < 8; s++) {
  const bt = C.BASE_TABLES[s];
  if (!bt) continue;
  let hit = 0;
  for (let rr = 0; rr < 13; rr++) for (let cc = 0; cc < 17; cc++) {
    const a = 115072 + rr * 128 + cc * 2;
    const cur = (ram[a] & 255) | ((ram[a + 1] & 255) << 8);
    if (cur === bt[rr][cc]) hit++;
  }
  if (hit > h2) { h2 = hit; d2 = s; }
}
console.log('blast-tolerant detect stage=' + d2 + ' hit=' + h2 + (d2 === 5 && h2 === 220 ? ' OK' : ' FAIL'));
if (d2 !== 5 || h2 !== 220) process.exit(1);
// applyPack via mapped cells from a sample arena row (s5 staging row3: floor/warp/hard)
const sampleRow = [0x22, 0x22, 0x20, 0x20, 0x46, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04, 0x2a, 0x20, 0x20, 0x22, 0x22];
const cells = [];
sampleRow.forEach((t, c) => { const w = map(t); if (w >= 0) cells.push({ r: 3, c, v: w }); });
// restore stock first
for (let c = 0; c < 17; c++) { const v = s5[3][c], a = 0x1C180 + 3 * 0x80 + c * 2; ram[a] = v & 255; ram[a + 1] = (v >> 8) & 255; }
const n = C.applyPack(ex, { table: { base: 115072, stride: 128 }, cells });
console.log('applyPack writes=' + n + ' cells=' + cells.length);
// verify a floor cell opened and border stayed C6
const vlo = (r, c) => (ram[0x1C180 + r * 0x80 + c * 2] & 255) | ((ram[0x1C180 + r * 0x80 + c * 2 + 1] & 255) << 8);
console.log('r3c2=' + vlo(3, 2).toString(16) + ' r3c4=' + vlo(3, 4).toString(16) + ' r3c0=' + vlo(3, 0).toString(16));
console.log('DONE unify-test');
