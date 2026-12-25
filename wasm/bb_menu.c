/* BB2 expanded battle setup menu - v7 paged settings (L/R flip pages).
 *
 * The menu IS the stock options screen, expanded with two custom rows
 * drawn as a host-composited ExtraObject pixel strip (transparent
 * background: pixels without bit15 are skipped by the composer). VRAM
 * map writes proved unfit beyond the panel border (the game repaints
 * road/wall cells, so only a few cells survive) - hence pixels.
 *
 * Layout (grey wall below the stock panel, screen-space):
 * row "SEATS 1M 2M 3M 4M" + row "STAGE d", full-word labels, own 8x8
 * font (same art as the launcher). Selected seat / stage digit get the
 * accent color; seat letters follow the latch (MAN/COM).
 *
 * Detector: options triple (tb82 D2, tb84 98, spr-row 12) stable 5 frames.
 * Rows 0-3 pass nav to the game. Row 4: Left/Right moves seat selection
 * (sel 0-3 wrap), A toggles MAN/COM on the selected seat. Row 5:
 * Left/Right steps stage 0-7 with wrap. Up/Down chains 3-4-5 (5-Down
 * wraps to 4). Bytes: 7E:14050+2N seat latch, 7E:1CCD stage. 1CCB hides
 * the game cursor on rows 4-5. While custom-active seat-0 pads are zeroed
 * so held directions cannot fight 1CCB. Start passes through (game exits
 * to stage select). 120f lockout on custom actions. No freeze (stock parity).
 */
#include "common_cpu_infra.h"
#include "common_rtl.h"
#include "cpu_state.h"
#include "snes/snes.h"
#include "snes/ppu.h"
#include "snes/interp_bridge.h"

#include "bb_menu.h"

#define MY_LOCK 120
#define PAGE_LOCK 20
#define CUSTOM_LOCK 30
#define NPAGES 6
static const char *TIME_LBL[5] = {"1:00","2:00","3:00","5:00","INF"};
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
#define W_COM  0x1CA5u
#define W_BAT  0x1CA7u
#define W_TIME 0x1CA9u
#define W_GBOM 0x1CABu
#define W_GBOM_SH 0x5C5Cu
#define W_SB 0x1CADu
#define W_PCR 0x1CAFu
#define W_PRZ 0x1CB1u
#define W_WIN 0x5C3Eu
#define W_CNT  0x80F1u
#define W_T12  0x5E12u
#define ST_BASE 0x1A0C0u
#define ST_MIRR 0x1B0C0u
#define ST_PITCH 0x40u
#define WALL_BASE 0x1C180u
#define WALL_STRIDE 0x80u
#define SQZ_MAX 2000u
#define SQZ_STAGE_F 500u

#define MAP_BASE 0x4000u
#define SAMPLE_WORD (0x4000u + 34u * 32u + 12u)

static int takeover;
static int stable;
static unsigned prev_held;
static unsigned mylock;
static unsigned tk_frames;
static unsigned sel;
static unsigned page;
static unsigned prow[NPAGES];
static unsigned dropRate;
static const unsigned dropCode[] = {0x1600u, 0x1602u, 0x1622u, 0x1606u, 0x1624u, 0x1626u, 0x1628u, 0x162au, 0x160au};
#define DROP_COUNT (sizeof(dropCode) / sizeof(dropCode[0]))
static unsigned dropWeight[DROP_COUNT];
static unsigned comV, timeV, batV, cntV, gbV;
static unsigned spdV, rngV, kickV, punchV;
static unsigned blkV, itmV, sudV;
static unsigned prizeMode, prizeFixed, prizeLatch, prizeArmed, prizeDone, prizeSbFrames;
static unsigned prizeAssign[4], assignActive, gbomSuppressed;
static unsigned randKind, randCycle, pickEach[4], prevPadPs[5], eachReady;
static unsigned slotMap[6];
static const char *PRZ_LBL[6] = {"BOMB UP", "SPEED UP", "PUNCH", "KICK", "HEART", "SLOW"};
static const char *PRZMODE_LBL[6] = {"WHEEL", "FIXED", "MAP", "RANDOM", "P1 ALL", "EACH"};
static const char *PRZKIND_LBL[2] = {"SAME", "DIFF"};
static const char *PRZCYCLE_LBL[2] = {"MATCH", "ROUND"};
static unsigned sqzStage;
static unsigned applyWait, lastC02, stableN, roundLive;
static unsigned arenaRound;
void bb_arena_begin_round(void) { ++arenaRound; }
/* Existing arena-settle gate plus the native initializer, not OAM alone. */
unsigned bb_arena_round(void) {
  return !takeover && roundLive ? arenaRound : 0u;
}
static unsigned timerSeen, sudWait;
static unsigned gateArmed, prevLive;
static const char *BLK_LBL[4] = {"FULL", "MED", "MIN", "OPEN"};
static const char *ITM_LBL[3] = {"ALL", "SOME", "NONE"};
static unsigned savedCur;
static unsigned pagelock;
static unsigned oamLow;
static unsigned topTick;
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
unsigned bb_menu_drop_settings(void) {
  unsigned i, v = dropRate;
  for (i = 0; i < DROP_COUNT; ++i) v |= dropWeight[i] << (2u + 2u*i);
  return v;
}
int bb_menu_drop_settings_valid(unsigned v) {
  unsigned i;
  if (v >> (2u + 2u*DROP_COUNT)) return 0;
  for (i = 0; i < DROP_COUNT; ++i) if (((v >> (2u + 2u*i)) & 3u) == 3u) return 0;
  return 1;
}
void bb_menu_drop_settings_restore(unsigned v) {
  unsigned i;
  if (!bb_menu_drop_settings_valid(v)) return;
  dropRate = v & 3u;
  for (i = 0; i < DROP_COUNT; ++i) dropWeight[i] = (v >> (2u + 2u*i)) & 3u;
}

unsigned bb_menu_loadout_settings(void) {
  return cntV | (spdV << 4) | (rngV << 8) | (kickV << 16) | (punchV << 17);
}
int bb_menu_loadout_settings_valid(unsigned v) {
  unsigned cnt = v & 7u, spd = (v >> 4) & 7u, rng = (v >> 8) & 15u;
  if (v >> 18) return 0;
  return cnt >= 1u && cnt <= 5u && spd >= 1u && spd <= 4u && rng >= 1u && rng <= 9u;
}
void bb_menu_loadout_settings_restore(unsigned v) {
  if (!bb_menu_loadout_settings_valid(v)) return;
  cntV = v & 7u; spdV = (v >> 4) & 7u; rngV = (v >> 8) & 15u;
  kickV = (v >> 16) & 1u; punchV = (v >> 17) & 1u;
}
/* Unified host-settings pack for netplay launch sync (JS transports it as a
   decimal string). Layout (48 bits): com 0-3, time 4-6, bat 7-9, cnt 10-12,
   gb 13, spd 14-16, rng 17-20, kick 21, punch 22, blk 23-24, itm 25-26,
   sud 27, drops 28-47, prizeMode 48-50, prizeAux 51-62 (mode-specific
   overlay: FIXED/P1 ALL fixed@51-53, RANDOM kind@51+cycle@52, EACH
   pickEach[4] 3 bits each @51/54/57/60). Fits u64; transport is BigInt
   decimal string. The slot map (PG5) is local-only and not packed. */
