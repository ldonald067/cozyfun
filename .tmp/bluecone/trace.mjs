// One seed of the blue cone scene: every mushroom base, when it rose, and the mat's charge then. node .tmp/bluecone/trace.mjs <variant> <k,...>
import { CHECKS, M, F, STRIDE, jsEngine, FLOOR_FROM_BOTTOM } from "../../scripts/interaction-scenes.mjs";
import { compileApp } from "../../scripts/compile-app.mjs";
import { resolve } from "node:path";
const [name, ks] = [process.argv[2], process.argv[3].split(",").map(Number)];
const app = compileApp(`bluecone-t-${name}`, ["engine.ts", "materials.ts"], { root: resolve(`.tmp/bluecone/v-${name}`) });
const { MUSHROOM_FRUIT: FR, MUSHROOM_BASE: BA } = app.load("materials"), { MUSHROOM_SHAPES, createFallbackEngine } = app.load("engine");
const c = CHECKS.find((q) => q.role === "fruits the blue cone when moonwater feeds it"), { w, h } = c;
for (const k of ks) {
  const e = createFallbackEngine(w, h, c.seed + 1000 * k), p = (x, y, r, m, d = 100) => e.paint(x, y, r, m, d);
  c.paint(p); for (let x = 1; x < w; x += 3) p(x, h - FLOOR_FROM_BOTTOM, 1, M.Wall);
  const seen = new Map(); let line = [];
  for (let t = 1; t <= c.ticks; t++) {
    c.act(p, t); e.tick(); const b = e.getCellBytes(), f = (i) => b[i * STRIDE + 6] | (b[i * STRIDE + 7] << 8); let mat = 0, ch = 0; const bases = [];
    for (let i = 0; i < w * h; i++) if (b[i * STRIDE] === M.Fungus) { if ((f(i) & (FR | BA)) === (FR | BA)) bases.push(i); else if (!(f(i) & FR)) { mat++; if (f(i) & F.Cosmic) ch++; } }
    for (const i of bases) { const o = MUSHROOM_SHAPES[b[i * STRIDE + 1]].filter(([dx, dy]) => { const q = i + dy * w + dx; return b[q * STRIDE] === M.Fungus && f(q) & FR; }).length; if (!seen.has(i)) seen.set(i, { v: b[i * STRIDE + 1], t, ch, mat, at: `${i % w},${(i / w) | 0}`, o }); seen.get(i).o = Math.max(seen.get(i).o, o); seen.get(i).last = t; }
    if (t % 600 === 599) line.push(`t${t + 1} mat ${mat} charged ${ch}`);
  }
  console.log(`#${k}: ${[...seen.values()].map((s) => `design ${s.v} rose t${s.t} at ${s.at} (mat ${s.mat}, charged ${s.ch}), opened ${s.o}/${MUSHROOM_SHAPES[s.v].length}, last seen t${s.last}`).join(" | ") || "no mushroom at all"}\n    ${line.join("; ")}`);
}
