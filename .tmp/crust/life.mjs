// Scratch: what fresh crust the game makes when lava meets water: how many cells, how long the scorch mark lasts, and what else is ever young scorched stone.
import { compileApp } from "../../scripts/compile-app.mjs";
const a = compileApp("crust-life", ["engine.ts", "materials.ts"]), { MATERIAL: M, CELL_FLAG: F } = a.load("materials"), make = a.load("engine").createFallbackEngine;
const u = (c, o) => c[o] | (c[o + 1] << 8), W = 150, H = 84;
const block = (p, m, x0, x1, y0, y1) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) p(x, y, 0, m); };
const S = {
  pourLavaIntoPond: { warm: 120, paint: (p) => { block(p, M.Wall, 20, 130, 80, 83); block(p, M.Wall, 20, 23, 50, 79); block(p, M.Wall, 127, 130, 50, 79); block(p, M.Water, 24, 126, 60, 79); }, act: (p, t) => { if (t < 60) p(70, 30, 4, M.Lava, 55); } },
  pourWaterOnLava: { warm: 200, paint: (p) => { block(p, M.Wall, 20, 130, 80, 83); block(p, M.Wall, 20, 23, 50, 79); block(p, M.Wall, 127, 130, 50, 79); block(p, M.Lava, 24, 126, 68, 79); }, act: (p, t) => { if (t < 60) p(70, 30, 4, M.Water, 55); } },
  lavaRunsToPond: { warm: 60, paint: (p) => { for (let i = 0; i < 60; i++) block(p, M.Wall, 20 + i, 20 + i, 40 + (i >> 1), 44 + (i >> 1)); block(p, M.Wall, 78, 81, 68, 83); block(p, M.Wall, 78, 140, 81, 83); block(p, M.Wall, 137, 140, 60, 83); block(p, M.Water, 82, 136, 70, 80); }, act: (p, t) => { if (t < 100) p(30, 30, 3, M.Lava, 55); } },
  dripWater: { warm: 200, paint: (p) => { block(p, M.Wall, 20, 130, 80, 83); block(p, M.Wall, 20, 23, 50, 79); block(p, M.Wall, 127, 130, 50, 79); block(p, M.Lava, 24, 126, 68, 79); }, act: (p, t) => { if (t % 20 === 0) p(40 + (t * 3) % 70, 20, 1, M.Water, 55); } },
  moonOnLava: { warm: 200, paint: (p) => { block(p, M.Wall, 20, 130, 80, 83); block(p, M.Wall, 20, 23, 50, 79); block(p, M.Wall, 127, 130, 50, 79); block(p, M.Lava, 24, 126, 68, 79); }, act: (p, t) => { if (t < 60) p(70, 30, 4, M.Moonwater, 55); } },
  stoneByFire: { warm: 1, paint: (p) => { block(p, M.Wall, 20, 130, 80, 83); block(p, M.Stone, 40, 60, 60, 79); block(p, M.Wood, 61, 80, 70, 79); block(p, M.Fire, 61, 80, 60, 69); block(p, M.Lava, 90, 100, 70, 79); block(p, M.Stone, 101, 110, 70, 79); }, act: () => {} },
};
for (const [n, sc] of Object.entries(S)) for (const seed of [7]) {
  const e = make(W, H, seed), p = (x, y, r, m, d = 100) => e.paint(x, y, r, m, d); sc.paint(p); for (let t = 0; t < sc.warm; t++) e.tick();
  const rows = [], born = new Map(); let prev = e.getCellBytes().slice(), births = 0, plain = 0;
  for (let t = 0; t < 400; t++) { sc.act(p, t); e.tick(); const c = e.getCellBytes(); let y20 = 0, y60 = 0, st = 0, touchW = 0, lv = 0;
    for (let i = 0; i < W * H; i++) { const o = i * 8; if (c[o] === M.Lava) lv++; if (c[o] !== M.Stone) continue; st++; const age = u(c, o + 2), f = u(c, o + 6); if (age <= 1 && prev[o] !== M.Stone) { if (f & F.Scorched) births++; else plain++; } if (f & F.Scorched) { if (age < 20) y20++; if (age < 60) y60++; } }
    prev = c.slice(); if (t % 40 === 20) rows.push(`t${t}: <1s ${y20} <3s ${y60} stone ${st} lava ${lv}`); }
  console.log(`${n}: scorched born ${births}, plain born ${plain}\n   ` + rows.join("\n   "));
}
