// Texture or static? Neighbour-to-neighbour contrast inside each material's own painted mass, in play,
// and how much of a cell's colour changes from one tick to the next while nothing around it moves.
import { compileApp } from "../../scripts/compile-app.mjs";
import { redmeanDistance as d } from "../../scripts/redmean.mjs";
const app = compileApp("review-noise", ["engine.ts", "materials.ts", "rendering/materialColor.ts"]);
const { createFallbackEngine } = app.load("engine"), { MATERIAL: M } = app.load("materials"), { colorForCell } = app.load("rendering/materialColor");
const W = 60, H = 50, rows = [];
for (const k of ["Stardust", "Sand", "Soil", "Seed", "Rocket", "Moonwater", "Water", "Lava", "Stone", "Wood", "Moss", "Fungus", "Ice"]) {
  let near = [], flick = [];
  for (let seed = 1; seed <= 4; seed++) {
    const e = createFallbackEngine(W, H, seed); for (let x = 0; x < W; x += 2) e.paint(x, 48, 1, M.Wall);
    for (let y = 40; y < 47; y++) { e.paint(0, y, 1, M.Wall); }
    for (let t = 0; t < (k === "Stardust" ? 24 : 90); t++) { if (t < 30 && t % 3 === 0) e.paint(30, k === "Stardust" ? 14 : 38, 4, M[k], 55); e.tick(); }
    const shot = (time) => { const c = e.getCellBytes(), out = new Map(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const o = (y * W + x) * 8; if (c[o] !== M[k]) continue; if (![o - 8, o + 8, o - W * 8, o + W * 8].every((q) => c[q] === c[o])) continue; out.set(y * W + x, colorForCell({ kind: c[o], variant: c[o + 1], age: c[o + 2] | (c[o + 3] << 8), energy: c[o + 4] | (c[o + 5] << 8), flags: c[o + 6] | (c[o + 7] << 8), time, cells: c, width: W, height: H, x, y })); } return out; };
    const a = shot(5000), b = shot(5050);
    for (const [i, p] of a) { if (a.has(i + 1)) near.push(d(p, a.get(i + 1))); flick.push(d(p, b.get(i))); }
  }
  near.sort((p, q) => p - q); rows.push([k, near.length ? near[near.length >> 1] : NaN, near.length ? near[Math.floor(near.length * 0.9)] : NaN, 100 * flick.filter((v) => v > 45).length / flick.length, flick.length]);
}
rows.sort((a, b) => b[1] - a[1]);
console.log("body cells only (all four neighbours the same material); redmean\nmaterial    neighbour median   p90   cells flipping >45 in one 50ms frame");
for (const [k, m, p, f, n] of rows) console.log(k.padEnd(11), String(Math.round(m)).padStart(8), String(Math.round(p)).padStart(12), `${f.toFixed(1)}%`.padStart(16), `  (${n} cells)`);
