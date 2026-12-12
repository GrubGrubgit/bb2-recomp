/* BB2 in-game EX SETUP menu — v1 framebuffer overlay + WRAM pokes.
 *
 * Design (see INTEGRATE.md):
 * - Tick filters pads (modal: game sees 0 while open, BM-E2-style).
 * - Values poke g_ram live: 7E:1CA5 COM(0-8), 1CA7 BATTLE(0-4),
 *   1CA9 TIME(0-4: 1:00/2:00/3:00/5:00/INF), 1CAB G-BOMBER(0/1),
 *   cursor mirrors 7E:1CCB. Wrap semantics (mirror hardware).
 * - Draw decodes the real game 4bpp font (ROM file off 0xB4D56, tiles
 *   256-319) into the RGBA framebuffer after bb_convert_pixels().
 * - No PPU/VRAM writes in v1, so no backup/restore and no tearing.
 *
 * Compile: same freestanding flags as build_wasm.sh. Engine headers give
 * g_ram with the correct type (same include set as bb_debug.c).
 */
#include "common_cpu_infra.h"
#include "common_rtl.h"
#include "cpu_state.h"
#include "snes/snes.h"
#include "snes/ppu.h"

#include "bb_menu.h"

/* ---- tuning ----------------------------------------------------------- */
#define BB_MENU_LOCK_FRAMES 12   /* fast repeat; original menu ~120 */
#define BB_MENU_CLAMP 0          /* 0 = wrap (hardware truth), 1 = clamp */
#define BB_MENU_FREEZE 0         /* 0 = sim runs w/ zero pads; 1 needs the
                                  * RtlRunFrame-skip patch (see INTEGRATE) */

/* SNES pad bits (match shell + probes). */
#define PAD_B      0x01u
#define PAD_Y      0x02u
#define PAD_SELECT 0x04u
#define PAD_START  0x08u
#define PAD_UP     0x10u
#define PAD_DOWN   0x20u
#define PAD_LEFT   0x40u
#define PAD_RIGHT  0x80u
#define PAD_A      0x100u

/* WRAM offsets (7E bus = g_ram index). */
#define W_COM  0x1CA5u
#define W_BAT  0x1CA7u
#define W_TIME 0x1CA9u
#define W_GB   0x1CABu
#define W_CUR  0x1CCBu

/* Proved video/palette constants (pal_analyze + vram_analyze). */
#define FONT_FILE_OFF 0xB4D56u
#define FONT_TILES 64u
#define TILE_BYTES 32u

/* ---- state ------------------------------------------------------------ */
static int menu_open;
static unsigned prev_held;
static unsigned lock;
static unsigned char font_blob[FONT_TILES][TILE_BYTES];
static int font_ready;
static unsigned char glyph_fix[128];
static int glyph_fix_on;

/* ---- helpers ---------------------------------------------------------- */
static unsigned ram_get(unsigned off) {
  if (off >= 0x20000u) return 0;
  return (unsigned)g_ram[off & 0x1FFFFu];
}
static void ram_set(unsigned off, unsigned v) {
  if (off >= 0x20000u) return;
  g_ram[off & 0x1FFFFu] = (unsigned char)(v & 0xFFu);
}
static unsigned wrap_add(unsigned v, unsigned lo, unsigned hi, int dir) {
  if (!BB_MENU_CLAMP) {
    if (dir > 0) return (v >= hi) ? lo : (v + 1u);
    return (v <= lo) ? hi : (v - 1u);
  }
  if (dir > 0) return (v >= hi) ? hi : (v + 1u);
  return (v <= lo) ? lo : (v - 1u);
}

void bb_menu_init(void) {
  menu_open = 0;
  prev_held = 0;
  lock = 0;
}

void bb_menu_load_font(const unsigned char *rom, int rom_len) {
  unsigned i, j;
  if (!rom || rom_len <= 0) return;
  if ((long)rom_len < (long)(FONT_FILE_OFF + FONT_TILES * TILE_BYTES)) return;
  for (i = 0; i < FONT_TILES; i++)
    for (j = 0; j < TILE_BYTES; j++)
      font_blob[i][j] = rom[FONT_FILE_OFF + i * TILE_BYTES + j];
  font_ready = 1;
}

void bb_menu_glyph_fix(unsigned char ascii, unsigned char tile_idx_0_63) {
  if (ascii >= 128) return;
  glyph_fix[ascii] = tile_idx_0_63;
  glyph_fix_on = 1;
}

static unsigned ascii_tile(unsigned char c) {
  if (c < 32 || c >= 96 + 32) return 0; /* blank */
  if (glyph_fix_on && glyph_fix[c]) return glyph_fix[c] & 63u;
  return ((unsigned)c - 32u) & 63u;     /* linear default */
}

int bb_menu_is_open(void) { return menu_open; }
void bb_menu_open(void) { menu_open = 1; lock = BB_MENU_LOCK_FRAMES; }
void bb_menu_close(void) { menu_open = 0; lock = 0; }
void bb_menu_toggle(void) {
  if (menu_open) bb_menu_close();
  else bb_menu_open();
}

