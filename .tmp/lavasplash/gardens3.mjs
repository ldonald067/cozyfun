// Scratch: what a default brush of meteors does to the garden pool, over many seeds. 0: before lava splashed. 8: the first splash. 9: now. node gardens.mjs <from> <count> <ticks>
import { resolve } from "node:path"; import { compileApp } from "../../scripts/compile-app.mjs"; import { repo } from "../light/lib.mjs"; import { scenes, W, H } from "./scenes.mjs";
const from = +process.argv[2], n = +process.argv[3], T = +(process.argv[4] ?? 1200);
for (const m of process.argv[5].split(",")) { const a = compileApp(`lavasplash-gardens3-${from}-${m}`, ["engine.ts", "materials.ts"], { root: resolve(repo, ".tmp/lavasplash/var/" + m) }), M = a.load("materials").MATERIAL, S = scenes(M).garden;
  for (let seed = from; seed < from + n; seed++) { const e = a.load("engine").createFallbackEngine(W, H, seed), p = (x, y, r, k, d = 100) => e.paint(x, y, r, k, d); S.build(p); for (let t = 0; t < S.warm; t++) e.tick();
    const count = () => { const c = e.getCellBytes(), o = { moss: 0, deep: 0, wood: 0, lava: 0, fire: 0, soil: 0 }; for (let i = 0; i < W * H; i++) { const k = c[i * 8], y = (i / W) | 0; if (k === M.Moss) { o.moss++; if (y >= 63) o.deep++; } if (k === M.Wood) o.wood++; if (k === M.Lava) o.lava++; if (k === M.Fire) o.fire++; if (k === M.Soil) o.soil++; } return o; };
    const was = count(); let fire = 0; const at = {}; for (let t = 1; t <= T; t++) { S.act(p, t); e.tick(); if (t % 20 === 0) { const c = count(); fire = Math.max(fire, c.fire); if (t === 400 || t === T) at[t] = c; } }
    console.log(JSON.stringify({ m, seed, was, fire, mid: at[400], end: at[T] })); } }
