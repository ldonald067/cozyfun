// Scratch: a meteor spring at the default brush and as one cell, today against the build: what it pours and leaves.
import { resolve } from "node:path"; import { compileApp } from "../../scripts/compile-app.mjs";
const repo = resolve(import.meta.dirname, "../..");
for (const [label, root] of [["today", resolve(repo, ".tmp/shower/base")], ["build", repo]]) {
  const a = compileApp(`shower-spring-${label}`, ["engine.ts", "materials.ts"], { root }), M = a.load("materials").MATERIAL, name = Object.fromEntries(Object.entries(M).map(([k, v]) => [v, k]));
  for (const [what, high] of [["low", 110], ["high", 30]]) { let peak = 0; const left = {};
    for (let seed = 1; seed <= 6; seed++) { const W = 120, H = 140, e = a.load("engine").createFallbackEngine(W, H, seed); for (let x = 0; x < W; x += 2) e.paint(x, 137, 2, M.Wall, 100); e.paint(60, high, 4, M.Wellspring, 55); e.paint(60, high - 8, 4, M.Meteor, 55);
      for (let t = 1; t <= 4000; t++) { e.tick(); if (t > 400 && t % 50 === 0) { const c = e.getCellBytes(); let n = 0; for (let i = 0; i < W * H; i++) if (c[i * 8] === M.Meteor) n++; peak = Math.max(peak, n); } }
      const c = e.getCellBytes(); for (let i = 0; i < W * H; i++) { const k = name[c[i * 8]]; if (k !== "Empty" && k !== "Wall") left[k] = (left[k] ?? 0) + 1 / 6; } }
    console.log(label, what, "most meteors after 20s", peak, "| left at 200s", JSON.stringify(Object.fromEntries(Object.entries(left).map(([k, v]) => [k, Math.round(v)])))); }
}
