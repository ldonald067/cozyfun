import { readFileSync } from "node:fs";
import { compileApp } from "../../scripts/compile-app.mjs";
const app = compileApp("review-frost", ["engine.ts", "materials.ts"]);
const { MATERIAL: M, CELL_FLAG: F } = app.load("materials");
for (const seed of [3, 9]) {
  const e = app.load("engine").createFallbackEngine(220, 140, seed); e.loadCellBytes(readFileSync(".tmp/review-1221/after.bin"));
  for (let t = 0; t <= 60; t++) {
    if (t % 20 === 0) { const b = e.getCellBytes(); let n = [0, 0, 0, 0]; for (let y = 36; y <= 60; y++) for (let x = 160; x <= 191; x++) { const o = (y * 220 + x) * 8, f = b[o + 6]; if (b[o] === M.Flower) { n[x < 172 ? 0 : 1]++; if (f & F.Frozen) n[2]++; } if (b[o] === M.Ice) n[3]++; } console.log(`seed ${seed} t${t}: plain ${n[0]} cells, frosted head ${n[1]} of which frozen ${n[2]}, ice ${n[3]}`); }
    e.tick();
  }
}
