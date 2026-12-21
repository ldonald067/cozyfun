// How frost and scorch land on a grown tulip head when painted with the app's brush: frozen/scorched/wet cells of the head over time.
import { compileApp } from "../../scripts/compile-app.mjs";
const app = compileApp("review-states", ["engine.ts", "materials.ts"]);
const { createFallbackEngine, BLOOM_SHAPES } = app.load("engine");
const { MATERIAL: M, CELL_FLAG: F } = app.load("materials");
const W = 40, H = 40;
function run(seed, act, ticks) {
  const e = createFallbackEngine(W, H, seed), c = new Uint8Array(W * H * 8);
  const set = (x, y, k, en = 0, age = 0, fl = 0, v = 0) => { const o = (y * W + x) * 8; c[o] = k; c[o + 1] = v & 255; c[o + 2] = age & 255; c[o + 3] = age >> 8; c[o + 4] = en & 255; c[o + 5] = en >> 8; c[o + 6] = fl & 255; c[o + 7] = fl >> 8; };
  for (let x = 0; x < W; x++) { set(x, 36, M.Wall); set(x, 35, M.Soil, 120, 40, F.Wet); }
  for (let i = 1; i <= 7; i++) set(20, 35 - i, M.Stem, 20, 50, i === 1 ? F.Rooted : 0, 4);
  set(20, 27, M.Flower, 95, 200, F.Rooted, 4);
  for (const [dx, dy] of BLOOM_SHAPES[4]) set(20 + dx, 27 + dy, M.Flower, 90, 180, 0, 4);
  e.loadCellBytes(c);
  let peak = 0, seen = 0, longest = 0, streak = 0;
  for (let t = 0; t <= ticks; t++) {
    act(e, t);
    const b = e.getCellBytes(); let sc = 0;
    for (let i = 0; i < W * H; i++) if (b[i * 8] === M.Flower && (b[i * 8 + 6] | (b[i * 8 + 7] << 8)) & F.Scorched) sc++;
    peak = Math.max(peak, sc); streak = sc >= 5 ? streak + 1 : 0; longest = Math.max(longest, streak); if (sc) seen++;
    e.tick();
  }
  return { peak, seen, longest };
}
const D = 55, soak = (e, t) => { if (t % 12 === 5 && t < 60) e.paint(20, 13, 5, M.Water, D); };
const heats = { "fire r1": [M.Fire, 1], "fire r3": [M.Fire, 3], "ember r1": [M.Ember, 1], "lava r1": [M.Lava, 1], "lava r3": [M.Lava, 3] };
for (const [name, [k, r]] of Object.entries(heats)) for (const [px, py] of [[26, 22], [20, 16]]) {
  const rs = Array.from({ length: 12 }, (_, s) => run(s + 1, (e, t) => { soak(e, t); if (t === 80) e.paint(px, py, r, k, D); }, 400));
  console.log(name.padEnd(9), `at ${px},${py}`, "peak scorched cells", rs.map((q) => q.peak).join(" "), "| ticks with 5+", rs.map((q) => q.longest).join(" "));
}
