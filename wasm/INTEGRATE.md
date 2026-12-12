# BB2 in-game EX SETUP menu hook — drop-in pack (device: bb/wasm/)

Device project is the source of truth; this pack is designed to drop onto it
with no `src/gen` edits. All expansion lives in these new files + a small
`bb_wasm_api.c` hook. Proved constants come from the options-menu unlock
(`scratch/CURRENT_TASK.md`, `scratch/relay/options_unlock.md`).

## Files

- `bb_menu.h` / `bb_menu.c` — the hook. Freestanding C, same flags as
  `build_wasm.sh`. No PPU/VRAM writes in v1: the overlay draws into the
  already-converted RGBA framebuffer **after** `bb_convert_pixels()`, every
  frame, from a fresh game frame. Nothing to back up, nothing to corrupt.
  VRAM-path (authentic BG1 map `0x4000` writes) is a documented v2 stub.
- `bb_debug_wram.c` — reconstruction of the WRAM byte/word readers+writers
  the probes use (`bb_dbg_wram_byte`, `bb_dbg_wram_write`, word variants).
  The device already has `bb_dbg_wram_byte` / `bb_dbg_vram_word` /
  `bb_dbg_cgram_word` (proven by `vram_analyze.mjs` / `pal_analyze.mjs`);
  keep this file only if the build ever loses them.
- `host_menu_snippet.js` — shell wiring (EX SETUP button + key + status).
- This file — integration recipe + probe plan.

## Integration (device bb/wasm/)

1. Copy `bb_menu.h`, `bb_menu.c` into `bb/wasm/`.
2. `build_wasm.sh`: add one line next to the other glue compiles:
   `c $BB/wasm/bb_menu.c bb_menu.o`
3. `bb_wasm_api.c` — three small edits:
   - top: `#include "bb_menu.h"`
   - `bb_boot()`: after the pads zeroing, call `bb_menu_init();`
     and stash the game font:
     `bb_menu_load_font(rom, rom_len);` (reads headerless file offset
     `0xB4D56`, 64 tiles x 32 bytes; safe no-op if ROM is shorter).
   - `bb_run_frame()`: filter seat 0 before publishing, draw after convert:
     ```c
     int bb_run_frame(void) {
       unsigned i, word;
       bb_menu_tick(bb_pads[0]);                    // edge-detect, WRAM pokes
       {
         unsigned f0 = bb_menu_game_pad(0, bb_pads[0]); // 0 while menu open
         RtlSetPadState(0, (unsigned short)f0);
         for (i = 1; i <= 4; i++) RtlSetPadState((int)i, (unsigned short)bb_menu_game_pad(i, bb_pads[i]));
         word = (f0 & 0xfffu) | ((bb_menu_game_pad(1, bb_pads[1]) & 0xfffu) << 12);
         RtlRunFrame(word);
       }
       GameDrawPpuFrame();
       bb_convert_pixels();
       bb_menu_draw(bb_fb_rgba, 256, 224);          // no-op unless open
       bb_frame++;
       return bb_frame;
     }
     ```
     `bb_fb_rgba` is file-static today; either pass it as above (move the
     draw call into the same file scope — it already is) or expose a
     `bb_fb_ptr()` accessor. No signature changes to existing exports.
4. Rebuild: `sh build_wasm.sh` → `out/bb2.wasm` (~+6KB).
5. Shell: paste `host_menu_snippet.js` into `www/bb_shell.js` (button +
   `ex.bb_menu_toggle()` + status), keep the 32-import stub table as is.

## Behavior (v1)

- Toggle: Select+Start together (`0x04|0x08`, keyboard Shift+Enter) or the
  shell button / `bb_menu_toggle()`. Opens over any frame: title, options,
  live match.
- Modal (BM-E2-style): while open the game sees pads = 0 on all seats, so
  bombers freeze and no bombs can be laid. Simulation keeps running
  (timer keeps counting); set `BB_MENU_FREEZE=1` in `bb_menu.c` only if you
  want the v2 freeze variant (requires skipping `RtlRunFrame` while open —
  patch shown in `bb_menu.c` comments; v1 default keeps it running so round
  state can never desync).
