// Which seeds of the parity mushroom scene witness everything, a cone risen from a plain cell included.
import { compileApp } from "../../scripts/compile-app.mjs";
const app = compileApp("bluecone-ps", ["engine.ts", "materials.ts"]), { createFallbackEngine, MUSHROOM_SHAPES } = app.load("engine"), { MATERIAL: M, CELL_FLAG: F, MUSHROOM_FRUIT: FR, MUSHROOM_BASE: BA } = app.load("materials");
const w = 96, h = 48;
for (let seed = 60; seed < 76; seed++) {
  const e = createFallbackEngine(w, h, seed), p = (x, y, r, m, d = 100) => e.paint(x, y, r, m, d);
  for (let x = 0; x < 96; x += 2) p(x, 46, 1, M.Wall); for (let x = 4; x <= 40; x++) for (let y = 40; y <= 43; y++) p(x, y, 0, M.Wood); p(12, 36, 4, M.Fungus, 55); for (let x = 52; x <= 92; x++) p(x, 43, 2, M.Soil); p(64, 37, 4, M.Fungus, 55); p(84, 37, 3, M.Fungus, 55);
  let lastF = new Set(), lastC = new Set(), whole = 0, plain = 0, crumbled = 0; const designs = new Set();
  for (let t = 1; t <= 3600; t++) { if (t < 1600 && t % 40 === 0) p(84, 30, 1, M.Moonwater); e.tick(); const c = e.getCellBytes(), f = (i) => c[i * 8 + 6] | (c[i * 8 + 7] << 8), fr = new Set(), ch = new Set();
    for (let i = 0; i < w * h; i++) { if (c[i * 8] !== M.Fungus) continue; if (f(i) & F.Cosmic) ch.add(i); if (!(f(i) & FR)) continue; fr.add(i); if (!(f(i) & BA)) continue; const v = c[i * 8 + 1]; designs.add(v); if (v === 5 && !lastF.has(i) && !lastC.has(i + w)) plain++; if (MUSHROOM_SHAPES[v].every(([dx, dy]) => c[(i + dy * w + dx) * 8] === M.Fungus && f(i + dy * w + dx) & FR)) whole++; }
    for (const i of lastF) if (!fr.has(i) && c[i * 8] === M.Soil) crumbled++; lastF = fr; lastC = ch; }
  console.log(seed, "designs", [...designs].sort().join(","), "cones on a plain cell", plain, "whole ticks", whole, "crumbled", crumbled);
}
