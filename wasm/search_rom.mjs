// search_rom.mjs: find byte patterns in the BB2 ROM, print file offsets.
import fs from "node:fs";
const romPath = process.argv[2];
const rom = fs.readFileSync(romPath);
const pats = {
  STA_dp36: [0x85, 0x36],
  INC_dp36: [0xe6, 0x36],
  DEC_dp36: [0xc6, 0x36],
  STZ_dp36: [0x64, 0x36],
  TSB_dp36: [0x04, 0x36],
  TRB_dp36: [0x14, 0x36],
  STA_abs0036: [0x8d, 0x36, 0x00],
  STZ_abs0036_lo: [0x9c, 0x36, 0x00],
  STA_long0036: [0x8f, 0x36, 0x00, 0x00],
  STZ_long0036: [0x9c, 0x36, 0x00, 0x00],
  JSL_CC0170: [0x22, 0x70, 0x01, 0xcc],
  JSR_0170: [0x20, 0x70, 0x01],
  STA_4200_abs: [0x8d, 0x00, 0x42],
  STA_4200_long: [0x8f, 0x00, 0x42, 0x00],
  WAI: [0xcb],
};
function hex(n, w) { return n.toString(16).padStart(w, "0"); }
for (const [name, p] of Object.entries(pats)) {
  const hits = [];
  outer: for (let i = 0; i + p.length <= rom.length; i++) {
    for (let j = 0; j < p.length; j++) if (rom[i + j] !== p[j]) continue outer;
    hits.push(i);
    if (hits.length >= 60) { hits.push(-1); break; }
  }
  console.log(name + " n=" + hits.length + (hits[hits.length-1]===-1?" (truncated)":"") + " " + hits.filter(h=>h>=0).slice(0,40).map(h=>"0x"+hex(h,6)).join(" "));
}
// show context around first few STA_dp36 hits
function ctx(off, before, after) {
  const s = Math.max(0, off - before), e = Math.min(rom.length, off + after);
  let o = "0x" + hex(off, 6) + ":";
  for (let i = s; i < e; i++) o += (i === off ? "[" : " ") + hex(rom[i], 2) + (i === off + 1 ? "]" : "");
  console.log(o);
}
console.log("---contexts---");
