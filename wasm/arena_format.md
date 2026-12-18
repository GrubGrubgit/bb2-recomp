# BB2 battle arena format (Item 4, probe-proven 2026-12-13)

Live layout is a WRAM tile grid, verified by per-stage dumps plus a WRAM-write-to-pixels edit proof.

- Base: 0x1A0C0. 13 rows, pitch 0x40 (64). 17 cells per row, 2 bytes per cell: tile then palette.
- Second copy at 0x1B0C0 (same layout, purpose open: next-round buffer or backup). Editor writes the 0x1A0C0 copy; mirror handling TBD.
- Palette byte: 0x18 gray theme, 0x1c ice and forest themes, 0x5c right-edge column cells.
- Tile bytes (stage 0 gray theme; other themes reuse ids with their own art):
  0x22 border wall, 0x20 floor, 0x02 soft block. Other IDs, notably
  0x08/0x0a/0x0c, can be ordinary walkable variants; do not derive collision globally from their tile ID.
- Stage themes change tile art plus palette, not the encoding. All 8 stages decode with this layout.
- Local editor path: dump a ready battle round, edit ordinary cells to 20 (floor) or 02 (soft block), then apply. The diff is relative to that dump. Apply validates the whole grid and the current values of each edited cell, updates staging, collision, and BG2, and stages only explicit edits for the selected arena. Changes to other cells, including native gimmicks, are never inferred. Clear only removes persistence for future rounds.
- Open: complete tile/attribute table, 0x1B0C0 copy semantics, gimmick triggers (Item 5), spawn tables (Item 6).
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

## Powerups / item drops (Item 6, CLOSED 2026-12-14, probes item62-item79)

Battle drops EXIST, full pipeline proven on stage 5 (1P+1COM; mapdiff +
staging evidence, reads-only):

- Soft(02) + blast -> staging 0x00 + BG2 map 0x1600 (tile 0/pal 5, bomb icon w/
  orange spark on blue tile) = ITEM. No-item clear -> 0x1808/0x180c directly.
- Step on item -> staging 00->08, map 1600->1808. SILENT (OAM n=4 throughout;
  items are BG tiles). Settle-control: fresh item persists 220f+ unstepped.
- STAGING 0x00 (+map 0x1600) = item-present marker. Map idx=(r+3)*32+c.
- Stage-5 fixed: (7,14) = item 5/5 runs (bomb1 N-arm from (8,14)); (6,14) and
  (7,13) = floor variants. COM/G-BOMBER clears drop too (global; fresh item
  seen at (4,2)). (9,13)=0c fireproof, 0a row-hard, 08 mixed (map live state).
- EFFECT = EXTRA BOMB, byte 0x80f1 (remaining-count): 01->02 on collect
  (verified 6x incl. real pickups), decrements on place (02->01, 2x), forced-02
  enables simultaneous double (two bomb map words 366+398), real-pickup double
  proven with aligned starts (item79). Fire/remote/shield ruled out for this
  art (count fits all reach/double data; power-1 throughout).
- Earlier double-fizzles = alignment-straddle + COM-pin artifacts (proven
  common: pocket contested from ~f850 path-time; post-pickup mobility needs
  200f fuse-delay before return).
- Y-reg: WRAM 0x2321 (+mirror 0x2325) tracks P1 y 1:1. X open. Shell uses
  OAM-72/73 (P1) + calib (stage-5 x=55+(c-4)*17.1, y=50+(r-3)*18.8).
- Shell framework v1 (www/bb_powerups.js + Powerups devSec): stock observe
  (census/log/round-reset), custom spawn (BG map writes, Item-7 art), OAM-poll
  collect detect, verified bomb effect (0x80f1+1), candidate lab (remaining
  32 bytes). Other effect ids stay TBD. Stub-smoke + in-page inject green.
- OPEN: per-stage item census; X-reg; other-type items elsewhere; BLUE warp;
  s7/s6/s1 singles; framework live-play soak.

- Framework v2/v3 (2026-12-14, soak item107 ALL PASS): hook order direct
  (verified; raw wasm exports are NON-WRITABLE so direct never sticks) ->
  window.BBFrameHooks bus (shell runs it per frame) -> MANUAL tick
  (PUP.afterFrame). Spawn writes staging 00 + map word; game re-renders map
  from staging in ~1f (00-cells render tile-0/pal-7 = 0x1c00-ish, NOT the
  blast-painted 1600), marker persists; replant only-if-staging!=00 (no
  render race). Collect writes 08 + 1808 (single-shot; 80f1+1 exactly).
  Round change = staging diff-count >8 cells (own writes never trip);
  forceRound() for manual cases. watchStock: any vanished 00-cell (storm-hold: >8 simultaneous 00s ignored +2 scans).
  Round-persistent custom spots (refill on round change). Same-stage
  identical rounds may miss auto-detect (item108: full-round ride open).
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

