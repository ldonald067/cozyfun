// Scratch: lava at rest outside a pool's banks after a landing, and what fills the pool. node rim.mjs <deep> <half> <seeds> <mode 8|9>
import { resolve } from "node:path"; import { compileApp } from "../../scripts/compile-app.mjs";
const [deep, half, seeds, mode] = process.argv.slice(2).map(Number), repo = resolve(import.meta.dirname, "../.."), W = 120, H = 86;
const a = compileApp(`lavasplash-rim-${deep}-${half}-${mode}`, ["engine.ts", "materials.ts"], ...(mode === 8 ? [{ root: resolve(repo, ".tmp/lavasplash/live") }] : [])), M = a.load("materials").MATERIAL;
for (const brush of [1, 4]) for (let seed = 1; seed <= seeds; seed++) { const e = a.load("engine").createFallbackEngine(W, H, seed), b = e.getCellBytes().slice();
  for (let x = 0; x < W; x++) for (let y = 58; y < H; y++) { const bank = Math.abs(x - 60) > half, k = y >= 82 ? M.Wall : bank || y >= 60 + deep ? M.Stone : y >= 60 ? M.Lava : 0; if (k) { const i = (y * W + x) * 8; b[i] = k; b[i + 2] = k === M.Stone ? 200 : 0; if (k === M.Lava) b[i + 4] = 200; } }
  e.loadCellBytes(b); if (brush === 1) e.paint(60, 58, 0, M.Meteor, 100); else e.paint(60, 20, 4, M.Meteor, 55); const at = {}; let first = 0;
  for (let t = 1; t <= 300; t++) { e.tick(); const c = e.getCellBytes(); for (let i = 0; i < c.length; i += 8) if (c[i] === M.Lava && !(c[i + 6] & 64)) { const x = (i / 8) % W, y = (i / 8 / W) | 0; if (Math.abs(x - 60) > half) { first ||= t; at[`${x - 60},${60 - y}`] = (at[`${x - 60},${60 - y}`] ?? 0) + 1; } } }
  if (first) console.log(`${mode === 8 ? "live" : "new"} brush ${brush} seed ${seed}: from tick ${first}`, JSON.stringify(at).slice(0, 200)); }
