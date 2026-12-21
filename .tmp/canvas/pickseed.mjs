// Which seeds of the living scene stand the most whole mushrooms, a blue cone among them, at the shot.
import { side, u16 } from "./lib.mjs"; import { readFileSync } from "node:fs";
const s = side("pick"), M = s.MATERIAL, W = 92, H = 46, src = readFileSync(new URL("./elements.mjs", import.meta.url), "utf8");
const floor = (p, M, y = 44) => { for (let x = 0; x < W; x += 2) p(x, y, 1, M.Wall); }, block = (p, m, x0, x1, y0, y1) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) p(x, y, 0, m); };
const a = src.indexOf("  living: {"), sc = new Function("floor", "block", "process", "return ({" + src.slice(a, src.indexOf("\n", a)) + "})")(floor, block, { argv: [] }).living;
const out = [], end = Date.now() + 40000;
for (let seed = 1; seed < 200 && Date.now() < end; seed++) { const e = s.createFallbackEngine(W, H, seed), p = (x, y, r, m, d = 100) => e.paint(x, y, r, m, d); sc.paint(p, M);
  for (let t = 1; t <= sc.ticks; t++) { sc.act(p, M, t); e.tick(); }
  const c = e.getCellBytes(), f = (i) => u16(c, i * 8 + 6), d = [];
  for (let i = 0; i < W * H; i++) if (c[i * 8] === M.Fungus && f(i) & s.MUSHROOM_BASE && f(i) & s.MUSHROOM_FRUIT) { const v = c[i * 8 + 1]; if (s.MUSHROOM_SHAPES[v].every(([dx, dy]) => c[(i + dy * W + dx) * 8] === M.Fungus && f(i + dy * W + dx) & s.MUSHROOM_FRUIT)) d.push(v); }
  out.push([seed, d]); }
out.sort((x, y) => (y[1].includes(5) * 10 + new Set(y[1]).size) - (x[1].includes(5) * 10 + new Set(x[1]).size));
console.log(out.length, "seeds; best", JSON.stringify(out.slice(0, 6)), "with a cone", out.filter((o) => o[1].includes(5)).length);
