// Codex's two claims, measured. (1) shallow falling water ignores the air under it; (2) lava's plates do not cool.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { compileApp } from "../../scripts/compile-app.mjs";
import { redmeanDistance as d } from "../../scripts/redmean.mjs";
const F = ["engine.ts", "materials.ts", "rendering/materialColor.ts"];
const patched = (name, edits) => { const root = resolve(`.tmp/bluecone/c-${name}`); rmSync(root, { recursive: true, force: true }); mkdirSync(root + "/app", { recursive: true }); cpSync("app/src", root + "/app/src", { recursive: true }); const p = root + "/app/src/rendering/shapeLanguage.ts"; let s = readFileSync(p, "utf8"); for (const [a, b] of edits) { if (s.split(a).length !== 2) throw new Error("anchor " + a); s = s.replace(a, b); } writeFileSync(p, s); return compileApp(`codex-${name}`, F, { root }).load("rendering/materialColor").colorForCell; };
const app = compileApp("codex-now", F), now = app.load("rendering/materialColor").colorForCell, { createFallbackEngine } = app.load("engine"), { MATERIAL: M } = app.load("materials");
const water = patched("water", [["  if (depth < 6) return depth;\n", "  if (depth < 2) return depth;\n"]]);
const lava = patched("lava", [["const skin = mixRgb(heatColor(0.12), [24, 16, 18], cooling ? 0.7 : 0.4);", "const skin = mixRgb(heatColor(0.12 * dimmed), [24, 16, 18], cooling ? 0.7 : 0.4 + 0.5 * (1 - energy / 255));"]]);
const W = 220, H = 140, at = (c, x, y, time) => { const o = (y * W + x) * 8; return { kind: c[o], variant: c[o + 1], age: c[o + 2] | (c[o + 3] << 8), energy: c[o + 4] | (c[o + 5] << 8), flags: c[o + 6] | (c[o + 7] << 8), time, cells: c, width: W, height: H, x, y }; };
const med = (a) => [...a].sort((p, q) => p - q)[a.length >> 1] ?? 0;
for (const [name, r, hold] of [["default pour", 4, 60], ["big held brush", 10, 60], ["small stream", 1, 60]]) {
  const e = createFallbackEngine(W, H, 7); for (let x = 0; x < W; x += 2) e.paint(x, 137, 2, M.Wall); let air = 0, moved = [], vis = 0;
  for (let t = 0; t < hold; t++) { e.paint(110, 14, r, M.Water, 55); e.tick(); if (t % 10 !== 9) continue; const c = e.getCellBytes(); for (let y = 0; y < 120; y++) for (let x = 60; x < 160; x++) if (c[(y * W + x) * 8] === M.Water) { air++; const q = d(now(at(c, x, y, t * 50)), water(at(c, x, y, t * 50))); if (q > 1) moved.push(q); if (q > 45) vis++; } }
  console.log(`water, ${name}: ${air} airborne cells, ${(100 * moved.length / air).toFixed(1)}% would change, median change ${med(moved).toFixed(0)}, over the 45 floor ${(100 * vis / air).toFixed(1)}%`);
}
{ // frame cost on a board two-thirds deep water
  const e = createFallbackEngine(W, H, 7); for (let x = 0; x < W; x += 4) for (let y = 50; y < 138; y += 4) e.paint(x, y, 3, M.Water); for (let t = 0; t < 10; t++) e.tick(); const c = e.getCellBytes(), cost = (f) => { const ts = []; for (let k = 0; k < 24; k++) { const s = performance.now(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (c[(y * W + x) * 8]) f(at(c, x, y, k * 50)); ts.push(performance.now() - s); } return med(ts.slice(6)); };
  console.log(`frame cost, deep water: now ${cost(now).toFixed(1)} ms, patched ${cost(water).toFixed(1)} ms, now again ${cost(now).toFixed(1)} ms`); }
{ // a settled pool, its plates (crust cells away from a crack) at falling energy
  const e = createFallbackEngine(W, H, 7); for (let x = 60; x < 160; x += 2) e.paint(x, 137, 2, M.Wall); for (let x = 80; x < 140; x += 3) e.paint(x, 128, 5, M.Lava); for (let t = 0; t < 30; t++) e.tick(); const c = e.getCellBytes(); const crust = []; for (let y = 100; y < 135; y++) for (let x = 60; x < 160; x++) { const o = (y * W + x) * 8; if (c[o] === M.Lava && (c[o - W * 8] !== M.Lava || c[o - 2 * W * 8] !== M.Lava)) crust.push([x, y]); }
  const lum = (p) => p[0] * 0.3 + p[1] * 0.59 + p[2] * 0.11;
  for (const [n, f] of [["now", now], ["patched", lava]]) { const rows = [255, 160, 80, 40].map((en) => { const ps = crust.map(([x, y]) => f({ ...at(c, x, y, 5000), energy: en })); const s = ps.map(lum).sort((a, b) => a - b); const dark = ps.filter((p) => lum(p) <= s[Math.floor(s.length * 0.4)]); return { en, plate: med(dark.map(lum)), col: dark[dark.length >> 1].map(Math.round), all: lum([0, 1, 2].map((i) => ps.reduce((a, p) => a + p[i], 0) / ps.length)) }; }); console.log(`lava crust ${n}: ` + rows.map((r) => `energy ${r.en}: plates ${r.plate.toFixed(0)} [${r.col}], whole crust ${r.all.toFixed(0)}`).join(" | ") + ` | plate change hot to cold ${d(rows[0].col, rows[3].col).toFixed(0)} redmean`); }
}
