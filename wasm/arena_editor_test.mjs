import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const ram = new Uint8Array(0x20000), vram = new Uint16Array(0x8000), hooks = [];
const base = 0x6000, tile = 0x1a0c0 + 64 + 6, wall = 0x1c180 + 128 + 6, bg = base + 4 * 32 + 3;
let round = 1, writes = 0;
const ex = {
  bb_arena_round: () => round,
  bb_dbg_wram_byte: a => ram[a],
  bb_dbg_wram_set: (a,v) => { ram[a] = v; writes++; },
  bb_dbg_bg2map: () => base,
  bb_dbg_vram_word: a => vram[a],
  bb_dbg_vram_set: (a,v) => { vram[a] = v; writes++; },
};
const ctx = {BB: {ex}, BBFrameHooks: hooks, setInterval: fn => fn()};
ctx.window = ctx;
vm.runInNewContext(fs.readFileSync(new URL('www/collision_packs.js', import.meta.url),'utf8'), ctx);
const bc = ctx.BBCollision;
function tick() { for (const hook of hooks) hook(); }
function floor() { ram[tile] = 8; ram[tile+1] = 0x18; ram[wall] = ram[wall+1] = 0; vram[bg] = 0x1808; }
function cell() { return [ram[tile], ram[wall], vram[bg]]; }
floor();
const before = bc.readArena(ex), rows = before.map(row => row.map(c => (c.tile & 255).toString(16).padStart(2,'0')));
const text = () => rows.map(row => row.join(' ')).join('\n');
assert.equal(bc.editArena({ex, round, stage: 0}, before, text()).length, 0);
assert.equal(writes, 0);
rows[1][3] = '02';
assert.equal(bc.editArena({ex, round, stage: 0}, before, text()).length, 1);
assert.deepEqual(cell(), [2, 0xc2, 0x1802]);
assert.throws(() => bc.stagePack({stage: 0,cells: []}), /local arena/);
// Model game destruction back to the exact stock floor. This must not replant the block.
floor(); round = 0; for (let i=0; i<35; i++) tick();
round = 1; for (let i=0; i<35; i++) tick();
assert.deepEqual(cell(), [8, 0, 0x1808]);
// A new round on another stage must not get this layout, even after many frames.
ram[0x1ccd] = 5; round = 2; for (let i=0; i<35; i++) tick();
assert.deepEqual(cell(), [8, 0, 0x1808]);
// Same stage next round: both are restored once.
ram[0x1ccd] = 0; round = 3; tick();
assert.deepEqual(cell(), [2, 0xc2, 0x1802]);
floor(); for (let i=0; i<35; i++) tick();
assert.deepEqual(cell(), [8, 0, 0x1808]);
bc.clearArena(); assert.equal(bc.hasLocalArena(ex), true);
round = 4; tick(); assert.equal(bc.hasLocalArena(ex), false);
assert.deepEqual(cell(), [8, 0, 0x1808]);
// Old collision-only packs still work independently.
bc.stagePack({stage: 0, cells: [{r:1,c:3,v:0xc2}]});
assert.equal(bc.reconcile(ex), 1);
assert.deepEqual(cell(), [8, 0xc2, 0x1808]);
console.log('arena layout lifecycle and collision-pack isolation passed');
