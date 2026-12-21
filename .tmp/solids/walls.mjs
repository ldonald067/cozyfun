// Scratch: does a wall still show its blocks under each weather? Today above the build, on a clean
// 220x140 board. mortar = face lum minus mortar lum; beads = share of face cells a wet skin lifts by 40+.
// node .tmp/solids/walls.mjs
import { resolve } from "node:path";
import { loadRenderer, M } from "../../scripts/interaction-scenes.mjs";
const repo = resolve(import.meta.dirname, "../.."), F = { Wet: 1, Cosmic: 4, Frozen: 8, Scorched: 16 };
const lum = ([r, g, b]) => r * 0.3 + g * 0.59 + b * 0.11;
const avg = (r) => r.reduce((a, v) => a + v, 0) / (r.length || 1);
const W = 220, H = 140, cells = new Uint8Array(W * H * 8);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 8; cells[o] = M.Wall; cells[o + 1] = (x * 7 + y * 3) & 7; cells[o + 2] = 90; }
const states = { plain: 0, wet: F.Wet, frozen: F.Frozen, scorched: F.Scorched, cosmic: F.Cosmic };
for (const [i, root] of [".tmp/solids/base", "."].entries()) {
  const color = loadRenderer("walls" + i, resolve(repo, root)).colorForCell;
  const at = (x, y, flags) => color({ kind: M.Wall, variant: cells[(y * W + x) * 8 + 1], age: 90, energy: flags & F.Wet ? 60 : 0, flags, time: 5000, cells, width: W, height: H, x, y });
  const row = [];
  for (const [name, flags] of Object.entries(states)) {
    const face = [], mortar = [], here = new Map(), faces = [];
    for (let y = 8; y < H - 8; y++) for (let x = 8; x < W - 8; x++) {
      const off = ((y >> 2) & 1) * 2, bx = (x + off) & 7, by = y & 3, l = lum(at(x, y, flags));
      here.set(x * 1000 + y, l);
      if (bx === 0 || by === 0) mortar.push(l); else if (bx >= 2 && by >= 2) { face.push(l); faces.push([x, y]); }
    }
    // How often a joint cell is darker than a face cell: 1 is a wall you can read, 0.5 is static.
    const fs = [...face].sort((a, b) => a - b); let below = 0, k = 0;
    for (const m of [...mortar].sort((a, b) => a - b)) { while (k < fs.length && fs[k] <= m) k++; below += fs.length - k; }
    row.push(`${name} mortar ${(avg(face) - avg(mortar)).toFixed(1)} auc ${(below / (face.length * mortar.length)).toFixed(2)}${flags & (F.Wet | F.Cosmic) ? ` points ${(faces.filter(([x, y]) => { let t = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) t += here.get((x + dx) * 1000 + y + dy); return here.get(x * 1000 + y) - t / 8 > 25; }).length / faces.length).toFixed(3)}` : ""}`);
  }
  console.log(i ? "build:" : "today:", row.join(" | "));
}
