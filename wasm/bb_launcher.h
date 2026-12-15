#ifndef BB_LAUNCHER_H
#define BB_LAUNCHER_H

#ifdef __cplusplus
extern "C" {
#endif

void bb_launcher_init(void);
int bb_launcher_tick(unsigned held0);
unsigned bb_launcher_pad(int seat, unsigned raw);
void bb_launcher_post(void);
unsigned bb_launcher_abi(void);
int bb_launcher_state(void);
int bb_launcher_sel(void);
unsigned bb_launcher_dbgad(void);
unsigned bb_launcher_px(unsigned x, unsigned y);

#ifdef __cplusplus
}
#endif

#endif
