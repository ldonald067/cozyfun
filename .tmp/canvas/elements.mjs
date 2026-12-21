// Six scenes, painted alike and played by the 29 Oct build (a3f082c) and by this branch, each on its own engine.
import { side, draw, png } from "./lib.mjs";
import { resolve } from "node:path";
const sides = [["before", side("before", resolve(import.meta.dirname, "base"))], ["now", side("now2")]], W = 92, H = 46;
const floor = (p, M, y = 44) => { for (let x = 0; x < W; x += 2) p(x, y, 1, M.Wall); };
const box = (p, M, x0, x1, top) => { for (let y = top; y <= 43; y++) { p(x0, y, 0, M.Wall); p(x1, y, 0, M.Wall); } };
const block = (p, m, x0, x1, y0, y1) => { for (let x = x0; x <= x1; x += 1) for (let y = y0; y <= y1; y++) p(x, y, 0, m); };
const S = {
  water: { seed: 5, ticks: 420, paint: (p, M) => { floor(p, M); box(p, M, 2, 89, 14); block(p, M.Water, 5, 86, 26, 41); }, act: (p, M, t) => { if (t > 60) { p(26, 3, 1, M.Water, 55); if (t % 2) p(66, 3, 0, M.Water, 55); } } },
  heat: { seed: 7, ticks: 210, paint: (p, M) => { floor(p, M); block(p, M.Wood, 6, 34, 36, 41); block(p, M.Wall, 46, 47, 30, 42); block(p, M.Lava, 50, 84, 31, 41); block(p, M.Wall, 87, 88, 30, 42); }, act: (p, M, t) => { if (t < 60 || t > 150) p(12 + (t * 3) % 18, 33, 1, M.Fire, 55); } },
  liquids: { seed: 9, ticks: 500, paint: (p, M) => { floor(p, M); box(p, M, 2, 40, 16); block(p, M.Moonwater, 5, 37, 20, 41); box(p, M, 46, 89, 16); block(p, M.Water, 49, 66, 34, 41); block(p, M.Wall, 68, 68, 26, 42); block(p, M.Oil, 71, 86, 24, 41); for (let x = 50; x < 66; x += 4) p(x, 30, 0, M.Oil); } },
  solids: { seed: 3, ticks: 160, paint: (p, M) => { floor(p, M); block(p, M.Stone, 3, 21, 20, 41); block(p, M.Wood, 25, 41, 20, 41); block(p, M.Ice, 45, 60, 20, 41); block(p, M.Soil, 64, 88, 32, 41); for (let y = 22; y < 31; y += 3) p(76, y, 4, M.Sand); } },
  living: { seed: +(process.argv[2] ?? 4), ticks: 1300, paint: (p, M) => { floor(p, M); for (const x of [2, 23, 44]) block(p, M.Wood, x + 2, x + 15, 36, 41); for (const x of [10, 31, 52]) p(x, 32, 3, M.Fungus, 55); block(p, M.Wall, 68, 89, 35, 41); for (let x = 69; x <= 88; x += 2) p(x, 32, 0, M.Moss); }, act: (p, M, t) => { if (t < 900 && t % 40 === 0) p(52, 26, 0, M.Moonwater); if (t < 600 && t % 60 === 0) p(78, 22, 1, M.Water, 30); } },
  meadow: { seed: 11, ticks: 800, paint: (p, M) => { floor(p, M); for (let x = 1; x < W; x++) p(x, 39, 3, M.Soil, 55); for (let x = 5; x < W; x += 7) p(x, 34, 0, M.Seed); for (let x = 3; x < W; x += 4) p(x, 29, 1, M.Water); } },
};
export { S, sides, W, H };
const only = process.argv[3]?.split(",");
for (const [name, sc] of Object.entries(S)) { if (only && !only.includes(name)) continue;
  for (const [label, s] of sides) { const M = s.MATERIAL, e = s.createFallbackEngine(W, H, sc.seed), p = (x, y, r, m, d = 100) => e.paint(x, y, r, m, d); sc.paint(p, M);
    for (let t = 1; t <= sc.ticks; t++) { sc.act?.(p, M, t); e.tick(); }
    png(`el-${name}-${label}`, draw(s, e.getCellBytes(), W, H, 0, 0, W, H, sc.ticks * 50)); } }
