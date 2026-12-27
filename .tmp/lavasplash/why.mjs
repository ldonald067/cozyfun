// Scratch: what takes the garden's wood? node why.mjs <mode> <seeds,>: when moss, fire, lava and stardust first get out of the pool, and what the first burning wood had beside it.
import { resolve } from "node:path"; import { compileApp } from "../../scripts/compile-app.mjs"; import { repo } from "../light/lib.mjs"; import { scenes, W, H } from "./scenes.mjs";
const m = +process.argv[2], a = compileApp(`lavasplash-why-${m}`, ["engine.ts", "materials.ts"], { root: m === 9 ? repo : resolve(repo, m === 8 ? ".tmp/lavasplash/live" : ".tmp/lavasplash/base") }), M = a.load("materials").MATERIAL, S = scenes(M).garden, name = Object.fromEntries(Object.entries(M).map(([k, v]) => [v, k]));
for (const seed of process.argv[3].split(",").map(Number)) { const e = a.load("engine").createFallbackEngine(W, H, seed), p = (x, y, r, k, d = 100) => e.paint(x, y, r, k, d); S.build(p); for (let t = 0; t < S.warm; t++) e.tick();
  const first = {}, log = []; let was = e.getCellBytes().slice(); const note = (k, t, v) => { if (!first[k]) { first[k] = 1; log.push(`${k} t${t} ${v}`); } };
  for (let t = 1; t <= 1200; t++) { S.act(p, t); e.tick(); const c = e.getCellBytes(); let wood = 0;
    for (let i = 0; i < W * H; i++) { const k = c[i * 8], b = was[i * 8], x = i % W, y = (i / W) | 0; if (k === M.Wood) wood++;
      if (k === M.Stardust && y >= 72 && b !== k) note("dust on the bed", t, `${x},${y}`);
      if (k === M.Moss && y >= 66 && b !== k) note("moss deep", t, `${x},${y} was ${name[b]}`);
      if (k === M.Lava && (x < 55 || x > 101) && !(c[i * 8 + 6] & 64)) note("lava outside", t, `${x},${y}`);
      if (b === M.Wood && k !== M.Wood) { const near = []; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) near.push(name[was[((y + dy) * W + x + dx) * 8]]); note("wood goes", t, `${x},${y} to ${name[k]}; beside ${[...new Set(near)].join("/")}`); } }
    was = c.slice(); if (t % 400 === 0) log.push(`[t${t} wood ${wood}]`); }
  console.log(seed, log.join(" | ")); }
