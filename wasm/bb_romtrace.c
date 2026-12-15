/* bb_romtrace.c — ROM-read tracer for the BB2 collision hunt (route b).
 *
 * Every guest CPU read funnels through cpu_read8 (interp bridge; the fused
 * plain-ROM path is off in this build, gen banks are stubs so all game logic
 * is interpreted). This file interposes WITHOUT touching runner or generated
 * code: build_wasm.sh compiles ONLY cpu_state.c with
 * -Dcpu_read8=bb_real_cpu_read8, renaming the definition; every other call
 * site still links `cpu_read8` and lands here. The wrapper calls through to
 * the real bus read, then bins the access by ROM *file offset*
 * (cart_getRomPtr is HiROM/LoROM-aware, so no hand mapping).
 *
 * 4096 bins x 256B cover the 1MB image. Tracing is window-gated [lo,hi) and
 * OFF by default (one counter + one branch per read when idle) so it ships
 * safe in-page; probes enable it around push-vs-idle windows and diff bins.
 */

#include "cpu_state.h"
#include "bb_menu.h"
#include "common_cpu_infra.h"
#include "snes/snes.h"
#include "snes/cart.h"

/* Real bus accessors (definitions live in cpu_state.c, renamed via -D). */
uint8 bb_real_cpu_read8(CpuState *cpu, uint8 bank, uint16 addr);
void bb_real_cpu_write8(CpuState *cpu, uint8 bank, uint16 addr, uint8 v);
void bb_real_cpu_write16(CpuState *cpu, uint8 bank, uint16 addr, uint16 v);

#define RT_NBINS 4096u
#define RT_SHIFT 8u

static uint32_t rt_bins[RT_NBINS];
static uint32_t rt_total; /* reads inside the window while on */
static uint32_t rt_all;   /* every read through the wrapper, always */
static uint32_t rt_lo;
static uint32_t rt_hi;
static int rt_on;

/* WRAM bus mapping: banks 7E/7F hold the full 128KB
 * (offset = (bank&1)<<16 | addr); banks 00-3F/80-BF below $2000 mirror the
 * low 8KB. 256B bins over 128KB = 512 bins per direction. */
#define WR_NBINS 512u

static uint32_t wr_rd_bins[WR_NBINS];
static uint32_t wr_wr_bins[WR_NBINS];
static uint32_t wr_rd_total;
static uint32_t wr_wr_total;
static uint32_t wr_lo;
static uint32_t wr_hi;
static int wr_on;

/* ---- Ordered access log (wlog ring): 8192-entry (off,val,kind) ----
 * kind 0 = ROM read, 1 = WRAM read, 2 = WRAM write.
 * Windowed separately for ROM file offsets and WRAM offsets so v8 can
 * dump e.g. N-push@[0x50000,0x50400) in exact time order (bins lose this).
 * Disabled = one branch per access; ships safe. */
static uint32_t wl_off[8192];
static uint8_t wl_val[8192];
static uint8_t wl_kind[8192];
static uint32_t wl_bus[8192];
static uint32_t wl_pc[8192];
static uint32_t wl_head;
static int wl_on;
static uint32_t wl_rom_lo;
static uint32_t wl_rom_hi;
static uint32_t wl_wr_lo;
static uint32_t wl_wr_hi;

static void wl_push(uint32_t off, unsigned v, unsigned kind) {
  uint32_t i = wl_head % 8192u;
  wl_off[i] = off;
  wl_val[i] = (uint8_t)(v & 0xffu);
  wl_kind[i] = (uint8_t)(kind & 0xffu);
  wl_bus[i] = 0u;
  wl_head++;
}

static void wl_push_bus(uint32_t off, unsigned v, unsigned kind,
                        unsigned bank, unsigned addr) {
  uint32_t i = wl_head % 8192u;
  wl_off[i] = off;
  wl_val[i] = (uint8_t)(v & 0xffu);
  wl_kind[i] = (uint8_t)(kind & 0xffu);
  wl_bus[i] = ((bank & 0xffu) << 16) | (addr & 0xffffu);
  wl_pc[i] = g_interp816_cur_pc;
  wl_head++;
}

static int wr_offset(unsigned bank, unsigned addr, uint32_t *out) {
  uint32_t off;
  if (bank == 0x7eu || bank == 0x7fu) {
    off = ((bank & 1u) << 16) | (addr & 0xffffu);
  } else if ((addr & 0xffffu) < 0x2000u &&
             (bank < 0x40u || (bank >= 0x80u && bank < 0xc0u))) {
    off = addr & 0x1fffu;
  } else {
    return 0;
  }
  if (off >= 0x20000u) return 0;
  *out = off;
  return 1;
}

