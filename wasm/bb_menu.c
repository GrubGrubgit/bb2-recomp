/* BB2 in-game EX SETUP menu — v2: built-in 5x7 font, framebuffer overlay.
 *
 * v1 tried to reuse the game font from ROM/VRAM, but analysis of the live
 * VRAM dump (scratch/bb_menu/font_tiles_256_319.bin) proved tiles 256-319
 * are opaque multi-tone PANEL graphics (indices 1-5,11-15, zero transparent
 * pixels), not text glyphs — the menu text lives on another layer (BG2 or
 * sprites). Rendering those tiles as 1-bit glyphs produced solid bars.
 * Debt ledger: authentic game-font upgrade needs a BG2/OAM dump to locate
 * the real text layer (see note at bottom).
 *
 * v2 ships a compact hand-authored 5x7 font (game colors, 2x scale) so the
 * menu is fully readable now. Behavior unchanged from v1:
 * - menu_tick filters pads (modal: game sees 0 while open, BM-E2-style).
 * - values poke g_ram live: 7E:1CA5 COM(0-8), 1CA7 BATTLE(0-4),
 *   1CA9 TIME(0-4: 1:00/2:00/3:00/5:00/INF), 1CAB G-BOMBER(0/1),
 *   cursor mirrors 7E:1CCB. Wrap semantics (mirror hardware).
 * - overlay draws into RGBA after bb_convert_pixels(); no PPU/VRAM writes.
 * - close swallows Select+Start until release: the chord/Start press that
 *   closes never reaches the game, so closing in-match can't pause it.
 *   (Other buttons pass through; release+repress Start to pause.)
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

/* ---- state ------------------------------------------------------------ */
static int menu_open;
static unsigned prev_held;
static unsigned lock;
static unsigned swallow_mask;

/* ---- 5x7 font (5 bits/row, bit4 = leftmost pixel) -----------------------
 * Glyphs needed: A,B,C,E,F,G,I,L,M,N,O,P,R,S,T,U,V,X 0-9 : / - space >
 * Format is parse-friendly: one F_<name>[7] row per glyph so the workspace
 * preview harness renders from this exact table (single source of truth).
 */
static const unsigned char F_A[7] = {0x0E,0x11,0x11,0x1F,0x11,0x11,0x11};
static const unsigned char F_B[7] = {0x1E,0x11,0x11,0x1E,0x11,0x11,0x1E};
static const unsigned char F_C[7] = {0x0F,0x10,0x10,0x10,0x10,0x10,0x0F};
static const unsigned char F_E[7] = {0x1F,0x10,0x10,0x1E,0x10,0x10,0x1F};
static const unsigned char F_F[7] = {0x1F,0x10,0x10,0x1E,0x10,0x10,0x10};
static const unsigned char F_G[7] = {0x0F,0x10,0x10,0x1D,0x11,0x11,0x0E};
static const unsigned char F_I[7] = {0x1F,0x04,0x04,0x04,0x04,0x04,0x1F};
static const unsigned char F_L[7] = {0x10,0x10,0x10,0x10,0x10,0x10,0x1F};
static const unsigned char F_M[7] = {0x11,0x1B,0x15,0x15,0x11,0x11,0x11};
static const unsigned char F_N[7] = {0x11,0x19,0x19,0x15,0x0D,0x0D,0x11};
static const unsigned char F_O[7] = {0x0E,0x11,0x11,0x11,0x11,0x11,0x0E};
static const unsigned char F_P[7] = {0x1E,0x11,0x11,0x1E,0x10,0x10,0x10};
static const unsigned char F_R[7] = {0x1E,0x11,0x11,0x1E,0x14,0x12,0x11};
static const unsigned char F_S[7] = {0x0F,0x10,0x10,0x0E,0x01,0x01,0x1F};
static const unsigned char F_T[7] = {0x1F,0x04,0x04,0x04,0x04,0x04,0x04};
static const unsigned char F_U[7] = {0x11,0x11,0x11,0x11,0x11,0x11,0x0E};
static const unsigned char F_V[7] = {0x11,0x11,0x11,0x11,0x11,0x04,0x04};
static const unsigned char F_X[7] = {0x11,0x11,0x0A,0x04,0x0A,0x11,0x11};
static const unsigned char F_0[7] = {0x0E,0x11,0x13,0x15,0x19,0x11,0x0E};
static const unsigned char F_1[7] = {0x04,0x0C,0x04,0x04,0x04,0x04,0x0E};
static const unsigned char F_2[7] = {0x0E,0x11,0x01,0x02,0x04,0x08,0x1F};
static const unsigned char F_3[7] = {0x1E,0x01,0x01,0x0E,0x01,0x01,0x1E};
static const unsigned char F_4[7] = {0x02,0x06,0x0A,0x12,0x1F,0x02,0x02};
static const unsigned char F_5[7] = {0x1F,0x10,0x1E,0x01,0x01,0x11,0x0E};
static const unsigned char F_6[7] = {0x0E,0x10,0x10,0x1E,0x11,0x11,0x0E};
static const unsigned char F_7[7] = {0x1F,0x01,0x02,0x04,0x04,0x04,0x04};
static const unsigned char F_8[7] = {0x0E,0x11,0x11,0x0E,0x11,0x11,0x0E};
static const unsigned char F_9[7] = {0x0E,0x11,0x11,0x0F,0x01,0x01,0x0E};
static const unsigned char F_COLON[7] = {0x00,0x04,0x00,0x00,0x00,0x04,0x00};
static const unsigned char F_SLASH[7] = {0x01,0x02,0x02,0x04,0x04,0x08,0x08};
static const unsigned char F_DASH[7] = {0x00,0x00,0x00,0x1F,0x00,0x00,0x00};
static const unsigned char F_GT[7] = {0x10,0x08,0x04,0x02,0x04,0x08,0x10};

