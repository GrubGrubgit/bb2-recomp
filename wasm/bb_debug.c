#include <stdio.h>
#include "common_cpu_infra.h"
#include "common_rtl.h"
#include "cpu_state.h"
#include "snes/snes.h"
#include "snes/ppu.h"
#include "snes/dsp.h"
#include "snes/apu.h"

unsigned bb_dbg_ppu(void) { return (unsigned)(unsigned long)g_ppu; }
unsigned bb_dbg_render_ptr(void) { return (g_ppu && g_ppu->renderBuffer) ? (unsigned)(unsigned long)g_ppu->renderBuffer : 0; }
unsigned bb_dbg_pitch(void) { return g_ppu ? g_ppu->renderPitch : 0; }
int bb_dbg_pixels_req(void) { return PpuPixelsRequested() ? 1 : 0; }
int bb_dbg_frame_counter(void) { return snes_frame_counter; }
int bb_dbg_gfail(void) { return g_fail ? 1 : 0; }
unsigned bb_dbg_inidisp(void) { return g_ppu ? g_ppu->inidisp : 0u; }
unsigned bb_dbg_px_word(unsigned i) {
  unsigned n;
  if (!g_ppu || !g_ppu->renderBuffer) return 0xdead0000u;
  n = (g_ppu->renderPitch / 4u) * 224u;
  if (i >= n) return 0xdead0001u;
  return ((unsigned *)g_ppu->renderBuffer)[i];
}
unsigned bb_dbg_cy_lo(void) { return (unsigned)(g_cpu.master_cycles & 0xffffffffu); }
unsigned bb_dbg_cy_hi(void) { return (unsigned)(g_cpu.master_cycles >> 32); }
unsigned bb_dbg_resume_pc(void) { return interp_bridge_lle_resume_pc(); }
unsigned bb_dbg_a(void) { return g_cpu.A; }
unsigned bb_dbg_sp(void) { return g_cpu.S; }
int bb_dbg_nmien(void) { return g_snes ? (g_snes->nmiEnabled ? 1 : 0) : -1; }
int bb_dbg_innmi(void) { return g_snes ? (g_snes->inNmi ? 1 : 0) : -1; }
int bb_dbg_invblank(void) { return g_snes ? (g_snes->inVblank ? 1 : 0) : -1; }
unsigned bb_dbg_vpos(void) { return g_snes ? g_snes->vPos : 9999u; }
unsigned bb_dbg_wram_hash(unsigned off, unsigned len) {
  unsigned h = 0x811c9dc5u; unsigned i, end = off + len;
  if (end > 0x20000u) end = 0x20000u;
  for (i = off; i < end; i++) { h ^= g_ram[i & 0x1ffffu]; h *= 0x01000193u; }
  return h;
}
void recomp_dump_frame_array(FILE *out, unsigned short mark);
void CpuDispatchLogDumpJson(FILE *out);
void CpuUnresolvedAbandonDumpJson(FILE *out);
extern FILE bb_stderr;
void bb_dbg_frames(void) { recomp_dump_frame_array(&bb_stderr, 0); }
void bb_dbg_dispatch(void) { CpuDispatchLogDumpJson(&bb_stderr); }
void bb_dbg_abandon(void) { CpuUnresolvedAbandonDumpJson(&bb_stderr); }
static unsigned short bb_reg_log_reg[256];
static unsigned char bb_reg_log_val[256];
static unsigned bb_reg_log_n;
void recomp_write_internal_reg(unsigned short reg, unsigned char val) {
  if (bb_reg_log_n < 256) { bb_reg_log_reg[bb_reg_log_n] = (unsigned short)reg; bb_reg_log_val[bb_reg_log_n] = val; }
  bb_reg_log_n++;
  snes_writeReg(g_snes, reg, val);
}
unsigned bb_dbg_reg_n(void) { return bb_reg_log_n; }
unsigned bb_dbg_reg_entry(unsigned i) { if (i >= 256) i = 255; return ((unsigned)bb_reg_log_reg[i] << 8) | bb_reg_log_val[i]; }
unsigned bb_dbg_dsp_avail(void) {
  if (!g_snes || !g_snes->apu || !g_snes->apu->dsp) return 0xffffffffu;
  return dsp_available(g_snes->apu->dsp);
}
unsigned bb_dbg_dsp_wr(void) {
  if (!g_snes || !g_snes->apu || !g_snes->apu->dsp) return 0xffffffffu;
  return g_snes->apu->dsp->sampleWrite;
}
unsigned bb_dbg_dsp_rd(void) {
  if (!g_snes || !g_snes->apu || !g_snes->apu->dsp) return 0xffffffffu;
  return g_snes->apu->dsp->sampleRead;
}
unsigned bb_dbg_apu_lo(void) {
  if (!g_snes || !g_snes->apu) return 0xdead0000u;
  return (unsigned)(g_snes->apu->portClock & 0xffffffffu);
}
unsigned bb_dbg_apu_hi(void) {
  if (!g_snes || !g_snes->apu) return 0xdead0001u;
  return (unsigned)((g_snes->apu->portClock >> 32) & 0xffffffffu);
}
unsigned bb_dbg_apu_ports(void) {
  unsigned v = 0;
  if (!g_snes || !g_snes->apu) return 0xdead0002u;
  v |= g_snes->apu->outPorts[0];
  v |= ((unsigned)g_snes->apu->outPorts[1]) << 8;
  v |= ((unsigned)g_snes->apu->outPorts[2]) << 16;
  v |= ((unsigned)g_snes->apu->outPorts[3]) << 24;
  return v;
}
unsigned bb_dbg_apu_inports(void) {
  unsigned v = 0;
  if (!g_snes || !g_snes->apu) return 0xdead0003u;
  v |= g_snes->apu->inPorts[0];
  v |= ((unsigned)g_snes->apu->inPorts[1]) << 8;
  v |= ((unsigned)g_snes->apu->inPorts[2]) << 16;
  v |= ((unsigned)g_snes->apu->inPorts[3]) << 24;
  return v;
}
unsigned bb_dbg_dsp_vol(void) {
  unsigned v = 0;
  if (!g_snes || !g_snes->apu || !g_snes->apu->dsp) return 0xdead0004u;
  v |= ((unsigned)(unsigned char)g_snes->apu->dsp->masterVolumeL) & 0xffu;
  v |= (((unsigned)(unsigned char)g_snes->apu->dsp->masterVolumeR) & 0xffu) << 8;
  if (g_snes->apu->dsp->mute) v |= 1u << 16;
  return v;
}

