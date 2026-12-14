// Patch bb_net.js arena Apply: also write wall-table collision pack.
// Tile->wall mapping (design, documented): 20->0000, 02/04/08/0a/0c->00C2,
// 22->00C6, 46/2a->0050, all else skipped (exotics preserved opaque).
// Stage auto-detect: fuzzy-match live wall table vs BASE_TABLES (>200/221),
// then stagePack for round-persistence; always applyPack immediately.
import { readFileSync, writeFileSync } from 'node:fs';
const F = '/data/data/com.termux/files/home/storage/AiAgent/bb/wasm/www/bb_net.js';
let src = readFileSync(F, 'utf8');
const anchor = "          if (info) info.textContent = 'wrote ' + n + ' tiles';";
if (src.indexOf(anchor) < 0) throw new Error('arena anchor missing');
if (src.indexOf('arenaCollisionMap') >= 0) {
  console.log('already patched');
  process.exit(0);
}
const inject = `          if (info) info.textContent = 'wrote ' + n + ' tiles';
          try {
            var arenaCollisionMap = function (t) {
              if (t === 0x20) return 0x0000;
              if (t === 0x02 || t === 0x04 || t === 0x08 || t === 0x0a || t === 0x0c) return 0x00c2;
              if (t === 0x22) return 0x00c6;
              if (t === 0x46 || t === 0x2a) return 0x0050;
              return -1;
            };
            var cells = [];
            for (var r3 = 0; r3 < 13; r3++) {
              var toks3 = (rows[r3] || '').trim().split(/\\s+/);
              for (var c3 = 0; c3 < 17; c3++) {
                var t3 = parseInt(toks3[c3] || '20', 16);
                if (isNaN(t3)) continue;
                var w = arenaCollisionMap(t3);
                if (w >= 0) cells.push({ r: r3, c: c3, v: w });
              }
            }
            var BC = null;
            try { BC = window.BBCollision || null; } catch (e3) {}
            if (BC && cells.length) {
              var pack = { game: 'bb2-recomp', kind: 'collision-pack', stage: -1, table: { base: 115072, stride: 128, rows: 13, cols: 17 }, cells: cells, notes: 'arena-unified ' + cells.length + ' cells' };
              var detected = -1, detectedHit = -1;
              try {
                var bases = BC.BASE_TABLES || null;
                if (bases) {
                  for (var s = 0; s < 8; s++) {
                    var bt = bases[s];
                    if (!bt) continue;
                    var hit = 0;
                    for (var rr = 0; rr < 13; rr++) for (var cc = 0; cc < 17; cc++) {
                      var a = 115072 + rr * 128 + cc * 2;
                      var cur = (e2.bb_dbg_wram_byte(a) & 255) | ((e2.bb_dbg_wram_byte(a + 1) & 255) << 8);
                      if (cur === bt[rr][cc]) hit++;
                    }
                    if (hit > detectedHit) { detectedHit = hit; detected = s; }
                  }
                }
              } catch (e6) {}
              var applied = 0;
              try { applied = BC.applyPack(e2, pack) || 0; } catch (e4) {}
              var msg = 'wrote ' + n + ' tiles + collision ' + applied + '/' + cells.length;
              if (detected >= 0 && detectedHit >= 200) {
                pack.stage = detected;
                try { BC.stagePack(pack); } catch (e5) {}
                msg += ' (stage ' + detected + ' auto-staged, match ' + detectedHit + '/221)';
              } else {
                msg += ' (stage detect ' + detected + ':' + detectedHit + '/221, manual re-apply per round)';
              }
              if (info) info.textContent = msg;
            }
          } catch (eCollision) { if (info) info.textContent += ' (collision skipped)'; }`;
src = src.replace(anchor, () => inject);
writeFileSync(F, src);
console.log('arena+collision unified patch ok');
