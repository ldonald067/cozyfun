// Scratch: water that carries the windborne bit in today's game, where nothing should put it there. node stray.mjs
import { resolve } from "node:path"; import { compileApp } from "../../scripts/compile-app.mjs"; import { scenes, W, H } from "./scenes.mjs";
const a = compileApp("pondcrown-stray", ["engine.ts", "materials.ts"], { root: resolve(import.meta.dirname, "base") }), M = a.load("materials").MATERIAL, name = Object.fromEntries(Object.entries(M).map(([k, v]) => [v, k]));
let shown = 0; const from = {};
for (const n of ["dab", "shower", "small", "puddle", "bank"]) for (let seed = 1; seed <= 12; seed++) { const e = a.load("engine").createFallbackEngine(W, H, seed), sc = scenes(M)[n]; sc.build((x, y, r, m, d = 100) => e.paint(x, y, r, m, d)); for (let t = 0; t < sc.warm; t++) e.tick(); let was = e.getCellBytes().slice();
  for (let t = 0; t < 200; t++) { sc.act((x, y, r, m, d = 100) => e.paint(x, y, r, m, d), t); was = e.getCellBytes().slice(); e.tick(); const c = e.getCellBytes(); for (let i = 0; i < W * H; i++) if ((c[i * 8] === M.Water || c[i * 8] === M.Moonwater) && c[i * 8 + 6] & 64) { const b = i * 8, k = `${name[c[b]]} flags ${c[b + 6]} from ${name[was[b]]} flags ${was[b + 6]}`; from[k] = (from[k] ?? 0) + 1; } } }
console.log(from);