unsigned bb_dbg_wram_byte(unsigned off) { if (off >=0x20000u) return 99; return g_ram[off & 0x1ffffu]; }
unsigned bb_dbg_vram_word(unsigned off) { if (!g_ppu) return 99; if (off >=0x8000u) return 99; return g_ppu->vram[off]; }
unsigned bb_dbg_cgram_word(unsigned off) { if (!g_ppu) return 99; if (off >=0x100u) return 99; return g_ppu->cgram[off]; }

unsigned bb_dbg_bgmode(void) { if (!g_ppu) return 99; return PPU_mode(g_ppu); }
unsigned bb_dbg_bg1map(void) { if (!g_ppu) return 99; return PPU_bgTilemapAdr(g_ppu, 0); }
unsigned bb_dbg_bg1chr(void) { if (!g_ppu) return 99; return PPU_bgTileAdr(g_ppu, 0); }
unsigned bb_dbg_bg2map(void) { if (!g_ppu) return 99; return PPU_bgTilemapAdr(g_ppu, 1); }
unsigned bb_dbg_bg2chr(void) { if (!g_ppu) return 99; return PPU_bgTileAdr(g_ppu, 1); }
unsigned bb_dbg_oam_word(unsigned i) { if (!g_ppu || i >= 0x100u) return 99u; return g_ppu->oam[i]; } unsigned bb_dbg_oam_high(unsigned i) { if (!g_ppu || i >= 0x20u) return 99u; return g_ppu->highOam[i]; } unsigned bb_dbg_obsel(void) { if (!g_ppu) return 99u; return g_ppu->obsel; }unsigned bb_dbg_bg3map(void) { if (!g_ppu) return 99; return PPU_bgTilemapAdr(g_ppu, 2); } unsigned bb_dbg_bg3chr(void) { if (!g_ppu) return 99; return PPU_bgTileAdr(g_ppu, 2); }void bb_dbg_wram_set(unsigned off, unsigned v) { if (off >= 0x20000u) return; g_ram[off & 0x1ffffu] = (unsigned char)(v & 0xFFu); }
void bb_dbg_vram_set(unsigned off, unsigned v) { if (!g_ppu) return; if (off >= 0x8000u) return; g_ppu->vram[off & 0x7fffu] = (unsigned short)(v & 0xFFFFu); }
void bb_dbg_reg_set(unsigned reg, unsigned v) { if (!g_snes) return; snes_writeReg(g_snes, (unsigned short)(reg & 0xFFFFu), (unsigned char)(v & 0xFFu)); }
unsigned bb_dbg_hscroll(unsigned layer) { if (!g_ppu || layer > 3u) return 9999u; return g_ppu->hScroll[layer & 3u]; }
unsigned bb_dbg_vscroll(unsigned layer) { if (!g_ppu || layer > 3u) return 9999u; return g_ppu->vScroll[layer & 3u]; }
unsigned bb_dbg_screen_main(void) { if (!g_ppu) return 99u; return g_ppu->screenEnabled[0]; }
void bb_dbg_oam_set(unsigned i, unsigned x, unsigned y, unsigned tile, unsigned attr) { if (!g_ppu || i >= 128u) return; g_ppu->oam[(i<<1)] = (unsigned short)((x & 0xFFu) | ((y & 0xFFu) << 8)); g_ppu->oam[(i<<1)+1] = (unsigned short)((tile & 0xFFu) | ((attr & 0xFFu) << 8)); { unsigned hb = (i >> 2) & 0x1Fu; unsigned sh = (i & 3u) << 1; g_ppu->highOam[hb] = (unsigned char)(g_ppu->highOam[hb] & ~(0x3u << sh)); } }
void bb_dbg_cgram_set(unsigned i, unsigned v) { if (!g_ppu || i >= 0x100u) return; g_ppu->cgram[i & 0xFFu] = (unsigned short)(v & 0x7FFFu); }
