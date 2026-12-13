/* BB2 expanded battle setup menu - v5 compact 2-row BG-map take-over.
 *
 * The menu IS the stock options screen, expanded. No framebuffer overlay,
 * no chord, no shell button, no sprites, no CHR/CGRAM uploads.
 *
 * Custom rows are BG1 map words referencing the game font already in BG
 * CHR (byte-matched at arm, never uploaded). The game never writes our
 * cells, so they persist in live VRAM, enter the next field-start
 * snapshot, and draw from the baseline. Text high bits are sampled from
 * a live value word; the active selection gets palette 6.
 *
 * Layout (below the stock panel, proven visible by bbox + ASCII shots):
 * row 4 SEATS: 1M 2M 3M 4M across cols 2-12 (value follows label).
 * row 5 STAGE: T digit at cols 2/4.
 *
 * Detector: options triple (tb82 D2, tb84 98, spr-row 12) stable 5 frames.
 * Rows 0-3 pass nav to the game. Row 4: Left/Right moves seat selection
 * (sel 0-3 wrap), A toggles MAN/COM on the selected seat. Row 5:
 * Left/Right steps stage 0-7 with wrap. Up/Down chains 3-4-5 (5-Down
 * wraps to 4). Bytes: 7E:14050+2N seat latch, 7E:1CCD stage. 1CCB hides
 * the game cursor on rows 4-5. While custom-active seat-0 pads are zeroed
 * so held directions cannot fight 1CCB. Start passes through (game exits
 * to stage select), restoring map + CUR 3 when custom. 120f lockout on
 * custom actions. No freeze (stock parity).
 */
#include "common_cpu_infra.h"
#include "common_rtl.h"
#include "cpu_state.h"
#include "snes/snes.h"
#include "snes/ppu.h"

#include "bb_menu.h"

#define MY_LOCK 120
#define DETECT_N 5
#define NROWS 6
#define DRAW_COL 2
#define SAVE_W 16

static const unsigned char DRAW_ROW[2] = {42, 44};

#define PAD_A      0x100u
#define PAD_START  0x08u
#define PAD_UP     0x10u
#define PAD_DOWN   0x20u
#define PAD_LEFT   0x40u
#define PAD_RIGHT  0x80u

#define W_SEAT0 0x14050u
#define W_STAGE 0x1CCDu
#define W_CUR  0x1CCBu
#define W_TB82 0x1C82u
#define W_TB84 0x1C84u
#define W_SPR  0x24u

#define MAP_BASE 0x4000u
#define SAMPLE_WORD (0x4000u + 34u * 32u + 12u)

static int takeover;
static int stable;
static unsigned prev_held;
static unsigned mylock;
static unsigned tk_frames;
static unsigned sel;
static unsigned short saved[2][SAVE_W];
static short bg_tile[57];
static unsigned text_hi;
static int glyphs_done;

static const unsigned char need_gl[14] = {0,2,11,27,28,29,30,31,32,33,34,35,41,42};

static unsigned ram_get(unsigned off) {
  if (off >= 0x20000u) return 0;
  return (unsigned)g_ram[off & 0x1FFFFu];
}
static void ram_set(unsigned off, unsigned v) {
  if (off >= 0x20000u) return;
  g_ram[off & 0x1FFFFu] = (unsigned char)(v & 0xFFu);
}
static unsigned wrap_add(unsigned v, unsigned lo, unsigned hi, int dir) {
  if (dir > 0) return (v >= hi) ? lo : (v + 1u);
  return (v <= lo) ? hi : (v - 1u);
}
static unsigned char vram_byte(unsigned byteoff) {
  unsigned w;
  if (!g_ppu) return 0;
  w = (unsigned)(g_ppu->vram[(byteoff >> 1) & 0x7FFFu]);
  return (unsigned char)((byteoff & 1u) ? ((w >> 8) & 0xFFu) : (w & 0xFFu));
}
static unsigned vram_word(unsigned wi) {
  if (!g_ppu) return 0;
  return (unsigned)(g_ppu->vram[wi & 0x7FFFu]);
}
static void vram_wwrite(unsigned wi, unsigned v) {
  if (!g_ppu) return;
  g_ppu->vram[wi & 0x7FFFu] = (unsigned short)(v & 0xFFFFu);
}

