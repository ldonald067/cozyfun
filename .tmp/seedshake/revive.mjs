// Scratch: do dry heads still wake when watered, and only as often in light rain? node revive.mjs <base|real> <water|rain> <seeds...>
import { existsSync, readFileSync } from "node:fs"; import { resolve } from "node:path"; import { compileApp } from "../../scripts/compile-app.mjs"; import { W, H } from "./scenes.mjs";
const [which, how, ...seeds] = process.argv.slice(2), a = compileApp(`seed-revive-${which}-${how}-${seeds[0]}`, ["engine.ts", "materials.ts"], { root: resolve(import.meta.dirname, which === "real" ? "../.." : "base") }), M = a.load("materials").MATERIAL;
const r = { which, how, heads: 0, woke: 0, opened: 0, husksLeft: 0 };
for (const seed of seeds) { const f = resolve(import.meta.dirname, `gardens/${which === "real" ? "real-" : ""}shower-${seed}.bin`); if (!existsSync(f)) continue; const e = a.load("engine").createFallbackEngine(W, H, +seed); e.loadCellBytes(new Uint8Array(readFileSync(f)));
  const c0 = e.getCellBytes(), heads = []; for (let i = 0; i < W * H; i++) { const o = i * 8; if (c0[o] === M.Flower && c0[o + 6] & 2 && (c0[o + 2] | c0[o + 3] << 8) > 3600 && c0[o + 4] < 45 && !c0[o + 5]) heads.push([i, c0[o + 1]]); }
  let s = +seed * 7919; const roll = (n) => ((s = (s * 1103515245 + 12345) & 0x7fffffff) >> 8) % n, ticks = how === "water" ? 600 : 6000;
  const woke = new Set(), opened = new Set();
  for (let t = 0; t < ticks; t++) { if (how === "water" ? t < 60 && t % 12 === 0 : false) for (const [i] of heads) e.paint(i % W, 40, 1, M.Water, 60); if (how === "rain" && t % 4 === 0) e.paint(roll(W), 2, 0, M.Water, 100); e.tick();
    if (t % 20) continue; const c = e.getCellBytes(); for (const [i, v] of heads) { const o = i * 8; if (c[o] !== M.Flower || !(c[o + 6] & 2) || c[o + 1] !== v) continue; if ((c[o + 2] | c[o + 3] << 8) < 3000) { woke.add(i); let n = 0; for (let dy = -4; dy <= 0; dy++) for (let dx = -3; dx <= 3; dx++) { const q = ((i + dx) + dy * W) * 8; if (c[q] === M.Flower && c[q + 1] === v && !(c[q + 6] & 98)) n++; } if (n >= 12) opened.add(i); } } }
  const c = e.getCellBytes(); for (const i of opened) for (let dy = -4; dy <= 0; dy++) for (let dx = -3; dx <= 3; dx++) { const q = ((i + dx) + dy * W) * 8; if (c[q] === M.Flower && c[q + 6] & 64) r.husksLeft++; }
  r.heads += heads.length; r.woke += woke.size; r.opened += opened.size; }
console.log(JSON.stringify(r));
