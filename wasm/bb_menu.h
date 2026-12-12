#ifndef BB_MENU_H
#define BB_MENU_H

/* BB2 in-game EX SETUP menu hook (freestanding, wasm32).
 * No libc, no PPU headers needed by callers. Device compile includes the
 * engine headers internally in bb_menu.c for g_ram access. */

#ifdef __cplusplus
extern "C" {
#endif

void bb_menu_init(void);
/* Stash game font: headerless ROM offset 0xB4D56, 64 tiles x 32 bytes (4bpp).
 * Safe no-op if rom/rom_len too short. Call once from bb_boot. */
void bb_menu_load_font(const unsigned char *rom, int rom_len);

/* Per-frame tick: call BEFORE RtlSetPadState with raw seat-0 held bits.
 * Edge-detects toggle (Select+Start) + nav, pokes g_ram, manages lockout. */
void bb_menu_tick(unsigned held0);

/* Game-visible pads: 0 while open (modal filter), else passthrough.
 * Call per seat when publishing to RtlSetPadState / building the word. */
unsigned bb_menu_game_pad(int seat, unsigned raw);

/* Overlay: call AFTER bb_convert_pixels with the RGBA framebuffer.
 * No-op unless open. w/h are 256/224 in this build. */
void bb_menu_draw(unsigned char *rgba, int w, int h);

int bb_menu_is_open(void);
void bb_menu_toggle(void);
void bb_menu_open(void);
void bb_menu_close(void);

/* Debug: ABI marker (bump when hook semantics change) + close-swallow mask.
 * Lets headless probes verify they are running the intended build. */
unsigned bb_menu_abi(void);
unsigned bb_menu_dbg_mask(void);

/* Live config getters (stored values, same encoding as WRAM). */
unsigned bb_menu_com(void);     /* 0-8  -> shown +1 */
unsigned bb_menu_battle(void);  /* 0-4  -> shown +1 */
unsigned bb_menu_time(void);    /* 0-4  -> 1:00/2:00/3:00/5:00/INF */
unsigned bb_menu_gbomber(void); /* 0/1 */
unsigned bb_menu_cursor(void);  /* 0-3 */

/* Optional ASCII->font-tile override for Hudson ordering quirks.
 * Default map is linear (tile = ch-32); probe fills corrections here. */
void bb_menu_glyph_fix(unsigned char ascii, unsigned char tile_idx_0_63);

#ifdef __cplusplus
}
#endif

#endif
