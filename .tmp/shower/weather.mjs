// Scratch: twenty minutes in Stardust Hearth with the window open, over a garden and a wooden hut. node weather.mjs <today|build> <seed>
import { resolve } from "node:path"; import { compileApp } from "../../scripts/compile-app.mjs";
const repo = resolve(import.meta.dirname, "../.."), [side, seed] = [process.argv[2], +process.argv[3]], a = compileApp(`shower-weather-${side}-${seed}`, ["engine.ts", "materials.ts", "weather.ts"], { root: side === "today" ? resolve(repo, ".tmp/shower/base") : repo });
const M = a.load("materials").MATERIAL, W = 220, H = 140, e = a.load("engine").createFallbackEngine(W, H, seed), w = new (a.load("weather").RoomWeather)(`2026-12-${10 + seed}`);
for (let x = 0; x < W; x += 2) { e.paint(x, 138, 1, M.Wall, 100); e.paint(x, 134, 2, M.Soil, 100); } for (let x = 150; x < 200; x += 2) for (const y of [112, 130]) e.paint(x, y, 1, M.Wood, 100); for (let y = 112; y < 131; y += 2) { e.paint(150, y, 1, M.Wood, 100); e.paint(199, y, 1, M.Wood, 100); }
for (let x = 8; x < 140; x += 9) { e.paint(x, 128, 1, M.Seed, 100); e.paint(x + 2, 126, 1, M.Water, 100); }
const n = (...k) => { const c = e.getCellBytes(); let s = 0; for (let i = 0; i < W * H; i++) if (k.includes(c[i * 8])) s++; return s; };
let drops = 0; const out = [];
for (let t = 1; t <= 24000; t++) { const d = w.drop("stardust-hearth", t, W, H, () => e.getCellBytes()); if (d) { drops++; e.paint(d.x, d.y, d.radius, d.material, d.density); } if (t % 900 === 0) for (let x = 8; x < 140; x += 18) e.paint(x, 100, 1, M.Water, 60); e.tick(); if (t % 6000 === 0) out.push(`${t / 1200}min: stone ${n(M.Stone)} plants ${n(M.Stem, M.Flower)} moss ${n(M.Moss)} wood ${n(M.Wood)} dust ${n(M.Stardust)}`); }
console.log(side.padEnd(6), seed, `${drops} drops |`, out.join(" | "));
