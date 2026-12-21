// Scratch: does a moonwater-fed fungus dab keep its cosmic flag, and on which cells?
import { resolve } from "node:path";
import { compileApp } from "../../scripts/compile-app.mjs";
const app = compileApp("shroom-cosmic", ["engine.ts", "materials.ts"]);
const { createFallbackEngine } = app.load("engine");
const { MATERIAL: M, CELL_FLAG, MUSHROOM_FRUIT } = app.load("materials");
const W = 96, H = 48, e = createFallbackEngine(W, H, 61), p = (x, y, r, m, d = 100) => e.paint(x, y, r, m, d);
for (let x = 0; x < 96; x += 2) p(x, 46, 1, M.Wall);
for (let x = 52; x <= 92; x++) p(x, 43, 2, M.Soil);
p(84, 37, 3, M.Fungus, 55);
for (let t = 1; t <= 3600; t++) {
  if (t < 1600 && t % 40 === 0) p(84, 30, 1, M.Moonwater);
  e.tick();
  if (t % 300 === 0) {
    const c = e.getCellBytes(); let mat = 0, cosmic = 0, surfCosmic = 0, fruit = [];
    for (let i = 0; i < W * H; i++) {
      if (c[i * 8] !== M.Fungus) continue;
      const f = c[i * 8 + 6] | (c[i * 8 + 7] << 8);
      if (f & MUSHROOM_FRUIT) { fruit.push(c[i * 8 + 1]); continue; }
      mat++; if (f & CELL_FLAG.Cosmic) { cosmic++; if (c[(i - W) * 8] === 0) surfCosmic++; }
    }
    console.log(t, "mat", mat, "cosmic", cosmic, "surface cosmic", surfCosmic, "fruit variants", [...new Set(fruit)].join(","));
  }
}
