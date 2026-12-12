// WRAM diff: base vs base2 (volatile), then each mode vs base minus volatile.
import fs from "node:fs";
import path from "node:path";
const dir = process.argv[2] || ".";
const load = (n) => fs.readFileSync(path.join(dir, n));
const base = load("wram_base.bin");
const base2 = load("wram_base2.bin");
const N = base.length;
const vol = new Set();
for (let i = 0; i < N; i++) if (base[i] !== base2[i]) vol.add(i);
console.log("total=" + N + " volatile(base-vs-base2)=" + vol.size);
const show = (name) => {
  const m = load(name);
  const diffs = [];
  for (let i = 0; i < N; i++) {
    if (vol.has(i)) continue;
    if (base[i] !== m[i]) diffs.push([i, base[i], m[i]]);
  }
  console.log("--- " + name + " nonvolatile diffs=" + diffs.length);
  for (const [a, b, c] of diffs.slice(0, 40)) {
    console.log("  " + a.toString(16).padStart(5, "0") + " base=" + b + " mode=" + c);
  }
};
for (const n of ["wram_r0.bin", "wram_d1r.bin", "wram_d2r.bin", "wram_d3r.bin"]) show(n);
