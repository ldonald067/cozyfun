// Scratch (2026-12-17): single dry seed grains, species against species at the same cell, in
// three settings: alone on a wall, alone on dry soil, inside a pile. Worst pair per setting.
import { compileApp } from "../../scripts/compile-app.mjs";
const app = compileApp("seedcells", ["rendering/materialColor.ts", "materials.ts"]);
const { colorForCell } = app.load("rendering/materialColor"); const { MATERIAL: M } = app.load("materials");
const red = (a, b) => { const r = (a[0] + b[0]) / 2, d = [0, 1, 2].map((i) => a[i] - b[i]); return Math.sqrt((2 + r / 256) * d[0] ** 2 + 4 * d[1] ** 2 + (2 + (255 - r) / 256) * d[2] ** 2); };
const W = 24, H = 14, N = ["corn", "poppy", "daisy", "sunfl", "tulip", "laven", "blueb", "cosmos"];
const grain = (setting, v, x, y) => {
  const cells = new Uint8Array(W * H * 8), put = (px, py, k, vv = 0, e = 0) => cells.set([k, vv, 30, 0, e, 0, 0, 0], (py * W + px) * 8);
  for (let px = 0; px < W; px++) put(px, H - 1, setting === "soil" ? M.Soil : M.Wall, 0, setting === "soil" ? 20 : 0);
  if (setting === "pile") for (let py = y - 2; py <= H - 2; py++) for (let px = x - 3; px <= x + 3; px++) put(px, py, M.Seed, v, 50);
  else put(x, y, M.Seed, v, 50);
  return colorForCell({ kind: M.Seed, variant: v, age: 30, energy: 50, flags: 0, time: 0, cells, width: W, height: H, x, y });
};
for (const setting of ["wall", "soil", "pile"]) {
  let worst = Infinity, at = "", green = 0;
  for (let x = 6; x < 18; x++) for (const y of setting === "pile" ? [8, 9, 10, 11] : [H - 2]) {
    const cols = N.map((_, v) => grain(setting, v, x, y));
    cols.forEach((c) => { if (c[1] > c[0] + 30 && c[1] > c[2] + 30) green++; });
    for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) { const d = red(cols[a], cols[b]); if (d < worst) { worst = d; at = `${N[a]}-${N[b]} at ${x},${y} ${cols[a].map(Math.round)} vs ${cols[b].map(Math.round)}`; } }
  }
  console.log(setting.padEnd(5), "worst pair", Math.round(worst), at, "| green cells", green);
}
