// Scratch: does a sample play fairly? Per scene and mode: most lava in the air and how high, lava and stone gained or lost against an unstruck pool, plants and wood burnt, anything left hanging. node fair.mjs <seeds> <scenes>
import { resolve } from "node:path"; import { compileApp } from "../../scripts/compile-app.mjs"; import { repo } from "../light/lib.mjs"; import { scenes, W, H } from "./scenes.mjs";
const seeds = +(process.argv[2] ?? 6), T = 400, tag = process.argv[3].replace(/,/g, "");
const modes = (process.argv[4] ?? "0,1,2,3").split(",").map(Number), A = modes.map((m) => { const a = compileApp(`lavasplash-moss-${tag}-${m}`, ["engine.ts", "materials.ts"], { root: m === 9 ? repo : resolve(repo, m === 8 ? ".tmp/lavasplash/live" : m ? ".tmp/lavasplash/mock" : ".tmp/lavasplash/base") }); if (m && m < 8) a.load("lavasplash").RING.mode = m; return a; });
const M = A[0].load("materials").MATERIAL, S = scenes(M);
S.twelve = { ...S.dab, act: (p, t) => { if (t % 60 === 6 && t < 720) p(74, 14, 1, M.Meteor, 100); }, last: 1000 };
const block = (p, m, x0, x1, y0, y1) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) p(x, y, 0, m); };
const pool = (x0, x1, y0, deep) => (p) => { block(p, M.Wall, 0, 149, 81, 83); block(p, M.Soil, 0, x0 - 1, y0, 80); block(p, M.Soil, x1 + 1, 149, y0, 80); block(p, M.Stone, x0, x1, y0 + deep, 80); block(p, M.Stone, x0 - 2, x0 - 1, y0, 80); block(p, M.Stone, x1 + 1, x1 + 2, y0, 80); for (let y = y0 + 1; y < y0 + deep; y += 2) for (let x = x0 + 1; x < x1; x += 2) p(x, y, 1, M.Lava); };
S.brim = { warm: 40, build: (p) => { pool(50, 100, 62, 14)(p); block(p, M.Moss, 20, 44, 60, 61); block(p, M.Wood, 104, 118, 58, 61); block(p, M.Oil, 122, 132, 61, 61); block(p, M.Moss, 134, 146, 60, 61); }, act: S.shower.act };
S.thirsty = { ...S.garden, act: (p, t) => { if (t % 130 === 6 && t < 520) S.shower.act(p, 6); }, last: 700 };
S.little = { warm: 40, build: (p) => { pool(66, 82, 60, 10)(p); block(p, M.Moss, 40, 60, 58, 59); block(p, M.Wood, 90, 100, 56, 59); }, act: S.dab.act };
S.arbor = { warm: 40, build: (p) => { S.dab.build(p); block(p, M.Wall, 44, 104, 36, 37); block(p, M.Wall, 72, 77, 36, 37); for (let x = 72; x <= 77; x++) for (let y = 36; y <= 37; y++) p(x, y, 0, M.Empty); block(p, M.Moss, 44, 68, 38, 40); block(p, M.Wood, 82, 104, 38, 41); }, act: S.dab.act };
for (const [n, act] of [["spill", "dab"], ["spillbig", "shower"]]) S[n] = { warm: 200, build: (p) => { block(p, M.Wall, 0, 149, 81, 83); block(p, M.Stone, 0, 149, 63, 80); p(74, 58, 4, M.Lava); block(p, M.Moss, 40, 53, 60, 62); block(p, M.Wood, 95, 110, 59, 62); }, act: S[act].act };
S.littlebig = { ...S.little, act: S.shower.act };
const n = process.argv[3], a = A[0], e = a.load("engine").createFallbackEngine(W, H, seeds), p = (x, y, r, k, d = 100) => e.paint(x, y, r, k, d); S[n].build(p); for (let t = 0; t < S[n].warm; t++) e.tick();
const name = Object.fromEntries(Object.entries(M).map(([k, v]) => [v, k])); let was = e.getCellBytes().slice(), seen = 0;
for (let t = 0; t < 260 && seen < 40; t++) { S[n].act(p, t); e.tick(); const c = e.getCellBytes(); const fresh = []; for (let i = 0; i < W * H; i++) if (c[i * 8] === M.Moss && was[i * 8] !== M.Moss) fresh.push(i);
  if (fresh.length > 3) { seen++; if (seen < 14) console.log("tick", t, fresh.length, "new:", fresh.slice(0, 6).map((i) => `${i % W},${(i / W) | 0} was ${name[was[i * 8]]} e${c[i * 8 + 4]} f${c[i * 8 + 6] | (c[i * 8 + 7] << 8)}`).join("; ")); }
  was = c.slice(); }