static const unsigned char *glyph_for(unsigned char c) {
  switch (c) {
    case 'A': return F_A; case 'B': return F_B; case 'C': return F_C;
    case 'E': return F_E; case 'F': return F_F; case 'G': return F_G;
    case 'I': return F_I; case 'L': return F_L; case 'M': return F_M;
    case 'N': return F_N; case 'O': return F_O; case 'P': return F_P;
    case 'R': return F_R; case 'S': return F_S; case 'T': return F_T;
    case 'U': return F_U; case 'V': return F_V; case 'X': return F_X;
    case '0': return F_0; case '1': return F_1; case '2': return F_2;
    case '3': return F_3; case '4': return F_4; case '5': return F_5;
    case '6': return F_6; case '7': return F_7; case '8': return F_8;
    case '9': return F_9; case ':': return F_COLON; case '/': return F_SLASH;
    case '-': return F_DASH; case '>': return F_GT;
    default: return 0;
  }
}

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
  swallow_mask = 0;
}

/* v1 loaded the game font from ROM; v2 uses the built-in 5x7 (see header).
 * Kept as a no-op so bb_boot and the shell API don't change. */
void bb_menu_load_font(const unsigned char *rom, int rom_len) {
  (void)rom; (void)rom_len;
}

/* v2 maps A-Z0-9:/->space directly; override table retired, kept for API. */
void bb_menu_glyph_fix(unsigned char ascii, unsigned char tile_idx_0_63) {
  (void)ascii; (void)tile_idx_0_63;
}

int bb_menu_is_open(void) { return menu_open; }
void bb_menu_open(void) { menu_open = 1; lock = BB_MENU_LOCK_FRAMES; swallow_mask = 0; }
void bb_menu_close(void) { menu_open = 0; lock = 0; swallow_mask = (PAD_SELECT | PAD_START); }
void bb_menu_toggle(void) {
  if (menu_open) bb_menu_close();
  else bb_menu_open();
}

unsigned bb_menu_com(void) { return ram_get(W_COM); }
unsigned bb_menu_abi(void) { return 4; }
unsigned bb_menu_dbg_mask(void) { return swallow_mask; }unsigned bb_menu_battle(void) { return ram_get(W_BAT); }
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
  if (swallow_mask) {
    if (seat != 0) return raw & 0xFFFu;
    raw &= 0xFFFu;
    if ((raw & swallow_mask) == 0) { swallow_mask = 0; return raw; }
    return (raw & ~swallow_mask) & 0xFFFu;
  }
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

