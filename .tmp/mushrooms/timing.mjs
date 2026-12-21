// Scratch: ms per tick, before mushrooms vs now, JS engine, a board of feeding fungus mats.
import { resolve } from "node:path";
import { compileApp } from "../../scripts/compile-app.mjs";
const repo = resolve(import.meta.dirname, "../..");
const make = (name, root) => compileApp(name, ["engine.ts", "materials.ts"], { root }).load("engine").createFallbackEngine;
const sides = [["before", make("time-base", resolve(repo, ".tmp/living/base"))], ["now", make("time-now", repo)]];
const { MATERIAL: M } = compileApp("time-mat", ["materials.ts"]).load("materials");
const W = 240, H = 135;
for (const [label, create] of sides) {
  const e = create(W, H, 7), p = (x, y, r, m, d = 100) => e.paint(x, y, r, m, d);
  for (let x = 0; x < W; x += 2) p(x, H - 2, 1, M.Wall);
  for (let row = 0; row < 4; row++) {
    const y = 30 + row * 26;
    for (let x = 4; x < W - 4; x++) { p(x, y, 1, M.Wall); p(x, y - 3, 1, row % 2 ? M.Soil : M.Wood); }
    for (let x = 12; x < W - 12; x += 24) p(x, y - 7, 3, M.Fungus, 55);
  }
  const at = [];
  let t0 = performance.now();
  for (let t = 1; t <= 3000; t++) {
    e.tick();
    if (t % 1000 === 0) { const t1 = performance.now(); at.push(((t1 - t0) / 1000).toFixed(3)); t0 = t1; }
  }
  const c = e.getCellBytes(); let fungus = 0;
  for (let i = 0; i < W * H; i++) if (c[i * 8] === M.Fungus) fungus++;
  console.log(label, "ms/tick per 1000-tick block:", at.join(" "), "fungus cells", fungus);
}