- Nav mirrors the real options menu: Up/Down moves cursor (WRAM `7E:1CCB`
  mirrored), Left/Right adjusts with **wrap** (never clamp):
  COM `0-8` (shown 1-9), BATTLE `0-4` (shown 1-5), TIME `0-4`
  (1:00/2:00/3:00/5:00/INF), G-BOMBER toggles. Pokes land in `g_ram`
  immediately, so values read back via `bb_dbg_wram_byte(0x1CA5)` etc.
- Lockout: `BB_MENU_LOCK_FRAMES` defaults to **12** (fast repeat) with
  `BB_MENU_AUTHENTIC_LOCK=120` documented one-line switch. The original
  menu swallows taps closer than ~120f; 12f feels right in-match. Both
  respect the "first tap registers, rest ignored while locked" rule.
- Close: Select+Start again, or Start alone (matches original options flow
  Start→stage). Game pads resume next frame.
- Palette (recorded, `pal_analyze`): panel green `(64,120,64)` = cgram 0,
  text white `(248,248,248)` = cgram 8, cursor blue `(64,128,248)` ~ cgram
  9-12, labels orange `(248,160,64)` ~ cgram 2-7 ramp. v2 can live-read
  `bb_dbg_cgram_word()` per frame; v1 uses these constants so the menu
  renders even before CGRAM is up.
- Font: game 4bpp tiles 256-319, headerless ROM offset `0xB4D56`
  (HiROM bus ~D4:B456), decoded per-pixel at draw time. ASCII map defaults
  to linear `tile = ch - 32`; the `bb_menu_glyph_fix()` table + probe below
  correct any Hudson ordering quirks.

## Wiring notes (why v1 avoids PPU writes)

Authentic path would write BG1 map words at VRAM `0x4000` + ensure CHR
`0x0000` tiles 256+ resident. That needs a VRAM-write primitive and a
row backup/restore (steal rows 8-16, restore on close), plus a freeze while
open so the game doesn't repaint under us. All doable (see `bb_menu.c`
`BB_MENU_VRAM_PATH` stub with exact addresses), but it touches live PPU
state every frame and risks tearing if the game scrolls/splits. The FB
overlay gives identical pixels with zero PPU risk and identical WRAM
semantics, so v1 ships FB-only. Flip to VRAM when we want the menu inside
screenshots taken below the overlay layer (e.g. PPU-only captures).

## Probe plan (device, headless Node, same harnesses as options_*)

1. `boot → f600` hash unchanged vs green build (menu closed = zero diff).
2. Open at title (`Select+Start` 15f), run 30f, screenshot + read
   `1CA5/1CA7/1CA9/1CAB/1CCB`. Expect panel visible, WRAM untouched.
3. `Down, Right` with 40f spacing (reliable, well above 12f lockout),
   screenshot each step; expect cursor `1CCB` 0→1, BATTLE value wraps.
4. `Left` x6 on BATTLE row → full wrap cycle back to start (proves wrap).
5. Close (`Start`), run 120f, screenshot; expect game frame, pads live.
6. In-match open: drive the battle path (title-Down-Start … stage-Start),
   open mid-match, change COM/TIME, close, verify match continues and
   `1CA5/1CA9` persist (same assertions as `options_persist2.mjs`).
7. Font-map correction: run the included `font_map_probe.mjs` sketch
   (dump tiles 256-319 via `bb_dbg_vram_word`, correlate with known options
   strings) and fill `bb_menu_glyph_fix()`; re-screenshot until labels
   read `COM LEVEL / BATTLE / TIME / G-BOMBER` exactly.

## Wrap-vs-clamp / lockout decisions (locked)

- Wrap (mirror hardware), never clamp. One `#define BB_MENU_CLAMP 0`
  flips to clamp if playtesting demands it.
- 12f lockout default, 120f authentic switch. Both swallow sub-window taps.
- Cursor always mirrors `7E:1CCB` so shell/debug tooling keeps working.
- TIME=INF (`stored 4`) shows `INF` glyph; in-match effect (no countdown)
  applies per the engine's own round logic, same as the real menu.
