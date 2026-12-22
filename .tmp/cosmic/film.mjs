// Scratch (2026-12-21): stardust, meteor, rocket and spark, today beside the build, same engine and dice, app brush, page glow approximated.
// node .tmp/cosmic/film.mjs [scene,...] -> out/<scene>.raw + .json; python3 .tmp/cosmic/sheet.py <scene> ... makes a GIF and stills.
import { existsSync, writeFileSync } from "node:fs"; import { resolve } from "node:path";
import { compileApp } from "../../scripts/compile-app.mjs";
const repo = resolve(import.meta.dirname, "../.."), FILES = ["engine.ts", "materials.ts", "rendering/materialColor.ts", "rendering/nightWash.ts"];
const side = (name, root) => { const files = existsSync(resolve(root, "app/src/rendering/wakes.ts")) ? [...FILES, "rendering/wakes.ts"] : FILES, a = compileApp(name, files, { root }); return { ...a.load("engine"), M: a.load("materials").MATERIAL, R: a.load("rendering/materialColor"), wash: a.load("rendering/nightWash").washAt, wakes: files.length > 4 ? a.load("rendering/wakes") : null }; };
const sides = [["Today", side("cosmic-base", resolve(repo, ".tmp/cosmic/base"))], ["Build", side("cosmic-now", repo)]];
const W = 110, H = 90, D = 55, M = sides[0][1].M;
const floor = (e, k = M.Wall, y = 86) => { for (let x = 0; x < W; x += 2) e.paint(x, y, 2, k, 100); };
const scenes = {
  stardust: { from: 0, frames: 110, setup: (e) => { floor(e); for (let x = 70; x < 104; x++) e.paint(x, 80, 3, M.Moonwater, 100); for (let y = 70; y < 86; y++) { e.paint(66, y, 0, M.Wall, 100); e.paint(107, y, 0, M.Wall, 100); } for (let x = 6; x < 30; x++) e.paint(x, 82, 1, M.Soil, 100); }, act: (e, t) => { if (t < 60 && t % 2 === 0) e.paint(38, 12, 4, M.Stardust, D); if (t > 50 && t < 62) e.paint(86, 30, 3, M.Stardust, D); } },
  meteor: { from: 0, frames: 100, setup: (e) => floor(e, M.Soil), act: (e, t) => { if (t === 0) { e.paint(24, 8, 1, M.Meteor, 100); e.paint(70, 8, 3, M.Meteor, D); } if (t === 40) e.paint(46, 8, 4, M.Meteor, D); } },
  rocket: { from: 0, frames: 80, setup: (e) => { floor(e); for (let i = 0; i < 5; i++) e.paint(55, 74, 3, M.Rocket, D); for (let i = 0; i < 40; i++) e.tick(); }, act: (e, t) => { if (t === 4) e.paint(55, 80, 1, M.Fire, 100); } },
  shell: { from: 0, frames: 60, setup: (e) => { floor(e); e.paint(30, 82, 0, M.Rocket, 100); e.paint(80, 82, 0, M.Rocket, 100); for (let i = 0; i < 10; i++) e.tick(); }, act: (e, t) => { if (t === 2) e.paint(28, 82, 0, M.Fire, 100); if (t === 0) e.paint(80, 60, 0, M.Meteor, 100); } },
};
for (const name of process.argv[2]?.split(",") ?? Object.keys(scenes)) {
  const sc = scenes[name], out = Buffer.alloc(sc.frames * 2 * W * H * 3);
  sides.forEach(([, s], p) => {
    const e = s.createFallbackEngine(W, H, 7); sc.setup(e); let t = 0;
    for (let f = 0; f < sc.frames; f++) {
      while (t < sc.from + f) { sc.act(e, t); e.tick(); t++; }
      const c = e.getCellBytes(), glow = new Float32Array(W * H * 3), base = new Float32Array(W * H * 3), air = new Float32Array(W * H), time = t * 50, R = s.R;
      const q8 = (i) => { const o = i * 8; return { kind: c[o], variant: c[o + 1], age: c[o + 2] | (c[o + 3] << 8), energy: c[o + 4] | (c[o + 5] << 8), flags: c[o + 6] | (c[o + 7] << 8) }; };
      for (let i = 0; i < W * H; i++) { const q = q8(i), x = i % W, y = (i / W) | 0, col = q.kind ? R.colorForCell({ ...q, time, cells: c, width: W, height: H, x, y }) : R.colorForCell({ ...q, time, cells: c, width: W, height: H, x, y }); base.set(col, i * 3); }
      if (s.wakes) for (let i = 0; i < W * H; i++) { const q = q8(i); if (s.wakes.leavesWake(q.kind, q.energy)) s.wakes.drawWake(c, W, H, i % W, (i / W) | 0, time, (x, y, col, a) => { const j = y * W + x; if (a <= air[j]) return; air[j] = a; const w = s.wash(x, y); for (let k = 0; k < 3; k++) base[j * 3 + k] = w[k] + (col[k] - w[k]) * a; }); }
      for (let i = 0; i < W * H; i++) { const q = q8(i); if (!q.kind || !R.hasGlow(q.kind, q.flags, q.energy, q.age)) continue; const x = i % W, y = (i / W) | 0, k = 0.9 * R.glowIntensity(q.kind, q.energy, q.age, time) / 255, col = R.glowColorFor(q.kind, q.flags, q.energy, q.age);
        for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const g = k * Math.exp(-(dx * dx + dy * dy) / 32) / (32 * Math.PI); for (let j = 0; j < 3; j++) glow[(Y * W + X) * 3 + j] += g * col[j]; } }
      const at = (f * 2 + p) * W * H * 3;
      for (let i = 0; i < W * H * 3; i++) { const g = Math.min(1, glow[i] / 255), b = Math.max(0, Math.min(1, base[i] / 255)); out[at + i] = Math.round(255 * (1 - (1 - b) * (1 - g))); }
    }
  });
  writeFileSync(resolve(repo, `.tmp/cosmic/out/${name}.raw`), out); writeFileSync(resolve(repo, `.tmp/cosmic/out/${name}.json`), JSON.stringify({ W, H, frames: sc.frames }));
}
