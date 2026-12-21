// Scratch (2026-12-17): every pair of dry seed species, as the probe measures them, for tuning SEED_LOOKS.
import { compileApp } from "../../scripts/compile-app.mjs";
const app = compileApp("seedpairs", ["rendering/materialColor.ts", "materials.ts"]);
const { colorForCell } = app.load("rendering/materialColor"); const { MATERIAL } = app.load("materials");
const W = 12, H = 8, red = (a, b) => { const r = (a[0] + b[0]) / 2, d = [0, 1, 2].map((i) => a[i] - b[i]); return Math.sqrt((2 + r / 256) * d[0] ** 2 + 4 * d[1] ** 2 + (2 + (255 - r) / 256) * d[2] ** 2); };
const looks = [...Array(8).keys()].map((v) => {
  const cells = new Uint8Array(W * H * 8);
  for (let y = 2; y < 6; y++) for (let x = 2; x < 10; x++) cells.set([MATERIAL.Seed, v, 30, 0, 50, 0, 0, 0], (y * W + x) * 8);
  const cols = []; for (let y = 3; y < 5; y++) for (let x = 3; x < 9; x++) cols.push(colorForCell({ kind: MATERIAL.Seed, variant: v, age: 30, energy: 50, flags: 0, time: 0, cells, width: W, height: H, x, y }));
  return cols.reduce((a, c) => a.map((s, i) => s + c[i] / cols.length), [0, 0, 0]);
});
const N = ["corn", "poppy", "daisy", "sunfl", "tulip", "laven", "blueb", "cosmos"];
const pairs = []; for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) pairs.push([Math.round(red(looks[a], looks[b])), N[a] + "-" + N[b]]);
pairs.sort((p, q) => p[0] - q[0]); console.log(pairs.slice(0, 8).map((p) => p.join(" ")).join(" | "));
console.log(looks.map((l, i) => N[i] + " " + l.map(Math.round).join(",")).join(" | "));
