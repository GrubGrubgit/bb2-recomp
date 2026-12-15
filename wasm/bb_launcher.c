/* BB2 in-game game-selection launcher (v2).
 *
 * Boots into OUR menu first: a game list drawn over the stock title screen
 * (BB2 logo + music = the theme, free). Rendered as a host-composited pixel
 * panel (PpuExtraObject, screen-space) because the beam renderer replays the
 * CPU-half journal: direct VRAM pokes never reach the picture (proven by
 * launcher_vis3/vis4: zero differing pixels), while extra objects compose
 * live at draw time with normal priority/brightness.
 *
 * Entries (data-driven table; only BB2 has a built pack, rest greyed):
 *   1 SUPER BOMBERMAN 2   (selectable)
 *   2 SUPER BOMBERMAN 3   (NO PACK greyed)
 *   3 SUPER BOMBERMAN 4   (greyed)
 *   4 SUPER BOMBERMAN 5   (greyed)
 * Up/Down moves, A/Start confirms BB2, B cancels to stock title.
 * BB2 select -> scripted relative autodrive (S,D,S,S,S with proven gaps)
 * lands directly on the battle setup (options) screen, then DONE forever
 * (bb_menu takes seats/stage from there). Pads swallowed while ACTIVE/DRIVE.
 */
#include "common_cpu_infra.h"
#include "common_rtl.h"
#include "cpu_state.h"
#include "snes/snes.h"
#include "snes/ppu.h"

#include "bb_launcher.h"

#define L_PAD_A      0x100u
#define L_PAD_START  0x08u
#define L_PAD_UP     0x10u
#define L_PAD_DOWN   0x20u
#define L_PAD_B      0x200u

#define W_MENU_A5  0x1CA5u
#define W_CUR      0x1CCBu

/* Screen-space panel geometry. */
#define L_PX 0
#define L_PY 140
#define L_PW 256
#define L_PH 72

#define L_LIT 0xFC1Fu
#define L_FILL 0x800Eu

static int l_state;
static int l_sel;
static unsigned l_frames;
static unsigned l_prev;
static int l_ad;
static unsigned l_lastpad;

static unsigned short l_px[L_PW * L_PH];
static PpuExtraObject l_obj;

static const char *L_G[26][8] = {
{ /* 0 space */
"........","........","........","........",
"........","........","........","........" },
{ /* 1 '1' */
"...##...","..###...","...##...","...##...",
"...##...","...##...","...##...",".######." },
{ /* 2 '2' */
"..####..",".#....#.","......#.",".....#..",
"....#...","...#....","..#.....",".######." },
{ /* 3 '3' */
".#####..","......#.","......#.","...###..",
"......#.","......#.","......#.",".#####.." },
{ /* 4 '4' */
"....##..","...#.#..","..#..#..",".#...#..",
".#######",".....#..",".....#..",".....#.." },
{ /* 5 '>' */
".#......","..#.....","...#....","....#...",
"....#...","...#....","..#.....",".#......" },
{ /* 6 'A' */
"...##...","..#..#..",".#....#.",".#....#.",
".######.",".#....#.",".#....#.",".#....#." },
{ /* 7 'B' */
".#####..",".#....#.",".#....#.",".#####..",
".#....#.",".#....#.",".#....#.",".#####.." },
{ /* 8 'C' */
"..####..",".#....#.",".#......",".#......",
".#......",".#......",".#....#.","..####.." },
{ /* 9 'D' */
".#####..",".#....#.",".#....#.",".#....#.",
".#....#.",".#....#.",".#....#.",".#####.." },
{ /* 10 'E' */
".######.",".#......",".#......",".#####..",
".#......",".#......",".#......",".######." },
{ /* 11 'G' */
"..####..",".#....#.",".#......",".#..###.",
".#....#.",".#....#.",".#....#.","..###..." },
{ /* 12 'I' */
".######.","...##...","...##...","...##...",
"...##...","...##...","...##...",".######." },
{ /* 13 'K' */
".#....#.",".#...#..",".#..#...",".###....",
".#..#...",".#...#..",".#....#.",".#....#." },
{ /* 14 'L' */
".#......",".#......",".#......",".#......",
".#......",".#......",".#......",".######." },
{ /* 15 'M' */
".#....#.",".##..##.",".#.##.#.",".#.##.#.",
".#....#.",".#....#.",".#....#.",".#....#." },
{ /* 16 'N' */
".#....#.",".##...#.",".##...#.",".#.#..#.",
".#..#.#.",".#...##.",".#...##.",".#....#." },
{ /* 17 'O' */
"..####..",".#....#.",".#....#.",".#....#.",
".#....#.",".#....#.",".#....#.","..####.." },
{ /* 18 'P' */
".#####..",".#....#.",".#....#.",".#....#.",
".#####..",".#......",".#......",".#......" },
{ /* 19 'R' */
".#####..",".#....#.",".#....#.",".#####..",
".#..#...",".#...#..",".#....#.",".#....#." },
{ /* 20 'S' */
"..####..",".#....#.",".#......","..####..",
"......#.","......#.",".#....#.","..####.." },
{ /* 21 'T' */
".######.","...##...","...##...","...##...",
"...##...","...##...","...##...","...##..." },
{ /* 22 'U' */
".#....#.",".#....#.",".#....#.",".#....#.",
".#....#.",".#....#.",".#....#.","..####.." },
{ /* 24 '5' */
"..####..",".#......",".#......",".#####..",
"......#.","......#.",".#....#.","..####.."},
{ /* 25 'X' */
".#....#.",".#....#.","..#..#..","...##...",
"...##...","..#..#..",".#....#.",".#....#." }
};

