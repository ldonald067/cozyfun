// Today against the mock: where a default dab of meteors ends up, what overwrote the rocks nobody
// accounted for, and a filmstrip of both. Default brush, app density, 220x140.
import { writeFileSync } from "node:fs";
import { compileApp } from "../../scripts/compile-app.mjs";
const F = ["engine.ts", "materials.ts", "rendering/materialColor.ts", "rendering/nightWash.ts"];
const sides = [["Today", "."], ["Mock", ".tmp/review-1221/mock"]].map(([label, root], i) => ({ label, app: compileApp("review-m3-" + i, F, { root }) }));
const { MATERIAL: M } = sides[0].app.load("materials"), name = (k) => Object.keys(M).find((n) => M[n] === k);
const W = 220, H = 140, N = 24;
for (const s of sides) {
  const make = s.app.load("engine").createFallbackEngine; let painted = 0, ground = 0, own = 0, fate = {}, high = 0, stone = 0, last = 0;
  for (let seed = 1; seed <= N; seed++) {
    const e = make(W, H, seed); for (let x = 60; x < 160; x += 2) e.paint(x, 138, 2, M.Soil, 100); e.paint(110, 10, 4, M.Meteor, 55);
    let prev = e.getCellBytes().slice(); for (let i = 0; i < W * H; i++) if (prev[i * 8] === M.Meteor) painted++;
    for (let t = 0; t < 160; t++) {
      e.tick(); const now = e.getCellBytes().slice(); const claimed = new Set();
      for (let i = W * (H - 1) - 1; i >= 0; i--) if (prev[i * 8] === M.Meteor) {
        last = Math.max(last, t); const spots = [i + W, i + W + 1, i + W - 1, i].filter((q) => now[q * 8] === M.Meteor && !claimed.has(q));
        if (spots.length) { claimed.add(spots[0]); continue; }
        const b = prev[(i + W) * 8];
        if (now[i * 8] === M.Stardust || now[i * 8] === M.Stone) { b === M.Soil ? ground++ : own++; } else { const k = `${name(now[(i + W) * 8])}`; fate[k] = (fate[k] ?? 0) + 1; }
      }
      if (t === 40) for (let i = 0; i < W * 40; i++) { if (now[i * 8] === M.Stardust) high++; if (now[i * 8] === M.Stone) stone++; }
      prev = now;
    }
  }
  const f = (v) => (v / N).toFixed(1);
  console.log(`${s.label}: painted ${f(painted)} | stopped on the soil ${f(ground)} | stopped in the air ${f(own)} | overwritten mid-fall, cell below became: ${JSON.stringify(Object.fromEntries(Object.entries(fate).map(([k, v]) => [k, f(v)])))} | left hanging in the top 40 rows at 2 s: ${f(high)} stardust`);
}
// Filmstrip, both sides, one seed, same dab.
const shots = [3, 9, 18, 40, 62, 75], S = 3, X0 = 70, X1 = 150, CW = X1 - X0;
const out = Buffer.alloc(shots.length * 2 * CW * H * 3);
sides.forEach((s, p) => {
  const e = s.app.load("engine").createFallbackEngine(W, H, 5), R = s.app.load("rendering/materialColor"), { washAt } = s.app.load("rendering/nightWash");
  for (let x = 60; x < 160; x += 2) e.paint(x, 138, 2, M.Soil, 100); e.paint(110, 10, 4, M.Meteor, 55); let t = 0;
  shots.forEach((at, f) => {
    while (t < at) { e.tick(); t++; } const c = e.getCellBytes(), g = new Float32Array(W * H * 3), time = at * 50;
    const q = (x, y) => { const o = (y * W + x) * 8; return { kind: c[o], variant: c[o + 1], age: c[o + 2] | (c[o + 3] << 8), energy: c[o + 4] | (c[o + 5] << 8), flags: c[o + 6] | (c[o + 7] << 8) }; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const z = q(x, y); if (!z.kind || !R.hasGlow(z.kind, z.flags, z.energy, z.age)) continue; const k = 0.9 * R.glowIntensity(z.kind, z.energy, z.age, time) / 255, col = R.glowColorFor(z.kind, z.flags, z.energy, z.age); for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const v = k * Math.exp(-(dx * dx + dy * dy) / 32) / (32 * Math.PI); for (let i = 0; i < 3; i++) g[(Y * W + X) * 3 + i] += v * col[i]; } }
    for (let y = 0; y < H; y++) for (let x = X0; x < X1; x++) { const z = q(x, y), base = (z.kind && R.colorForCell({ ...z, time, cells: c, width: W, height: H, x, y })) || washAt(x, y); for (let i = 0; i < 3; i++) { const G = Math.min(1, g[(y * W + x) * 3 + i] / 255), b = Math.max(0, Math.min(1, base[i] / 255)); out[((p * shots.length + f) * CW * H + y * CW + x - X0) * 3 + i] = Math.round(255 * (1 - (1 - b) * (1 - G))); } }
  });
});
writeFileSync(".tmp/review-1221/strips/m3.raw", out); writeFileSync(".tmp/review-1221/strips/m3.json", JSON.stringify({ CW, H, S, shots }));
