// Scratch (2026-12-10): walls in weather, today beside the build, same engine and dice, painted with the app's brush.
// Left to right: a water basin, a moonwater basin, a wall soaked from above then frosted by ice, a wall under stardust.
// node .tmp/solids/walls-film.mjs [seed] -> walls-frames.raw/json, then python3 .tmp/solids/walls-sheet.py
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { compileApp } from "../../scripts/compile-app.mjs";
import { loadRenderer, M } from "../../scripts/interaction-scenes.mjs";
const repo = resolve(import.meta.dirname, "../.."), seed = Number(process.argv[2] ?? 11);
const { createFallbackEngine } = compileApp("walls-film", ["engine.ts", "materials.ts"]).load("engine");
const LOOKS = [["Today", ".tmp/solids/base"], ["Build", "."]].map(([label, root], i) => ({ label, color: loadRenderer("walls-film" + i, resolve(repo, root)).colorForCell }));
const W = 128, H = 80, S = 4, PW = W * S, PH = H * S;
const e = createFallbackEngine(W, H, seed), p = (x, y, r, m, d = 100) => e.paint(x, y, r, m, d);
for (let x = 0; x < W; x += 2) p(x, 77, 2, M.Wall);
const basin = (x0, x1) => { for (let y = 46; y <= 76; y += 2) { p(x0, y, 2, M.Wall); p(x1, y, 2, M.Wall); } };
basin(3, 29); basin(35, 61);
for (let y = 50; y <= 74; y++) for (let x = 68; x <= 92; x++) p(x, y, 1, M.Wall);
for (let y = 50; y <= 74; y++) for (let x = 100; x <= 124; x++) p(x, y, 1, M.Wall);
const act = (t) => {
  if (t < 60 && t % 3 === 0) { p(16, 40, 4, M.Water, 55); p(48, 40, 4, M.Moonwater, 55); }
  if (t >= 20 && t < 140 && t % 4 === 0) p(80, 44, 4, M.Water, 55);
  if (t >= 200 && t < 230 && t % 5 === 0) { p(66, 60, 2, M.Ice, 55); p(80, 46, 3, M.Ice, 55); }
  if (t >= 40 && t < 160 && t % 4 === 0) p(112, 40, 5, M.Stardust, 30);
};
const SHOTS = [...Array(80).keys()].map((i) => 60 + i * 8);
const out = Buffer.alloc(SHOTS.length * 2 * PW * PH * 3);
let t = 0;
SHOTS.forEach((at, f) => {
  while (t < at) { t++; act(t); e.tick(); }
  const cells = e.getCellBytes();
  LOOKS.forEach(({ color }, panel) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 8, kind = cells[o];
      const c = kind ? color({ kind, variant: cells[o + 1], age: cells[o + 2] | (cells[o + 3] << 8), energy: cells[o + 4] | (cells[o + 5] << 8), flags: cells[o + 6] | (cells[o + 7] << 8), time: at * 50, cells, width: W, height: H, x, y }) : [14, 18, 36];
      for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) { const q = (((f * 2 + panel) * PH + y * S + dy) * PW + x * S + dx) * 3; for (let i = 0; i < 3; i++) out[q + i] = Math.max(0, Math.min(255, Math.round(c[i]))); }
    }
  });
  if (f === SHOTS.length - 1) {
    // How much of each wall a player sees weathered, by flag and by the damp wash (energy over 30).
    const n = { wall: 0, wet: 0, frozen: 0, cosmic: 0, damp: 0 };
    for (let i = 0; i < W * H; i++) { const o = i * 8; if (cells[o] !== M.Wall) continue; const fl = cells[o + 6], en = cells[o + 4] | (cells[o + 5] << 8);
      n.wall++; if (fl & 1) n.wet++; if (fl & 8) n.frozen++; if (fl & 4) n.cosmic++; if (en > 30) n.damp++; }
    console.log("at tick", at, JSON.stringify(n));
    // On the weathered skin alone: the share of face/joint pairs where the joint is darker by 12, today and built.
    const lum = ([r, g, b]) => r * 0.3 + g * 0.59 + b * 0.11;
    LOOKS.forEach(({ label, color }) => { const face = [], joint = [];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 8; if (cells[o] !== M.Wall) continue;
        const fl = cells[o + 6], en = cells[o + 4] | (cells[o + 5] << 8); if (!(fl & 13) && en <= 30) continue;
        const off = ((y >> 2) & 1) * 2, bx = (x + off) & 7, by = y & 3;
        const l = lum(color({ kind: M.Wall, variant: cells[o + 1], age: cells[o + 2] | (cells[o + 3] << 8), energy: en, flags: fl, time: at * 50, cells, width: W, height: H, x, y }));
        if (bx === 0 || by === 0) joint.push(l + 12); else if (bx >= 2 && by >= 2) face.push(l); }
      face.sort((a, b) => a - b); let d = 0, k = 0; for (const v of joint.sort((a, b) => a - b)) { while (k < face.length && face[k] <= v) k++; d += face.length - k; }
      console.log(label, "skin", face.length, "faces", joint.length, "joints, joints read", (d / Math.max(1, face.length * joint.length)).toFixed(2)); });
  }
});
writeFileSync(resolve(repo, ".tmp/solids/walls-frames.raw"), out);
writeFileSync(resolve(repo, ".tmp/solids/walls-frames.json"), JSON.stringify({ PW, PH, FRAMES: SHOTS.length, PANELS: 2, labels: LOOKS.map((l) => l.label), fps: 10 }));
console.log("frames", SHOTS.length);
