#ifndef BB_MENU_H
#define BB_MENU_H

/* v7 paged settings: PG0 battle (seats/stage), PG1 rules (com/time/battle),
 * PG2 bombs (count/gbomber); L/R flip pages; round-service grants bomb count */

#ifdef __cplusplus
extern "C" {
#endif

void bb_menu_init(void);
void bb_menu_load_font(const unsigned char *rom, int rom_len);
int bb_menu_install_drop_hook(void);
#define BB_DROP_DEFAULT 349524u
#define BB_LOADOUT_DEFAULT 0x111u
unsigned bb_menu_drop_settings(void);
int bb_menu_drop_settings_valid(unsigned v);
void bb_menu_drop_settings_restore(unsigned v);
unsigned bb_menu_loadout_settings(void);
int bb_menu_loadout_settings_valid(unsigned v);
void bb_menu_loadout_settings_restore(unsigned v);
unsigned long long bb_menu_settings_pack(void);
void bb_menu_settings_apply(unsigned long long v);
void bb_menu_tick(unsigned held0);
unsigned bb_menu_game_pad(int seat, unsigned raw);
void bb_menu_postsim(void);
int bb_menu_is_open(void);
unsigned bb_menu_abi(void);
unsigned bb_menu_dbg_mask(void);
unsigned bb_menu_dbg9(void);
void bb_arena_begin_round(void);
unsigned bb_menu_com(void);
unsigned bb_menu_battle(void);
unsigned bb_menu_time(void);
unsigned bb_menu_gbomber(void);
unsigned bb_menu_cursor(void);
unsigned bb_menu_takeover(void);
unsigned bb_menu_players_live(void);
unsigned bb_menu_round_winner(void);
unsigned bb_menu_in_round(void);
unsigned bb_menu_myrow(void);
unsigned bb_menu_sel(void);
unsigned bb_menu_page(void);
unsigned bb_menu_glyphs(void);
unsigned bb_menu_px(unsigned x, unsigned y);
unsigned bb_menu_frames(void);
unsigned bb_menu_gtile(unsigned gi);

#ifdef __cplusplus
}
#endif

#endif