unsigned bb_menu_com(void) { return ram_get(W_COM); }
unsigned bb_menu_battle(void) { return ram_get(W_BAT); }
unsigned bb_menu_time(void) { return ram_get(W_TIME); }
unsigned bb_menu_gbomber(void) { return ram_get(W_GB); }
unsigned bb_menu_cursor(void) { return ram_get(W_CUR) & 3u; }

void bb_menu_tick(unsigned held0) {
  unsigned edge;
  unsigned cur;
  (void)BB_MENU_FREEZE;
  held0 &= 0xFFFu;
  edge = (held0 & ~prev_held) & 0xFFFu;
  prev_held = held0;

  /* Toggle on Select+Start pressed together (edge of the chord). */
  if ((edge & PAD_SELECT) || (edge & PAD_START)) {
    if ((held0 & (PAD_SELECT | PAD_START)) == (PAD_SELECT | PAD_START)) {
      bb_menu_toggle();
      return;
    }
  }
  if (!menu_open) return;

  /* Start alone closes (matches original options flow). */
  if (edge & PAD_START) { bb_menu_close(); return; }

  if (lock > 0) { lock--; return; }

  cur = bb_menu_cursor();

  if (edge & (PAD_UP | PAD_DOWN)) {
    int d = (edge & PAD_DOWN) ? 1 : -1;
    unsigned ncur = (unsigned)(((int)cur + d + 4) % 4);
    ram_set(W_CUR, ncur);
    lock = BB_MENU_LOCK_FRAMES;
    return;
  }
  if (edge & (PAD_LEFT | PAD_RIGHT)) {
    int d = (edge & PAD_RIGHT) ? 1 : -1;
    if (cur == 0) ram_set(W_COM, wrap_add(ram_get(W_COM), 0, 8, d));
    else if (cur == 1) ram_set(W_BAT, wrap_add(ram_get(W_BAT), 0, 4, d));
    else if (cur == 2) ram_set(W_TIME, wrap_add(ram_get(W_TIME), 0, 4, d));
    else ram_set(W_GB, ram_get(W_GB) ? 0 : 1);
    lock = BB_MENU_LOCK_FRAMES;
    return;
  }
}

unsigned bb_menu_game_pad(int seat, unsigned raw) {
  (void)seat;
  if (menu_open) return 0;
  return raw & 0xFFFu;
}

/* ---- draw ------------------------------------------------------------- */
/* Recorded palette (pal_analyze): panel green cgram0, text white cgram8,
 * cursor blue ~cgram9-12, labels orange ~cgram2-7 ramp. */
#define COL_PANEL_R 64
#define COL_PANEL_G 120
#define COL_PANEL_B 64
#define COL_TEXT_R 248
#define COL_TEXT_G 248
#define COL_TEXT_B 248
#define COL_LBL_R 248
#define COL_LBL_G 160
#define COL_LBL_B 64
#define COL_CUR_R 64
#define COL_CUR_G 128
#define COL_CUR_B 248

static void px(unsigned char *rgba, int w, int h, int x, int y,
               unsigned r, unsigned g, unsigned b) {
  unsigned o;
  if (x < 0 || y < 0 || x >= w || y >= h) return;
  o = ((unsigned)y * (unsigned)w + (unsigned)x) * 4u;
  rgba[o] = (unsigned char)r;
  rgba[o + 1] = (unsigned char)g;
  rgba[o + 2] = (unsigned char)b;
  rgba[o + 3] = 255;
}

/* Decode one 4bpp SNES tile row pixel: nonzero = ink. */
static unsigned tile_ink(unsigned t, int xp, int yp) {
  const unsigned char *b;
  unsigned bit, p0, p1, p2, p3;
  if (t >= FONT_TILES) return 0;
  if (!font_ready) return 0;
  b = font_blob[t];
  bit = (unsigned)(7 - xp);
  p0 = (b[yp * 2] >> bit) & 1u;
  p1 = (b[yp * 2 + 1] >> bit) & 1u;
  p2 = (b[16 + yp * 2] >> bit) & 1u;
  p3 = (b[16 + yp * 2 + 1] >> bit) & 1u;
  return p0 | (p1 << 1) | (p2 << 2) | (p3 << 3);
}

static void draw_glyph(unsigned char *rgba, int w, int h, int x0, int y0,
                        unsigned char c, unsigned r, unsigned g, unsigned b) {
  unsigned t = ascii_tile(c);
  int xp, yp;
  if (!font_ready) {
    /* Font not loaded: hollow-box fallback so the menu is still usable. */
    int i;
    for (i = 0; i < 8; i++) {
      px(rgba, w, h, x0 + i, y0, r, g, b);
      px(rgba, w, h, x0 + i, y0 + 7, r, g, b);
      px(rgba, w, h, x0, y0 + i, r, g, b);
      px(rgba, w, h, x0 + 7, y0 + i, r, g, b);
    }
    return;
  }
  for (yp = 0; yp < 8; yp++)
    for (xp = 0; xp < 8; xp++)
      if (tile_ink(t, xp, yp)) px(rgba, w, h, x0 + xp, y0 + yp, r, g, b);
}