## 2026-12-14 XY correction (item77/81/83/85)
- 0x2321 = P1 Y (proven, item77), 0x2320 = P1 X (provisional, item81 1px-track + item85 1:1 free-motion). Mirrors 0x2324/0x2325 (phase-dependent). Lines claiming 0x2320/0x2324 are NOT xy are SUPERSEDED.
- XY regs are READ-ONLY (item83 writes do not stick). Shell trigger-warps need engine patch (deferred); shell uses XY-poll + OAM-72/73 for detect/nav (closed-loop proven item85; mask 0x7F, bit7=status hypothesis).

## 2026-12-14 BLUE CLOSED (item100/102; supersedes "UNPROVEN" above)
- BLUE pair TR (3,12) tile 0x2a <-> BL (9,4) tile 0x2a (pal 0x18): BIDIRECTIONAL,
  both directions probe-proven with 1f reg-jump + OAM-follow + no-blast.
  FWD: reg (190,72)->(56,168) one N-step onto TR, OAM (190,64)->(56,160) ~1f
  lag, bright ~163. REV: leave W, re-enter E onto BL, reg ->(185,72), OAM
  ->(185,64), bright ~173. Exit cells: BL center (55,163), TR center (192,50).
  No fire, timer continuous, deterministic across runs. COM stuck/passive.
- Warp mechanics (both pairs): enter-triggered (not occupancy — standing 400f+
  on exit does NOT retrigger); exit immunity window exists (RED <30f; BLUE TBD
  but re-enter works after leaving); regs jump instantly (logic pos), OAM
  converges over ~1-9f (render interp). Detector: per-step |Dreg|>16 + fresh
  baseline + bright<300 + OAM-converge-2f.
- Full closed-loop east-pocket recipe in CURRENT_TASK.md (item88-102).
  Spur-south corner BANNED (deterministic no-blast killbox, item90/91).

## s6/s7 deltas (item140-161, 2026-12-14)
- s6 (5,8): virgin 02, N04 S4a W0c E0c. NEVER clearable (all 4 neighbors arm-stopping; P1-dud stage; step-on unreachable). Decorative soft. COM passive unless bomb-press (press = wake, kill +~350f).
- s7 grid rows 3+11 identical: [40,2a,08,04,02,04,02,04,08,04,02,04,02,04,08,2a,40]. Ring rows4-10 x cols5-13 closed (46/4a/4c/48 + 2e/60/4e/62 corners).
- s7 warp #3: (11,2)[2a] <-> (11,13)[02], entry-triggered both dirs, 1f (regs-lead-OAM-1f), no fire. Exit standable 800f+.
- s7 walk: 28/2a floor; ring-top row + interior + ring-bottom(4a) walkable; 04/08/0c/2e/46/60 entered somewhere; solid: 0a, (2,3)-04, (6,3)-08, center-col ((8,9)=6a proven, (5,9)=08 signature, (6,9)/(7,9) untested). staging!=collision per-cell (ROM-gated).
- 0x40=west proven on s0 too (W120 dx=-32); s0 col-1 collision-walled despite staging-floor.
- Regs: rx=OAMx, ry=OAMy+8.


### Shell-editable physics position + custom warps (EDIT-2, 2026-12-18)
- P1 physics position is WRAM-writable (probe edit2pos3/4, build 0452c473):
  0x8010 = physX (OAMx+8), 0x8018 = physY (OAMy+24). Writes teleport
  persistently; walking resumes coherently. Display regs 0x2320/0x2321 and
  copies 0x8082/0x8084 are derived (write = no effect / 1-frame glitch).
- Stock warp entry is ROM-cell-hardcoded (edit2probe A/B/C): erasing live
  0x46/0x2a tiles does not stop stock warps; placing 0x46 tiles on ROM-normal
  cells never triggers. Exit selection is live-tile sensitive (B exited at
  TR (3,12) instead of BR (9,12) when all warp tiles were erased).
- Writing physics onto a stock warp exit cell RE-TRIGGERS the ROM warp to its
  pair (edit2pos4: BR write landed player at TL entry area). Stock warp cells
  must be reserved in any custom-warp editor.
