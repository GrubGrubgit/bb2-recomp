import fs from 'node:fs';
var p = '/data/data/com.termux/files/home/storage/AiAgent/bb/wasm/www/index.html';
var s = fs.readFileSync(p, 'utf8');
var a = '<script src="src/bb_powerups.js"></script>';
if (s.indexOf('bb_soak.js') < 0) s = s.replace(a, a + '\n<script src="src/bb_soak.js"></script>');
var b = '<button class="bbBtn sm" id="pupClearBtn">clear log</button>';
if (s.indexOf('pupSoakBtn') < 0) s = s.replace(b, b + ' <button class="bbBtn sm" id="pupSoakBtn">run soak</button> <code id="pupSoakInfo">park P1, stage 5</code>');
fs.writeFileSync(p, s);
console.log('soakScript=' + (s.indexOf('bb_soak.js') >= 0) + ' soakBtn=' + (s.indexOf('pupSoakBtn') >= 0));
