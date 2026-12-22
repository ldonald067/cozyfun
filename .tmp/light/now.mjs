// Scratch: how much a log fire changes a stone floor, a wall and a pond beside it TODAY, by distance. Same board with and without the fire.
import { load, frame, haze, screen, redmean } from "./lib.mjs";
const s = load("now"), M = s.M, W = 120, H = 60;
for (const [name, kind] of [["Stone", M.Stone], ["Wall", M.Wall], ["Water", M.Water], ["Wood", M.Wood]]) {
  const run = (lit) => { const e = s.make(W, H, 5), p = (x, y, r, m, d = 100) => e.paint(x, y, r, m, d); for (let x = 0; x < W; x += 2) p(x, 57, 1, M.Wall); for (let y = 40; y < 56; y += 2) p(118, y, 1, M.Wall); for (let y = 44; y < 56; y++) for (const x of [36, 37]) p(x, y, 0, M.Wall); for (let x = 40; x < 116; x++) for (let y = 46; y < 55; y++) p(x, y, 0, kind); for (let t = 0; t < 40; t++) e.tick();
    if (lit) for (let x = 26; x < 34; x++) p(x, 42, 2, M.Lava, 100); return e.getCellBytes().slice(); };
  const a = run(false), b = run(true); for (let x = 24; x < 36; x++) for (let y = 36; y < 46; y++) { const o = (y * W + x) * 8; b[o] = M.Fire; b[o + 4] = 200; b[o + 2] = 5; }
  const f = (c) => { const { base } = frame(s, c, W, H, 1000), h = haze(s, c, W, H, 1000); return { base, h }; }, A = f(a), B = f(b), out = [];
  for (const d of [1, 2, 3, 5, 8, 12, 18, 26]) { let sb = 0, st = 0, n = 0; for (let y = 47; y < 52; y++) { const i = (y * W + 39 + d) * 3, px = (F, sc) => [0, 1, 2].map((k) => sc ? screen(F.base[i + k], F.h[i + k]) : F.base[i + k]); sb += redmean(px(A), px(B)); st += redmean(px(A, 1), px(B, 1)); n++; } out.push(`${d}: ${(sb / n).toFixed(0)}/${(st / n).toFixed(0)}`); }
  console.log(name.padEnd(6), "cells into the block -> change in the surface itself / with the haze:", out.join("  "));
}
