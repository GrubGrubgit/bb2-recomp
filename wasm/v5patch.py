
import io
p = "/data/data/com.termux/files/home/storage/AiAgent/bb/wasm/bb_menu.c"
s = io.open(p, encoding="utf-8").read()
orig = s
def rep(old, new):
    global s
    assert s.count(old) == 1, "count=%d for %r" % (s.count(old), old[:60])
    s = s.replace(old, new)
rep("static unsigned applyWait, lastC02, stableN, roundLive;",
    "static unsigned applyWait, lastC02, stableN, roundLive;\nstatic unsigned timerSeen, sudWait;")
rep("cntV = 1u; blkV = 0u; itmV = 1u; sudV = 0u; sqzStage = 0u;\n  glyphs_done = 0;",
    "cntV = 1u; blkV = 0u; itmV = 1u; sudV = 0u; sqzStage = 0u; timerSeen = 0u; sudWait = 0u;\n  glyphs_done = 0;")
rep("comV = 4u; timeV = 1u; batV = 2u; cntV = 1u; blkV = 0u; itmV = 1u; sudV = 0u; sqzStage = 0u; gbV = 1u;",
    "comV = 4u; timeV = 1u; batV = 2u; cntV = 1u; blkV = 0u; itmV = 1u; sudV = 0u; sqzStage = 0u; timerSeen = 0u; sudWait = 0u; gbV = 1u;")
rep("ram_set(st, 0x04u);\n  ram_set(st + (ST_MIRR - ST_BASE), 0x04u);",
    "ram_set(st, 0x02u);\n  ram_set(st + (ST_MIRR - ST_BASE), 0x02u);")
rep("""static void sudden_tick(void) {
  unsigned t;
  if (sudV == 0u || !roundLive) return;
  t = ram_get(W_T12) | ((unsigned)ram_get(W_T12 + 1u) << 8);
  if (t != 0u) return;
  if (sqzStage > 3u) { ram_set(W_T12, 1u); return; }
  ram_set(W_T12, 4u);
  squeeze_ring(sqzStage);
  sqzStage++;
}""",
"""static void sudden_tick(void) {
  unsigned t;
  if (sudV == 0u || !roundLive) return;
  if (timeV == 4u) {
    if (sqzStage > 3u) return;
    if (++sudWait < 1800u) return;
    sudWait = 0u;
    squeeze_ring(sqzStage);
    sqzStage++;
    return;
  }
  t = ram_get(W_T12) | ((unsigned)ram_get(W_T12 + 1u) << 8);
  if (t != 0u) { timerSeen = 1u; return; }
  if (!timerSeen) return;
  if (sqzStage > 3u) return;
  ram_set(W_T12, 4u);
  squeeze_ring(sqzStage);
  sqzStage++;
}""")
rep("    if (live < 6u) { oamLow = 1u; topTick = 0u; sqzStage = 0u; }",
    "    if (live < 6u) { oamLow = 1u; topTick = 0u; sqzStage = 0u; timerSeen = 0u; sudWait = 0u; }")
rep("    gateArmed = 1u; topTick = 0u; oamLow = 0u;",
    "    gateArmed = 1u; topTick = 0u; oamLow = 0u; timerSeen = 0u; sudWait = 0u;")
assert s != orig
io.open(p, "w", encoding="utf-8").write(s)
print("v5 patched ok")
