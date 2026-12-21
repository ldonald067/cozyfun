// Every species grown from a painted seed by the shipped engine: its open head, the poppy's whole life, the poppy in weather.
import { side, draw, png, u16 } from "./lib.mjs";
const s = side("now"), M = s.MATERIAL, F = s.CELL_FLAG, W = 41, H = 52, BW = 17, BH = 30;
const crown = (c) => { for (let i = 0; i < W * H; i++) if (c[i * 8] === M.Flower && u16(c, i * 8 + 6) & F.Rooted) return i; return -1; };
const crowns = (c) => { let n = 0; for (let i = 0; i < W * H; i++) if (c[i * 8] === M.Flower && u16(c, i * 8 + 6) & F.Rooted) n++; return n; };
const petals = (c) => { let n = 0; for (let i = 0; i < W * H; i++) if (c[i * 8] === M.Flower) n++; return n; };
const box = (i, up = 14) => [i % W - (BW >> 1), Math.floor(i / W) - up];
const got = new Map(), size = s.BLOOM_SHAPES.map((b) => b.length + 1);
for (let seed = 1; seed < 900 && got.size < 8; seed++) {
  const e = s.createFallbackEngine(W, H, seed), p = (x, y, r, m, d = 100) => e.paint(x, y, r, m, d);
  for (let x = 0; x < W; x += 2) p(x, 50, 1, M.Wall); for (let x = 2; x < W - 2; x++) p(x, 46, 2, M.Soil); p(20, 40, 0, M.Seed, 30);
  let v = -1, best = 0, life = [], top = -1;
  for (let t = 1; t <= 9000; t++) {
    if (t === 60) p(20, 36, 2, M.Water);
    e.tick(); if (t % 5) continue;
    const c = e.getCellBytes(), i = crown(c); if (crowns(c) > 1) { v = -1; break; } if (i < 0) { if (t > 1500 && v < 0) break; continue; }
    v = c[i * 8 + 1] & 7; if (got.has(v) && v !== 1) break; if (got.has(v)) break;
    const n = petals(c); life.push([t, n, i, c.slice(), u16(c, i * 8 + 2), u16(c, i * 8 + 4)]);
    if (n > best) { best = n; top = life.length - 1; }
    if (v !== 1 && best >= size[v]) break;
  }
  if (v < 0 || got.has(v) || best !== size[v]) continue; if (v === 1 && !life.some((l, k) => k > top && l[1] <= 2)) continue;
  got.set(v, seed); const [, , i, c] = life[top]; png("open-" + v, draw(s, c, W, H, ...box(i), BW, BH));
  if (v !== 1) continue;
  const full = life.findIndex((l) => l[1] >= size[1]), last = life.findLastIndex((l) => l[1] >= size[1]);
  const pick = { bud: life.findIndex((l) => l[1] === 1), opening: life.findIndex((l) => l[1] >= size[1] * 0.45), open: full, pollen: Math.floor((full + last) / 2), fading: life.findIndex((l, k) => k > last && l[1] <= size[1] * 0.6), seedhead: life.findIndex((l, k) => k > last && l[1] <= 2) };
  for (const [name, k] of Object.entries(pick)) { if (k < 0) { console.log("missing", name); continue; } const [t, n, at, cells, age, en] = life[k]; console.log("poppy", name, "t", t, "cells", n, "age", age, "energy", en); png("life-" + name, draw(s, cells, W, H, ...box(at), BW, BH, 0)); }
  for (const [name, flag] of [["wet", F.Wet], ["frozen", F.Frozen], ["scorched", F.Scorched], ["moonlit", F.Cosmic]]) {
    const w = life[full][3].slice(); for (let k = 0; k < W * H; k++) if (w[k * 8] === M.Flower) { const f = u16(w, k * 8 + 6) | flag; w[k * 8 + 6] = f & 255; w[k * 8 + 7] = f >> 8; }
    png("state-" + name, draw(s, w, W, H, ...box(life[full][2]), BW, BH, 400));
  }
}
console.log("species grown (variant: seed)", [...got].sort((a, b) => a[0] - b[0]).map((g) => g.join(":")).join(" "), "flags", Object.keys(F).join(","));
