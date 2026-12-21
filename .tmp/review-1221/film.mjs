// Films stardust, meteor, rocket and spark from the app's brush, with the page's glow approximated.
// node .tmp/review-1221/film.mjs -> strips/<scene>.raw + .json; sheet.py turns them into PNGs.
import { mkdirSync, writeFileSync } from "node:fs";
import { compileApp } from "../../scripts/compile-app.mjs";
const app = compileApp("review-film", ["engine.ts", "materials.ts", "rendering/materialColor.ts", "rendering/nightWash.ts"]);
const { createFallbackEngine } = app.load("engine"), { MATERIAL: M, CELL_FLAG: F } = app.load("materials");
const R = app.load("rendering/materialColor"), { washAt } = app.load("rendering/nightWash");
const W = 110, H = 90, S = 4, D = 55;
mkdirSync(".tmp/review-1221/strips", { recursive: true });
const floor = (e, k = M.Wall, y = 86) => { for (let x = 0; x < W; x += 2) e.paint(x, y, 2, k); };
const scenes = {
  stardust: { shots: [6, 20, 45, 120], setup: (e) => { floor(e); }, act: (e, t) => { if (t < 30) e.paint(55, 14, 4, M.Stardust, D); } },
  meteor: { shots: [6, 14, 24, 60], setup: (e) => { floor(e, M.Soil); }, act: (e, t) => { if (t === 0) e.paint(38, 8, 1, M.Meteor, 100); if (t === 0) e.paint(78, 8, 3, M.Meteor, D); } },
  rocket: { shots: [2, 12, 22, 32, 50], setup: (e) => { floor(e); for (let i = 0; i < 6; i++) e.paint(55, 74, 3, M.Rocket, D); for (let i = 0; i < 40; i++) e.tick(); }, act: (e, t) => { if (t === 0) e.paint(55, 80, 1, M.Fire, 100); } },
  spark: { shots: [0, 3, 6, 10, 14], setup: (e) => { floor(e); e.paint(55, 82, 0, M.Rocket, 100); for (let i = 0; i < 10; i++) e.tick(); e.paint(53, 82, 0, M.Fire, 100); let n = 0; for (; n < 200; n++) { e.tick(); const c = e.getCellBytes(); let s = 0; for (let i = 0; i < W * H; i++) if (c[i * 8] === M.Spark) s++; if (s > 12) break; } console.log("burst after", n); }, act: () => {} },
};
for (const [name, sc] of Object.entries(scenes)) {
  const e = createFallbackEngine(W, H, 7); sc.setup(e);
  const out = Buffer.alloc(sc.shots.length * W * H * 3); let t = 0;
  sc.shots.forEach((at, f) => {
    while (t < at) { sc.act(e, t); e.tick(); t++; }
    const c = e.getCellBytes(), glow = new Float32Array(W * H * 3), time = at * 50;
    const at8 = (x, y) => { const o = (y * W + x) * 8; return { kind: c[o], variant: c[o + 1], age: c[o + 2] | (c[o + 3] << 8), energy: c[o + 4] | (c[o + 5] << 8), flags: c[o + 6] | (c[o + 7] << 8) }; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const q = at8(x, y); if (!q.kind || !R.hasGlow(q.kind, q.flags, q.energy, q.age)) continue;
      const k = 0.9 * R.glowIntensity(q.kind, q.energy, q.age, time) / 255, col = R.glowColorFor(q.kind, q.flags, q.energy, q.age);
      for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const g = k * Math.exp(-(dx * dx + dy * dy) / 32) / (32 * Math.PI) ; for (let i = 0; i < 3; i++) glow[(Y * W + X) * 3 + i] += g * col[i]; }
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const q = at8(x, y), base = (q.kind && R.colorForCell({ ...q, time, cells: c, width: W, height: H, x, y })) || washAt(x, y);
      for (let i = 0; i < 3; i++) { const g = Math.min(1, glow[(y * W + x) * 3 + i] / 255), b = Math.max(0, Math.min(1, base[i] / 255)); out[(f * W * H + y * W + x) * 3 + i] = Math.round(255 * (1 - (1 - b) * (1 - g))); }
    }
  });
  writeFileSync(`.tmp/review-1221/strips/${name}.raw`, out);
  writeFileSync(`.tmp/review-1221/strips/${name}.json`, JSON.stringify({ W, H, S, shots: sc.shots }));
}
