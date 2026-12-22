// Scratch: dust palettes against every look it can sit beside, on cells from play.
import { resolve } from "node:path"; import { readFileSync, writeFileSync, mkdirSync, cpSync } from "node:fs"; import { compileApp } from "../../scripts/compile-app.mjs"; import { redmeanDistance as d } from "../../scripts/redmean.mjs";
const repo = resolve(import.meta.dirname, "../.."), W = 60, H = 50, src = readFileSync(resolve(repo, "app/src/rendering/shapeLanguage.ts"), "utf8");
const P = { now: null, amethyst: [[132, 58, 186], [214, 120, 238], [240, 140, 222]], nebula: [[118, 50, 170], [206, 110, 228], [238, 132, 206]], orchid2: [[146, 62, 184], [226, 128, 234], [246, 150, 214]], deep: [[104, 40, 160], [190, 92, 220], [232, 120, 206]] };
let others = null;
for (const [n, p] of Object.entries(P)) {
  const root = resolve(repo, `.tmp/cosmic/pal-${n}`); mkdirSync(root + "/app", { recursive: true }); cpSync(resolve(repo, "app/src"), root + "/app/src", { recursive: true });
  if (p) { let s = src; ["DUST_DEEP", "DUST_PALE", "DUST_ROSE"].forEach((k, i) => { s = s.replace(new RegExp(`const ${k}: Rgb = \\[[^\\]]*\\];`), `const ${k}: Rgb = [${p[i].join(", ")}];`); }); writeFileSync(root + "/app/src/rendering/shapeLanguage.ts", s); }
  const a = compileApp(`cosmic-pal-${n}`, ["engine.ts", "materials.ts", "rendering/materialColor.ts", "rendering/nightWash.ts"], { root }), M = a.load("materials").MATERIAL, colour = a.load("rendering/materialColor").colorForCell;
  const play = (k) => { const e = a.load("engine").createFallbackEngine(W, H, 3), cols = []; for (let x = 0; x < W; x += 2) e.paint(x, 47, 1, k === "Fungus" ? M.Wood : M.Wall, 100); for (let y = 30; y < 47; y++) { e.paint(18, y, 0, M.Wall, 100); e.paint(42, y, 0, M.Wall, 100); } for (let t = 0; t < 60; t++) { if (t < 40 && t % 4 === 0) e.paint(30, k === "Stardust" ? 10 : 40, 4, M[k], 55); e.tick(); if (t < 40 || t % 6) continue; const c = e.getCellBytes(); for (let i = 0; i < W * H; i++) { const o = i * 8; if (c[o] === M[k]) cols.push(colour({ kind: c[o], variant: c[o + 1], age: c[o + 2] | (c[o + 3] << 8), energy: c[o + 4] | (c[o + 5] << 8), flags: c[o + 6] | (c[o + 7] << 8), time: t * 50, cells: c, width: W, height: H, x: i % W, y: (i / W) | 0 })); } } return cols; };
  if (!others) { others = {}; for (const k of ["Moonwater", "Fungus", "Ice", "Water", "Sand", "Pollen", "Rocket", "Soil", "Wall", "Lava", "Fire"]) others[k] = play(k);
    const { FIREWORK_HUES, STAR_HUES, SPECIES } = a.load("rendering/shapeLanguage"); others.sparks = FIREWORK_HUES; others.starsparks = STAR_HUES; others.petals = SPECIES.flatMap((s) => [s.light, s.dark]); others.night = [a.load("rendering/nightWash").washAt(5, 5), a.load("rendering/nightWash").washAt(40, 20)]; }
  if (process.argv[2] === "sweep") {
    const near = (c, set) => { let b = 1e9; for (let i = 0; i < set.length; i++) { const v = d(c, set[i]); if (v < b) b = v; } return b; }, uniq = Object.fromEntries(Object.entries(others).map(([k, v]) => [k, [...new Map(v.map((c) => [c.map((q) => Math.round(q / 6)).join(), c])).values()]]));
    const best = []; for (let r = 60; r <= 255; r += 12) for (let g = 30; g <= 230; g += 12) for (let b = 90; b <= 255; b += 12) { const l = 0.3 * r + 0.59 * g + 0.11 * b; if (l < 70 || l > 200 || g > r - 20 || b < r - 60) continue; let m = 1e9, who = ""; for (const k of ["Moonwater", "Fungus", "Pollen", "starsparks", "sparks", "petals", "Ice", "Rocket"]) { const v = near([r, g, b], uniq[k]); if (v < m) { m = v; who = k; } } best.push([m, [r, g, b], who, l]); }
    best.sort((p, q) => q[0] - p[0]); for (const band of [[70, 100], [100, 130], [130, 160], [160, 200]]) console.log("light", band.join("-"), best.filter((q) => q[3] >= band[0] && q[3] < band[1]).slice(0, 7).map(([m, c, w]) => `${c.join()} ${Math.round(m)} (${w})`).join("  "));
    process.exit();
  }
  const dust = play("Stardust");
  const m = [0, 1, 2].map((i) => Math.round(dust.reduce((s, c) => s + c[i], 0) / dust.length));
  console.log(n.padEnd(10), m.join().padEnd(12), Object.entries(others).filter(([, v]) => v.length).map(([k, v]) => `${k} ${Math.round(100 * dust.filter((c) => v.some((q, i) => (v.length < 60 || i % 3 === 0) && d(c, q) < 45)).length / dust.length)}%`).join("  "));
}
