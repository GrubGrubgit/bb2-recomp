#ifndef BB_MENU_H
#define BB_MENU_H

/* v5 compact two-row take-over: rows 0-3 stock, row 4 seats, row 5 stage */

#ifdef __cplusplus
extern "C" {
#endif

void bb_menu_init(void);
void bb_menu_load_font(const unsigned char *rom, int rom_len);
void bb_menu_tick(unsigned held0);
unsigned bb_menu_game_pad(int seat, unsigned raw);
void bb_menu_postsim(void);
int bb_menu_is_open(void);
unsigned bb_menu_abi(void);
unsigned bb_menu_dbg_mask(void);
unsigned bb_menu_com(void);
unsigned bb_menu_battle(void);
unsigned bb_menu_time(void);
unsigned bb_menu_gbomber(void);
unsigned bb_menu_cursor(void);
unsigned bb_menu_takeover(void);
unsigned bb_menu_myrow(void);
unsigned bb_menu_sel(void);
unsigned bb_menu_glyphs(void);
unsigned bb_menu_px(unsigned x, unsigned y);
unsigned bb_menu_frames(void);
unsigned bb_menu_gtile(unsigned gi);

#ifdef __cplusplus
}
#endif

#endif
