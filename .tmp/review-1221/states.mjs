// How frost and scorch land on a grown tulip head when painted with the app's brush: frozen/scorched/wet cells of the head over time.
import { compileApp } from "../../scripts/compile-app.mjs";
const app = compileApp("review-states", ["engine.ts", "materials.ts"]);
const { createFallbackEngine, BLOOM_SHAPES } = app.load("engine");
const { MATERIAL: M, CELL_FLAG: F } = app.load("materials");
const W = 40, H = 40;
function run(name, act, every, ticks) {
  const e = createFallbackEngine(W, H, 3), c = new Uint8Array(W * H * 8);
  const set = (x, y, k, en = 0, age = 0, fl = 0, v = 0) => { const o = (y * W + x) * 8; c[o] = k; c[o + 1] = v & 255; c[o + 2] = age & 255; c[o + 3] = age >> 8; c[o + 4] = en & 255; c[o + 5] = en >> 8; c[o + 6] = fl & 255; c[o + 7] = fl >> 8; };
  for (let x = 0; x < W; x++) { set(x, 36, M.Wall); set(x, 35, M.Soil, 120, 40, F.Wet); }
  for (let i = 1; i <= 7; i++) set(20, 35 - i, M.Stem, 20, 50, i === 1 ? F.Rooted : 0, 4);
  set(20, 27, M.Flower, 95, 200, F.Rooted, 4);
  for (const [dx, dy] of BLOOM_SHAPES[4]) set(20 + dx, 27 + dy, M.Flower, 90, 180, 0, 4);
  e.loadCellBytes(c);
  const out = [];
  for (let t = 0; t <= ticks; t++) {
    if (act) act(e, t);
    if (t % every === 0) {
      const b = e.getCellBytes(); let fl = 0, fr = 0, sc = 0, wet = 0;
      for (let y = 14; y < 29; y++) for (let x = 12; x < 29; x++) { const o = (y * W + x) * 8; if (b[o] !== M.Flower) continue; fl++; const f = b[o + 6] | (b[o + 7] << 8); if (f & F.Frozen) fr++; if (f & F.Scorched) sc++; if (f & F.Wet) wet++; }
      out.push(`t${t}: ${fl} cells, ${fr} frozen, ${sc} scorched, ${wet} wet`);
    }
    e.tick();
  }
  console.log("\n" + name + "\n  " + out.join("\n  "));
}
const D = 55;
run("nothing", null, 100, 400);
run("ice dab r4 beside the head", (e, t) => { if (t === 5) e.paint(27, 22, 4, M.Ice, D); }, 40, 400);
run("ice dab r4 on the head", (e, t) => { if (t === 5) e.paint(20, 20, 4, M.Ice, D); }, 40, 400);
run("fire dab r3 beside the head", (e, t) => { if (t === 5) e.paint(27, 24, 3, M.Fire, D); }, 10, 80);
run("water, then fire beside", (e, t) => { if (t === 5) e.paint(20, 14, 4, M.Water, D); if (t === 60) e.paint(27, 24, 3, M.Fire, D); }, 20, 160);
