// Scratch (2026-12-15): living things, today beside the build, same engine and dice, painted with the app's brush.
// Left: a watered seed bed (the meadow recipe). Middle bottom: moss on a damp wood plank, fungus at its far end.
// Middle top: fungus on a wood log. Right bottom: moss on a wall block, watered until it drips dew.
// Right top: a wet seed patch on a soil shelf with fungus beside it (fungus.rots).
// node .tmp/living/film.mjs [seed] -> frames.raw/json, then python3 .tmp/living/sheet.py
// Shots: a time-lapse every 60 ticks, then 30 consecutive ticks in full bloom (for flicker).
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { compileApp } from "../../scripts/compile-app.mjs";
import { loadRenderer, M } from "../../scripts/interaction-scenes.mjs";
const repo = resolve(import.meta.dirname, "../.."), seed = Number(process.argv[2] ?? 11);
// Each side runs its own engine as well as its own renderer: the build grows mushrooms.
const engineFor = (name, root) => compileApp(name, ["engine.ts", "materials.ts"], { root }).load("engine").createFallbackEngine;
const { washAt } = compileApp("living-wash", ["rendering/nightWash.ts", "materials.ts"]).load("rendering/nightWash");
const LOOKS = [["Today", ".tmp/living/base"], ["Build", "."]].map(([label, root], i) => ({ label, color: loadRenderer("living-film" + i, resolve(repo, root)).colorForCell, make: engineFor("living-eng" + i, resolve(repo, root)) }));
const W = 160, H = 96, S = 4, PW = W * S, PH = H * S;
const engines = LOOKS.map((l) => l.make(W, H, seed));
const p = (x, y, r, m, d = 100) => engines.forEach((e) => e.paint(x, y, r, m, d));
for (let x = 0; x < W; x += 2) p(x, 93, 2, M.Wall);
// The meadow, as `wideMeadow` paints it, 80 wide.
for (let x = 6; x <= 86; x++) p(x, 86, 3, M.Soil, 55);
for (let x = 10; x <= 82; x += 7) p(x, 81, 0, M.Seed);
for (let x = 8; x <= 84; x += 4) p(x, 76, 1, M.Water);
// Moss on a wood plank, watered; fungus at its far end overtakes the wet moss.
for (let x = 96; x <= 124; x++) p(x, 87, 0, M.Wood);
p(98, 85, 0, M.Moss); p(122, 85, 0, M.Fungus);
// A wood log high up with fungus on one end.
for (let x = 96; x <= 124; x++) for (let y = 58; y <= 61; y++) p(x, y, 0, M.Wood);
p(98, 55, 1, M.Fungus);
// Moss over a wall block.
for (let x = 133; x <= 153; x++) for (let y = 84; y <= 89; y++) p(x, y, 0, M.Wall);
for (let x = 134; x <= 152; x += 2) p(x, 81, 0, M.Moss);
// Wet seeds on a soil shelf, fungus beside them.
for (let x = 132; x <= 154; x++) p(x, 61, 2, M.Soil);
for (let x = 130; x <= 156; x++) p(x, 65, 0, M.Wall);
p(140, 57, 2, M.Seed); p(148, 57, 1, M.Fungus); p(143, 50, 3, M.Water);
// A dry painted seed heap on a wall tray, high and out of the way (2026-12-17: species-true seeds).
for (let x = 100; x <= 124; x++) p(x, 30, 0, M.Wall);
for (let x = 104; x <= 120; x += 2) p(x, 24, 2, M.Seed);
const act = (t) => {
  if (t < 300 && t % 12 === 0) p(104, 70, 0, M.Water);
  if (t >= 150 && t < 450 && t % 10 === 0) p(143, 70, 2, M.Water, 30);
};
const LAPSE = [...Array(72).keys()].map((i) => 60 + i * 60);
const CLOSE = [...Array(30).keys()].map((i) => 3600 + i);
const SHOTS = [...LAPSE, ...CLOSE];
const out = Buffer.alloc(SHOTS.length * 2 * PW * PH * 3);
let t = 0;
SHOTS.forEach((at, f) => {
  while (t < at) { t++; act(t); engines.forEach((e) => e.tick()); }
  LOOKS.forEach(({ color }, panel) => {
    const cells = engines[panel].getCellBytes();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 8, kind = cells[o];
      const c = (kind && color({ kind, variant: cells[o + 1], age: cells[o + 2] | (cells[o + 3] << 8), energy: cells[o + 4] | (cells[o + 5] << 8), flags: cells[o + 6] | (cells[o + 7] << 8), time: at * 50, cells, width: W, height: H, x, y })) || washAt(x, y);
      for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) { const q = (((f * 2 + panel) * PH + y * S + dy) * PW + x * S + dx) * 3; for (let i = 0; i < 3; i++) out[q + i] = Math.max(0, Math.min(255, Math.round(c[i]))); }
    }
  });
});
writeFileSync(resolve(repo, ".tmp/living/frames.raw"), out);
writeFileSync(resolve(repo, ".tmp/living/frames.json"), JSON.stringify({ PW, PH, FRAMES: SHOTS.length, LAPSE: LAPSE.length, SHOTS, PANELS: 2, labels: LOOKS.map((l) => l.label), fps: 10 }));
const census = {}; const cells = engines[1].getCellBytes(); for (let i = 0; i < W * H; i++) census[cells[i * 8]] = (census[cells[i * 8]] ?? 0) + 1;
console.log("frames", SHOTS.length, "census", Object.fromEntries(Object.entries(census).map(([k, v]) => [Object.keys(M).find((n) => M[n] === Number(k)) ?? k, v])));
