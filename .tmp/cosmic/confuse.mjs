// Scratch: is the new dust mistakable? In play, each stardust cell's distance to the nearest look of each neighbour, today and now. Also frame cost of the streaks.
import { resolve } from "node:path"; import { compileApp } from "../../scripts/compile-app.mjs"; import { redmeanDistance as d } from "../../scripts/redmean.mjs";
const repo = resolve(import.meta.dirname, "../.."), W = 60, H = 50;
for (const [n, root] of [["today", resolve(repo, ".tmp/cosmic/base")], ["build", repo]]) {
  const a = compileApp(`cosmic-conf-${n}`, ["engine.ts", "materials.ts", "rendering/materialColor.ts"], { root }), M = a.load("materials").MATERIAL, colour = a.load("rendering/materialColor").colorForCell, mean = {}, all = {};
  for (const k of ["Stardust", "Moonwater", "Fungus", "Ice", "Water", "Sand", "Glass", "Pollen", "Moss"]) {
    const e = a.load("engine").createFallbackEngine(W, H, 3), cols = []; for (let x = 0; x < W; x += 2) e.paint(x, 47, 1, k === "Fungus" ? M.Wood : M.Wall, 100); for (let y = 30; y < 47; y++) { e.paint(18, y, 0, M.Wall, 100); e.paint(42, y, 0, M.Wall, 100); }
    for (let t = 0; t < 60; t++) { if (t < 40 && t % 4 === 0) e.paint(30, k === "Stardust" ? 10 : 40, 4, M[k], 55); e.tick(); if (t < 40 || t % 6) continue; const c = e.getCellBytes(); for (let i = 0; i < W * H; i++) { const o = i * 8; if (c[o] === M[k]) cols.push(colour({ kind: c[o], variant: c[o + 1], age: c[o + 2] | (c[o + 3] << 8), energy: c[o + 4] | (c[o + 5] << 8), flags: c[o + 6] | (c[o + 7] << 8), time: t * 50, cells: c, width: W, height: H, x: i % W, y: (i / W) | 0 })); } }
    all[k] = cols; mean[k] = [0, 1, 2].map((i) => Math.round(cols.reduce((s, c) => s + c[i], 0) / Math.max(1, cols.length)));
  }
  console.log(n, "stardust mean", mean.Stardust.join(), Object.keys(all).filter((k) => k !== "Stardust" && all[k].length).map((k) => { const near = all.Stardust.map((c) => Math.min(...all[k].filter((_, i) => i % 3 === 0).map((q) => d(c, q)))).sort((p, q) => p - q); return `${k}: means ${Math.round(d(mean.Stardust, mean[k]))}, cells within 45 ${Math.round(100 * near.filter((v) => v < 45).length / near.length)}%`; }).join(" | "));
}
