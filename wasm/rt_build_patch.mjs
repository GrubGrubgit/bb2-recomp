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
  'content_variant cpu_state guarded_patch',
  'content_variant guarded_patch',
  'drop-cpu_state-from-loop');

sh = replaceOnce(sh,
  '  if [ -f $R/$f.c ]; then c $R/$f.c rt/$f.o; fi\ndone\n',
  '  if [ -f $R/$f.c ]; then c $R/$f.c rt/$f.o; fi\ndone\n' +
  '# cpu_state defines the guest bus read; rename its definition so our tap\n' +
  '# (bb_romtrace.c, compiled with normal flags) interposes as `cpu_read8`.\n' +
  'CFLAGS_SAVE="$CFLAGS"; CFLAGS="$CFLAGS -Dcpu_read8=bb_real_cpu_read8"; c $R/cpu_state.c rt/cpu_state.o; CFLAGS="$CFLAGS_SAVE";\n',
  'cpu_state-rename-compile');

sh = replaceOnce(sh,
  'c $BB/wasm/bb_debug.c bb_debug.o\n',
  'c $BB/wasm/bb_debug.c bb_debug.o\nc $BB/wasm/bb_romtrace.c bb_romtrace.o\n',
  'compile-tap');

writeFileSync(SH, sh);
console.log('build patch ok');
