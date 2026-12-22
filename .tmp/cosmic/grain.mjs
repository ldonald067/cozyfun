// What does a stardust grain keep? Variant spread in a painted dab, how often settled grains change column, and today vs build flicker.
import { resolve } from "node:path"; import { compileApp } from "../../scripts/compile-app.mjs"; import { redmeanDistance as d } from "../../scripts/redmean.mjs";
const repo = resolve(import.meta.dirname, "../.."), F = ["engine.ts", "materials.ts", "rendering/materialColor.ts"], S = [["today", resolve(repo, ".tmp/cosmic/base")], ["build", repo]].map(([n, root]) => { const a = compileApp(`cosmic-grain-${n}`, F, { root }); return [n, a.load("engine"), a.load("materials").MATERIAL, a.load("rendering/materialColor").colorForCell]; });
const W = 60, H = 60;
for (const phase of ["falling", "settled"]) for (const [n, E, M, colour] of S) {
  let flick = [], near = [], vis = 0, tick = [], lum = [];
  const vs = new Set();
  for (let seed = 1; seed <= 4; seed++) {
    const e = E.createFallbackEngine(W, H, seed); for (let x = 0; x < W; x += 2) e.paint(x, 58, 1, M.Wall, 100);
    for (let t = 0; t < (phase === "falling" ? 40 : 260); t++) { if (t < 30 && t % 2 === 0) e.paint(30, 10, 4, M.Stardust, 55); e.tick(); }
    const shot = (time) => { const c = e.getCellBytes(), o = new Map(); for (let i = 0; i < W * H; i++) if (c[i * 8] === M.Stardust) { const q = i * 8; vs.add(c[q + 1]); o.set(i, colour({ kind: c[q], variant: c[q + 1], age: c[q + 2] | (c[q + 3] << 8), energy: c[q + 4] | (c[q + 5] << 8), flags: c[q + 6] | (c[q + 7] << 8), time, cells: c, width: W, height: H, x: i % W, y: (i / W) | 0 })); } return o; };
    const a = shot(5000), b = shot(5050); for (const [i, p] of a) { flick.push(d(p, b.get(i))); if (a.has(i + 1)) near.push(d(p, a.get(i + 1))); lum.push(0.3 * p[0] + 0.59 * p[1] + 0.11 * p[2]); }
    e.tick(); const c = shot(5050); for (const [i, p] of a) { const to = phase === "falling" ? (c.has(i + W) && !c.has(i) ? c.get(i + W) : c.get(i)) : c.get(i); if (to) tick.push(d(p, to)); }
  }
  near.sort((p, q) => p - q); lum.sort((p, q) => p - q);
  console.log(phase, n, `cells ${flick.length}, variants ${[...vs].sort((a, b) => a - b).join(",").slice(0, 60)}, frame flips ${(100 * flick.filter((v) => v > 45).length / flick.length).toFixed(1)}%, after a tick ${(100 * tick.filter((v) => v > 45).length / tick.length).toFixed(1)}%, neighbours ${near[near.length >> 1] | 0}, median light ${lum[lum.length >> 1] | 0}`);
}
