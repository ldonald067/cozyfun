// Scratch: fungus as the app paints it (radius 4, density 55) on a soil bed and on a wood plank,
// today above the build, at 300 and 900 ticks. node .tmp/living/dab.mjs [seed] -> dab.png
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { compileApp } from "../../scripts/compile-app.mjs";
import { loadRenderer, M } from "../../scripts/interaction-scenes.mjs";
const repo = resolve(import.meta.dirname, "../.."), seed = Number(process.argv[2] ?? 5);
const { createFallbackEngine } = compileApp("living-dab", ["engine.ts", "materials.ts"]).load("engine");
const { washAt } = compileApp("living-dabwash", ["rendering/nightWash.ts", "materials.ts"]).load("rendering/nightWash");
const LOOKS = [".tmp/living/base", "."].map((root, i) => loadRenderer("living-dab" + i, resolve(repo, root)).colorForCell);
const W = 72, H = 30, S = 8;
const e = createFallbackEngine(W, H, seed), p = (x, y, r, m, d = 100) => e.paint(x, y, r, m, d);
for (let x = 0; x < W; x += 2) p(x, 28, 1, M.Wall);
for (let x = 3; x <= 32; x++) p(x, 24, 2, M.Soil);
for (let x = 40; x <= 68; x++) for (let y = 22; y <= 25; y++) p(x, y, 0, M.Wood);
p(17, 18, 4, M.Fungus, 55); p(54, 17, 4, M.Fungus, 55);
const rows = [];
let t = 0;
for (const at of [300, 900]) {
  while (t < at) { t++; e.tick(); }
  const cells = e.getCellBytes();
  for (const color of LOOKS) {
    const img = Buffer.alloc(W * S * H * S * 3);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 8, kind = cells[o];
      const c = (kind && color({ kind, variant: cells[o + 1], age: cells[o + 2] | (cells[o + 3] << 8), energy: cells[o + 4] | (cells[o + 5] << 8), flags: cells[o + 6] | (cells[o + 7] << 8), time: at * 50, cells, width: W, height: H, x, y })) || washAt(x, y);
      for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) { const q = ((y * S + dy) * W * S + x * S + dx) * 3; for (let i = 0; i < 3; i++) img[q + i] = Math.max(0, Math.min(255, Math.round(c[i]))); }
    }
    rows.push(img);
  }
}
writeFileSync(resolve(repo, ".tmp/living/dab.raw"), Buffer.concat(rows));
execFileSync("python3", ["-c", `
from PIL import Image, ImageDraw
W,H=${W * S},${H * S}
raw=open('.tmp/living/dab.raw','rb').read()
labels=['Today, 15 s','Build, 15 s','Today, 45 s','Build, 45 s']
im=Image.new('RGB',(W,4*(H+18)),(24,24,30)); d=ImageDraw.Draw(im)
for i in range(4):
  im.paste(Image.frombytes('RGB',(W,H),raw[i*W*H*3:(i+1)*W*H*3]),(0,i*(H+18)+18)); d.text((4,i*(H+18)+3),labels[i],fill=(235,235,240))
im.save('.tmp/living/dab.png')`], { cwd: repo });
console.log("dab.png");
