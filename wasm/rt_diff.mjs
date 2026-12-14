// rt_diff.mjs: parse BINS lines from rt3 logs, print set-diffs + ratio outliers.
import fs from "node:fs";
function parse(p) {
  const t = fs.readFileSync(p, "utf8");
  const m = t.match(/BINS ([0-9a-f: ]+)/);
  const d = {};
  if (!m) return d;
  for (const tok of m[1].trim().split(/\s+/)) {
    const [o, n] = tok.split(":");
    d[parseInt(o, 16)] = parseInt(n, 10);
  }
  return d;
}
const [,, a, b, c] = process.argv;
const A = parse(a), B = parse(b), C = parse(c); // east, west, idle
const names = ["east", "west", "idle"];
const maps = [A, B, C];
const all = new Set([...Object.keys(A), ...Object.keys(B), ...Object.keys(C)].map(Number));
const rows = [];
for (const off of [...all].sort((x, y) => x - y)) {
  rows.push([off, maps.map(m => m[off] || 0)]);
}
// 1. presence pattern
for (const [off, v] of rows) {
  const pat = v.map(x => x > 0 ? 1 : 0).join("");
  if (pat !== "111") console.log(off.toString(16) + " pat=" + pat + " n=" + v.join("/"));
}
console.log("---ratio outliers (west vs east, both>50)---");
for (const [off, v] of rows) {
  const [e, w] = v;
  if (e > 50 && w > 50) {
    const r = w / e;
    if (r > 1.5 || r < 0.67) console.log(off.toString(16) + " e=" + e + " w=" + w + " i=" + v[2]);
  }
}
console.log("---move-only hot (e+w>2000, idle=0)---");
for (const [off, v] of rows) {
  if (v[2] === 0 && v[0] + v[1] > 2000) console.log(off.toString(16) + " e=" + v[0] + " w=" + v[1]);
}