unsigned long long bb_menu_settings_pack(void) {
  unsigned long long v = 0;
  unsigned i;
  v |= (unsigned long long)(comV & 15u);
  v |= (unsigned long long)(timeV & 7u) << 4;
  v |= (unsigned long long)(batV & 7u) << 7;
  v |= (unsigned long long)(cntV & 7u) << 10;
  v |= (unsigned long long)(gbV & 1u) << 13;
  v |= (unsigned long long)(spdV & 7u) << 14;
  v |= (unsigned long long)(rngV & 15u) << 17;
  v |= (unsigned long long)(kickV & 1u) << 21;
  v |= (unsigned long long)(punchV & 1u) << 22;
  v |= (unsigned long long)(blkV & 3u) << 23;
  v |= (unsigned long long)(itmV & 3u) << 25;
  v |= (unsigned long long)(sudV & 1u) << 27;
  v |= (unsigned long long)bb_menu_drop_settings() << 28;
  v |= (unsigned long long)(prizeMode & 7u) << 48;
  if (prizeMode == 1u || prizeMode == 4u) {
    v |= (unsigned long long)(prizeFixed & 7u) << 51;
  } else if (prizeMode == 3u) {
    v |= (unsigned long long)(randKind & 1u) << 51;
    v |= (unsigned long long)(randCycle & 1u) << 52;
  } else if (prizeMode == 5u) {
    for (i = 0u; i < 4u; i++) v |= (unsigned long long)(pickEach[i] & 7u) << (51u + 3u * i);
  }
  return v;
}
void bb_menu_settings_apply(unsigned long long v) {
  unsigned drops = (unsigned)(v >> 28);
  unsigned i;
  unsigned lo = (unsigned)((v >> 10) & 7u) | ((unsigned)((v >> 14) & 7u) << 4) |
              ((unsigned)((v >> 17) & 15u) << 8) | ((unsigned)((v >> 21) & 1u) << 16) |
              ((unsigned)((v >> 22) & 1u) << 17);
  if (v >> 63) return;
  if (((v >> 48) & 7u) > 5u) return;
  if (((v >> 48) & 7u) == 1u || ((v >> 48) & 7u) == 4u) { if (((v >> 51) & 7u) > 5u) return; }
  if (((v >> 48) & 7u) == 5u && (((v >> 51) & 7u) > 5u || ((v >> 54) & 7u) > 5u || ((v >> 57) & 7u) > 5u || ((v >> 60) & 7u) > 5u)) return;
  if (!bb_menu_loadout_settings_valid(lo) || !bb_menu_drop_settings_valid(drops)) return;
  if ((v & 15u) > 8u || ((v >> 4) & 7u) > 4u || ((v >> 7) & 7u) > 4u) return;
  comV = v & 15u; timeV = (v >> 4) & 7u; batV = (v >> 7) & 7u;
  gbV = (v >> 13) & 1u; blkV = (v >> 23) & 3u; itmV = (v >> 25) & 3u; sudV = (v >> 27) & 1u;
  prizeMode = (unsigned)((v >> 48) & 7u);
  prizeFixed = 0u; randKind = 0u; randCycle = 0u;
  for (i = 0u; i < 4u; i++) pickEach[i] = i;
  if (prizeMode == 1u || prizeMode == 4u) {
    prizeFixed = (unsigned)((v >> 51) & 7u);
  } else if (prizeMode == 3u) {
    randKind = (unsigned)((v >> 51) & 1u); randCycle = (unsigned)((v >> 52) & 1u);
  } else if (prizeMode == 5u) {
    for (i = 0u; i < 4u; i++) pickEach[i] = (unsigned)((v >> (51u + 3u * i)) & 7u);
  }
  bb_menu_loadout_settings_restore(lo);
  bb_menu_drop_settings_restore(drops);
}

static unsigned drop_random(unsigned *seed) {
  unsigned v = *seed;
  v ^= v << 13; v ^= v >> 17; v ^= v << 5;
  return *seed = v;
}

/* The table initializer returns here with the completed 64-slot queue.
   The alternate coordinate list does not use this return site. */
static void drop_pool_ready(CpuState *cpu, uint32_t pc) {
  unsigned i, n = 0, mass = 0, seed = 2166136261u, count;
  unsigned short bag[128], next[64];
  (void)cpu; (void)pc;
  if (bb_menu_drop_settings() == BB_DROP_DEFAULT) return;
  if (ram_get(0x3cc8) != 255u || ram_get(0x3cc9) != 255u) return;
  for (i = 0; i < 64u; ++i) {
    unsigned a = 0x3c48u + 2u*i;
    unsigned v = ram_get(a) | (ram_get(a+1u) << 8), w;
    seed = (seed ^ v) * 16777619u;
    if (v == 0x8000u) continue;
    if (!v || v >= 0x8000u) return;
    ++n;
    w = 1u;
    for (unsigned j = 0; j < DROP_COUNT; ++j) if (v == dropCode[j]) { w = dropWeight[j]; break; }
    while (w--) bag[mass++] = (unsigned short)v;
  }
  count = dropRate == 1u ? 0u : dropRate == 2u ? (n+1u)/2u : dropRate == 3u ? 2u*n : n;
  if (count > 64u) count = 64u;
  if (!mass) count = 0;
  if (!seed) seed = 1u;
  if (count) {
    unsigned bias = drop_random(&seed) % mass;
    /* Group equal items so each type's allocation rounds at most once. */
    for (i = 1; i < mass; ++i) {
      unsigned j = i, v = bag[i];
      while (j && bag[j-1u] > v) { bag[j] = bag[j-1u]; --j; }
      bag[j] = (unsigned short)v;
    }
    for (i = 0; i < count; ++i) next[i] = bag[(i*mass+bias)/count];
  }
  for (i = count; i < 64u; ++i) next[i] = 0x8000u;
  for (i = 63u; i > 0; --i) {
    unsigned j = drop_random(&seed) % (i+1u), v = next[i];
    next[i] = next[j]; next[j] = (unsigned short)v;
  }
  for (i = 0; i < 64u; ++i) {
    unsigned a = 0x3c48u + 2u*i;
    ram_set(a, next[i]); ram_set(a+1u, next[i] >> 8);
  }
}

