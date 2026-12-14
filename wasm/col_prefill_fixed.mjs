import { readFileSync, writeFileSync } from 'node:fs';
const P = '/data/data/com.termux/files/home/storage/AiAgent/bb/wasm/';
const s = readFileSync(P + 'pack_s5_demo.json', 'utf8');
let h = readFileSync(P + 'www/index.html', 'utf8');
const tag = 'id="colPackJson" readonly style="width:100%;max-width:860px;height:64px;font:11px/1.4 monospace;"';
const emptyMarker = tag + '></textarea>';
if (h.indexOf(emptyMarker) >= 0) {
  h = h.split(emptyMarker).join(tag + '>' + s + '</textarea>');
  writeFileSync(P + 'www/index.html', h);
  console.log('prefilled len=' + s.length);
} else if (h.indexOf(s.slice(0, 60)) >= 0) {
  console.log('already-prefilled');
} else {
  console.log('marker-missing');
}
