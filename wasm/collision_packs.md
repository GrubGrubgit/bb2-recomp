# BB2 collision packs (WRAM wall table)

Target: WRAM word table at flat offset `0x1C180` (115072), 13 rows, stride `0x80`
bytes (64 words), 17 used columns per row (words 0-16), rest `0x00C5` fill.
Read live by the wall check (`LDA LONG $7FC000,X` at `C0:C017`, called via
`C0:BFE2` from per-direction routines `C0:B8xx-B9xx` N / `C0:AExx-AFxx`+`C0:BBxx`
E / etc.). Proven headless (probes 14-17): zeroing wall words opens movement,
writing `00C2` into floor blocks it. Table is static per round (no reloader;
probe15: patch persists 120f+), rebuilt at round load — (re)apply packs after
round entry / on round change.

Second table at `0x1D180` (same 13x17 layout): same maze but every `0x00C2`
is `0x0000` (checker/border/warp/floor identical). Packs IGNORE it by design —
never read, never written. Evidence (probes 23/26/27/28): sole reader
`C0:433D` (4 reads/frame, tile-indexed, all phases); zeroing the whole maze
changes nothing (N-push still blocked by 0x1C stock; bomb blast pattern
byte-identical to 0x1D-stock run; game never rewrites it); 0x1D-solid implies
0x1C-solid at the same cell, so it can never block where 0x1C passes.
Whatever it does keeps working as stock in custom arenas.

Value semantics (probe17 matrix, row 0 north-push):
- `0x0000` OPEN (floor-equivalent; pass-through to y=8).
- `0x0050` OPEN-special (walkable; warp/special cells use it; pass-through).
- `0x00C2` SOLID (hard wall; blocks, flicker 40<->24).
- `0x00C5` SOLID (checker/default fill; blocks).
- `0x00C6` SOLID (border; blocks).
- Untouched fill is `0x00C5` (safe-solid default outside the 13x17).

Pack format (JSON, `kind: "collision-pack"`):
```json
{
  "game": "bb2-recomp",
  "kind": "collision-pack",
  "stage": 5,
  "table": {"base": 115072, "stride": 128, "rows": 13, "cols": 17},
  "cells": [{"r": 0, "c": 4, "v": 0}, {"r": 2, "c": 5, "v": 194}],
  "notes": "open north border col 4; wall floor (2,5)"
}
```
- `base`/`stride` in BYTES (0x1C180 = 115072, stride 0x80 = 128). `v` is the
  16-bit wall word (number or hex string). Deltas only; base tables per stage
  live in `wall_sN.txt` (probe18 dumps).
- Recommended: custom floors `0`, custom walls `0x00C2`.

Apply (post-round-entry, reapply on round change):
```js
var T = pack.table;
pack.cells.forEach(function (cell) {
  var a = T.base + cell.r * T.stride + cell.c * 2, v = cell.v | 0;
  ex.bb_dbg_wram_set(a, v & 255);
  ex.bb_dbg_wram_set(a + 1, (v >> 8) & 255);
});
```
See `www/collision_packs.js` (`BBCollision.applyPack` / `readStage`).
