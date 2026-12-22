// Scratch: the shower question. How many rocks reach the ground, and what the same dab then does to a garden, today and in two mocks.
// node .tmp/cosmic/shower.mjs [N seeds] -> table, and out/shower.raw for shower.py
import { writeFileSync } from "node:fs"; import { resolve } from "node:path"; import { compileApp } from "../../scripts/compile-app.mjs";
const repo = resolve(import.meta.dirname, "../.."), F = ["engine.ts", "materials.ts", "rendering/materialColor.ts", "rendering/nightWash.ts", "rendering/wakes.ts"];
const sides = [["Today's rule", "."], ["Falls as one mass", ".tmp/cosmic/mockA"], ["Strings out", ".tmp/cosmic/mockB"]].map(([label, r], i) => ({ label, a: compileApp(`cosmic-shower-${i}`, F, { root: resolve(repo, r) }) }));
const M = sides[0].a.load("materials").MATERIAL, W = 220, H = 140, N = Number(process.argv[2] ?? 12);
for (const s of sides) {
  const make = s.a.load("engine").createFallbackEngine; let painted = 0, landed = 0, air = 0, ticks = 0; const left = { Stone: 0, Stardust: 0, Fire: 0, soil: 0, moss: 0 };
  for (let seed = 1; seed <= N; seed++) {
    const e = make(W, H, seed); for (let x = 60; x < 160; x += 2) e.paint(x, 136, 2, M.Soil, 100); for (let x = 60; x < 160; x += 2) e.paint(x, 132, 1, M.Moss, 100);
    for (let i = 0; i < 30; i++) e.tick(); const count = (k) => { const c = e.getCellBytes(); let n = 0; for (let i = 0; i < W * H; i++) if (c[i * 8] === M[k]) n++; return n; };
    const soil0 = count("Soil"), moss0 = count("Moss"); e.paint(110, 10, 4, M.Meteor, 55); painted += count("Meteor");
    let prev = e.getCellBytes().slice(), done = 0, fire = 0;
    for (let t = 0; t < 420; t++) { e.tick(); const now = e.getCellBytes().slice();
      for (let i = 0; i < W * H; i++) if (prev[i * 8] === M.Meteor && now[i * 8] !== M.Meteor && (now[i * 8] === M.Stardust || now[i * 8] === M.Stone)) { const y = (i / W) | 0; if (y > 110) landed++; else air++; }
      const rocks = count("Meteor"); if (!rocks && !done) done = t; fire = Math.max(fire, count("Fire")); prev = now; }
    ticks += done; left.Stone += count("Stone"); left.Fire += fire; left.soil += soil0 - count("Soil"); left.moss += moss0 - count("Moss");
  }
  const f = (v) => (v / N).toFixed(1);
  console.log(`${s.label.padEnd(18)} painted ${f(painted)} | landed ${f(landed)} | stopped in the air ${f(air)} | last rock gone at ${(ticks / N / 20).toFixed(1)}s | after 21s: stone ${f(left.Stone)}, moss lost ${f(left.moss)}, soil lost ${f(left.soil)}, most fire at once ${f(left.Fire)}`);
}
const CW = 70, X0 = 75, T = 150, out = Buffer.alloc(T * 3 * CW * H * 3);
sides.forEach((s, p) => {
  const e = s.a.load("engine").createFallbackEngine(W, H, 5), R = s.a.load("rendering/materialColor"), K = s.a.load("rendering/wakes"), { washAt } = s.a.load("rendering/nightWash");
  for (let x = 60; x < 160; x += 2) e.paint(x, 138, 2, M.Soil, 100);
  for (let f = 0; f < T; f++) {
    if (f === 4) e.paint(110, 10, 4, M.Meteor, 55); e.tick();
    const c = e.getCellBytes(), g = new Float32Array(CW * H * 3), base = new Float32Array(CW * H * 3), al = new Float32Array(CW * H), time = f * 50;
    const q = (x, y) => { const o = (y * W + x) * 8; return { kind: c[o], variant: c[o + 1], age: c[o + 2] | (c[o + 3] << 8), energy: c[o + 4] | (c[o + 5] << 8), flags: c[o + 6] | (c[o + 7] << 8) }; };
    for (let y = 0; y < H; y++) for (let x = X0; x < X0 + CW; x++) base.set(R.colorForCell({ ...q(x, y), time, cells: c, width: W, height: H, x, y }), (y * CW + x - X0) * 3);
    for (let y = 0; y < H; y++) for (let x = X0; x < X0 + CW; x++) { const z = q(x, y); if (!z.kind) continue;
      if (K.leavesWake(z.kind, z.energy)) K.drawWake(c, W, H, x, y, time, (nx, ny, col, a) => { const j = ny * CW + nx - X0; if (nx < X0 || nx >= X0 + CW || a <= al[j]) return; al[j] = a; const w = washAt(nx, ny); for (let k = 0; k < 3; k++) base[j * 3 + k] = w[k] + (col[k] - w[k]) * a; });
      if (!R.hasGlow(z.kind, z.flags, z.energy, z.age)) continue; const k = 0.9 * R.glowIntensity(z.kind, z.energy, z.age, time) / 255, col = R.glowColorFor(z.kind, z.flags, z.energy, z.age);
      for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) { const X = x - X0 + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= CW || Y >= H) continue; const v = k * Math.exp(-(dx * dx + dy * dy) / 32) / (32 * Math.PI); for (let i = 0; i < 3; i++) g[(Y * CW + X) * 3 + i] += v * col[i]; } }
    const at = (f * 3 + p) * CW * H * 3; for (let i = 0; i < CW * H * 3; i++) out[at + i] = Math.round(255 * (1 - (1 - Math.max(0, Math.min(1, base[i] / 255))) * (1 - Math.min(1, g[i] / 255))));
  }
});
writeFileSync(resolve(repo, ".tmp/cosmic/out/shower.raw"), out);