static const unsigned char FONT_TILES[57][32] = {
{31,224,59,200,117,144,104,160,238,38,223,69,223,64,221,66,224,224,199,207,143,159,159,191,25,63,56,125,56,120,58,122},
{254,1,251,64,253,128,198,2,151,16,191,45,191,5,175,20,1,1,60,124,126,254,255,255,239,255,195,239,195,199,211,215},
{30,225,191,72,255,20,255,32,231,4,71,4,183,176,247,80,225,225,68,76,14,30,158,190,254,254,254,254,78,254,14,94},
{192,63,224,31,224,159,224,31,224,159,224,159,160,31,160,31,63,63,159,159,223,223,223,223,223,223,223,223,223,223,223,223},
{248,7,253,2,253,18,141,10,253,242,249,6,248,7,248,39,7,7,242,242,250,250,242,250,2,242,6,6,7,7,247,247},
{241,14,251,68,187,165,251,133,123,21,251,5,243,45,243,13,14,14,36,100,116,245,116,245,228,245,228,229,204,237,204,205},
{143,112,223,36,219,42,91,40,219,42,155,106,154,104,154,104,112,112,34,38,167,175,167,175,39,47,103,111,103,111,103,111},
{141,116,141,116,141,116,205,52,204,52,206,182,207,51,135,120,115,119,115,119,115,119,51,55,179,183,49,183,48,51,120,120},
{221,66,223,64,223,69,238,34,109,160,119,144,60,204,31,224,58,122,56,120,56,125,29,63,159,191,143,159,195,207,224,224},
{127,128,239,32,217,64,208,64,214,70,223,65,223,65,214,64,128,128,31,63,63,127,63,127,57,127,56,121,56,121,63,127},
{254,1,159,128,127,4,199,0,179,50,251,10,251,8,183,0,1,1,124,252,254,254,254,254,207,255,199,207,199,207,255,255},
{252,3,255,0,223,16,143,0,159,0,188,3,160,31,160,31,3,3,248,248,252,252,252,252,248,248,195,195,223,223,223,223},
{241,14,251,4,123,69,59,5,123,5,243,13,131,125,131,125,14,14,228,228,244,245,244,245,228,229,12,13,124,125,124,125},
{31,224,63,200,49,208,51,208,51,209,51,208,51,208,51,208,224,224,199,207,207,223,207,223,206,223,206,222,206,222,207,223},
{134,122,134,122,134,122,134,122,134,122,135,123,135,121,3,252,121,123,121,123,121,123,121,123,121,123,120,123,120,121,252,252},
{127,128,239,32,193,64,193,64,249,56,125,132,13,244,13,244,128,128,31,63,63,127,63,127,7,63,131,135,243,247,243,247},
{241,14,251,68,187,165,187,133,187,165,187,165,171,133,171,133,14,14,36,100,116,245,116,245,116,245,116,245,116,245,116,245},
{241,14,251,68,187,133,123,37,187,5,59,37,187,165,187,133,14,14,36,100,116,245,244,245,244,245,244,245,116,245,116,245},
{128,127,192,63,192,63,192,191,192,63,128,127,128,127,128,127,127,127,63,63,191,191,63,191,63,127,127,127,127,127},
{7,248,31,224,57,200,116,144,107,163,239,36,223,64,223,64,248,248,227,227,199,207,143,159,156,191,24,60,56,120,56,120},
{0,255,0,255,0,255,0,255,0,255,127,128,239,32,195,65,255,255,255,255,255,255,255,255,255,255,128,128,31,63,63,127},
{252,3,254,1,159,4,15,0,103,100,247,20,243,16,99,2,3,3,249,249,252,252,254,254,158,254,142,158,142,158,252,254},
{224,31,177,14,217,6,105,38,125,2,253,218,253,90,253,74,31,31,206,206,230,230,246,246,242,242,50,250,50,122,50,122},
{227,28,247,137,246,74,246,10,118,74,118,74,118,10,118,10,28,28,72,201,233,235,233,235,233,235,233,235,233,235,233,235},
{31,224,63,200,177,80,179,80,179,81,179,80,179,80,179,80,224,224,199,207,79,95,79,95,78,95,78,94,78,94,79,95},
{255,0,223,64,179,128,161,128,172,140,190,130,190,130,172,128,0,0,63,127,127,255,127,255,115,255,113,243,113,243,127,255},
{0,255,0,255,0,255,0,255,0,255,0,255,0,255,0,255,255,255,255,255,255,255,255,255,255,255,255,255,255,255,255,255},
{7,248,15,242,31,228,31,232,31,232,31,226,7,250,7,250,248,248,241,240,227,224,231,224,231,224,225,224,249,248,249,248},
{31,224,63,200,63,208,63,210,63,210,63,210,63,210,63,192,224,224,199,192,207,192,206,194,206,194,206,194,206,194,192,192},
{31,224,63,200,63,208,63,210,63,210,63,210,63,192,3,253,224,224,199,192,207,192,206,194,206,194,206,194,192,192,252,252},
{1,254,3,252,7,249,15,242,31,228,63,200,63,209,63,210,254,254,252,252,248,248,241,240,227,224,199,192,207,193,206,194},
{63,192,63,210,63,208,63,208,63,210,63,210,63,210,63,208,192,192,206,194,207,192,207,192,206,194,206,194,206,194,207,192},
{31,224,63,200,63,208,63,210,63,210,63,210,63,210,63,208,224,224,199,192,207,192,206,194,206,194,206,194,206,194,207,192},
{63,192,63,208,63,208,63,192,3,253,7,249,7,250,7,250,192,192,207,192,207,192,192,192,252,252,248,248,249,248,249,248},
{31,224,63,200,63,208,63,210,63,210,63,210,63,210,63,200,224,224,199,192,207,192,206,194,206,194,206,194,206,194,199,192},
{31,224,63,200,63,208,63,210,63,210,63,210,63,210,63,208,224,224,199,192,207,192,206,194,206,194,206,194,206,194,207,192},
{1,254,3,252,3,253,243,13,243,109,243,109,243,109,243,13,254,254,252,252,252,252,12,12,44,44,44,44,44,44,12,12},
{15,240,159,100,159,104,159,105,159,105,159,105,159,105,159,105,240,240,99,96,103,96,103,97,103,97,103,97,103,97,103,97},
{0,255,0,255,0,255,0,255,0,255,0,255,0,255,0,255,255,255,255,255,255,255,255,255,255,255,255,255,255,255,255,255},
{0,255,252,3,255,8,255,4,255,97,255,145,255,10,159,98,255,255,3,3,248,8,252,4,220,64,136,128,1,0,97,96},
{0,255,0,255,128,127,192,63,192,191,224,159,224,95,224,95,255,255,255,255,127,127,63,63,191,191,159,159,223,95,223,95},
{253,2,253,2,253,2,253,2,253,2,253,2,253,2,253,2,253,0,253,0,253,0,253,0,253,0,253,0,253,0,253,0},
{129,254,193,126,225,62,113,158,185,78,157,102,143,114,151,105,253,252,253,124,253,60,125,28,61,140,29,196,15,226,7,241},
{253,2,253,2,253,2,253,2,253,2,253,2,253,2,253,2,253,0,253,0,253,0,253,0,253,0,253,0,253,0,253,0},
{129,254,193,126,225,62,113,158,57,206,93,166,111,146,103,137,253,252,253,124,253,60,125,28,61,140,29,196,15,226,7,241},
{253,2,253,2,253,2,253,2,253,2,253,2,253,2,253,2,253,0,253,0,253,0,253,0,253,0,253,0,253,0,253,0},
{129,254,193,126,225,62,113,158,185,78,157,38,143,18,151,9,253,252,253,124,253,60,125,28,61,140,29,196,15,226,7,241},
{253,2,253,2,253,2,253,2,253,2,253,2,253,2,253,2,253,0,253,0,253,0,253,0,253,0,253,0,253,0,253,0},
{129,254,193,126,225,62,113,158,57,78,93,38,111,18,103,25,253,252,253,124,253,60,125,28,61,140,29,196,15,226,7,241},
{253,2,253,2,253,2,253,2,253,2,253,2,253,2,253,2,253,0,253,0,253,0,253,0,253,0,253,0,253,0,253,0},
{1,254,1,254,1,254,1,254,1,254,1,254,1,254,1,254,253,252,253,252,253,252,253,252,253,252,253,252,253,252,253,252},
{255,255,255,255,255,255,255,255,255,255,255,255,255,255,255,255,0,255,0,255,0,255,0,255,0,255,0,255,0,255,0,255},
{255,31,63,7,255,3,255,209,63,225,223,48,255,152,255,216,0,31,192,7,240,3,56,17,28,1,12,0,14,136,14,200},
{255,195,239,145,215,177,223,185,215,49,223,57,95,57,143,33,0,195,8,129,12,129,12,137,12,1,12,9,140,9,220,1},
{255,248,253,227,244,204,233,153,211,179,215,48,175,97,175,99,0,248,3,224,12,195,25,134,51,140,48,12,96,25,96,27},
{255,128,215,48,172,96,171,99,172,103,175,96,175,96,175,96,0,128,48,15,96,31,99,28,103,24,96,24,96,24,96,31},
{255,128,215,48,172,96,171,99,172,103,175,96,175,96,175,96,0,128,48,15,96,31,99,28,103,24,96,24,96,24,96,31},
};

