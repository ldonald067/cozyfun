// Scratch (2026-12-17): seeds and pollen options from the patched renderer copy (.tmp/heads/opt).
// Seeds: a painted patch is a MIX of species (variant_for gives each cell its own), so the
// mock paints a mixed mound, plus a wet patch sprouting on soil. Three ways side by side:
// today, plain grains, species-true. Pollen: today's heads each puffing, today vs tinted.
// Writes .tmp/heads/seeds-pollen.png.
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { compileApp } from "../../scripts/compile-app.mjs";
import { M } from "../../scripts/interaction-scenes.mjs";
const repo = resolve(import.meta.dirname, "../..");
const app = compileApp("heads-opt", ["rendering/materialColor.ts", "materials.ts"], { root: resolve(repo, ".tmp/heads/opt") });
const color = app.load("rendering/materialColor").colorForCell;
const { HEAD_ART } = app.load("rendering/shapeLanguage");
const { washAt } = compileApp("heads-wash", ["rendering/nightWash.ts", "materials.ts"]).load("rendering/nightWash");
const board = (w, h) => {
  const cells = new Uint8Array(w * h * 8);
  const put = (x, y, kind, variant, age, energy, flags) =>
    cells.set([kind, variant, age & 255, age >> 8, energy & 255, energy >> 8, flags & 255, flags >> 8], (y * w + x) * 8);
  return { w, h, cells, put };
};
let rng = 7;
const roll = () => ((rng = (rng * 1103515245 + 12345) >>> 0) >>> 16) % 8;

// Seeds: a dry mixed mound on a wall shelf, and a wet patch rooted in soil, sprouting.
const S = board(44, 16);
for (let x = 0; x < 44; x++) S.put(x, 15, M.Wall, 0, 0, 0, 0);
for (let x = 2; x <= 21; x++) {
  const top = 14 - Math.max(0, 5 - Math.round(Math.abs(x - 11.5) / 2));
  for (let y = top; y <= 14; y++) S.put(x, y, M.Seed, roll(), 30, 50, 0);
}
for (let x = 24; x <= 42; x++) for (let y = 12; y <= 14; y++) S.put(x, y, M.Soil, x & 7, 0, 80, 0);
for (let x = 25; x <= 41; x++) S.put(x, 11, M.Seed, roll(), 20 + ((x * 7) % 50), 90 + ((x * 13) % 110), 2 | 8);

// Pollen: today's eight heads, each with a puff drifting up and off to the right.
const P = board(122, 30);
for (let x = 0; x < 122; x++) { P.put(x, 29, M.Wall, 0, 0, 0, 0); P.put(x, 28, M.Soil, x & 7, 0, 40, 0); }
for (let v = 0; v < 8; v++) {
  const rows = HEAD_ART[v], cy = rows.length - 1, cx = rows[cy].indexOf("X");
  const X = 8 + v * 15, Y = 18;
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== ".") P.put(X + x - cx, Y + y - cy, M.Flower, v, 200, 150, ch === "X" ? 2 : 0); }));
  for (let y = Y + 1; y < 28; y++) P.put(X, y, M.Stem, v, 300, 0, 2);
  [[0, 0], [1, -1], [2, 0], [1, 1], [3, -2], [4, -1], [3, 1], [5, 0], [6, -2], [7, -1], [5, -3], [6, 1]].forEach(([dx, dy], i) =>
    P.put(X - 2 + dx, 4 + dy, M.Pollen, v, i * 10, 0, 0));
}

const PX = 6;
const render = (b) => {
  const img = Buffer.alloc(b.w * PX * b.h * PX * 3);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    const o = (y * b.w + x) * 8, k = b.cells[o];
    const c = (k && color({ kind: k, variant: b.cells[o + 1], age: b.cells[o + 2] | (b.cells[o + 3] << 8), energy: b.cells[o + 4] | (b.cells[o + 5] << 8), flags: b.cells[o + 6] | (b.cells[o + 7] << 8), time: 0, cells: b.cells, width: b.w, height: b.h, x, y })) || washAt(x, y);
    for (let j = 0; j < PX; j++) for (let i = 0; i < PX; i++) img.set(c, (((y * PX + j) * b.w * PX) + x * PX + i) * 3);
  }
  return { w: b.w * PX, h: b.h * PX, img };
};
const shots = [];
for (const seed of [0, 2, 1]) { globalThis.__SEED_OPT = seed; shots.push(render(S)); }
globalThis.__SEED_OPT = 0;
for (const pollen of [0, 1]) { globalThis.__POLLEN_OPT = pollen; shots.push(render(P)); }
const meta = shots.map(({ w, h }, i) => ({ w, h, file: `.tmp/heads/shot${i}.raw` }));
shots.forEach((s, i) => writeFileSync(resolve(repo, meta[i].file), s.img));
writeFileSync(resolve(repo, ".tmp/heads/shots.json"), JSON.stringify(meta));
execFileSync("python3", ["-c", `
import json
from PIL import Image, ImageDraw, ImageFont
m = json.load(open(".tmp/heads/shots.json"))
ims = [Image.frombytes("RGB", (s["w"], s["h"]), open(s["file"], "rb").read()) for s in m]
f = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 20)
G, L = 12, 30
W = max(3 * ims[0].width + 2 * G, ims[3].width)
H = L + ims[0].height + G + 2 * (L + ims[3].height)
out = Image.new("RGB", (W, H), (16, 16, 20)); d = ImageDraw.Draw(out)
for i, name in enumerate(["Seeds today", "Plain grains", "Species-true"]):
    x = i * (ims[0].width + G); d.text((x + 6, 5), name, fill=(236, 232, 220), font=f); out.paste(ims[i], (x, L))
y = L + ims[0].height + G
for i, name in enumerate(["Pollen today", "Pollen tinted by its flower"]):
    d.text((6, y + 5), name, fill=(236, 232, 220), font=f); out.paste(ims[3 + i], (0, y + L)); y += L + ims[3 + i].height
out.save(".tmp/heads/seeds-pollen.png"); print(out.size)
`], { cwd: repo, stdio: "inherit" });