static int l_glyph(char ch) {
  if (ch == ' ') return 0;
  if (ch >= '1' && ch <= '4') return (int)(ch - '1') + 1;
  if (ch == '5') return 24;
  if (ch == '>') return 5;
  switch (ch) {
  case 'A': return 6; case 'B': return 7; case 'C': return 8;
  case 'D': return 9; case 'E': return 10; case 'G': return 11;
  case 'I': return 12; case 'K': return 13; case 'L': return 14;
  case 'M': return 15; case 'N': return 16; case 'O': return 17;
  case 'P': return 18; case 'R': return 19; case 'S': return 20;
  case 'T': return 21; case 'U': return 22; case 'X': return 25;
  default: return -1;
  }
}

static unsigned ram_get(unsigned off) {
  if (off >= 0x20000u) return 0;
  return (unsigned)g_ram[off & 0x1FFFFu];
}

static void l_px_glyph(int x0, int y0, int gi, int dim) {
  int r, x;
  const char **rows;
  if (gi < 0) return;
  rows = L_G[gi];
  for (r = 0; r < 8; r++) {
    const char *row = rows[r];
    for (x = 0; x < 8; x++) {
      if (row[x] == '#') {
        int px = x0 + x, py = y0 + r;
        if (dim && ((px + py) & 1)) continue;
        if (px >= 0 && px < (int)L_PW && py >= 0 && py < (int)L_PH)
          l_px[(unsigned)py * L_PW + (unsigned)px] = (unsigned short)L_LIT;
      }
    }
  }
}

static void l_px_text(int y0, const char *s, int dim) {
  int len = 0, x, i;
  const char *t = s;
  while (*t++) len++;
  x = ((int)L_PW - len * 8) / 2;
  if (x < 0) x = 0;
  for (i = 0; s[i]; i++)
    l_px_glyph(x + i * 8, y0, l_glyph(s[i]), dim);
}

static void l_redraw(void) {
  int i;
  unsigned n;
  static const char *names[4] = {
    "1 SUPER BOMBERMAN 2",
    "2 SUPER BOMBERMAN 3",
    "3 SUPER BOMBERMAN 4",
    "4 SUPER BOMBERMAN 5"
  };
  for (n = 0u; n < (unsigned)(L_PW * L_PH); n++) l_px[n] = (unsigned short)L_FILL;
  l_px_text(4, "SELECT GAME", 0);
  for (i = 0; i < 4; i++) {
    int dim = (i == 0) ? 0 : 1;
    char line[24];
    int k = 0;
    line[k++] = (i == l_sel) ? '>' : ' ';
    line[k++] = ' ';
    {
      const char *nm = names[i];
      while (*nm && k < 23) line[k++] = *nm++;
    }
    line[k] = 0;
    l_px_text(16 + i * 10, line, dim);
  }
  l_px_text(60, "DIM MEANS NO PACK", 0);
}

static void l_show(void) {
  if (!g_ppu) return;
  l_obj.x = (int32_t)L_PX;
  l_obj.y = (int32_t)L_PY;
  l_obj.width = (uint16_t)L_PW;
  l_obj.height = (uint16_t)L_PH;
  l_obj.stride = (uint16_t)L_PW;
  l_obj.priority = 3u;
  l_obj.math = 0u;
  l_obj.oamSlot = 0u;
  l_obj.order = 1u;
  l_obj.pixels = l_px;
  PpuSetExtraObjects(g_ppu, &l_obj, 1u);
}

