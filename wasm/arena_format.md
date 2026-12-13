# BB2 battle arena format (Item 4, probe-proven 2026-12-13)

Live layout is a WRAM tile grid, verified by per-stage dumps plus a WRAM-write-to-pixels edit proof.

- Base: 0x1A0C0. 13 rows, pitch 0x40 (64). 17 cells per row, 2 bytes per cell: tile then palette.
- Second copy at 0x1B0C0 (same layout, purpose open: next-round buffer or backup). Editor writes the 0x1A0C0 copy; mirror handling TBD.
- Palette byte: 0x18 gray theme, 0x1c ice and forest themes, 0x5c right-edge column cells.
- Tile bytes (stage 0 gray theme; other themes reuse ids with their own art):
  0x22 border wall, 0x20 floor, 0x02 soft block, 0x04 and 0x08 hard-block checker pair,
  0x0a and 0x0c specials (item-bearing cells; exact item mapping open).
- Stage themes change tile art plus palette, not the encoding. All 8 stages decode with this layout.
- Editor path: write tile bytes with bb_dbg_wram_set at match start (headless proof: cleared row renders as floor).
- Open: 0x0a and 0x0c item mapping, 0x1B0C0 copy semantics, gimmick triggers (Item 5), spawn tables (Item 6).
## Stage gimmicks (Item 5, probe-proven 2026-12-13, cages 14-56)

### Warp tiles (stage 5)
- RED pair TL (3,4) tile 0x46 <-> BR (9,12) tile 0x46 (pal 0x18): BIDIRECTIONAL.
  Step on one, appear on the other. Proven 6+ forward + 3 reverse events on film
  (vanish, no fire, timer continuous; death+respawn excluded by 10f dense film).
- Exit immunity <30f: lingering on the exit tile re-triggers the warp back.
  First move after exit must leave the tile in <30f.
- Pockets are asymmetric: TL exit opens WEST along row 3; BR exit opens EAST only
  (row-9 spur to col 13-14; N/S/W from BR all blocked or re-warp).
- BLUE pair TR (3,12) tile 0x2a <-> BL (9,4) tile 0x2a (pal 0x18): same tile family,
  symmetric cells. UNPROVEN (no step-on in 18 east-pocket runs). One observation of
  COM standing on TR-blue without warping (weak negative; decorative or conditional).
  Reach recipe (bb/wasm/gimmick_cage41-56.mjs): RED-enter, E-spur, bomb spur
  (30f-hold 0x100 @ (9,14)), climb cleared col 14, bomb (5,13)-area west... Remaining:
  place at (6,12) [COM body-blocks ~50%], clear (5,12) [virgin-soft, never P1-fired],
  bomb (5,12) [tests (4,12)], step (3,12), identify exit. COM-denial is the blocker
  (COM glues, body-blocks placements, counter-bombs with chains; multitap absent so
  no COM control: cage39 + cage56 pad1-drive test).
- East-pocket live blockers (post-settle): (4,14)/(4,13) hard; (9,13)/(3,13) 0x0c
  fireproof-hard (ate power-1 west fire and stands); (5,12) virgin-soft-or-hard;
  (7,14) open (COM stood there); row-3-east unreachable (warp cell sits in the path).

### Solids
- Stage-3 bands of 0x40 (+0x2c/0x2e sides): SOLID (3 closed-loop push runs, pen ~0).
- Staging-0x02 cells are MIXED live (some open post-settle, some live-hard:
  (5,12), (7,2)); tile id alone does not predict walkability - probe each cell.
- OPEN: s7 ring (0x46/0x4a), s7 center 0x64 (animates)/0x6a, s6 center 0x4a,
  s1 lattice 0x6c + row2/row9 dark holes (walk-up/push standard still to run).

### Engine models (all probe-proven)
- Settle: rounds start pink full-fill, thin to green sparse over ~150-250f
  post-start. NEVER move before ~f200 post-start.
- Render staging: round renderer snapshots staging lazily (~100-400f); any post-write
  bb_dbg_wram_byte READ cancels the pending refresh (dirty-flag). Protocol:
  dump-then-clear, VIDEO-ONLY after (verify by screenshot, never re-read).
- Collision is ROM-side, never staging-live: staging edits are RENDER-ONLY
  (Item 4 caveat). Custom collision needs ROM patch or shell-level trigger-warps.
- Buttons: P1 bomb = 0x100 (30f holds; 5f taps marginal-miss). 0x08 AND 0x400 both
  pause (START); S NEVER in-round. 0x01/02/04/200/1000/2000/8000 duds (or missed
  taps). Bomb needs on-cell alignment + full stop (velocity-gating).
  P1 blast power 1 (COM bombs observed power ~4: asymmetry unexplained).
- Menu/testbed: 1P+1COM (3P/4P OFF via [D,D,R,R,D,R,R,S]; pad1=0; solo refused).
  COM = P2-seat fallback (multitap absent; pad1 ignored: cage39, cage56). COM chases
  P1 globally, dodges fire, double-bombs with chains; passive ~400f, lethal ~1000f.
