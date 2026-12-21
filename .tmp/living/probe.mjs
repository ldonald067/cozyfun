// Scratch: a dry fungus block on a wall, printed as roles and colours, to see what draws where.
import { resolve } from "node:path";
import { compileApp } from "../../scripts/compile-app.mjs";
import { loadRenderer, M } from "../../scripts/interaction-scenes.mjs";
const repo = resolve(import.meta.dirname, "../..");
const { createFallbackEngine } = compileApp("living-probe", ["engine.ts", "materials.ts"]).load("engine");
const { colorForCell } = loadRenderer("living-probe-r", repo);
const W = 40, H = 20, e = createFallbackEngine(W, H, 3);
for (let x = 2; x < 38; x++) e.paint(x, 15, 0, M.Wall);
for (let x = 4; x < 36; x++) for (let y = 8; y <= 13; y++) e.paint(x, y, 0, M.Fungus);
e.tick();
const c = e.getCellBytes();
for (let y = 6; y < 14; y++) {
  let row = "";
  for (let x = 4; x < 36; x++) {
    const o = (y * W + x) * 8;
    if (c[o] !== M.Fungus) { row += "  .  "; continue; }
    const col = colorForCell({ kind: c[o], variant: c[o + 1], age: c[o + 2] | (c[o + 3] << 8), energy: c[o + 4] | (c[o + 5] << 8), flags: c[o + 6] | (c[o + 7] << 8), time: 0, cells: c, width: W, height: H, x, y });
    row += String(Math.round((col[0] * 0.3 + col[1] * 0.59 + col[2] * 0.11))).padStart(4) + " ";
  }
  console.log(y, row);
}
