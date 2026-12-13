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