- Rounds reset staging from ROM (fresh pink); BATTLE 3 race; scoreboard+fade.
- Shell-level gimmicks (no ROM work): poll P1 cell via white-centroid vision
  (wram 0x2320/0x2324 are NOT xy), apply warp table in JS once wram XY is found
  (XY address open; Item 5 implementation TBD).

### Methods
- COM-tolerance <900f paths; film 10-25f; bright-log (idle ~100-200, blast
  400-2500, dead ~0-50, scoreboard ~2500). Keep frame counters exact (cage40 lost 25f).
- Vision: white-centroid lock falls back to arena-mean on bright stages; shots rule.
- Open: s7/s6/s1 singles, BLUE exit ID, G-BOMBER sprite ID, draw-state PAUSE text,
  COM bomb power/capacity, item drops (0 seen in 4 soft-clears: Item 6 seed).

## Powerups / item drops (Item 6, probe status 2026-12-13, cages 57-61)
- 10+ soft-block clears (staging-0x02: (8,14)?, (5,13), (6,13), (6,12); spawn pocket floor): ZERO item drops (0/10+). Either drop rate is low (<~25%) or drops are gated.
- Staging-0x0a: row-1 cells are LIVE-HARD (entry to (1,3) fails: E20/E60 slide south instead of entering; consistent 2 runs). Never fired (no adjacent standable cell: pocket surrounded by 04/08 hards + border + warp). Untestable with power-1 from spawn.
- Staging-0x0c: (9,13) FIREPROOF (ate power-1 west arm, stands; blocks W-from-spur). (3,13) untested.
- Staging-0x08 is MIXED: (8,14) blastable-soft (pre-bomb N25 blocked, post-b1 walked => cleared by blast); (4,14) hard (fire-stops, blocks); (10,14) standable-hard (S-escape safe x2 + stood post-blast => fireproof-standable). Tile id alone predicts nothing (same for 0x02).
- Hypothesis (unproven): drops come only from 0x0a/0x0c cells, which resist power-1 (need power-ups first - circular - or chained blasts). Battle-mode items otherwise unobserved.
- Item-4 doc revision: 0x02/0x08 both mixed soft/hard live; 0x04 pillar-hard; 0x0a row-hard; 0x0c fireproof-hard. Render art does not distinguish live state; probe each cell.

## Custom graphics (Item 7, probe-proven 2026-12-13, probes gfx_probe-gfx_mapdump)

Battle art lives in PPU VRAM/CGRAM/OAM (mode 1: BG1/BG2 4bpp, BG3 2bpp).
Shell edits via live `bb_dbg_*` exports - no wasm rebuild, no ROM patch.

- BG CHR word 0x0000 (640 tiles): stage art. Verified stage-5 ids (BG2 map):
  floor 0x08/0x0A pal 6, soft 0x02 pal 7, hard-checker 0x04 pal 7,
  border 0x20/0x22/0x24/0x26/0x28/0x40/0x42/0x44/0x60/0x62 pal 7,
  warp RED 0x46 / BLUE 0x2a pal 6, fireproof-0c art 0x0c pal 6,
  bomb 0x02/0x06 (single map cell toggles 0x502<->0x506 while armed),
  fire 0x62-0x6C (cross arms, 1 frame each side of blast).
- BG2 map word 0x4000 (32x32, arena rows 3-15 cols 0-16, scroll h8/v22).
  Map writes persist; single-word edits blink exact 8px cells (bomb proof).
- BG3 map 0x5C00 + CHR 0x5000: HUD/border art.
- OBJ CHR word 0x6000 (208 tiles): players tiles 0-7 (P1 standing = 0,2),
  bombs/fire orbs, "HURRY" text, icons. Live OAM: P1 = entries 72-73,
  COM/P2 = 64-65 (two 16x16-stacked parts each). Unused entries park x255/y224.
- CGRAM: BG pals 0-7, OBJ pals 8-15 (P1-P4 = 8-11; pal 12 = fire-white).
  RULE: game rewrites CGRAM every frame (palette anim) - costume/palette
  overrides MUST reapply after every bb_run_frame. VRAM CHR/map writes
  persist (no per-frame re-upload); game never clobbers them.
- Free CHR for brand-new art: BG words 0x2800-0x37FF (tiles 0x280-0x37F),
  OBJ from word 0x6D00 (tile 208+). Repoint any map cell at new tiles.
- No decoded-tile cache in render path (direct vram reads per line);
  PpuSetExtraObjects is exported (future: host-composed custom sprites).
- Item 6 note: battle drops nothing, so powerup art = OBJ icon tiles,
  browsed/edited visually; custom powerup BEHAVIOR still needs Item-6 work.
- In-page editor: www/bb_gfx.js + Graphics devSec (sheets, 8x8 pixel
  editor, palette editor, costumes, canvas picker, map census+repoint,
  stage packs in localStorage with JSON export/import, per-frame reapply
  via wrapped bb_run_frame). Verified: node headless proof (inverted floor
  tile repaints odd floor columns; border-bit edits land) + in-page smoke
  (sheets/census/packs/paint/picker/repoint/costume-apply all green).