int bb_menu_install_drop_hook(void) {
  return interp_bridge_add_pre_opcode_hook(0xc01d62u, drop_pool_ready);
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
/* v6 overlay: pixel strip + own font (same art as the launcher). */
#define M_PX 0
#define M_PY 154
#define M_PW 256
#define M_PH 48

#define M_LIT 0xFFFFu
#define M_ACC 0xFFE0u

static unsigned short m_px[M_PW * M_PH];
static PpuExtraObject m_obj;
static PpuExtraObject m_coverObj;
static PpuExtraObject m_both[2];
static unsigned short m_coverPx[240 * 132];
static int coverFilled;

static const char *M_G[35][8] = {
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
"......#.","......#.",".#....#.",".#####.." },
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
{ /* 23 'X' */
".#....#.",".#....#.","..#..#..","...##...",
"...##...","..#..#..",".#....#.",".#....#." },
{ /* 24 '5' */
"..####..",".#......",".#......",".#####..",
"......#.","......#.",".#....#.","..####.." },
{ /* 25 'X' */
".#....#.",".#....#.","..#..#..","...##...",
"...##...","..#..#..",".#....#.",".#....#." },
{ /* 26 '6' */
"..####..",".#....#.",".#......",".#####..",
".#....#.",".#....#.",".#....#.","..####.." },
{ /* 27 '7' */
".######.","......#.",".....#..","....#...",
"...#....","...#....","...#....","...#...." },
{ /* 28 '8' */
"..####..",".#....#.",".#....#.","..####..",
".#....#.",".#....#.",".#....#.","..####.." },
{ /* 29 '0' */
"..####..",".#....#.",".#....#.",".#....#.",
".#....#.",".#....#.",".#....#.","..####.." },
{ /* 30 '9' */
"..####..",".#....#.",".#....#.",".#....#.",
"..#####.","......#.",".#....#.","..####.." },
{ /* 31 ':' */
"........","........","...##...","...##...",
"........","...##...","...##...","........" },
{ /* 32 'F' */
".######.",".#......",".#......",".#####..",
".#......",".#......",".#......",".#......" },
{ /* 33 H */
".#....#.",".#....#.",".#....#.",".######.",
".#....#.",".#....#.",".#....#.",".#....#." },
{ /* 34 W */
".#....#.",".#....#.",".#....#.",".#....#.",".#.#.#..",".#.#.#..",".##.##..","..#..#.." }
};

static int m_glyph(char ch) {
  if (ch == ' ') return 0;
  if (ch >= '1' && ch <= '4') return (int)(ch - '1') + 1;
  if (ch == '5') return 24;
  if (ch == '6') return 26;
  if (ch == '7') return 27;
  if (ch == '8') return 28;
  if (ch == '0') return 29;
  if (ch == '9') return 30;
  if (ch == ':') return 31;
  if (ch == 'F') return 32;
  if (ch == '>') return 5;
  switch (ch) {
  case 'A': return 6; case 'B': return 7; case 'C': return 8;
  case 'D': return 9; case 'E': return 10; case 'G': return 11;
  case 'H': return 33; case 'I': return 12; case 'K': return 13; case 'L': return 14;
  case 'M': return 15; case 'N': return 16; case 'O': return 17;
  case 'P': return 18; case 'R': return 19; case 'S': return 20;
  case 'T': return 21; case 'U': return 22; case 'W': return 34; case 'X': return 25;
  default: return -1;
  }
}

static void m_draw_glyph(int x0, int y0, int gi, unsigned color) {
  int r, x;
  if (gi < 0) return;
  for (r = 0; r < 8; r++) {
    const char *row = M_G[gi][r];
    for (x = 0; x < 8; x++) {
      if (row[x] == '#') {
        int px = x0 + x, py = y0 + r;
        if (px >= 0 && px < (int)M_PW && py >= 0 && py < (int)M_PH)
          m_px[(unsigned)py * M_PW + (unsigned)px] = (unsigned short)color;
      }
    }
  }
}

static void m_text(int x0, int y0, const char *s, unsigned color) {
  int i;
  for (i = 0; s[i]; i++)
    m_draw_glyph(x0 + i * 8, y0, m_glyph(s[i]), color);
}

static void m_show(void) {
  if (!g_ppu) return;
  m_obj.x = (int32_t)M_PX;
  m_obj.y = (int32_t)(page > 0u ? 36 : M_PY); /* PG1+: text sits in stock panel place */
  m_obj.width = (uint16_t)M_PW;
  m_obj.height = (uint16_t)M_PH;
  m_obj.stride = (uint16_t)M_PW;
  m_obj.priority = 3u;
  m_obj.math = 0u;
  m_obj.oamSlot = 0u;
  m_obj.order = 1u; /* strip wins over cover (order 2): lower order overwrites */
  m_obj.pixels = m_px;
  /* PG1+: also cover the stock panel (its rows duplicate or predate the
     custom page) with the same opaque panel colour, so every custom
     page is one clean menu. PG0 keeps the stock panel: rows stay live. */
  m_coverObj.x = 8;
  m_coverObj.y = 22;
  m_coverObj.width = 240u;
  m_coverObj.height = 128u;
  m_coverObj.stride = 240u;
  m_coverObj.priority = 3u;
  m_coverObj.math = 0u;
  m_coverObj.oamSlot = 0u;
  m_coverObj.order = 2u; /* composer skips order==0; lower order wins, strip is 1 */
  m_coverObj.pixels = m_coverPx;
  if (!coverFilled) {
    unsigned ci;
    coverFilled = 1;
    for (ci = 0u; ci < 240u * 132u; ci++) m_coverPx[ci] = 0x94a5u;
  }
  m_both[0] = m_coverObj;
  m_both[1] = m_obj;
  if (page > 0u) PpuSetExtraObjects(g_ppu, m_both, 2u);
  else PpuSetExtraObjects(g_ppu, &m_obj, 1u);
}

static void m_hide(void) {
  if (!g_ppu) return;
  PpuSetExtraObjects(g_ppu, (const PpuExtraObject *)0, 0u);
}

