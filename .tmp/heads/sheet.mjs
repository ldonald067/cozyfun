// Scratch (2026-12-17): flower heads, seeds and pollen, today and three options, from the
// patched renderer copy in .tmp/heads/opt (run patch.mjs first). Each row: a hand-placed
// shelf of all eight species at 6 px a cell (heads, a pollen puff each, a pile of each seed),
// and beside it a sim-grown meadow at 4 px, the build's engine at t=3660.
// Writes .tmp/heads/rows.raw + rows.json; python3 .tmp/heads/label.py makes the PNG.
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { compileApp } from "../../scripts/compile-app.mjs";
import { M } from "../../scripts/interaction-scenes.mjs";
const repo = resolve(import.meta.dirname, "../..");
const app = compileApp("heads-opt", ["rendering/materialColor.ts", "materials.ts"], { root: resolve(repo, ".tmp/heads/opt") });
const color = app.load("rendering/materialColor").colorForCell;
const { HEAD_ART } = app.load("rendering/shapeLanguage");
const { washAt } = compileApp("heads-wash", ["rendering/nightWash.ts", "materials.ts"]).load("rendering/nightWash");
const TIME = Number(process.argv[2] ?? 0);

// The shelf, by hand. Cells: kind, variant, age u16, energy u16, flags u16.
const SW = 122, SH = 26, shelf = new Uint8Array(SW * SH * 8);
const put = (x, y, kind, variant, age, energy, flags) => {
  const o = (y * SW + x) * 8;
  shelf.set([kind, variant, age & 255, age >> 8, energy & 255, energy >> 8, flags & 255, flags >> 8], o);
};
for (let x = 0; x < SW; x++) { put(x, 24, M.Wall, 0, 0, 0, 0); put(x, 23, M.Soil, x & 7, 0, 40, 0); }
for (let v = 0; v < 8; v++) {
  const rows = HEAD_ART[v], cy = rows.length - 1, cx = rows[cy].indexOf("X");
  const X = 8 + v * 15, Y = 13; // the crown
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === ".") return;
    put(X + x - cx, Y + y - cy, M.Flower, v, 200, 150, ch === "X" ? 2 : 0);
  }));
  // A nine-cell stalk with the sim's leaves: segments 1, 4, 7, two cells long up to 4.
  for (let h = 0; h < 9; h++) {
    const y = 22 - h;
    put(X, y, M.Stem, v, 300, 0, 2);
    if (h % 3 === 1) {
      const side = (Math.floor(h / 3) + X) % 2 === 0 ? -1 : 1;
      for (let reach = 1; reach <= (h <= 4 ? 2 : 1); reach++) put(X + side * reach, y, M.Stem, v, 300, 12, 0);
    }
  }
}

// The meadow, grown by the build's engine (the living film's recipe).
const { createFallbackEngine } = compileApp("heads-eng", ["engine.ts", "materials.ts"]).load("engine");
const MW = 160, MH = 96, e = createFallbackEngine(MW, MH, 11), p = (x, y, r, m, d = 100) => e.paint(x, y, r, m, d);
for (let x = 0; x < MW; x += 2) p(x, 93, 2, M.Wall);
for (let x = 6; x <= 86; x++) p(x, 86, 3, M.Soil, 55);
for (let x = 10; x <= 82; x += 7) p(x, 81, 0, M.Seed);
for (let x = 8; x <= 84; x += 4) p(x, 76, 1, M.Water);
for (let t = 1; t <= 3660; t++) e.tick();
const meadow = e.getCellBytes().slice();

const S = 6, MS = 4, MX0 = 2, MX1 = 90, MY0 = 58, MY1 = 92, GAP = 12;
const RW = SW * S + GAP + (MX1 - MX0) * MS, RH = Math.max(SH * S, (MY1 - MY0) * MS);
const OPTS = [[0, 0], [1, 0], [3, 0]];
const img = Buffer.alloc(RW * RH * OPTS.length * 3, 24);
const paint = (cells, w, h, x, y) => {
  const o = (y * w + x) * 8, k = cells[o];
  return (k && color({ kind: k, variant: cells[o + 1], age: cells[o + 2] | (cells[o + 3] << 8), energy: cells[o + 4] | (cells[o + 5] << 8), flags: cells[o + 6] | (cells[o + 7] << 8), time: TIME, cells, width: w, height: h, x, y })) || washAt(x, y);
};
OPTS.forEach(([head, seed], row) => {
  globalThis.__HEAD_OPT = head; globalThis.__SEED_OPT = seed;
  const block = (cells, w, h, x0, x1, y0, y1, s, left) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const c = paint(cells, w, h, x, y);
      for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) {
        const at = ((row * RH + (y - y0) * s + j) * RW + left + (x - x0) * s + i) * 3;
        img[at] = c[0]; img[at + 1] = c[1]; img[at + 2] = c[2];
      }
    }
  };
  block(shelf, SW, SH, 0, SW, 0, SH, S, 0);
  block(meadow, MW, MH, MX0, MX1, MY0, MY1, MS, SW * S + GAP);
});
writeFileSync(resolve(repo, ".tmp/heads/rows.raw"), img);
writeFileSync(resolve(repo, ".tmp/heads/rows.json"), JSON.stringify({ RW, RH, rows: OPTS.length, shelfW: SW * S }));
console.log("rows", OPTS.length, RW, "x", RH);
