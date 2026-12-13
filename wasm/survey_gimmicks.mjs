// Device survey: per-stage arena tile histograms (runs on device with node).
// Reads session-home wram_stageN.bin dumps, reports the 13x17 grid at 0x1A0C0.
import fs from 'node:fs';
var HOME = '/data/data/com.termux/files/home/ai-bridge/session-homes/sess-20261119-185804-32ed';
var KNOWN = { 0x22: 1, 0x20: 1, 0x02: 1, 0x04: 1, 0x08: 1, 0x0a: 1, 0x0c: 1 };
var BASE = 0x1a0c0, ROWS = 13, COLS = 17, PITCH = 0x40;
var allTiles = {};
for (var st = 0; st < 8; st++) {
  var buf;
  try { buf = fs.readFileSync(HOME + '/wram_stage' + st + '.bin'); }
  catch (e) { console.log('stage ' + st + ': dump missing, skip'); continue; }
  var hist = {};
  for (var r = 0; r < ROWS; r++) {
    for (var c = 0; c < COLS; c++) {
      var t = buf[BASE + r * PITCH + c * 2];
      var p = buf[BASE + r * PITCH + c * 2 + 1];
      var k = t.toString(16) + '/' + p.toString(16);
      hist[k] = (hist[k] || 0) + 1;
      (allTiles[t.toString(16)] = allTiles[t.toString(16)] || {})[st] = 1;
    }
  }
  var keys = Object.keys(hist).sort();
  var strange = keys.filter(function (k) { return !KNOWN[parseInt(k.split('/')[0], 16)]; });
  console.log('stage ' + st + ': ' + keys.length + ' distinct tile/pal pairs');
  keys.forEach(function (k) { console.log('   ' + k + ' x' + hist[k]); });
  if (strange.length) console.log('   GIMMICK CANDIDATES: ' + strange.join(' '));
  else console.log('   no unknown tiles');
}
console.log('tile -> stages:');
Object.keys(allTiles).sort().forEach(function (t) {
  console.log('  0x' + t + ': stages ' + Object.keys(allTiles[t]).join(','));
});
