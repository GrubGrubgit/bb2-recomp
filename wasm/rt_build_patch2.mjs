import { readFileSync, writeFileSync } from 'node:fs';

const SH = '/data/data/com.termux/files/home/storage/AiAgent/bb/wasm/build_wasm.sh';

function replaceOnce(src, anchor, replacement, label) {
  const i = src.indexOf(anchor);
  if (i < 0) throw new Error('anchor missing: ' + label);
  if (src.indexOf(anchor, i + 1) >= 0) throw new Error('anchor ambiguous: ' + label);
  return src.slice(0, i) + replacement + src.slice(i + anchor.length);
}

let sh = readFileSync(SH, 'utf8');

sh = replaceOnce(sh,
  'CFLAGS_SAVE="$CFLAGS"; CFLAGS="$CFLAGS -Dcpu_read8=bb_real_cpu_read8"; c $R/cpu_state.c rt/cpu_state.o; CFLAGS="$CFLAGS_SAVE";',
  'CFLAGS_SAVE="$CFLAGS"; CFLAGS="$CFLAGS -Dcpu_read8=bb_real_cpu_read8 -Dcpu_write8=bb_real_cpu_write8 -Dcpu_write16=bb_real_cpu_write16"; c $R/cpu_state.c rt/cpu_state.o; CFLAGS="$CFLAGS_SAVE";',
  'rename-reads-and-writes');

writeFileSync(SH, sh);
console.log('build patch2 ok');
