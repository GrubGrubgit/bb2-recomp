
## Options-menu unlock (2026-12-12, device probes; gen untouched, bb_debug.c += byte/bg readers)
WRAM (7E bus = g_ram offsets; base-vs-base2 full-128KB diff = 0 volatile bytes, fully deterministic):
- 7E:1CA5 COM LEVEL stored 0-8 = displayed 1-9, wraps both ways (R4->stored8="9", R5->stored0="1")
- 7E:1CA7 BATTLE stored 0-4 = displayed 1-5, wraps (5xR = full cycle back to start)
- 7E:1CA9 TIME stored 0-4 = 1:00/2:00/3:00/5:00/inf(stored4), wraps, non-linear steps
- 7E:1CAB G-BOMBER 1=ON/0=OFF, toggles either direction
- 7E:1CCB cursor row 0-3; cursor sprites WRAM 0x24/0x3E (+4/row); menu text buffer 0x1C82/0x1C86 + shadow 0x90C+ rewrite on change
- Menu input lockout: taps <~120f apart swallowed (first registers, rest ignored; likely lockout rearms on press); 120f spacing reliable. Values WRAP, never clamp.
- Persistence proven: R-configured values survive Start->stage->match (in-match 1ca5=7/1ca7=4/1ca9=4/1cab=0); TIME=inf shows inf glyph in HUD, no countdown.
Video (Mode 1; BG1 map VRAM word 0x4000, CHR 0x0000; BG2 map 0x5000):
- Font/menu tiles = VRAM tiles 256+ (word 0x1000+), UNCOMPRESSED, exact ROM matches from file offset 0xB4D56 contiguous (256/257 non-blank of first 512 matched; tile256@file 0xB4D56; HiROM bus approx D4:B456).
- Palette: white text cgram 8, green panel cgram 0 (64,120,64), orange label ramp 2-7, blue cursor 9-12.
- In-game menu recipe: draw with game font (tiles 256+, ROM 0xB4D56) on BG1 map 0x4000; config = 4 WRAM bytes + cursor; mirror wrap semantics (or deliberately clamp); respect/extend 120f input lockout.
- Probes (device bb/wasm/ + mirror scratch/relay/): options_wram_hunt/diff/range/range2/persist/persist2/vram_analyze/pal_analyze.mjs, bb_dbg_add.c.