#define GLYPH_S 2          /* pixel scale */
#define GLYPH_ADV 12       /* 5*2 + 2px tracking */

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

static void draw_glyph(unsigned char *rgba, int w, int h, int x0, int y0,
                        unsigned char c, unsigned r, unsigned g, unsigned b) {
  const unsigned char *gl = glyph_for(c);
  int gx, gy, sx, sy;
  if (!gl) return;
  for (gy = 0; gy < 7; gy++) {
    for (gx = 0; gx < 5; gx++) {
      if ((gl[gy] >> (4 - gx)) & 1u) {
        for (sy = 0; sy < GLYPH_S; sy++)
          for (sx = 0; sx < GLYPH_S; sx++)
            px(rgba, w, h, x0 + gx * GLYPH_S + sx, y0 + gy * GLYPH_S + sy,
               r, g, b);
      }
    }
  }
}

static void draw_text(unsigned char *rgba, int w, int h, int x0, int y0,
                       const char *s, unsigned r, unsigned g, unsigned b) {
  int i = 0;
  while (s[i]) {
    draw_glyph(rgba, w, h, x0 + i * GLYPH_ADV, y0, (unsigned char)s[i], r, g, b);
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
  /* Panel: 200x112 centered. */
  int pw = 200, ph = 112;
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

  draw_text(rgba, w, h, x0 + 16, y0 + 10, "EX SETUP",
            COL_TEXT_R, COL_TEXT_G, COL_TEXT_B);

  draw_text(rgba, w, h, x0 + 28, y0 + 32, "COM LEVEL",
            COL_LBL_R, COL_LBL_G, COL_LBL_B);
  num[0] = (char)('0' + (com + 1u) / 10u);
  num[1] = (char)('0' + (com + 1u) % 10u);
  num[2] = 0;
  draw_text(rgba, w, h, x0 + 140, y0 + 32, (num[0] == '0') ? num + 1 : num,
            COL_TEXT_R, COL_TEXT_G, COL_TEXT_B);

  draw_text(rgba, w, h, x0 + 28, y0 + 48, "BATTLE",
            COL_LBL_R, COL_LBL_G, COL_LBL_B);
  num[0] = (char)('0' + (bat + 1u));
  num[1] = 0;
  draw_text(rgba, w, h, x0 + 140, y0 + 48, num,
            COL_TEXT_R, COL_TEXT_G, COL_TEXT_B);

  draw_text(rgba, w, h, x0 + 28, y0 + 64, "TIME",
            COL_LBL_R, COL_LBL_G, COL_LBL_B);
  draw_text(rgba, w, h, x0 + 140, y0 + 64, time_str(tim),
            COL_TEXT_R, COL_TEXT_G, COL_TEXT_B);

  draw_text(rgba, w, h, x0 + 28, y0 + 80, "G-BOMBER",
            COL_LBL_R, COL_LBL_G, COL_LBL_B);
  draw_text(rgba, w, h, x0 + 140, y0 + 80, gb ? "ON" : "OFF",
            COL_TEXT_R, COL_TEXT_G, COL_TEXT_B);

  /* Cursor: blue ">" at the active row. */
  {
    int cy = y0 + 32 + (int)cur * 16;
    draw_text(rgba, w, h, x0 + 14, cy, ">", COL_CUR_R, COL_CUR_G, COL_CUR_B);
  }
}

/* ---- authentic game-font upgrade (debt; needs a BG2/OAM dump) -----------
 * The v1 assumption (text = VRAM BG1 tiles 256+, ROM file off 0xB4D56) is
 * disproven: those tiles are opaque panel graphics (per-pixel indices
 * 1-5,11-15, no transparent pixels; ROM bytes there don't match VRAM).
 * The orange 3D menu text must live on BG2 (map VRAM 0x5000) or as sprites.
 * Unblocks: a headless probe dumping BG2 tilemap rows at 0x5000 plus OAM
 * entries during the options screen, then correlating tile indices with the
 * known strings (COM LEVEL/BATTLE/TIME/G-BOMBER). Until then v2's 5x7.
 * ------------------------------------------------------------------------ */
