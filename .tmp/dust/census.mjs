// Scratch: where a shower's rocks come down, what they turn into, and what the drawing could know of it by comparing one tick with the last. node census.mjs
import { compileApp } from "../../scripts/compile-app.mjs";
const a = compileApp("dust-census", ["engine.ts", "materials.ts"]), { createFallbackEngine } = a.load("engine"), { MATERIAL: M } = a.load("materials"), name = (k) => Object.keys(M).find((n) => M[n] === k) ?? "edge";
const W = 150, H = 84, block = (e, m, x0, x1, y0, y1) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) e.paint(x, y, 0, m, 100); };
const grounds = { Soil: 0, Sand: 0, Stone: 0, Wall: 0, Moss: 0, Wood: 0, Ice: 0, Glass: 0, Water: 0, Moonwater: 0 };
for (const g of Object.keys(grounds)) { let land = 0, air = 0, seen = 0, ghost = 0, stone = 0, shock = 0; const under = {}, first = [], last = [], per = [];
  for (let seed = 1; seed <= 12; seed++) { const e = createFallbackEngine(W, H, seed); block(e, M.Wall, 0, W - 1, 80, 83); block(e, M[g], 0, W - 1, 66, 79); if (["Water", "Moonwater"].includes(g)) for (let t = 0; t < 40; t++) e.tick(); const truth = new Map(), old = e.meteor;
    e.meteor = function (idx, x, y, cell, o, next) { const was = next[idx]; old.call(this, idx, x, y, cell, o, next); if (was === M.Meteor && next[idx] !== M.Meteor && next[idx] !== M.Empty && next[idx] !== M.Spark) { let u = y + 1 < H ? o[((y + 1) * W + x) * 8] : -1; truth.set(y * W + x, u); } };
    e.paint(75, 14, 4, M.Meteor, 55); let prev = e.getCellBytes().slice(), n = 0, f = null, l = 0;
    for (let t = 0; t < 260; t++) { truth.clear(); e.tick(); const c = e.getCellBytes(), found = new Set();
      for (let i = 0; i < W * H; i++) if (prev[i * 8] === M.Meteor && (c[i * 8] === M.Stone || c[i * 8] === M.Stardust) && (c[i * 8 + 2] | (c[i * 8 + 3] << 8)) <= 1) found.add(i);
      for (const [i, u] of truth) { const k = name(u); under[k] = (under[k] ?? 0) + 1; if (u === M.Empty || u === M.Stardust || u === M.Smoke || u === M.Fire || u === M.Steam) air++; else { land++; n++; f ??= t; l = t; } if (found.has(i)) seen++; if (c[i * 8] === M.Stone) stone++; } for (const i of found) if (!truth.has(i)) ghost++; prev = c.slice(); }
    per.push(n); first.push(f); last.push(l); }
  console.log(g.padEnd(9), `on something ${(land / 12).toFixed(1)} a shower (${Math.min(...per)}-${Math.max(...per)}), in the air ${(air / 12).toFixed(1)}; seen by comparing ticks ${seen}/${land + air}, false ${ghost}; ${((stone / (land + air)) * 100).toFixed(0)}% stone; first ${Math.min(...first)} last ${Math.max(...last)}; onto`, Object.entries(under).sort((p, q) => q[1] - p[1]).map(([k, v]) => `${k} ${v}`).join(", ")); }