static int options_seen(void) {
  if (!g_ppu) return 0;
  return ram_get(W_TB82) == 0xD2u && ram_get(W_TB84) == 0x98u && ram_get(W_SPR) == 12u;
}

static void glyph_scan(void) {
  unsigned t, ni;
  unsigned char pending[14];
  unsigned npend;
  for (t = 0; t < 57u; t++) bg_tile[t] = -1;
  for (ni = 0; ni < 14u; ni++) pending[ni] = need_gl[ni];
  npend = 14u;
  if (!g_ppu) { glyphs_done = 1; return; }
  for (t = 0; t < 2048u && npend > 0u; t++) {
    unsigned base = t * 32u;
    unsigned p;
    for (p = 0; p < npend; p++) {
      unsigned g = pending[p];
      unsigned k;
      int match = 1;
      for (k = 0; k < 32u; k++) {
        if (vram_byte(base + k) != FONT_TILES[g][k]) { match = 0; break; }
      }
      if (match) {
        unsigned q;
        bg_tile[g] = (short)t;
        for (q = p + 1u; q < npend; q++) pending[q - 1u] = pending[q];
        npend--;
        p--;
      }
    }
  }
  glyphs_done = 1;
}
static int glyphs_resolved(void) {
  unsigned ni, c = 0;
  for (ni = 0; ni < 14u; ni++) if (bg_tile[need_gl[ni]] >= 0) c++;
  return (int)c;
}

