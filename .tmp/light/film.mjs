// Scratch: the owner's picture. Today and three lights on one scene. node film.mjs <scene> [frames] -> out/<scene>.raw + json
import { writeFileSync } from "node:fs"; import { resolve } from "node:path";
import { load, frame, haze, screen, repo } from "./lib.mjs"; import { lightField, lay, PARAMS as P } from "./light.mjs";
const s = load(`film-${process.argv[2]}`), M = s.M, W = 150, H = 84;
const block = (p, m, x0, x1, y0, y1) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) p(x, y, 0, m); };
const S = {
  yard: { warm: 900, paint: (p) => { for (let x = 0; x < W; x += 2) { p(x, 82, 1, M.Wall); p(x, 79, 1, M.Wall); } block(p, M.Stone, 4, 19, 50, 77); block(p, M.Wall, 53, 54, 70, 78); block(p, M.Wall, 92, 93, 70, 78); block(p, M.Water, 57, 89, 71, 77); block(p, M.Wall, 100, 102, 42, 78); block(p, M.Wall, 146, 147, 66, 78); for (let x = 106; x < 145; x += 2) p(x, 76, 1, M.Soil); for (let x = 110; x < 144; x += 8) p(x, 72, 0, M.Seed); },
    grow: (p, t) => { if (t < 700 && t % 70 === 0) for (let x = 110; x < 144; x += 8) p(x, 64, 1, M.Water, 60); if (t === 880) block(p, M.Wood, 30, 43, 74, 77); },
    act: (p, t) => { if (t % 4 === 0) p(31 + (t * 5) % 12, 71 - (t % 3), 2, M.Fire, 55); if (t === 70) { p(124, 40, 1, M.Rocket, 100); p(124, 42, 1, M.Fire, 100); } } },
  cave: { warm: 40, paint: (p) => { for (let x = 0; x < W; x += 2) p(x, 82, 1, M.Wall); block(p, M.Wall, 1, 5, 2, 80); block(p, M.Wall, 144, 148, 2, 80); block(p, M.Wall, 1, 148, 2, 10); block(p, M.Stone, 8, 34, 58, 79); block(p, M.Wall, 36, 38, 50, 79); block(p, M.Wall, 74, 76, 50, 79); block(p, M.Ice, 78, 92, 60, 79); block(p, M.Wall, 94, 96, 46, 79); block(p, M.Moonwater, 99, 141, 62, 79); block(p, M.Wood, 40, 44, 11, 30); block(p, M.Glass, 100, 112, 40, 42); },
    grow: () => {}, act: (p, t) => { if (t < 60) p(48 + (t * 7) % 18, 40, 2, M.Lava, 60); if (t === 90) p(120, 14, 4, M.Meteor, 55); } },
};
const name = process.argv[2] ?? "yard", sc = S[name], T = +(process.argv[3] ?? 140), e = s.make(W, H, 7), p = (x, y, r, m, d = 100) => e.paint(x, y, r, m, d);
sc.paint(p); for (let t = 0; t < sc.warm; t++) { sc.grow(p, t); e.tick(); }
const modes = [null, "soft", "shadow", "step"], out = Buffer.alloc(T * 4 * W * H * 3), ms = [0, 0, 0, 0];
for (let f = 0; f < T; f++) { sc.act(p, f); e.tick(); const c = e.getCellBytes(), time = f * 50, { base, air } = frame(s, c, W, H, time), h = haze(s, c, W, H, time);
  modes.forEach((m, k) => { const t0 = performance.now(), b = m ? lay(s, base, air, c, lightField(s, c, W, H, m, P), W, H, P, time) : base; ms[k] += performance.now() - t0; const at = (f * 4 + k) * W * H * 3; for (let i = 0; i < b.length; i++) out[at + i] = Math.round(screen(b[i], h[i])); }); }
writeFileSync(resolve(repo, `.tmp/light/out/${name}.raw`), out); writeFileSync(resolve(repo, `.tmp/light/out/${name}.json`), JSON.stringify({ W, H, T, n: 4 })); console.log(name, "ms a frame at 150x84:", ms.map((v) => (v / T).toFixed(1)).join(" "));
