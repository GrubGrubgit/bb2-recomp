// Device: print 13x17 tile grids from session-home stage dumps.
import fs from 'node:fs';
var HOME = '/data/data/com.termux/files/home/ai-bridge/session-homes/sess-20261119-185804-32ed';
var BASE = 0x1a0c0, ROWS = 13, COLS = 17, PITCH = 0x40;
function hx(n) { return n.toString(16).padStart(2, '0'); }
var which = process.argv[2] ? process.argv[2].split(',').map(Number) : [0, 1, 2, 3, 4, 5, 6, 7];
which.forEach(function (st) {
  var buf;
  try { buf = fs.readFileSync(HOME + '/wram_stage' + st + '.bin'); }
  catch (e) { console.log('stage ' + st + ': no dump'); return; }
  console.log('=== stage ' + st + ' tiles ===');
  for (var r = 0; r < ROWS; r++) {
    var row = [];
    for (var c = 0; c < COLS; c++) row.push(hx(buf[BASE + r * PITCH + c * 2]));
    console.log('  ' + row.join(' '));
  }
});
