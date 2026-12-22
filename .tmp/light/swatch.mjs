// Scratch: every material as a 9x7 block at 4, 12 and 24 cells from a lava wall, today over lit. -> out/swatch.raw; and how far apart the pairs stay.
import { writeFileSync } from "node:fs"; import { load, frame, redmean, repo } from "./lib.mjs"; import { built } from "./real.mjs";
const s = load("swatch"), M = s.M, names = ["Wall", "Sand", "Water", "Soil", "Wood", "Stone", "Moss", "Seed", "Fungus", "Oil", "Ice", "Moonwater", "Flower", "Glass", "Stem", "Rocket", "Wellspring", "Smoke"], cols = names.length, CW = 12, W = cols * CW + 2, H = 46;
const hash = (x, y) => ((x * 73856093) ^ (y * 19349663)) >>> 0;
// one board per distance, so nothing shades anything: a lava floor, and a row of blocks above it
const rows = [3, 10, 22], out = Buffer.alloc(rows.length * 2 * W * 12 * 3), mean = {};
rows.forEach((gap, r) => { const c = new Uint8Array(W * H * 8), put = (x, y, k, e, a) => { const o = (y * W + x) * 8; c[o] = k; c[o + 1] = hash(x, y) & 7; c[o + 2] = a & 255; c[o + 3] = a >> 8; c[o + 4] = e & 255; c[o + 5] = e >> 8; };
  for (let x = 0; x < W; x++) for (let y = H - 5; y < H; y++) put(x, y, M.Lava, 250, 40); const y0 = H - 5 - gap - 8;
  names.forEach((n, i) => { for (let x = 0; x < 9; x++) for (let y = 0; y < 8; y++) put(2 + i * CW + x, y0 + y, M[n], n === "Flower" || n === "Stem" ? 150 : n === "Rocket" ? 0 : n === "Wellspring" ? 0 : 60, n === "Smoke" ? 20 : 200); });
  const { base } = frame(s, c, W, H, 700), px = built(c, W, H, 700, base);
  for (let y = 0; y < 12; y++) for (let x = 0; x < W; x++) for (let j = 0; j < 3; j++) { const i = (y0 - 2 + y) * W + x; out[((r * 2) * W * 12 + y * W + x) * 3 + j] = base[i * 3 + j]; out[((r * 2 + 1) * W * 12 + y * W + x) * 3 + j] = px[i * 4 + j]; }
  names.forEach((n, i) => { const a = [0, 0, 0], b = [0, 0, 0]; for (let x = 0; x < 9; x++) for (let y = 0; y < 8; y++) { const k = (y0 + y) * W + 2 + i * CW + x; for (let j = 0; j < 3; j++) { a[j] += base[k * 3 + j] / 72; b[j] += px[k * 4 + j] / 72; } } (mean[gap] ??= []).push([a, b]); }); });
writeFileSync(repo + "/.tmp/light/out/swatch.raw", out); console.log(W, 12 * 6);
for (const gap of rows) { const m = mean[gap]; console.log(`${gap} cells from lava, lit by:`, names.map((n, i) => `${n} ${redmean(m[i][0], m[i][1]).toFixed(0)}`).join(", ")); const near = []; for (let a = 0; a < cols; a++) for (let b = a + 1; b < cols; b++) near.push([redmean(m[a][1], m[b][1]), redmean(m[a][0], m[b][0]), names[a] + "/" + names[b]]); near.sort((x, y) => x[0] - y[0]); console.log("   closest lit pairs (lit, today):", near.slice(0, 7).map(([l, d, n]) => `${n} ${l.toFixed(0)} (${d.toFixed(0)})`).join(", ")); }