- Stock RED delta measured: entry phys (56,80) -> exit (193,176), dy=96
  (6 rows x 16px pitch). Shell custom-warp mechanism proven (edit2warp):
  zone-detect on physics vs cell center (16c+16, 16r+32), |dx|<=24, |dy|<=16,
  write partner center, 45f immunity -> exact landing, walk-off coherent,
  no bounce. Shipped editor: src/bb_gimmicks.js (P1 only; other seats'
  physics fields unmapped).

## Per-arena gimmick census (EDIT-2 v2 2026-12-18 + corrections v3 + v4 10-arena fix; probes gimcensus.mjs/gimslide.mjs/gimice*.mjs/gimkick*.mjs/gimlava*.mjs/gimgrow*.mjs/gimconv*.mjs/gimush*.mjs/gimwarp8*.mjs/gimstage89.mjs/gimmenu9.mjs)
Wall-table exotic codes per stage (BASE_TABLES s0-9): s0 none; s1 0007/0008/0049;
s2 none; s3 000e; s4 0014; s5 0050; s6 000f; s7 0012-001e; s8 003c/003d/003e/003f
(corner pockets only, all other s8 cells standard codes); s9 none (mushroom
regrowth is ROM soft-block behavior, not wall codes). Teleport-on probes
(physics-write onto cell, 45-60f idle) classify solid (ejects) vs open (stays);
walk-in probes block vs enter. Wall CODE alone does not dictate behavior
(s6 000f: solid at (6,8) tile4a, open at (6,3)/(6,13) tile2c) - collision is
per-cell ROM-gated.
- Arena 1 (s0): no gimmick.
- Arena 2 (s1) forest lattice: tile6c/6e wall0008 SOLID at (4,4)(4,8)(4,12)
  (8,4)(8,8)(8,12)(5,6)(7,7); tile2e wall0049 SOLID caps at (3,4)(3,8)(3,12)
  (9,4)(9,8)(9,12); floor variant wall0007.
- Arena 3 (s2) ice diamond: NO exotic codes. SLIPPERY BOMBS (correction
  2026-12-18, gimkick2-5): kicked bombs slide far across the ice and detonate
  on fuse at the far cell (bomb BG2 word vanishes at kick contact = sliding
  bomb renders as object). Players do NOT momentum-slide (gimice/gimslide:
  release-coast 0px on 08/0a/0c cells at speed 1, edge-release 0 at speed 3,
  instant reversal; s0 control identical). Layout: sparse central soft
  diamond (20 softs), 80 open cells, dense pillars.
- Arena 4 (s3) band enclosure: wall000e rectangle SOLID (rows3/9 cols5-11
  tile40, corners 2c, cols4/12 rows4-8 tile2e). Teleport-stays on band cell;
  walk-in blocked (prior push probes). LAVA (correction, gimlava-gimlava13):
  a bomb detonated ON a band cell ignites the WHOLE enclosure (~25f fire
  phase, wall0001 on band cells incl. matching opposite band); occupants in
  the fire window die; bombs on band cells detonate; powerups on bands are
  destroyed (user-reported, consistent with flame). After the first ignition
  every band cell is permanently SCORCHED: staging pal bit3 clears (top
  rows 0c->04, bottom cc->c4; BG2 word pal likewise). NO timed/periodic
  activation (5400f timeline + full-round stands: zero changes; bomb-triggered
  only, user-confirmed). Shell replication proven: wall0001 write detonates a
  bomb on the cell within 5f; WALKING INTO a wall0001 cell kills (also with
  full fire combo staging6c/05+BG2 056c; also intra-zone walking); standing
  (teleport) inside does not kill. Editor v3 lava zones write wall0001
  (+optional combo art) on bomb/timer trigger, restore saved words after
  burn, optionally scorch pal bit3 / eject P1.
- Arena 5 (s4) pit cells: tile20 wall0014 at (1,8)(3,12)(5,10)(7,10)(9,12).
  (1,8) walk-blocked from west + teleport-ejects; enclosed (3,12) teleport-stays.
- Arena 6 (s5): warp pairs wall0050 (see above).
- Arena 7 (s6) center block: wall000f - tile4a@(6,8) SOLID (walk-blocked from
  south, teleport-ejects to (7,8)); tile2c@(6,3)(6,13) OPEN (walked through).
  Sole soft (5,8) decorative-enclosed.