static void m_redraw(void) {
  unsigned n;
  int s;
  unsigned myrow = ram_get(W_CUR) & 7u;
  unsigned stage = ram_get(W_STAGE);
  if (stage > 9u) stage = 9u;
  char vb[8];
  for (n = 0u; n < (unsigned)(M_PW * M_PH); n++) m_px[n] = 0u;
  /* Unified opaque panel behind every custom page: PG4/PG5 had this fill,
     PG1-PG3 drew bare text over the animated road (owner playtest). */
  { unsigned fx, fy;
    for (fy = 0u; fy < 45u; ++fy)
      for (fx = 8u; fx < 152u; ++fx)
        m_px[fy * M_PW + fx] = 0x94a5u;
  }
  if (page == 0u) {
    m_text(16, 2, "SEATS", M_LIT);
    for (s = 0; s < 4; s++) {
      unsigned acc = (myrow == 4u && (unsigned)s == sel) ? M_ACC : M_LIT;
      int x = 64 + s * 24;
      m_draw_glyph(x, 2, m_glyph((char)('1' + s)), acc);
      m_draw_glyph(x + 8, 2, m_glyph((ram_get(W_SEAT0 + (unsigned)s * 2u) & 1u) ? 'C' : 'M'), acc);
    }
    m_text(16, 13, "STAGE", M_LIT);
    if (stage < 9u) m_draw_glyph(64, 13, m_glyph((char)('1' + (int)stage)), (myrow == 5u) ? M_ACC : M_LIT);
    else { m_draw_glyph(64, 13, m_glyph('1'), (myrow == 5u) ? M_ACC : M_LIT); m_draw_glyph(72, 13, m_glyph('0'), (myrow == 5u) ? M_ACC : M_LIT); }
    m_text(16, 35, "PG0 BATTLE L R", M_LIT);
    return;
  }
  if (page == 1u) {
    m_text(16, 2, "COM", (prow[1] == 0u) ? M_ACC : M_LIT);
    vb[0] = (char)('1' + (int)comV); vb[1] = 0;
    m_text(48, 2, vb, (prow[1] == 0u) ? M_ACC : M_LIT);
    m_text(16, 13, "TIME", (prow[1] == 1u) ? M_ACC : M_LIT);
    m_text(56, 13, TIME_LBL[timeV], (prow[1] == 1u) ? M_ACC : M_LIT);
    m_text(16, 24, "BATL", (prow[1] == 2u) ? M_ACC : M_LIT);
    vb[0] = (char)('1' + (int)batV); vb[1] = 0;
    m_text(56, 24, vb, (prow[1] == 2u) ? M_ACC : M_LIT);
    m_text(16, 35, "PG1 RULES L R", M_LIT);
    return;
  }
  if (page == 5u) {
    static const char *const names5[] = {"MODE", "AWARD", "KIND", "CYCLE", "P1", "P2", "P3", "P4", "SLOT T", "SLOT TR", "SLOT BR", "SLOT B", "SLOT BL", "SLOT TL"};
    unsigned row = prow[5], first = row < 3u ? 0u : row - 2u, i;
    for (i = first; i < first + 3u && i < 14u; ++i) {
      unsigned color = i == row ? M_ACC : M_LIT;
      int line = 2 + 11 * (int)(i-first);
      const char *val;
      if (i == 0u) val = PRZMODE_LBL[prizeMode];
      else if (i == 1u) val = PRZ_LBL[prizeFixed];
      else if (i == 2u) val = PRZKIND_LBL[randKind];
      else if (i == 3u) val = PRZCYCLE_LBL[randCycle];
      else if (i < 8u) val = PRZ_LBL[pickEach[i - 4u]];
      else val = PRZ_LBL[slotMap[i - 8u]];
      m_text(16, line, names5[i], color);
      m_text(80, line, val, color);
    }
    m_text(16, 35, "PG5 BONUS L R", M_LIT);
    return;
  }
  if (page == 4u) {
    static const char *const rates[] = {"STOCK", "OFF", "HALF", "2X"};
    static const char *const weights[] = {"OFF", "1X", "2X"};
    static const char *const names[] = {"RATE", "BOMB UP", "FIRE UP", "SPEED UP", "FULL FIRE", "KICK", "PUNCH", "PWR BOMB", "MAX BOMB", "SKULL"};
    unsigned row = prow[4], first = row < 3u ? 0u : row - 2u, i;
    for (i = first; i < first + 3u; ++i) {
      unsigned color = i == row ? M_ACC : M_LIT;
      int line = 2 + 11 * (int)(i-first);
      m_text(16, line, names[i], color);
      m_text(104, line, i ? weights[dropWeight[i-1u]] : rates[dropRate], color);
    }
    m_text(16, 35, "PG4 DROPS L R", M_LIT);
    if (row < 9u) {
      m_draw_glyph(120, 35, m_glyph((char)('1' + row)), M_ACC);
      for (i = 0; i < 7u; ++i) m_px[(36u+i)*M_PW+134u-i] = M_LIT;
      m_draw_glyph(136, 35, m_glyph('9'), M_LIT);
    } else {
      m_draw_glyph(120, 35, m_glyph('1'), M_ACC);
      m_draw_glyph(128, 35, m_glyph('0'), M_ACC);
      m_draw_glyph(136, 35, m_glyph('1'), M_LIT);
      m_draw_glyph(144, 35, m_glyph('0'), M_LIT);
    }
    return;
  }
  if (page == 2u) {
    static const char *const names2[] = {"COUNT", "SPEED", "RANGE", "KICK", "PUNCH", "GBOMB"};
    unsigned row = prow[2], first = row < 3u ? 0u : row - 2u, i;
    for (i = first; i < first + 3u && i < 6u; ++i) {
      unsigned color = i == row ? M_ACC : M_LIT;
      int line = 2 + 11 * (int)(i-first);
      const char *val;
      char num[2];
      num[0] = 0; num[1] = 0;
      m_text(16, line, names2[i], color);
      switch (i) {
        case 0: num[0] = (char)('1' + (int)(cntV - 1u)); val = num; break;
        case 1: num[0] = (char)('0' + (int)spdV); val = num; break;
        case 2: num[0] = (char)('0' + (int)rngV); val = num; break;
        case 3: val = kickV ? "ON" : "OFF"; break;
        case 4: val = punchV ? "ON" : "OFF"; break;
        default: val = gbV ? "ON" : "OFF"; break;
      }
      m_text(80, line, val, color);
    }
    m_text(16, 35, "PG2 BOMBS L R", M_LIT);
    return;
  }
  if (page == 3u) {
    m_text(16, 2, "BLOCKS", (prow[3] == 0u) ? M_ACC : M_LIT);
    m_text(64, 2, BLK_LBL[blkV], (prow[3] == 0u) ? M_ACC : M_LIT);
    m_text(16, 13, "ITEMS", (prow[3] == 1u) ? M_ACC : M_LIT);
    m_text(64, 13, ITM_LBL[itmV], (prow[3] == 1u) ? M_ACC : M_LIT);
    m_text(16, 24, "SUDDEN", (prow[3] == 2u) ? M_ACC : M_LIT);
    m_text(64, 24, sudV ? "ON" : "OFF", (prow[3] == 2u) ? M_ACC : M_LIT);
    m_text(16, 35, "PG3 ARENA L R", M_LIT);
    return;
  }
}


static int seatDefaultsDone;
static void arm_takeover(void) {
  unsigned w;
  /* First takeover only: default P2-P4 to COM (latch 1). Stock battle
     expectation is 1 human vs CPUs; all-zero latch = 4 MAN, which left
     CPU bombers frozen in the shipped page (owner playtest 2026-12-25).
     Once-flag so a deliberate all-MAN choice survives menu re-entry. */
  if (!seatDefaultsDone) {
    seatDefaultsDone = 1;
    ram_set(W_SEAT0, 0u);
    ram_set(W_SEAT0 + 2u, 1u);
    ram_set(W_SEAT0 + 4u, 1u);
    ram_set(W_SEAT0 + 6u, 1u);
  }
  if (gbomSuppressed) { ram_set(W_GBOM, gbV & 1u); ram_set(W_GBOM_SH, gbV & 1u); gbomSuppressed = 0u; }
  takeover = 1; stable = 0; mylock = 0; tk_frames = 0; sel = 0;
  page = 0u; prow[0] = 0u; prow[1] = 0u; prow[2] = 0u; prow[3] = 0u; prow[4] = 0u; prow[5] = 0u;
  bb_menu_drop_settings_restore(BB_DROP_DEFAULT);
  pagelock = 0u; savedCur = 3u;
  comV = ram_get(W_COM) & 15u; if (comV > 8u) comV = 8u;
  timeV = ram_get(W_TIME) & 15u; if (timeV > 4u) timeV = 1u;
  batV = ram_get(W_BAT) & 15u; if (batV > 4u) batV = 2u;
  gbV = ram_get(W_GBOM) & 1u;
  cntV = 1u; spdV = 1u; rngV = 1u; kickV = 0u; punchV = 0u; blkV = 0u; itmV = 1u; sudV = 0u; sqzStage = 0u; timerSeen = 0u; sudWait = 0u;
  glyphs_done = 0;
  glyph_scan();
  w = vram_word(SAMPLE_WORD);
  text_hi = (w & 0xFC00u) ? (w & 0xFC00u) : 0x1000u;
  save_rows();
  m_show();
}
static void disarm_takeover(void) {
  restore_rows();
  m_hide();
  takeover = 0; stable = 0; page = 0u;
  assignActive = 0u; prizeDone = 0u;
}

