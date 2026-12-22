// Scratch: what the streaks cost a frame on a full 220x140 board, and the whole frame today against now.
import { resolve } from "node:path"; import { compileApp } from "../../scripts/compile-app.mjs";
const repo = resolve(import.meta.dirname, "../.."), W = 220, H = 140, F = ["engine.ts", "materials.ts", "rendering/materialColor.ts"];
const now = compileApp("cosmic-cost-now", [...F, "rendering/wakes.ts"], { root: repo }), was = compileApp("cosmic-cost-was", F, { root: resolve(repo, ".tmp/cosmic/base") }), M = now.load("materials").MATERIAL, K = now.load("rendering/wakes");
const med = (f) => { const t = []; for (let i = 0; i < 60; i++) { const a = performance.now(); f(i * 16); t.push(performance.now() - a); } return t.sort((a, b) => a - b)[30].toFixed(2); };
for (const [name, k, step] of [["200 meteors falling", M.Meteor, 13], ["a board packed with meteors", M.Meteor, 1], ["a board of stardust", M.Stardust, 1]]) {
  const e = now.load("engine").createFallbackEngine(W, H, 1); for (let y = 6; y < 130; y += step) for (let x = 2; x < W; x += step) e.paint(x, y, 1, k, step === 1 ? 55 : 12); for (let i = 0; i < 6; i++) e.tick(); const c = e.getCellBytes().slice(); let n = 0; for (let i = 0; i < W * H; i++) if (K.leavesWake(c[i * 8], c[i * 8 + 4])) n++;
  const cells = (R) => (time) => { for (let i = 0; i < W * H; i++) { const o = i * 8; R.colorForCell({ kind: c[o], variant: c[o + 1], age: c[o + 2] | (c[o + 3] << 8), energy: c[o + 4] | (c[o + 5] << 8), flags: c[o + 6] | (c[o + 7] << 8), time, cells: c, width: W, height: H, x: i % W, y: (i / W) | 0 }); } };
  console.log(name, `(${n} lights): streaks ${med((time) => { for (let i = 0; i < W * H; i++) if (K.leavesWake(c[i * 8], c[i * 8 + 4])) K.drawWake(c, W, H, i % W, (i / W) | 0, time, () => {}); })} ms, cells today ${med(cells(was.load("rendering/materialColor")))} ms, now ${med(cells(now.load("rendering/materialColor")))} ms`);
}
