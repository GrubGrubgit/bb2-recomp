/* BB2 in-game EX SETUP menu — v3: authentic game font, framebuffer overlay.
 *
 * v3 replaces the v2 built-in 5x7 with authentic opaque 4bpp 8x8 tiles
 * extracted from live VRAM (options2.vram.bin) + live CGRAM pal2/pal4.
 * 57 tiles: COMLEVEL/BATTLE/TIME/G-BOMBER labels, digits 1-9, colon,
 * double-zero, INF, ON/OFF, cursor frames + inactive. 2x scale, panel
 * green matches tile bg, right-aligned values, animated cursor.
 * Behavior unchanged from v2 (tick/filter/wrap/swallow); abi=5.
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
unsigned bb_menu_abi(void) { return 5; }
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


/* ---- authentic game font (v3): 57 opaque 4bpp 8x8 tiles from live VRAM options2.vram.bin, palettes live CGRAM pal2/pal4. Panels green (66,123,66) matches tile bg, seams invisible. Layout mirrors original options: cursor 2 tiles left, labels mid, values right, 2x scale (16px/tile). */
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
  {128,127,192,63,192,63,192,191,192,63,128,127,128,127,128,127,127,127,63,63,191,191,63,191,63,63,127,127,127,127,127,127},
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
static const unsigned char PAL4[16][3] = {{255,0,255},{0,0,0},{58,58,66},{107,107,107},{140,148,148},{165,165,165},{107,99,90},{132,123,115},{0,0,255},{0,115,255},{0,165,255},{222,82,0},{255,148,0},{255,197,99},{66,123,66},{255,255,255}};
static const unsigned char PAL2[16][3] = {{255,0,255},{0,0,0},{0,0,181},{0,82,255},{0,132,255},{49,189,255},{148,0,0},{197,0,0},{255,0,0},{255,132,0},{8,90,8},{66,123,66},{58,189,66},{99,255,99},{165,165,165},{255,255,255}};
static const unsigned char COM_T[9] = {0,1,2,3,4,5,6,7,8};
static const unsigned char BAT_T[6] = {9,10,11,12,13,14};
static const unsigned char TIML_T[4] = {15,16,17,18};
static const unsigned char GB_T[8] = {19,20,21,22,23,24,25,26};
static const unsigned char DIG_T[9] = {27,28,29,30,31,32,33,34,35};
#define TI_COL 36
#define TI_DD 37
#define TI_INF0 38
#define TI_INF1 39
#define TI_INF2 40
#define TI_CU0L 41
#define TI_CU0R 42
#define TI_CU1L 43
#define TI_CU1R 44
#define TI_CU2L 45
#define TI_CU2R 46
#define TI_CU3L 47
#define TI_CU3R 48
#define TI_CUXL 49
#define TI_CUXR 50
#define TI_ON0 51
#define TI_ON1 52
#define TI_ON2 53
#define TI_OFF0 54
#define TI_OFF1 55
#define TI_OFF2 56
static unsigned draw_seq;
static void blit_tile(unsigned char *rgba,int w,int h,int x0,int y0,unsigned ti,int use_pal2){unsigned char b0,b1,b2,b3;int x,y;const unsigned char (*pal)[3];unsigned v;unsigned r,g,b;int dx,dy;if(ti>=57||!rgba)return;pal=use_pal2?PAL2:PAL4;for(y=0;y<8;y++){b0=FONT_TILES[ti][y*2];b1=FONT_TILES[ti][y*2+1];b2=FONT_TILES[ti][16+y*2];b3=FONT_TILES[ti][16+y*2+1];for(x=0;x<8;x++){v=((b0>>(7-x))&1)|(((b1>>(7-x))&1)<<1)|(((b2>>(7-x))&1)<<2)|(((b3>>(7-x))&1)<<3);r=pal[v][0];g=pal[v][1];b=pal[v][2];for(dy=0;dy<2;dy++)for(dx=0;dx<2;dx++){int xx=x0+x*2+dx;int yy=y0+y*2+dy;if(xx<0||yy<0||xx>=w||yy>=h)continue;{unsigned o=((unsigned)yy*(unsigned)w+(unsigned)xx)*4u;rgba[o]=(unsigned char)r;rgba[o+1]=(unsigned char)g;rgba[o+2]=(unsigned char)b;rgba[o+3]=255;}}}}}static void px2(unsigned char *rgba,int w,int h,int x,int y,unsigned r,unsigned g,unsigned b){unsigned o;if(x<0||y<0||x>=w||y>=h)return;o=((unsigned)y*(unsigned)w+(unsigned)x)*4u;rgba[o]=(unsigned char)r;rgba[o+1]=(unsigned char)g;rgba[o+2]=(unsigned char)b;rgba[o+3]=255;}
void bb_menu_draw(unsigned char *rgba,int w,int h){int pw=232,ph=112;int x0,y0,x,y;unsigned cur,com,bat,tim,gb;int r;if(!menu_open||!rgba)return;if(w<=0||h<=0)return;draw_seq++;x0=(w-pw)/2;y0=(h-ph)/2;for(y=0;y<ph;y++)for(x=0;x<pw;x++)px2(rgba,w,h,x0+x,y0+y,66,123,66);for(x=0;x<pw;x++){px2(rgba,w,h,x0+x,y0,255,255,255);px2(rgba,w,h,x0+x,y0+ph-1,255,255,255);}for(y=0;y<ph;y++){px2(rgba,w,h,x0,y0+y,255,255,255);px2(rgba,w,h,x0+pw-1,y0+y,255,255,255);}cur=bb_menu_cursor();com=ram_get(W_COM);bat=ram_get(W_BAT);tim=ram_get(W_TIME);gb=ram_get(W_GB)?1u:0u;if(com>8)com=8;if(bat>4)bat=4;if(tim>4)tim=4;for(r=0;r<4;r++){int ry=y0+12+r*20;int fr=(draw_seq/30)%4;unsigned cl,cr;if((unsigned)r==cur){if(fr==0){cl=TI_CU0L;cr=TI_CU0R;}else if(fr==1){cl=TI_CU1L;cr=TI_CU1R;}else if(fr==2){cl=TI_CU2L;cr=TI_CU2R;}else{cl=TI_CU3L;cr=TI_CU3R;}}else{cl=TI_CUXL;cr=TI_CUXR;}blit_tile(rgba,w,h,x0+4,ry,cl,0);blit_tile(rgba,w,h,x0+20,ry,cr,0);if(r==0){int lx=x0+40;int k;for(k=0;k<9;k++)blit_tile(rgba,w,h,lx+k*16,ry,COM_T[k],0);{unsigned dt=DIG_T[com];blit_tile(rgba,w,h,x0+pw-4-16,ry,dt,0);}}else if(r==1){int lx=x0+40;int k;for(k=0;k<6;k++)blit_tile(rgba,w,h,lx+k*16,ry,BAT_T[k],0);{unsigned dt=DIG_T[bat>4?4:bat];if(bat>4)dt=DIG_T[4];blit_tile(rgba,w,h,x0+pw-4-16,ry,dt,0);}}else if(r==2){int lx=x0+40;int k;for(k=0;k<4;k++)blit_tile(rgba,w,h,lx+k*16,ry,TIML_T[k],0);{int vx=x0+pw-4-48;if(tim==4){blit_tile(rgba,w,h,vx,ry,TI_INF0,0);blit_tile(rgba,w,h,vx+16,ry,TI_INF1,0);blit_tile(rgba,w,h,vx+32,ry,TI_INF2,0);}else{unsigned dt;if(tim==0)dt=DIG_T[0];else if(tim==1)dt=DIG_T[1];else if(tim==2)dt=DIG_T[2];else dt=DIG_T[4];blit_tile(rgba,w,h,vx,ry,dt,0);blit_tile(rgba,w,h,vx+16,ry,TI_COL,0);blit_tile(rgba,w,h,vx+32,ry,TI_DD,0);}}}else{int lx=x0+40;int k;for(k=0;k<8;k++)blit_tile(rgba,w,h,lx+k*16,ry,GB_T[k],0);{int vx=x0+pw-4-48;if(gb){blit_tile(rgba,w,h,vx,ry,TI_ON0,1);blit_tile(rgba,w,h,vx+16,ry,TI_ON1,1);blit_tile(rgba,w,h,vx+32,ry,TI_ON2,1);}else{blit_tile(rgba,w,h,vx,ry,TI_OFF0,1);blit_tile(rgba,w,h,vx+16,ry,TI_OFF1,1);blit_tile(rgba,w,h,vx+32,ry,TI_OFF2,1);}}}}}