void bb_menu_init(void) {
  takeover = 0; stable = 0; prev_held = 0; mylock = 0; tk_frames = 0;
  sel = 0; glyphs_done = 0; text_hi = 0x1000u;
  page = 0u; prow[0] = 0u; prow[1] = 0u; prow[2] = 0u; prow[3] = 0u; prow[4] = 0u; prow[5] = 0u;
  prizeMode = 0u; prizeFixed = 0u; prizeLatch = 0xFFu; prizeArmed = 0u; prizeDone = 0u; prizeSbFrames = 0u;
  prizeAssign[0] = prizeAssign[1] = prizeAssign[2] = prizeAssign[3] = 0xFFu; assignActive = 0u; gbomSuppressed = 0u;
  randKind = 0u; randCycle = 0u; pickEach[0] = 0u; pickEach[1] = 1u; pickEach[2] = 2u; pickEach[3] = 3u;
  prevPadPs[0] = prevPadPs[1] = prevPadPs[2] = prevPadPs[3] = prevPadPs[4] = 0u;
  slotMap[0] = 0u; slotMap[1] = 1u; slotMap[2] = 2u; slotMap[3] = 3u; slotMap[4] = 4u; slotMap[5] = 5u;
  bb_menu_drop_settings_restore(BB_DROP_DEFAULT);
  comV = 4u; timeV = 1u; batV = 2u; cntV = 1u; spdV = 1u; rngV = 1u; kickV = 0u; punchV = 0u; blkV = 0u; itmV = 1u; sudV = 0u; sqzStage = 0u; timerSeen = 0u; sudWait = 0u; gbV = 1u;
  arenaRound = 0u;
  savedCur = 3u; pagelock = 0u; oamLow = 1u; topTick = 0u;
  m_hide();
}
void bb_menu_load_font(const unsigned char *rom, int rom_len) {
  (void)rom; (void)rom_len;
}
unsigned bb_menu_abi(void) { return 8; }
int bb_menu_is_open(void) { return takeover; }
unsigned bb_menu_com(void) { return ram_get(0x1CA5u); }
unsigned bb_menu_battle(void) { return ram_get(0x1CA7u); }
unsigned bb_menu_time(void) { return ram_get(0x1CA9u); }
unsigned bb_menu_gbomber(void) { return ram_get(0x1CABu); }
unsigned bb_menu_cursor(void) { return ram_get(W_CUR) & 7u; }
unsigned bb_menu_takeover(void) { return (unsigned)takeover; }
/* Netplay sync helpers (NET-1): distinct seats with a live player OAM entry
   (tile/attr match mirrors the headless pos() probe), and the guest's
   last-round winner. Guest bytes (batteries 29-31): 0x1cad == 1 while the
   scoreboard is shown; 0x5c3e holds the winner seat index (0-based) written
   at scoreboard time and persisting into the next round. The latch clears
   whenever >=2 players are live (new round) and re-latches at scoreboard. */
static unsigned winLatch = 0xFFFFFFFFu;
unsigned bb_menu_players_live(void) {
  unsigned e, seen = 0u, n = 0u;
  if (!g_ppu) return 0u;
  for (e = 0u; e < 128u; e++) {
    unsigned w0 = (unsigned)g_ppu->oam[e * 2u];
    unsigned w1 = (unsigned)g_ppu->oam[e * 2u + 1u];
    if (w0 == 0u && w1 == 0u) continue;
    if ((w0 & 0xFFu) == 255u && ((w0 >> 8) & 0xFFu) == 224u) continue;
    if ((w1 & 0xF900u) != 0x2000u) continue;
    seen |= 1u << ((w1 >> 9) & 3u);
  }
  while (seen) { n += seen & 1u; seen >>= 1; }
  return n;
}
static void winner_tick(void) {
  if (bb_menu_players_live() >= 2u) { winLatch = 0xFFFFFFFFu; return; }
  if (winLatch == 0xFFFFFFFFu && ram_get(0x1cadu) == 1u) {
    unsigned w = ram_get(0x5c3eu) & 3u;
    if (ram_get(0x5c3eu) <= 3u) winLatch = w;
  }
}
unsigned bb_menu_round_winner(void) { return winLatch; }
/* True only during a running round: >=2 player sprites, setup menu closed,
   and the round timer ticking (title/attract and menu screens have player
   sprites but a zero timer). Netplay uses this for setup->live transition. */
unsigned bb_menu_in_round(void) {
  unsigned t;
  if (takeover) return 0u;
  if (bb_menu_players_live() < 2u) return 0u;
  t = ram_get(W_T12) | (ram_get(W_T12 + 1u) << 8);
  return t != 0u;
}
unsigned bb_menu_myrow(void) { return ram_get(W_CUR) & 7u; }
unsigned bb_menu_sel(void) { return sel; }
unsigned bb_menu_page(void) { return page; }
unsigned bb_menu_glyphs(void) { return (unsigned)glyphs_resolved(); }
unsigned bb_menu_px(unsigned x, unsigned y) { if (x >= (unsigned)M_PW || y >= (unsigned)M_PH) return 0xFFFFu; return m_px[y * (unsigned)M_PW + x]; }
unsigned bb_menu_frames(void) { return tk_frames; }
unsigned bb_menu_gtile(unsigned gi) {
  if (gi >= 57u) return 0xFFFFu;
  return bg_tile[gi] < 0 ? 0xFFFFu : (unsigned)bg_tile[gi];
}
unsigned bb_menu_dbg_mask(void) { return 0; }
unsigned bb_menu_dbg9(void) { return blkV | (itmV << 4u) | (sudV << 8u) | (roundLive ? 1u << 12u : 0u) | (applyWait ? 1u << 13u : 0u) | ((sqzStage & 7u) << 14u) | (prizeMode << 17u) | ((prizeFixed & 7u) << 20u) | ((prizeLatch & 7u) << 23u) | (randKind << 26u) | (randCycle << 27u); }

