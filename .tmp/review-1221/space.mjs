// Which rectangles of the showcase stay empty for the first N ticks: room for new exhibits.
import { readFileSync } from "node:fs";
import { compileApp } from "../../scripts/compile-app.mjs";
const { createFallbackEngine } = compileApp("review-space", ["engine.ts", "materials.ts"]).load("engine");
const W = 220, H = 140, N = 60, wantW = +process.argv[2], wantH = +process.argv[3];
const e = createFallbackEngine(W, H, 3);
const src = readFileSync(".tmp/review-1221/after.bin");
const load = Object.getOwnPropertyNames(Object.getPrototypeOf(e)).filter((k) => /cell|load|set/i.test(k));
if (!process.argv[2]) { console.log(load); process.exit(); }
e.loadCellBytes ? e.loadCellBytes(src) : e.setCellBytes(src);
const used = new Uint8Array(W * H);
for (let t = 0; t <= N; t++) { const c = e.getCellBytes(); for (let i = 0; i < W * H; i++) if (c[i * 8]) used[i] = 1; e.tick(); }
for (let y = 0; y < H; y += 2) console.log(String(y).padStart(3), Array.from({ length: W / 2 }, (_, x) => used[y * W + x * 2] || used[y * W + x * 2 + 1] || used[(y + 1) * W + x * 2] ? "#" : ".").join(""));
const fits = [];
for (let y = 0; y + wantH <= H; y++) for (let x = 0; x + wantW <= W; x++) { let ok = 1; for (let j = 0; ok && j < wantH; j++) for (let i = 0; i < wantW; i++) if (used[(y + j) * W + x + i]) { ok = 0; break; } if (ok) fits.push([x, y]); }
console.log(fits.length, "fits", JSON.stringify(fits.filter((_, i) => i % Math.ceil(fits.length / 30) === 0)));
