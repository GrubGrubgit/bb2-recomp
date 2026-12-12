
unsigned bb_dbg_bgmode(void) { if (!g_ppu) return 99; return PPU_mode(g_ppu); }
unsigned bb_dbg_bg1map(void) { if (!g_ppu) return 99; return PPU_bgTilemapAdr(g_ppu, 0); }
unsigned bb_dbg_bg1chr(void) { if (!g_ppu) return 99; return PPU_bgTileAdr(g_ppu, 0); }
unsigned bb_dbg_bg2map(void) { if (!g_ppu) return 99; return PPU_bgTilemapAdr(g_ppu, 1); }
unsigned bb_dbg_bg2chr(void) { if (!g_ppu) return 99; return PPU_bgTileAdr(g_ppu, 1); }
