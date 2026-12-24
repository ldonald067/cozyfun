// Scratch: how many dry heads the rain room's own rain wakes in five minutes. node rainroom.mjs <base|real> <seeds...>
import { readFileSync } from "node:fs"; import { resolve } from "node:path"; import { compileApp } from "../../scripts/compile-app.mjs"; import { W, H } from "./scenes.mjs";
const [which, ...seeds] = process.argv.slice(2), a = compileApp(`seed-rain-${which}-${seeds[0]}`, ["engine.ts", "materials.ts", "weather.ts"], { root: resolve(import.meta.dirname, which === "real" ? "../.." : "base") }), M = a.load("materials").MATERIAL, { RoomWeather } = a.load("weather");
const r = { which, gardens: 0, heads: 0, woke: 0, drops: 0 };
for (const seed of seeds) { const e = a.load("engine").createFallbackEngine(W, H, +seed); e.loadCellBytes(new Uint8Array(readFileSync(resolve(import.meta.dirname, `gardens/${which === "real" ? "real-" : ""}shower-${seed}.bin`))));
  const c0 = e.getCellBytes(), heads = [], woke = new Set(); for (let i = 0; i < W * H; i++) { const o = i * 8; if (c0[o] === M.Flower && c0[o + 6] & 2 && (c0[o + 2] | c0[o + 3] << 8) > 3600 && c0[o + 4] < 45 && !c0[o + 5]) heads.push([i, c0[o + 1]]); }
  let s = +seed * 7919 + 1; const roll = () => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return (s >> 8) / 0x7fffff; };
  const rain = new RoomWeather(`2026-12-${10 + (+seed)}`);
  for (let t = 0; t < 6000; t++) { const d = rain.drop("rain-desk", t, W, H, () => e.getCellBytes()); if (d) { e.paint(d.x, d.y, d.radius, d.material, d.density); r.drops++; } e.tick(); if (t % 25) continue; const c = e.getCellBytes(); for (const [i, v] of heads) { const o = i * 8; if (c[o] === M.Flower && c[o + 6] & 2 && c[o + 1] === v && (c[o + 2] | c[o + 3] << 8) < 3000) woke.add(i); } }
  r.gardens++; r.heads += heads.length; r.woke += woke.size; }
console.log(JSON.stringify(r));
