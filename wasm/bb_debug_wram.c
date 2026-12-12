/* Reconstruction of the WRAM debug readers/writers the probes use.
 * The device build already exports bb_dbg_wram_byte (proven by
 * options_wram_hunt.mjs / wram_diff.mjs) plus bb_dbg_vram_word /
 * bb_dbg_cgram_word (proven by vram_analyze.mjs / pal_analyze.mjs).
 * Keep this file ONLY if a rebuild ever loses them; otherwise skip it to
 * avoid duplicate-symbol clashes (wasm-ld --export-all).
 *
 * Compile (device): add `c $BB/wasm/bb_debug_wram.c bb_debug_wram.o`
 * to build_wasm.sh IFF the symbols are missing.
 */
#include "common_cpu_infra.h"
#include "common_rtl.h"
#include "cpu_state.h"

unsigned bb_dbg_wram_byte(unsigned off) {
  if (off >= 0x20000u) return 0xFFu;
  return (unsigned)g_ram[off & 0x1FFFFu];
}
void bb_dbg_wram_write(unsigned off, unsigned val) {
  if (off >= 0x20000u) return;
  g_ram[off & 0x1FFFFu] = (unsigned char)(val & 0xFFu);
}
unsigned bb_dbg_wram_word(unsigned off) {
  unsigned lo, hi;
  if (off >= 0x1FFFFu) return 0xFFFFu;
  lo = (unsigned)g_ram[off & 0x1FFFFu];
  hi = (unsigned)g_ram[(off + 1u) & 0x1FFFFu];
  return lo | (hi << 8);
}
