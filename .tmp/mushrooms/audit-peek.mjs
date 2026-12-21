// Scratch: the mushroom audit scene, printed. node .tmp/mushrooms/audit-peek.mjs <seed> <tick>...
import { compileApp } from "../../scripts/compile-app.mjs";
const app = compileApp("shroom-apeek", ["engine.ts", "materials.ts"]);
const { createFallbackEngine, MUSHROOM_SHAPES } = app.load("engine");
const { MATERIAL: M, MUSHROOM_FRUIT, MUSHROOM_BASE } = app.load("materials");
const [seed, ...ticks] = process.argv.slice(2).map(Number);
const W = 40, H = 34, e = createFallbackEngine(W, H, seed), p = (x, y, r, m, d = 100) => e.paint(x, y, r, m, d);
for (let x = 6; x <= 34; x++) for (let y = 24; y <= 27; y++) p(x, y, 0, M.Wood);
p(20, 21, 3, M.Fungus, 55);
for (let x = 1; x < W; x += 3) p(x, H - 4, 1, M.Wall);
const name = Object.fromEntries(Object.entries(M).map(([k, v]) => [v, k]));
const sym = { Empty: ".", Water: "~", Fungus: "f", Wood: "W", Soil: "s", Moss: "m", Wall: "#", Steam: "^" };
for (let t = 1; t <= Math.max(...ticks); t++) {
  e.tick();
  if (!ticks.includes(t)) continue;
  const c = e.getCellBytes();
  console.log("t", t);
  for (let y = 8; y < H; y++) {
    let r = String(y).padStart(3) + " ";
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 8, k = name[c[o]], fl = c[o + 6] | (c[o + 7] << 8);
      r += k === "Fungus" && fl & MUSHROOM_FRUIT ? (fl & MUSHROOM_BASE ? "B" : String(c[o + 1] % 6)) : sym[k] ?? "?";
    }
    console.log(r);
  }
}
