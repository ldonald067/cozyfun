// Scratch (2026-12-17): could a species-true seed pile pass for another loose material?
// Paints a mound of each with the real engine (so variants and states are what play makes),
// settles it, then compares rendered cells: the mound's mean (what the eye sums at 4 px) and
// how many seed cells sit within 30 redmean of some cell of the other material.
import { resolve } from "node:path";
import { compileApp } from "../../scripts/compile-app.mjs";
import { M } from "../../scripts/interaction-scenes.mjs";
const repo = resolve(import.meta.dirname, "../..");
const app = compileApp("heads-opt", ["rendering/materialColor.ts", "materials.ts"], { root: resolve(repo, ".tmp/heads/opt") });
const color = app.load("rendering/materialColor").colorForCell;
const { createFallbackEngine } = compileApp("heads-eng", ["engine.ts", "materials.ts"]).load("engine");
const redmean = (a, b) => { const r = (a[0] + b[0]) / 2, d = [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; return Math.sqrt((2 + r / 256) * d[0] ** 2 + 4 * d[1] ** 2 + (2 + (255 - r) / 256) * d[2] ** 2); };
const mound = (kind) => {
  const W = 40, H = 30, e = createFallbackEngine(W, H, 5);
  for (let x = 0; x < W; x++) e.paint(x, 28, 1, M.Wall, 100);
  for (let t = 0; t < 60; t++) { if (t < 30 && t % 3 === 0) e.paint(20, 6, 3, kind, 80); e.tick(); }
  for (let t = 0; t < 200; t++) e.tick();
  const cells = e.getCellBytes(), out = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 8;
    if (cells[o] !== kind) continue;
    out.push(color({ kind, variant: cells[o + 1], age: cells[o + 2] | (cells[o + 3] << 8), energy: cells[o + 4] | (cells[o + 5] << 8), flags: cells[o + 6] | (cells[o + 7] << 8), time: 0, cells, width: W, height: H, x, y }));
  }
  return out;
};
const mean = (cs) => cs.reduce((a, c) => [a[0] + c[0], a[1] + c[1], a[2] + c[2]], [0, 0, 0]).map((v) => v / cs.length);
const others = { Sand: M.Sand, Soil: M.Soil, Stone: M.Stone, Stardust: M.Stardust, Ember: M.Ember, Moss: M.Moss, Fungus: M.Fungus };
globalThis.__SEED_OPT = 0;
const base = Object.fromEntries(Object.entries(others).map(([n, k]) => [n, mound(k)]));
for (const [label, opt] of [["today", 0], ["species-true", 1], ["plain", 2]]) {
  globalThis.__SEED_OPT = opt;
  const seeds = mound(M.Seed);
  const row = Object.entries(base).map(([n, cs]) => {
    const near = seeds.filter((s) => cs.some((c) => redmean(s, c) < 30)).length / seeds.length;
    return `${n} mean ${Math.round(redmean(mean(seeds), mean(cs)))} near ${Math.round(near * 100)}%`;
  });
  console.log(label.padEnd(13), `(${seeds.length} cells)`, row.join(" | "));
}