uint8 cpu_read8(CpuState *cpu, uint8 bank, uint16 addr) {
  uint8 v = bb_real_cpu_read8(cpu, bank, addr);
  uint32_t woff;
  rt_all++;
  if (rt_on) {
    Cart *cart = (g_snes && g_snes->cart) ? g_snes->cart : (Cart *)0;
    if (cart && cart->rom) {
      uint8_t *p = cart_getRomPtr(cart, (uint8_t)bank, (uint16_t)addr);
      if (p) {
        uint32_t off = (uint32_t)(p - cart->rom);
        if (off >= rt_lo && off < rt_hi && off < cart->romImageSize) {
          rt_bins[off >> RT_SHIFT]++;
          rt_total++;
        }
      }
    }
  }
  if (wr_on && wr_offset((unsigned)bank, (unsigned)addr, &woff)) {
    if (woff >= wr_lo && woff < wr_hi) {
      wr_rd_bins[woff >> 8]++;
      wr_rd_total++;
    }
  }
  if (wl_on) {
    if (wl_rom_hi > wl_rom_lo) {
      Cart *cart2 = (g_snes && g_snes->cart) ? g_snes->cart : (Cart *)0;
      if (cart2 && cart2->rom) {
        uint8_t *p2 = cart_getRomPtr(cart2, (uint8_t)bank, (uint16_t)addr);
        if (p2) {
          uint32_t off2 = (uint32_t)(p2 - cart2->rom);
          if (off2 >= wl_rom_lo && off2 < wl_rom_hi &&
              off2 < cart2->romImageSize) {
            wl_push_bus(off2, (unsigned)v, 0u, (unsigned)bank,
                        (unsigned)addr);
          }
        }
      }
    }
    if (wl_wr_hi > wl_wr_lo) {
      uint32_t w2;
      if (wr_offset((unsigned)bank, (unsigned)addr, &w2)) {
        if (w2 >= wl_wr_lo && w2 < wl_wr_hi) {
          wl_push_bus(w2, (unsigned)v, 1u, (unsigned)bank, (unsigned)addr);
        }
      }
    }
  }
  return v;
}

void bb_romtrace_start(unsigned lo, unsigned hi) {
  rt_lo = (uint32_t)lo;
  rt_hi = (uint32_t)hi;
  rt_on = 1;
}

void bb_romtrace_stop(void) { rt_on = 0; }

/* ---- WRAM access histograms (validator hunt): store tap + exports ----
 * (Shared statics + wr_offset live above with the ROM tap.) */

void cpu_write8(CpuState *cpu, uint8 bank, uint16 addr, uint8 v) {
  uint32_t off;
  bb_real_cpu_write8(cpu, bank, addr, v);
  // Last byte of the native round drop-pool sentinel. Observe only.
  if (bank == 0x7eu && addr == 0x3cc9u && v == 0xffu) bb_arena_begin_round();
  if (wr_on && wr_offset((unsigned)bank, (unsigned)addr, &off)) {
    if (off >= wr_lo && off < wr_hi) {
      wr_wr_bins[off >> 8]++;
      wr_wr_total++;
    }
  }
  if (wl_on && wl_wr_hi > wl_wr_lo) {
    uint32_t w2;
    if (wr_offset((unsigned)bank, (unsigned)addr, &w2)) {
      if (w2 >= wl_wr_lo && w2 < wl_wr_hi) {
        wl_push_bus(w2, (unsigned)v, 2u, (unsigned)bank, (unsigned)addr);
      }
    }
  }
}

void cpu_write16(CpuState *cpu, uint8 bank, uint16 addr, uint16 v) {
  uint32_t off;
  bb_real_cpu_write16(cpu, bank, addr, v);
  if (bank == 0x7eu && addr == 0x3cc8u && v == 0xffffu) bb_arena_begin_round();
  if (wr_on && wr_offset((unsigned)bank, (unsigned)addr, &off)) {
    if (off >= wr_lo && off < wr_hi) {
      wr_wr_bins[off >> 8]++;
      wr_wr_total++;
    }
  }
  if (wl_on && wl_wr_hi > wl_wr_lo) {
    uint32_t w2;
    if (wr_offset((unsigned)bank, (unsigned)addr, &w2)) {
      if (w2 >= wl_wr_lo && w2 < wl_wr_hi) {
        wl_push_bus(w2, (unsigned)(v & 0xffu), 2u, (unsigned)bank,
                    (unsigned)addr);
      }
    }
  }
}

void bb_wrtrace_start(unsigned lo, unsigned hi) {
  wr_lo = (uint32_t)lo;
  wr_hi = (uint32_t)hi;
  wr_on = 1;
}

void bb_wrtrace_stop(void) { wr_on = 0; }

