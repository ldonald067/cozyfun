// Scratch: the audit's mushroom scene on N seeds in the JS engine. First tick a mushroom
// stands whole, and how many stood. node .tmp/mushrooms/sweep.mjs [seeds] [ticks] [log rows]
import { compileApp } from "../../scripts/compile-app.mjs";
const app = compileApp("shroom-sweep", ["engine.ts", "materials.ts"]);
const { createFallbackEngine, MUSHROOM_SHAPES } = app.load("engine");
const { MATERIAL: M, MUSHROOM_FRUIT: FR, MUSHROOM_BASE: BA } = app.load("materials");
const [N = 16, T = 2400] = process.argv.slice(2).map(Number);
const W = 40, H = 34, rows = [];
for (let k = 0; k < N; k++) {
  const seed = 154 + 1000 * k, e = createFallbackEngine(W, H, seed), p = (x, y, r, m, d = 100) => e.paint(x, y, r, m, d);
  for (let x = 6; x <= 34; x++) for (let y = 24; y <= 27; y++) p(x, y, 0, M.Wood);
  p(20, 21, 3, M.Fungus, 55);
  for (let x = 1; x < W; x += 3) p(x, H - 4, 1, M.Wall);
  let first = -1, bases = new Set(), woodGone = -1;
  for (let t = 1; t <= T; t++) {
    e.tick();
    if (t % 20) continue;
    const c = e.getCellBytes(); let wood = 0;
    for (let i = 0; i < W * H; i++) {
      if (c[i * 8] === M.Wood) wood++;
      const f = c[i * 8 + 6] | (c[i * 8 + 7] << 8);
      if (c[i * 8] !== M.Fungus || (f & (FR | BA)) !== (FR | BA)) continue;
      const v = c[i * 8 + 1], x = i % W, y = (i / W) | 0;
      bases.add(`${x},${y},${v}`);
      const whole = MUSHROOM_SHAPES[v].every(([dx, dy]) => { const j = (y + dy) * W + x + dx; return c[j * 8] === M.Fungus && (c[j * 8 + 6] & FR); });
      if (whole && first < 0) first = t;
    }
    if (!wood && woodGone < 0) woodGone = t;
  }
  rows.push(`seed ${seed}: first whole ${first}, mushrooms ${bases.size}, log gone ${woodGone}`);
}
console.log(rows.join("\n"));
