// Scratch: run the showcase script with stubs, settle it 40 ticks in the JS engine, and print
// an occupancy map (letters by kind) of a window. node .tmp/mushrooms/showcase-map.mjs x0 y0 x1 y1 [ticks]
import { materialShowcaseScript } from "../../scripts/material-showcase.mjs";
import { compileApp } from "../../scripts/compile-app.mjs";
const [x0, y0, x1, y1, T = 40] = process.argv.slice(2).map(Number);
let saved;
globalThis.localStorage = { setItem: (_, v) => { saved = JSON.parse(v); } };
globalThis.document = { querySelector: () => ({ click() {} }) };
eval(materialShowcaseScript());
const bytes = Uint8Array.from(atob(saved.cells), (c) => c.charCodeAt(0));
const app = compileApp("showcase-map", ["engine.ts", "materials.ts"]);
const { createFallbackEngine } = app.load("engine");
const { MATERIAL: M, MUSHROOM_FRUIT } = app.load("materials");
const e = createFallbackEngine(saved.width, saved.height, 1);
e.loadCellBytes(bytes);
for (let t = 0; t < T; t++) e.tick();
const c = e.getCellBytes(), W = saved.width;
const name = Object.fromEntries(Object.entries(M).map(([k, v]) => [v, k]));
console.log("    " + Array.from({ length: x1 - x0 + 1 }, (_, i) => ((x0 + i) % 10 === 0 ? String(((x0 + i) / 10) % 10) : " ")).join(""));
const kinds = {};
for (let y = y0; y <= y1; y++) {
  let r = String(y).padStart(3) + " ";
  for (let x = x0; x <= x1; x++) {
    const o = (y * W + x) * 8, k = name[c[o]];
    r += k === "Empty" ? "." : k === "Fungus" && (c[o + 6] & MUSHROOM_FRUIT) ? "M" : (process.env.KINDS ? (kinds[k] = (kinds[k] ?? 0) + 1, k[0]) : k[0]);
  }
  console.log(r);
}
if (process.env.KINDS) console.log(kinds);
