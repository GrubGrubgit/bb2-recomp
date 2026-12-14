import { readFileSync, writeFileSync } from 'node:fs';
const P = '/data/data/com.termux/files/home/storage/AiAgent/bb/wasm/';
const U = process.argv[2], D = process.argv[3], H = process.argv[4];
// 1. lib: inject wall_base.js at placeholder -> www/collision_packs.js
let lib = readFileSync(U, 'utf8');
const base = readFileSync(P + 'wall_base.js', 'utf8').trim();
if (lib.indexOf('/*__BASE_TABLES__*/') < 0) throw new Error('placeholder missing');
lib = lib.replace('/*__BASE_TABLES__*/', () => 'var ' + base);
writeFileSync(P + 'www/collision_packs.js', lib);
// 2. index.html: insert devSec before Powerups section + script tag after bb_powerups.js
let html = readFileSync(P + 'www/index.html', 'utf8');
const sec = readFileSync(D, 'utf8');
const anchor = '    <div class="devSec">\n      <h3>Powerups';
if (html.indexOf(anchor) < 0) throw new Error('powerups anchor missing');
if (html.indexOf('id="colApplyBtn"') < 0) html = html.replace(anchor, () => sec + anchor);
const tagA = '<script src="src/bb_powerups.js"></script>';
if (html.indexOf('collision_packs.js') < 0) {
  if (html.indexOf(tagA) < 0) throw new Error('powerups script tag missing');
  html = html.replace(tagA, () => tagA + '\n<script src="src/collision_packs.js"></script>');
}
writeFileSync(P + 'www/index.html', html);
// 3. demo pack prefill: set textarea content via embedded default in lib? just verify files
console.log('collision assemble ok lib=' + lib.length + ' html=' + html.length);
