// Scratch: seeds and husk one small landing shakes loose, sample against build, over many dice. node amount.mjs <2|9>
import { readFileSync } from "node:fs"; import { resolve } from "node:path"; import { compileApp } from "../../scripts/compile-app.mjs"; import { W, H } from "./scenes.mjs";
const mode = +process.argv[2], a = compileApp(`seed-amount-${mode}`, ["engine.ts", "materials.ts"], { root: resolve(import.meta.dirname, mode === 9 ? "../.." : "mock") }), M = a.load("materials").MATERIAL; if (mode !== 9) a.load("seedshake").SEEDS.mode = mode;
let seeds = 0, husk = 0, runs = 0, some = 0; const per = [];
for (const [seed, x] of [[12, 56], [19, 74], [7, 55], [11, 43], [3, 105], [5, 78], [16, 38], [2, 62]]) { const bytes = new Uint8Array(readFileSync(resolve(import.meta.dirname, `gardens/full-shower-${seed}.bin`)));
  // The sample's gardens for both, so only the shaking differs. The build marks a dry petal; the sample goes by its age.
  for (let d = 0; d < 12; d++) { const e = a.load("engine").createFallbackEngine(W, H, seed * 100 + d); e.loadCellBytes(bytes.slice()); let n = 0; for (let t = 0; t < 5; t++) e.tick(); e.paint(x, 8, 1, M.Meteor, 100); let was = e.getCellBytes().slice();
    for (let t = 0; t < 110; t++) { e.tick(); const c = e.getCellBytes(); for (let o = 0; o < c.length; o += 8) { if (c[o + 2] || c[o + 3]) continue; if (c[o] === M.Seed && (c[o + 6] & 96) === 96) n++; if (c[o] === M.Pollen && c[o + 6] & 32 && (mode === 9 ? (c[o + 6] & 66) === 66 : !(c[o + 6] & 66) || (c[o + 6] & 66) === 66)) husk++; } was = c.slice(); } seeds += n; runs++; if (n) some++; per.push(n); } }
per.sort((p, q) => p - q); console.log(JSON.stringify({ mode, runs, some, seeds: (seeds / runs).toFixed(1), husk: (husk / runs).toFixed(1), median: per[per.length >> 1] }));