void bb_wrtrace_clear(void) {
  unsigned i;
  for (i = 0; i < WR_NBINS; i++) { wr_rd_bins[i] = 0; wr_wr_bins[i] = 0; }
  wr_rd_total = 0;
  wr_wr_total = 0;
}

unsigned bb_wrread_bin(unsigned i) {
  if (i >= WR_NBINS) return 99u;
  return wr_rd_bins[i];
}

unsigned bb_wrwrite_bin(unsigned i) {
  if (i >= WR_NBINS) return 99u;
  return wr_wr_bins[i];
}

unsigned bb_wrread_total(void) { return wr_rd_total; }
unsigned bb_wrwrite_total(void) { return wr_wr_total; }

void bb_romtrace_clear(void) {
  unsigned i;
  for (i = 0; i < RT_NBINS; i++) rt_bins[i] = 0;
  rt_total = 0;
  rt_all = 0;
}

unsigned bb_romtrace_bin(unsigned i) {
  if (i >= RT_NBINS) return 99u;
  return rt_bins[i];
}

unsigned bb_romtrace_total(void) { return rt_total; }
unsigned bb_romtrace_all(void) { return rt_all; }

/* Bus address -> ROM file offset (or 0xFFFFFFFF if not ROM). */
unsigned bb_dbg_bus2rom(unsigned bank, unsigned addr) {
  Cart *cart = (g_snes && g_snes->cart) ? g_snes->cart : (Cart *)0;
  uint8_t *p;
  if (!cart || !cart->rom) return 0xffffffffu;
  p = cart_getRomPtr(cart, (uint8_t)(bank & 0xffu), (uint16_t)(addr & 0xffffu));
  if (!p) return 0xffffffffu;
  return (unsigned)(p - cart->rom);
}

/* Direct ROM-image byte poke (headless patch-and-observe only; the image is
 * the in-memory copy, never the file). Returns 1 on success. */
unsigned bb_dbg_rom_set(unsigned off, unsigned v) {
  Cart *cart = (g_snes && g_snes->cart) ? g_snes->cart : (Cart *)0;
  if (!cart || !cart->rom || off >= (unsigned)cart->romImageSize) return 0u;
  cart->rom[off] = (uint8_t)(v & 0xffu);
  return 1u;
}

/* Direct ROM-image byte reader for following up spiking bins. */
unsigned bb_dbg_rom_byte(unsigned off) {
  Cart *cart = (g_snes && g_snes->cart) ? g_snes->cart : (Cart *)0;
  if (!cart || !cart->rom || off >= (unsigned)cart->romImageSize) return 99u;
  return cart->rom[off];
}

unsigned bb_dbg_rom_size(void) {
  Cart *cart = (g_snes && g_snes->cart) ? g_snes->cart : (Cart *)0;
  if (!cart || !cart->rom) return 0u;
  return cart->romImageSize;
}

/* ---- wlog exports ---- */
void bb_wlog_start(unsigned rom_lo, unsigned rom_hi,
                   unsigned wr_lo_, unsigned wr_hi_) {
  wl_rom_lo = (uint32_t)rom_lo;
  wl_rom_hi = (uint32_t)rom_hi;
  wl_wr_lo = (uint32_t)wr_lo_;
  wl_wr_hi = (uint32_t)wr_hi_;
  wl_on = 1;
}

void bb_wlog_stop(void) { wl_on = 0; }

void bb_wlog_clear(void) { wl_head = 0; }

unsigned bb_wlog_len(void) {
  return wl_head < 8192u ? wl_head : 8192u;
}

static unsigned wl_idx(unsigned i, unsigned len) {
  return (unsigned)((wl_head - (uint32_t)len + (uint32_t)i) % 8192u);
}

unsigned bb_wlog_off(unsigned i) {
  unsigned len = bb_wlog_len();
  if (i >= len) return 0xffffffffu;
  return wl_off[wl_idx(i, len)];
}

unsigned bb_wlog_val(unsigned i) {
  unsigned len = bb_wlog_len();
  if (i >= len) return 99u;
  return wl_val[wl_idx(i, len)];
}

unsigned bb_wlog_kind(unsigned i) {
  unsigned len = bb_wlog_len();
  if (i >= len) return 99u;
  return wl_kind[wl_idx(i, len)];
}

unsigned bb_wlog_bus(unsigned i) {
  unsigned len = bb_wlog_len();
  if (i >= len) return 0xffffffffu;
  return wl_bus[wl_idx(i, len)];
}

unsigned bb_wlog_pc(unsigned i) {
  unsigned len = bb_wlog_len();
  if (i >= len) return 0xffffffffu;
  return wl_pc[wl_idx(i, len)];
}