void bb_menu_tick(unsigned held0) {
  unsigned edge, myrow;
  held0 &= 0xFFFu;
  edge = (held0 & ~prev_held) & 0xFFFu;
  prev_held = held0;
  eachReady = (prizeMode == 5u);
  if (!takeover) {
    if (options_seen()) { if (++stable >= DETECT_N) arm_takeover(); }
    else stable = 0;
    return;
  }
  if (edge & PAD_START) {
    if (page > 0u) ram_set(W_CUR, savedCur & 7u);
    else if ((ram_get(W_CUR) & 7u) > 3u) ram_set(W_CUR, 3u);
    disarm_takeover();
    return;
  }
  if ((edge & 0xC00u) && pagelock == 0u) {
    unsigned old = page;
    int d = (edge & 0x800u) ? 1 : -1;
    if (old == 0u) savedCur = ram_get(W_CUR) & 7u;
    page = (unsigned)(((int)old + d + NPAGES) % NPAGES);
    ram_set(W_CUR, (page == 0u) ? (savedCur & 7u) : 7u);
    pagelock = PAGE_LOCK;
  }
  if (mylock > 0) mylock--;
  if (pagelock > 0) pagelock--;
  myrow = ram_get(W_CUR) & 7u;
  if (edge & PAD_A) {
    if (page == 2u) {
      if (prow[2] == 1u && mylock == 0u) {
        gbV = gbV ? 0u : 1u;
        ram_set(W_GBOM, gbV);
        mylock = CUSTOM_LOCK;
      }
      return;
    }
    if (page != 0u) return;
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
    if (page > 0u) {
      unsigned nr = page == 5u ? 14u : page == 4u ? 1u + DROP_COUNT : page == 2u ? 6u : 3u;
      prow[page] = (unsigned)(((int)prow[page] + d + (int)nr) % (int)nr);
      return;
    }
    if (myrow <= 3u) { if (myrow == 3u && d > 0 && mylock == 0) { ram_set(W_CUR, 4u); mylock = MY_LOCK; } return; }
    if (mylock != 0) return;
    if (myrow == 4u) ram_set(W_CUR, (d > 0) ? 5u : 3u);
    else ram_set(W_CUR, (d > 0) ? 4u : 4u);
    mylock = MY_LOCK;
    return;
  }
  if (edge & (PAD_LEFT | PAD_RIGHT)) {
    int d = (edge & PAD_RIGHT) ? 1 : -1;
    if (page > 0u) {
      if (mylock != 0) return;
      if (page == 1u) {
        if (prow[1] == 0u) { comV = wrap_add(comV, 0u, 8u, d); ram_set(W_COM, comV); }
        else if (prow[1] == 1u) { timeV = wrap_add(timeV, 0u, 4u, d); ram_set(W_TIME, timeV); }
        else { batV = wrap_add(batV, 0u, 4u, d); ram_set(W_BAT, batV); }
      } else if (page == 2u) {
        if (prow[2] == 0u) { cntV = wrap_add(cntV, 1u, 5u, d); }
        else if (prow[2] == 1u) { spdV = wrap_add(spdV, 1u, 4u, d); }
        else if (prow[2] == 2u) { rngV = wrap_add(rngV, 1u, 9u, d); }
        else if (prow[2] == 3u) { kickV = kickV ? 0u : 1u; }
        else if (prow[2] == 4u) { punchV = punchV ? 0u : 1u; }
        else { gbV = gbV ? 0u : 1u; ram_set(W_GBOM, gbV); }
      } else if (page == 3u) {
        if (prow[3] == 0u) { blkV = wrap_add(blkV, 0u, 3u, d); }
        else if (prow[3] == 1u) { itmV = wrap_add(itmV, 0u, 2u, d); }
        else { sudV = sudV ? 0u : 1u; }
      } else if (page == 5u) {
        if (prow[5] == 0u) { prizeMode = wrap_add(prizeMode, 0u, 5u, d); }
        else if (prow[5] == 1u) { prizeFixed = wrap_add(prizeFixed, 0u, 5u, d); }
        else if (prow[5] == 2u) { randKind = wrap_add(randKind, 0u, 1u, d); }
        else if (prow[5] == 3u) { randCycle = wrap_add(randCycle, 0u, 1u, d); }
        else if (prow[5] < 8u) { /* P1..P4 picks: own-pad edges in bb_menu_game_pad */ }
        else { unsigned i = prow[5] - 8u; slotMap[i] = wrap_add(slotMap[i], 0u, 5u, d); }
      } else {
        if (prow[4] == 0u) dropRate = wrap_add(dropRate, 0u, 3u, d);
        else { unsigned i = prow[4]-1u; dropWeight[i] = wrap_add(dropWeight[i], 0u, 2u, d); }
      }
      mylock = CUSTOM_LOCK;
      return;
    }
    if (myrow <= 3u) return;
    if (mylock != 0) return;
    if (myrow == 4u) sel = (unsigned)(((int)sel + d + 4) % 4);
    else ram_set(W_STAGE, wrap_add(ram_get(W_STAGE), 0u, 9u, d));
    mylock = MY_LOCK;
    return;
  }
}

unsigned bb_menu_game_pad(int seat, unsigned raw) {
  unsigned edge;
  raw &= 0xFFFu;
  if (seat >= 0 && seat <= 4) {
    edge = raw & ~prevPadPs[seat];
    prevPadPs[seat] = raw;
    if (takeover && page == 5u && prizeMode == 5u && eachReady && seat <= 3) {
      if (edge & PAD_RIGHT) pickEach[seat] = wrap_add(pickEach[seat], 0u, 5u, 1);
      if (edge & PAD_LEFT) pickEach[seat] = wrap_add(pickEach[seat], 0u, 5u, -1);
    }
  }
  if (!takeover) return raw;
  if (seat == 0 && page > 0u) return 0;
  if (seat == 0 && ((ram_get(W_CUR) & 7u) >= 4u || mylock > 0)) return 0;
  return raw;
}

static unsigned oam_live_c(void) {
  unsigned e, n = 0u;
  if (!g_ppu) return 0u;
  for (e = 0u; e < 128u; e++) {
    unsigned w0 = (unsigned)g_ppu->oam[e * 2u];
    unsigned w1 = (unsigned)g_ppu->oam[e * 2u + 1u];
    if (w0 == 0u && w1 == 0u) continue;
    if ((w0 & 0xFFu) == 255u && ((w0 >> 8) & 0xFFu) == 224u) continue;
    n++;
  }
  return n;
}

/* Player-sprite count (2 OAM entries per bomber; word1 attr pattern
   0x2000 masked 0xF900, same filter as the JS pos() probe). Used to
   keep sudden death alive in late rounds where total OAM < 6. */
static unsigned player_sprites_c(void) {
  unsigned e, n = 0u;
  if (!g_ppu) return 0u;
  for (e = 0u; e < 128u; e++) {
    unsigned w0 = (unsigned)g_ppu->oam[e * 2u];
    unsigned w1 = (unsigned)g_ppu->oam[e * 2u + 1u];
    if (w0 == 0u || w0 == 0xE0FFu) continue;
    if ((w1 & 0xF900u) != 0x2000u) continue;
    n++;
  }
  return n;
}