static void draw_text(unsigned char *rgba, int w, int h, int x0, int y0,
                       const char *s, unsigned r, unsigned g, unsigned b) {
  int i = 0;
  while (s[i]) {
    draw_glyph(rgba, w, h, x0 + i * 8, y0, (unsigned char)s[i], r, g, b);
    i++;
  }
}

/* time stored 0-4 -> label */
static const char *time_str(unsigned v) {
  if (v == 0) return "1:00";
  if (v == 1) return "2:00";
  if (v == 2) return "3:00";
  if (v == 3) return "5:00";
  return "INF";
}

void bb_menu_draw(unsigned char *rgba, int w, int h) {
  /* Panel: 23 cols x 10 rows of 8px = 184x80, centered. */
  int pw = 184, ph = 88;
  int x0 = (w - pw) / 2, y0 = (h - ph) / 2;
  int x, y;
  unsigned cur, com, bat, tim, gb;
  char num[4];
  if (!menu_open || !rgba) return;
  if (w <= 0 || h <= 0) return;

  for (y = 0; y < ph; y++)
    for (x = 0; x < pw; x++)
      px(rgba, w, h, x0 + x, y0 + y, COL_PANEL_R, COL_PANEL_G, COL_PANEL_B);
  /* Border. */
  for (x = 0; x < pw; x++) {
    px(rgba, w, h, x0 + x, y0, COL_TEXT_R, COL_TEXT_G, COL_TEXT_B);
    px(rgba, w, h, x0 + x, y0 + ph - 1, COL_TEXT_R, COL_TEXT_G, COL_TEXT_B);
  }
  for (y = 0; y < ph; y++) {
    px(rgba, w, h, x0, y0 + y, COL_TEXT_R, COL_TEXT_G, COL_TEXT_B);
    px(rgba, w, h, x0 + pw - 1, y0 + y, COL_TEXT_R, COL_TEXT_G, COL_TEXT_B);
  }

  cur = bb_menu_cursor();
  com = ram_get(W_COM);
  bat = ram_get(W_BAT);
  tim = ram_get(W_TIME);
  gb = ram_get(W_GB) ? 1u : 0u;

  draw_text(rgba, w, h, x0 + 16, y0 + 8, "EX SETUP",
            COL_TEXT_R, COL_TEXT_G, COL_TEXT_B);

  draw_text(rgba, w, h, x0 + 24, y0 + 24, "COM LEVEL",
            COL_LBL_R, COL_LBL_G, COL_LBL_B);
  num[0] = (char)('0' + (com + 1u) / 10u);
  num[1] = (char)('0' + (com + 1u) % 10u);
  num[2] = 0;
  draw_text(rgba, w, h, x0 + 136, y0 + 24, (num[0] == '0') ? num + 1 : num,
            COL_TEXT_R, COL_TEXT_G, COL_TEXT_B);

  draw_text(rgba, w, h, x0 + 24, y0 + 36, "BATTLE",
            COL_LBL_R, COL_LBL_G, COL_LBL_B);
  num[0] = (char)('0' + (bat + 1u));
  num[1] = 0;
  draw_text(rgba, w, h, x0 + 136, y0 + 36, num,
            COL_TEXT_R, COL_TEXT_G, COL_TEXT_B);

  draw_text(rgba, w, h, x0 + 24, y0 + 48, "TIME",
            COL_LBL_R, COL_LBL_G, COL_LBL_B);
  draw_text(rgba, w, h, x0 + 136, y0 + 48, time_str(tim),
            COL_TEXT_R, COL_TEXT_G, COL_TEXT_B);

  draw_text(rgba, w, h, x0 + 24, y0 + 60, "G-BOMBER",
            COL_LBL_R, COL_LBL_G, COL_LBL_B);
  draw_text(rgba, w, h, x0 + 136, y0 + 60, gb ? "ON" : "OFF",
            COL_TEXT_R, COL_TEXT_G, COL_TEXT_B);

  /* Cursor: blue ">" at the active row. */
  {
    int cy = y0 + 24 + (int)cur * 12;
    draw_text(rgba, w, h, x0 + 12, cy, ">", COL_CUR_R, COL_CUR_G, COL_CUR_B);
  }
}

/* ---- v2 VRAM path stub (not compiled in) --------------------------------
 * Authentic alternative: write BG1 map words at VRAM 0x4000 (rows 8-16
 * stolen, 23 cols centered), ensure CHR 0x0000 tiles 256+ resident from
 * ROM 0xB4D56, backup/restore stolen rows on open/close, freeze sim while
 * open (skip RtlRunFrame). Needs a VRAM write primitive next to the
 * proven bb_dbg_vram_word reader in bb_debug.c:
 *   void bb_dbg_vram_write(unsigned word_addr, unsigned val);
 * then map poke = bb_dbg_vram_write(0x4000 + r*32 + c, tile|pal<<10).
 * Keep FB overlay until PPU-capture screenshots demand the VRAM layer.
 * ------------------------------------------------------------------------ */
