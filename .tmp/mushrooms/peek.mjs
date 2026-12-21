// Scratch: replay the living film's build engine to a tick and print kinds/flags in a box.
// node .tmp/mushrooms/peek.mjs <tick> <x0> <y0> <x1> <y1>
import { resolve } from "node:path";
import { compileApp } from "../../scripts/compile-app.mjs";
import { M } from "../../scripts/interaction-scenes.mjs";
const [T, x0, y0, x1, y1] = process.argv.slice(2).map(Number);
const repo = resolve(import.meta.dirname, "../..");
const app = compileApp("shroom-peek", ["engine.ts", "materials.ts"]);
const { createFallbackEngine } = app.load("engine");
const W = 160, H = 96, e = createFallbackEngine(W, H, 11), p = (x, y, r, m, d = 100) => e.paint(x, y, r, m, d);
for (let x = 0; x < W; x += 2) p(x, 93, 2, M.Wall);
for (let x = 6; x <= 86; x++) p(x, 86, 3, M.Soil, 55);
for (let x = 10; x <= 82; x += 7) p(x, 81, 0, M.Seed);
for (let x = 8; x <= 84; x += 4) p(x, 76, 1, M.Water);
for (let x = 96; x <= 124; x++) p(x, 87, 0, M.Wood);
p(98, 85, 0, M.Moss); p(122, 85, 0, M.Fungus);
for (let x = 96; x <= 124; x++) for (let y = 58; y <= 61; y++) p(x, y, 0, M.Wood);
p(98, 55, 1, M.Fungus);
for (let x = 133; x <= 153; x++) for (let y = 84; y <= 89; y++) p(x, y, 0, M.Wall);
for (let x = 134; x <= 152; x += 2) p(x, 81, 0, M.Moss);
for (let x = 132; x <= 154; x++) p(x, 61, 2, M.Soil);
for (let x = 130; x <= 156; x++) p(x, 65, 0, M.Wall);
p(140, 57, 2, M.Seed); p(148, 57, 1, M.Fungus); p(143, 50, 3, M.Water);
for (let t = 1; t <= T; t++) {
  if (t < 300 && t % 12 === 0) p(104, 70, 0, M.Water);
  if (t >= 150 && t < 450 && t % 10 === 0) p(143, 70, 2, M.Water, 30);
  e.tick();
}
const c = e.getCellBytes(), name = Object.fromEntries(Object.entries(M).map(([k, v]) => [v, k]));
const sym = { Empty: ".", Water: "~", Fungus: "f", Wood: "W", Soil: "s", Moss: "m", Stem: "|", Flower: "*", Wall: "#", Seed: "o", Pollen: "'", Steam: "^" };
for (let y = y0; y <= y1; y++) {
  let r = String(y).padStart(3) + " ";
  for (let x = x0; x <= x1; x++) {
    const o = (y * W + x) * 8, k = name[c[o]], fl = c[o + 6] | (c[o + 7] << 8);
    r += k === "Fungus" && fl & 64 ? (fl & 2 ? "B" : "F") : sym[k] ?? "?";
  }
  console.log(r);
}
