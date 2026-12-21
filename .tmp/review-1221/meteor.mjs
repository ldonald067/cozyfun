// What becomes of a painted meteor: each brush size, app density, one click from the top of a 140-high board.
import { compileApp } from "../../scripts/compile-app.mjs";
const app = compileApp("review-meteor", ["engine.ts", "materials.ts"]);
const { createFallbackEngine } = app.load("engine"), { MATERIAL: M } = app.load("materials");
const W = 80, H = 140, FLOOR = 134;
for (const r of [1, 2, 4, 6]) {
  let painted = 0, tick2 = 0, landed = 0, airDust = 0, stone = 0, lastAir = [];
  const N = 16;
  for (let seed = 1; seed <= N; seed++) {
    const e = createFallbackEngine(W, H, seed); for (let x = 0; x < W; x += 2) e.paint(x, 138, 2, M.Soil, 100);
    e.paint(40, 12, r, M.Meteor, 55);
    const count = (k, y0, y1) => { const c = e.getCellBytes(); let n = 0; for (let y = y0; y < y1; y++) for (let x = 0; x < W; x++) if (c[(y * W + x) * 8] === k) n++; return n; };
    painted += count(M.Meteor, 0, H); e.tick(); e.tick(); tick2 += count(M.Meteor, 0, H);
    let low = 0, max = 0; for (let t = 2; t < 200; t++) { const a = count(M.Meteor, FLOOR - 4, H); max = Math.max(max, a); e.tick(); if (t === 20) airDust += count(M.Stardust, 0, FLOOR - 40); }
    landed += max; stone += count(M.Stone, 0, H);
  }
  console.log(`brush ${r}: painted ${(painted / N).toFixed(1)} meteor cells, ${(tick2 / N).toFixed(1)} left after 2 ticks, most seen at once near the ground ${(landed / N).toFixed(1)}, stardust still high up at 1 s ${(airDust / N).toFixed(1)}, stone made ${(stone / N).toFixed(1)}`);
}
