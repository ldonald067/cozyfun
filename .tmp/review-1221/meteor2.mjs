// A second angle on the meteor: why it stops. Default brush, app density, per tick: rocks left, and what stopped each lost rock.
import { compileApp } from "../../scripts/compile-app.mjs";
const app = compileApp("review-meteor2", ["engine.ts", "materials.ts"]);
const { createFallbackEngine } = app.load("engine"), { MATERIAL: M } = app.load("materials");
const W = 220, H = 140, tot = { painted: 0, onOwn: 0, onProduct: 0, onGround: 0, other: 0 }, left = Array(12).fill(0), N = 24; let reached = 0, fire = 0;
for (let seed = 1; seed <= N; seed++) {
  const e = createFallbackEngine(W, H, seed); for (let x = 60; x < 160; x += 2) e.paint(x, 138, 2, M.Soil, 100); e.paint(110, 10, 4, M.Meteor, 55);
  let prev = e.getCellBytes().slice(); const cnt = (b) => { let n = 0; for (let i = 0; i < W * H; i++) if (b[i * 8] === M.Meteor) n++; return n; }; tot.painted += cnt(prev);
  for (let t = 0; t < 160; t++) {
    e.tick(); const now = e.getCellBytes().slice();
    for (let i = 0; i < W * (H - 1); i++) if (prev[i * 8] === M.Meteor && (now[i * 8] === M.Stardust || now[i * 8] === M.Stone)) { const b = prev[(i + W) * 8]; b === M.Meteor ? tot.onOwn++ : b === M.Soil ? tot.onGround++ : [M.Stone, M.Stardust, M.Fire, M.Spark].includes(b) ? tot.onProduct++ : tot.other++; }
    if (t < 12) left[t] += cnt(now); prev = now;
  }
}
console.log("painted per dab", (tot.painted / N).toFixed(1), "| rocks left after tick 1..12:", left.map((v) => (v / N).toFixed(1)).join(" "));
console.log("what a stopped rock was sitting on:", JSON.stringify(Object.fromEntries(Object.entries(tot).map(([k, v]) => [k, (v / N).toFixed(1)]))));