static void save_rows(void) {
  unsigned m, c;
  for (m = 0; m < 2u; m++)
    for (c = 0; c < SAVE_W; c++)
      saved[m][c] = (unsigned short)vram_word(MAP_BASE + (unsigned)DRAW_ROW[m] * 32u + c);
}
static void restore_rows(void) {
  unsigned m, c;
  if (!g_ppu) return;
  for (m = 0; m < 2u; m++)
    for (c = 0; c < SAVE_W; c++)
      vram_wwrite(MAP_BASE + (unsigned)DRAW_ROW[m] * 32u + c, saved[m][c]);
}
static void arm_takeover(void) {
  unsigned w;
  takeover = 1; stable = 0; mylock = 0; tk_frames = 0; sel = 0;
  glyphs_done = 0;
  glyph_scan();
  w = vram_word(SAMPLE_WORD);
  text_hi = (w & 0xFC00u) ? (w & 0xFC00u) : 0x1000u;
  save_rows();
}
static void disarm_takeover(void) {
  restore_rows();
  takeover = 0; stable = 0;
}

void bb_menu_init(void) {
  takeover = 0; stable = 0; prev_held = 0; mylock = 0; tk_frames = 0;
  sel = 0; glyphs_done = 0; text_hi = 0x1000u;
}
void bb_menu_load_font(const unsigned char *rom, int rom_len) {
  (void)rom; (void)rom_len;
}
unsigned bb_menu_abi(void) { return 7; }
int bb_menu_is_open(void) { return takeover; }
unsigned bb_menu_com(void) { return ram_get(0x1CA5u); }
unsigned bb_menu_battle(void) { return ram_get(0x1CA7u); }
unsigned bb_menu_time(void) { return ram_get(0x1CA9u); }
unsigned bb_menu_gbomber(void) { return ram_get(0x1CABu); }
unsigned bb_menu_cursor(void) { return ram_get(W_CUR) & 7u; }
unsigned bb_menu_takeover(void) { return (unsigned)takeover; }
unsigned bb_menu_myrow(void) { return ram_get(W_CUR) & 7u; }
unsigned bb_menu_sel(void) { return sel; }
unsigned bb_menu_glyphs(void) { return (unsigned)glyphs_resolved(); }
unsigned bb_menu_frames(void) { return tk_frames; }
unsigned bb_menu_gtile(unsigned gi) {
  if (gi >= 57u) return 0xFFFFu;
  return bg_tile[gi] < 0 ? 0xFFFFu : (unsigned)bg_tile[gi];
}
unsigned bb_menu_dbg_mask(void) { return 0; }