static void l_hide(void) {
  if (!g_ppu) return;
  PpuSetExtraObjects(g_ppu, (const PpuExtraObject *)0, 0u);
}

static void l_arm(void) {
  l_sel = 0;
  l_redraw();
  l_state = 1;
  l_show();
}

void bb_launcher_init(void) {
  l_state = 0; l_sel = 0; l_frames = 0u; l_prev = 0u;
  l_ad = 0; l_lastpad = 0u;
  l_hide();
}

unsigned bb_launcher_abi(void) { return 2; }
int bb_launcher_state(void) { return l_state; }
int bb_launcher_sel(void) { return l_sel; }
unsigned bb_launcher_dbgad(void) {
  return ((unsigned)l_state << 28) | ((l_lastpad & 0xFFFu) << 16) | ((unsigned)l_ad & 0xFFFFu);
}
unsigned bb_launcher_px(unsigned x, unsigned y) {
  if (x >= (unsigned)L_PW || y >= (unsigned)L_PH) return 0xFFFFu;
  return l_px[y * (unsigned)L_PW + x];
}

int bb_launcher_tick(unsigned held0) {
  unsigned edge;
  held0 &= 0xFFFu;
  edge = (held0 & ~l_prev) & 0xFFFu;
  l_prev = held0;
  l_frames++;
  if (l_state == 3) return 0;
  if (l_state == 0) {
    if (l_frames > 150u && l_frames < 1200u) {
      unsigned inidisp = g_ppu ? (unsigned)(g_ppu->inidisp) : 0u;
      if (inidisp == 0x0Fu &&
          ram_get(W_MENU_A5) == 0u && ram_get(W_CUR) == 0u) {
        l_arm();
        if (l_state == 1) return 1;
      }
    }
    if (l_frames >= 1200u) l_state = 3;
    return 0;
  }
  if (l_state == 1) {
    if (edge & (L_PAD_UP | L_PAD_DOWN)) {
      int d = (edge & L_PAD_DOWN) ? 1 : -1;
      l_sel = (l_sel + d + 4) % 4;
      l_redraw();
      return 1;
    }
    if (edge & (L_PAD_A | L_PAD_START)) {
      if (l_sel == 0) {
        l_state = 2;
        l_ad = 0;
        l_hide();
      }
      return 1;
    }
    if (edge & L_PAD_B) {
      l_state = 3;
      l_hide();
      return 1;
    }
    return 1;
  }
  if (l_state == 2) {
    l_ad++;
    if (l_ad > 1900) l_state = 3;
    else if (ram_get(W_MENU_A5) == 0u && l_ad > 1500) l_state = 3;
    return 1;
  }
  return 0;
}

unsigned bb_launcher_pad(int seat, unsigned raw) {
  unsigned p = 0u;
  raw &= 0xFFFu;
  if (l_state == 1) {
    if (seat == 0) { l_lastpad = 0u; return 0u; }
    return raw;
  }
  if (l_state == 2) {
    if (seat != 0) return raw;
    /* Proven title->setup route, relative to DRIVE start (t0 = first
     * drive frame, title waiting with default cursor on BATTLE):
     *   S@t0      (title -> SINGLE/TAG)
     *   D@t0+270  (proven D 650 vs S 380 = +270)
     *   S@t0+370  (proven S 750 vs S 380 = +370)
     *   S@t0+770  (proven S 1150 vs S 380 = +770 -> 1ca5=04 SINGLE/TAG)
     *   S@t0+1120 (proven S 1500 vs S 380 = +1120, spare confirm)
     *   S@t0+1470 (seats -> options: COM LEVEL battle setup, proven +S shot;
     *     legmap 5-press S,D,S,S,S lands OPTIONS; old 6th S overshot to STAGE)
     * DONE at ad>1900 (400f settle after last S@1470, transitions ~150-300f
     * fades). 15f holds (proven 12-15f; 5f taps are marginal and miss polls). */
    if (l_ad < 15u) p = L_PAD_START;
    else if (l_ad >= 270u && l_ad < 285u) p = L_PAD_DOWN;
    else if (l_ad >= 370u && l_ad < 385u) p = L_PAD_START;
    else if (l_ad >= 770u && l_ad < 785u) p = L_PAD_START;
    else if (l_ad >= 1120u && l_ad < 1135u) p = L_PAD_START;
    else if (l_ad >= 1470u && l_ad < 1485u) p = L_PAD_START;
    else p = 0u;
    l_lastpad = p;
    return p;
  }
  return raw;
}

void bb_launcher_post(void) {
  if (l_state != 1 || !g_ppu) return;
  l_show();
}