- Arena 8 (s7) ring CONVEYOR: tiles46/4a/4c/48/2e/60 wall0017-001e ring
  enclosure + center tile64 wall0012@(5,8) + tile6a wall0013@(7,8) SOLID
  (teleport-ejects); south warp pair row10 col1 tile2a <-> col12 tile02
  ROM-cell triggered. CONVEYOR BELT (gimconv/gimconv2/gimconv3, user
  correction): standing on ring cells carries P1 clockwise around the
  loop (top row east, right column south, bottom row west, left column
  north) adding ~0.57px/f at speed 1 (hold-east on top row 150->224px/60f
  vs hold-west 149->108px/60f); interior floor (4,7) is NOT carried.
  Bombs placed on the belt are carried too (placed (3,8), no BG2 bomb
  word while riding as object, detonated centered (3,12) on fuse; fire
  (3,12)(4,12)(5,12)(6,12)(2,12)). Exact-corner teleports stick and the
  left column drifts south then exits west (quirks). Earlier regrowth
  negatives on THIS stage (gimgrow8-12/gimgrow14) stand for s7 only -
  regrowth is Arena 10.
- Arena 9 (s8) brick maze: dense blue-brick maze; ROM collision differs
  from drawn art in places (gimwarp8/gimwarp8b/gimwarp8c). Exotic corner
  pockets: (1,2) t6e/w003d and (11,2) t62/w003e OPEN (walks traverse);
  (1,14) t6c/w003f and (11,14) t68/w003c ROM-solid (teleport ejects west,
  walk-in blocked). Several drawn-OPEN pockets are ROM-solid: (1,4) t0a,
  (1,8) t0a, (2,2)/(3,2) t08, (3,11)/(5,11) t0c, (11,4) t08 - walk-ins
  blocked ((1,4) from west, (2,2) from north, (11,4) from west proven);
  teleporting in triggers the ROM southward eject slide at ~1px/f to a
  ROM-open cell: (1,8)->(7,8) settles f89, (3,8)->(7,8); (1,4) still
  sliding at f320 (end (8,4), decelerating); row-11 cells (11,4)/(11,8)
  eject north-wrap to row 2 of the same column. Conversely drawn-SOFT
  cells (1,7) t02 and (7,8) t02 are ROM-open pockets (teleport-stays);
  (1,3) t0a is genuinely open. Drifts SETTLE at open cells (unlike the
  looping s7 conveyor) => no conveyor; no warp pair found. Gimmick =
  maze with hidden ROM-vs-art collision mismatches as far as proven.
- Arena 10 (s9) mushroom forest REGROWTH: mushroom softs tile02 pal1c
  wall00c2, rock pillars tile04 pal18, green floor; no exotic codes.
  Blasted mushroom becomes an item (t2/16 w0044, BG2 settling to 1602).
  REGROWTH REQUIRES COLLECTION (gimush5: uncollected item persisted a
  full 2400f watch unchanged); after wiggle-collection (rng2 = FireUp
  here) the cell regrows through brief sprout frames (tile c2/c4/c6
  pal1c with wall00c2 already restored) to the full mushroom
  (t2/1c w00c2 bg2 1c02) - wall restored ~110-130f after post-collect
  watch start in gimush5/gimush6 (+120f full in gimush6; one gimush4
  run sprouted at ~+400f). Bomb recipe: pressCentered stance (3,7)
  drops the bomb in pocket (3,8) (bg2 0504, wall0043); detonation
  clears mushroom (3,9) to item on the fuse (~115f detect).
Editor (shipped src/bb_gimmicks.js v4): 10-arena census panel + live scan;
custom bidirectional warp pairs + one-way trigger zones (any arena);
gimmick-cell placer (wall code + staging tile + BG2 write, round-persistent
via collision pack merge + round-change tile reapply) with optional regrow
frames (cell rewritten tile+wall+BG2 after blast-clear delay; stock Arena 10
mushroom regrowth is ROM behavior requiring collection, editor regrow cells
recreate the pattern anywhere); lava zones (rectangles igniting on bomb
detonation on/adjacent and/or timer: wall0001 writes kill walk-in/detonate
bombs, optional flame art 6c/05+BG2 056c, saved-word restore, optional
pal-bit3 scorch and P1 eject); conveyor zones (rectangles carrying P1:
clockwise-loop edge following like the stock Arena 8 ring, or fixed
direction, at fractional px/f accumulated into physics writes; native
bombs on custom belts are not moved - the shell cannot move the bomb
object; stock Arena 8 bombs ride natively). Custom mechanisms need the
gimmicks-enabled toggle; placed cells always apply. P1 only. Persistence
bbGimmicks.v4 (v1-v3 migrate).