void bb_menu_tick(unsigned held0) {
  unsigned edge, myrow;
  held0 &= 0xFFFu;
  edge = (held0 & ~prev_held) & 0xFFFu;
  prev_held = held0;
  if (!takeover) {
    if (options_seen()) { if (++stable >= DETECT_N) arm_takeover(); }
    else stable = 0;
    return;
  }
  if (edge & PAD_START) {
    if ((ram_get(W_CUR) & 7u) > 3u) ram_set(W_CUR, 3u);
    disarm_takeover();
    return;
  }
  if (mylock > 0) mylock--;
  myrow = ram_get(W_CUR) & 7u;
  if (edge & PAD_A) {
    if (myrow == 4u && mylock == 0) {
      unsigned off = W_SEAT0 + sel * 2u;
      ram_set(off, ram_get(off) ? 0u : 1u);
      mylock = MY_LOCK;
    }
    if (myrow <= 3u) return;
    return;
  }
  if (edge & (PAD_UP | PAD_DOWN)) {
    int d = (edge & PAD_DOWN) ? 1 : -1;
    if (myrow <= 3u) { if (myrow == 3u && d > 0 && mylock == 0) { ram_set(W_CUR, 4u); mylock = MY_LOCK; } return; }
    if (mylock != 0) return;
    if (myrow == 4u) ram_set(W_CUR, (d > 0) ? 5u : 3u);
    else ram_set(W_CUR, (d > 0) ? 4u : 4u);
    mylock = MY_LOCK;
    return;
  }
  if (edge & (PAD_LEFT | PAD_RIGHT)) {
    int d = (edge & PAD_RIGHT) ? 1 : -1;
    if (myrow <= 3u) return;
    if (mylock != 0) return;
    if (myrow == 4u) sel = (unsigned)(((int)sel + d + 4) % 4);
    else ram_set(W_STAGE, wrap_add(ram_get(W_STAGE), 0u, 7u, d));
    mylock = MY_LOCK;
    return;
  }
}

unsigned bb_menu_game_pad(int seat, unsigned raw) {
  raw &= 0xFFFu;
  if (!takeover) return raw;
  if (seat == 0 && ((ram_get(W_CUR) & 7u) >= 4u || mylock > 0)) return 0;
  return raw;
}

void bb_menu_postsim(void) {
  unsigned s, myrow;
  unsigned hi_idle, hi_act;
  if (!takeover || !g_ppu) return;
  tk_frames++;
  myrow = ram_get(W_CUR) & 7u;
  hi_idle = text_hi;
  hi_act = (text_hi & 0xE000u) | 0x1800u;
  for (s = 0; s < 4u; s++) {
    unsigned hi = (myrow == 4u && sel == s) ? hi_act : hi_idle;
    unsigned wi = MAP_BASE + (unsigned)DRAW_ROW[0] * 32u + DRAW_COL + s * 3u;
    int lab = bg_tile[27u + s];
    int val = (ram_get(W_SEAT0 + s * 2u) & 1u) ? bg_tile[0] : bg_tile[2];
    if (lab >= 0) vram_wwrite(wi, hi | (unsigned)lab);
    if (val >= 0) vram_wwrite(wi + 1u, hi | (unsigned)val);
  }
  {
    unsigned hi = (myrow == 5u) ? hi_act : hi_idle;
    unsigned wi = MAP_BASE + (unsigned)DRAW_ROW[1] * 32u + DRAW_COL;
    int lab = bg_tile[11];
    int val = bg_tile[27u + (ram_get(W_STAGE) & 7u)];
    if (lab >= 0) vram_wwrite(wi, hi | (unsigned)lab);
    if (val >= 0) vram_wwrite(wi + 2u, hi | (unsigned)val);
  }
}