static void squeeze_cell(unsigned r, unsigned c) {
  unsigned st, w;
  if (r > 12u || c > 16u) return;
  st = ST_BASE + r * ST_PITCH + c * 2u;
  ram_set(st, 0x02u);
  ram_set(st + (ST_MIRR - ST_BASE), 0x02u);
  w = WALL_BASE + r * WALL_STRIDE + c * 2u;
  ram_set(w, 0xC2u);
  ram_set(w + 1u, 0x00u);
}
static void squeeze_ring(unsigned stage) {
  unsigned c, r, k = stage;
  unsigned r0, r1, c0, c1;
  if (!g_ppu || k > 3u) return;
  r0 = 1u + k; r1 = 11u - k; c0 = 1u + k; c1 = 15u - k;
  for (c = c0; c <= c1; c++) { squeeze_cell(r0, c); squeeze_cell(r1, c); }
  for (r = r0 + 1u; r < r1; r++) { squeeze_cell(r, c0); squeeze_cell(r, c1); }
}
static void sudden_tick(void) {
  unsigned t;
  if (sudV == 0u || !roundLive) return;
  if (timeV == 4u) {
    if (sqzStage > 3u) return;
    if (++sudWait < 1800u) return;
    sudWait = 0u;
    squeeze_ring(sqzStage);
    sqzStage++;
    return;
  }
  t = ram_get(W_T12) | ((unsigned)ram_get(W_T12 + 1u) << 8);
  if (t != 0u) { timerSeen = 1u; return; }
  if (!timerSeen) return;
  if (sqzStage > 3u) return;
  ram_set(W_T12, 4u);
  squeeze_ring(sqzStage);
  sqzStage++;
}
static void plant_items(unsigned n) {
  static const unsigned char P[6][2] = {{1,2},{2,1},{2,3},{3,2},{1,1},{1,3}};
  unsigned i, done = 0u, base;
  if (!g_ppu || n == 0u) return;
  base = (unsigned)PPU_bgTilemapAdr(g_ppu, 1);
  for (i = 0u; i < 6u && done < n; i++) {
    unsigned r = P[i][0], c = P[i][1];
    unsigned st = ST_BASE + r * ST_PITCH + c * 2u;
    unsigned sv = ram_get(st);
    if (sv != 0x20u && sv != 0x0Au) continue;
    ram_set(st, 0x00u);
    ram_set(st + (ST_MIRR - ST_BASE), 0x00u);
    ram_set(WALL_BASE + r * WALL_STRIDE + c * 2u, 0x44u);
    ram_set(WALL_BASE + r * WALL_STRIDE + c * 2u + 1u, 0x00u);
    vram_wwrite(base + (r + 3u) * 32u + c, 0x1600u);
    done++;
  }
}
static void apply_arena(void) {
  unsigned r, c;
  if (blkV != 0u) {
    for (r = 0u; r < 13u; r++) {
      for (c = 0u; c < 17u; c++) {
        unsigned st, w;
        int clear;
        if (blkV >= 3u) clear = 1;
        else if (blkV == 2u) clear = (int)(((r * 17u + c) & 3u) != 0u);
        else clear = (int)(((r * 17u + c) & 1u) == 0u);
        if (!clear) continue;
        st = ST_BASE + r * ST_PITCH + c * 2u;
        if (ram_get(st) != 0x02u) continue;
        ram_set(st, 0x20u);
        ram_set(st + (ST_MIRR - ST_BASE), 0x20u);
        w = WALL_BASE + r * WALL_STRIDE + c * 2u;
        ram_set(w, 0x00u);
        ram_set(w + 1u, 0x00u);
      }
    }
  }
  if (itmV == 0u) plant_items(6u);
}
static void claim_scan(void) {
  unsigned r, c, base = 0u;
  if (g_ppu) base = (unsigned)PPU_bgTilemapAdr(g_ppu, 1);
  for (r = 0u; r < 13u; r++) {
    for (c = 0u; c < 17u; c++) {
      unsigned st = ST_BASE + r * ST_PITCH + c * 2u;
      unsigned w = WALL_BASE + r * WALL_STRIDE + c * 2u;
      unsigned drop = (ram_get(st) == 0x00u);
      if (!drop && ram_get(w) == 0x44u && ram_get(w + 1u) == 0x00u && g_ppu) {
        unsigned bw = (unsigned)g_ppu->vram[(base + (r + 3u) * 32u + c) & 0x7FFFu];
        drop = ((bw >> 8) == 0x16u);
      }
      if (!drop) continue;
      ram_set(st, 0x08u);
      ram_set(st + (ST_MIRR - ST_BASE), 0x08u);
      ram_set(w, 0x00u);
      ram_set(w + 1u, 0x00u);
      if (g_ppu) vram_wwrite(base + (r + 3u) * 32u + c, 0x1808u);
    }
  }
}
/* Starting loadout (BTL-4): raise every seat's fields to menu targets.
   Per-seat structs sit at 0x80e0 + seat*0x100 (batteries 17-25: identical
   offsets for all seats, verified by movement, bomb-count decrement on
   placement, and native pickup diffs). Fields rel. base: speed +00/+10,
   range +02/+04/+12, count +11, punch +1e, kick +1f. Grants only raise
   fields, so pickups above target are preserved. */
static void loadout_apply(void) {
  unsigned seat, b;
  /* Stock defaults: raising fields to 1 is the identity EXCEPT it would
     undo stock effects that legitimately drop a field below 1 (the SLOW
     prize decrements speed +00/+10 from 1 to 0 at setup; skull disease
     lowers range). Skip entirely at defaults so stock behavior is exact. */
  if (cntV == 1u && spdV == 1u && rngV == 1u && !kickV && !punchV) return;
  for (seat = 0u; seat < 4u; seat++) {
    b = 0x80e0u + seat * 0x100u;
    if (ram_get(b + 0x11u) < cntV) ram_set(b + 0x11u, cntV);
    /* Direct-apply SLOW: prize_apply already subtracted 1 at the gate;
       don't let the periodic top-up raise the slowed seat back. */
    if (!(assignActive && prizeAssign[seat] == 5u && prizeMode != 0u && prizeMode != 2u)) {
      if (ram_get(b + 0x00u) < spdV) ram_set(b + 0x00u, spdV);
      if (ram_get(b + 0x10u) < spdV) ram_set(b + 0x10u, spdV);
    }
    if (ram_get(b + 0x02u) < rngV) ram_set(b + 0x02u, rngV);
    if (ram_get(b + 0x04u) < rngV) ram_set(b + 0x04u, rngV);
    if (ram_get(b + 0x12u) < rngV) ram_set(b + 0x12u, rngV);
    if (kickV && !ram_get(b + 0x1fu)) ram_set(b + 0x1fu, 1u);
    if (punchV && !ram_get(b + 0x1eu)) ram_set(b + 0x1eu, 1u);
  }
}
/* Direct per-seat prize assignment for non-wheel modes (FIXED winner,
   RANDOM, P1 ALL, EACH). Stock resets the prize byte at setup without
   applying when G-BOMBER is OFF (gb23) and the wheel is suppressed for
   these modes, so the assignment is latched host-side at scoreboard+300
   and written to seat structs once per round at the round gate (same
   pattern as loadout_apply). Raise-only for bomb/speed so user loadout
   settings win; heart flag set outright; SLOW mirrors the stock DEC
   path (speed +00/+10 minus 1, min 0; level 0 is 0.5px/f).
   RANDOM rolls are a pure function of settings + arenaRound (a guest-
   synchronized round counter), so peers and rollback resims agree. */
static void roll_assign(void) {
  unsigned rnd = (randCycle == 1u) ? arenaRound : 0u;
  unsigned seed = 0x9E3779B9u ^ (rnd * 0x85EBCA6Bu) ^ ((prizeFixed & 7u) << 9) ^ ((randKind & 1u) << 5) ^ ((randCycle & 1u) << 3) ^ (prizeMode << 13);
  unsigned s, i, j, idx;
  if (randKind == 0u) {
    idx = drop_random(&seed) % 6u;
    for (s = 0u; s < 4u; s++) prizeAssign[s] = idx;
  } else {
    unsigned bag[6];
    for (i = 0u; i < 6u; i++) bag[i] = i;
    for (i = 0u; i < 4u; i++) {
      j = i + drop_random(&seed) % (6u - i);
      idx = bag[i]; bag[i] = bag[j]; bag[j] = idx;
      prizeAssign[i] = bag[i];
    }
  }
}
static void compute_assign(void) {
  unsigned s;
  for (s = 0u; s < 4u; s++) prizeAssign[s] = 0xFFu;
  if (prizeMode == 1u) {
    unsigned w = ram_get(W_WIN);
    if (w <= 3u) prizeAssign[w] = prizeFixed;
  } else if (prizeMode == 4u) {
    for (s = 0u; s < 4u; s++) prizeAssign[s] = prizeFixed;
  } else if (prizeMode == 5u) {
    for (s = 0u; s < 4u; s++) prizeAssign[s] = pickEach[s];
  } else if (prizeMode == 3u) {
    roll_assign();
  }
  assignActive = 1u;
}
static void apply_prize_idx(unsigned seat, unsigned idx) {
  unsigned b = 0x80e0u + seat * 0x100u;
  if (idx == 0u) {
    if (ram_get(b + 0x01u) < 2u) ram_set(b + 0x01u, 2u);
    if (ram_get(b + 0x11u) < 2u) ram_set(b + 0x11u, 2u);
  } else if (idx == 1u) {
    if (ram_get(b + 0x00u) < 2u) ram_set(b + 0x00u, 2u);
    if (ram_get(b + 0x10u) < 2u) ram_set(b + 0x10u, 2u);
  } else if (idx == 2u) {
    if (!ram_get(b + 0x1eu)) ram_set(b + 0x1eu, 1u);
  } else if (idx == 3u) {
    if (!ram_get(b + 0x1fu)) ram_set(b + 0x1fu, 1u);
  } else if (idx == 4u) {
    ram_set(b + 0x0fu, 1u);
  } else if (idx == 5u) {
    if (ram_get(b + 0x00u)) ram_set(b + 0x00u, ram_get(b + 0x00u) - 1u);
    if (ram_get(b + 0x10u)) ram_set(b + 0x10u, ram_get(b + 0x10u) - 1u);
  }
}
static void prize_apply(void) {
  unsigned s;
  if (prizeMode == 0u || prizeMode == 2u || !assignActive) return;
  if (prizeMode == 3u && randCycle == 1u) compute_assign();
  for (s = 0u; s < 4u; s++) if (prizeAssign[s] <= 5u) apply_prize_idx(s, prizeAssign[s]);
}
static void round_service(void) {
  unsigned live, base, i;
  int bombs;
  if (!g_ppu) return;
  live = oam_live_c();
  if ((live < 6u || live > 64u) && roundLive && player_sprites_c() >= 4u) {
    /* Late round: two+ bombers alive but few total OAM entries.
       Keep sudden-death state (sqzStage/timerSeen/sudWait) ticking. */
    if (!applyWait) {
      sudden_tick();
      if (itmV == 2u) claim_scan();
    }
    prevLive = live;
    return;
  }
  if (live < 6u || live > 64u) {
    applyWait = 0u; stableN = 0u; roundLive = 0u; gateArmed = 0u;
    if (live < 6u) { oamLow = 1u; topTick = 0u; sqzStage = 0u; timerSeen = 0u; sudWait = 0u; }
    else topTick = 0u;
    prevLive = live;
    return;
  }
  if (prevLive > 64u && !gateArmed) {
    loadout_apply();
    prize_apply();
    applyWait = 1u; stableN = 0u; lastC02 = 0u;
    gateArmed = 1u; topTick = 0u; oamLow = 0u; timerSeen = 0u; sudWait = 0u; sqzStage = 0u;
  }
  prevLive = live;
  if (applyWait) {
    unsigned r, c, n = 0u;
    for (r = 0u; r < 13u; r++)
      for (c = 0u; c < 17u; c++)
        if (ram_get(ST_BASE + r * ST_PITCH + c * 2u) == 0x02u) n++;
    if (n == lastC02) stableN++;
    else { stableN = 0u; lastC02 = n; }
    if ((stableN >= 10u && n > 0u) || applyWait > 900u) { apply_arena(); applyWait = 0u; roundLive = 1u; }
    else applyWait++;
  } else {
    sudden_tick();
    if (itmV == 2u && roundLive) claim_scan();
  }
  if (++topTick < 32u) return;
  topTick = 0u;
  base = (unsigned)PPU_bgTilemapAdr(g_ppu, 1);
  bombs = 0;
  for (i = 0u; i < 1024u; i++) {
    if ((((unsigned)g_ppu->vram[(base + i) & 0x7FFFu]) & 0xFF00u) == 0x0500u) { bombs = 1; break; }
  }
  if (!bombs) {
    loadout_apply();
  }
}

/* Golden Bomber prize roulette customization. Stock writes winner word
   0x1CAF and prize index byte 0x1CB1 at wheel stop (both 0xFF before);
   the prize is applied at next-match setup. While the scoreboard flag
   0x1CAD is set, latch the natural index at the stop-write and rewrite
   the mapped index every frame. Direct modes (FIXED/RANDOM/P1 ALL/
   EACH) suppress the wheel instead: hold the GB byte and its setup
   shadow (0x5C5C) at 0 throughout play - stock reads the byte for the
   wheel trigger at round end and copies it to the shadow at setup,
   and either read must see 0 - latch the per-seat assignment host-side
   at scoreboard+300, and restore byte+shadow when the menu arms (or
   when a wheel mode is selected). GBOM is read from WRAM, not the
   cached gbV: the stock PG0 GBOMB row toggles the byte itself (our
   handler passes it through), so gbV can be stale. */
static void prize_tick(void) {
  unsigned sb, pb;
  if (prizeMode == 0u || prizeMode == 2u) {
    if (gbomSuppressed) { ram_set(W_GBOM, gbV & 1u); ram_set(W_GBOM_SH, gbV & 1u); gbomSuppressed = 0u; }
    if (prizeMode == 0u) { prizeArmed = 0u; prizeDone = 0u; prizeSbFrames = 0u; assignActive = 0u; return; }
    sb = ram_get(W_SB);
    if (sb != 1u) { prizeArmed = 0u; prizeDone = 0u; prizeSbFrames = 0u; return; }
    prizeSbFrames++;
    pb = ram_get(W_PRZ);
    if (pb == 0xFFu) { prizeArmed = 1u; return; }
    if (!prizeArmed) return;
    if (!prizeDone) { prizeLatch = pb; prizeDone = 1u; }
    ram_set(W_PRZ, slotMap[prizeLatch > 5u ? 0u : prizeLatch]);
    return;
  }
  ram_set(W_GBOM, 0u); ram_set(W_GBOM_SH, 0u); gbomSuppressed = 1u;
  if (!assignActive && prizeMode != 1u) compute_assign();
  sb = ram_get(W_SB);
  if (sb != 1u) { prizeArmed = 0u; prizeDone = 0u; prizeSbFrames = 0u; return; }
  prizeSbFrames++;
  if (!prizeDone && prizeSbFrames > 300u) {
    compute_assign();
    prizeLatch = prizeFixed;
    prizeDone = 1u;
  }
}

void bb_menu_postsim(void) {
  if (!g_ppu) return;
  winner_tick();
  if (!takeover) { round_service(); prize_tick(); return; }
  tk_frames++;
  m_redraw();
  m_show();
}
