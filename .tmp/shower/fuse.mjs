// Scratch: the passing-fuse check seed by seed, both rules. Which came first at the ledge: a trail spark lighting the fuse, or a rock landing on it? And the landed share of a dab, per seed.
import { resolve } from "node:path"; import { compileApp } from "../../scripts/compile-app.mjs";
const repo = resolve(import.meta.dirname, "../..");
for (const [label, root] of [["today", resolve(repo, ".tmp/shower/base")], ["build", repo]]) {
  const a = compileApp(`shower-fuse-${label}`, ["engine.ts", "materials.ts"], { root }), M = a.load("materials").MATERIAL, make = a.load("engine").createFallbackEngine, W = 48, H = 140, tally = {}, share = []; let sparks = 0, wide = 0, far = 0;
  for (let k = 0; k < 32; k++) {
    const e = make(W, H, 175 + k * 1000); for (let x = 26; x <= 38; x++) e.paint(x, 60, 1, M.Rocket, 100); for (let x = 24; x <= 40; x++) e.paint(x, 62, 0, M.Wall, 100);
    let prev = null, n0 = 0, verdict = "neither";
    for (let t = 1; t <= 1020 && verdict === "neither"; t++) { if (t % 30 === 1 && t <= 720) e.paint(19, 8, 0, M.Meteor, 100); e.tick(); const c = e.getCellBytes(); let n = 0;
      for (let i = 0; i < W * H; i++) { const x = i % W, y = (i / W) | 0, q = c[i * 8]; if (q === M.Rocket && x >= 23 && y >= 57 && y <= 61) n++; if (q === M.Spark && c[i * 8 + 2] === 0 && c[i * 8 + 4] === 90) sparks++; if (q === M.Spark && y > 45 && y < 62 && x >= 23) far++; if (q === M.Meteor && Math.abs(x - 19) > 3) wide++; if (prev && x >= 21 && y >= 50 && y <= 63 && prev[i * 8] === M.Meteor && (q === M.Stone || q === M.Stardust)) verdict = `rock landed first`; }
      if (t === 5) n0 = n; if (t > 5 && n < n0 && verdict === "neither") verdict = "trail lit it"; prev = c.slice(); }
    tally[verdict] = (tally[verdict] ?? 0) + 1;
    const g = make(80, 140, 176 + k * 1000); for (let x = 0; x < 80; x += 2) g.paint(x, 138, 1, M.Wall, 100); g.paint(40, 10, 4, M.Meteor, 55); let p = g.getCellBytes().slice(), painted = 0, landed = 0; for (let i = 0; i < 80 * 140; i++) if (p[i * 8] === M.Meteor) painted++;
    for (let t = 0; t < 400; t++) { g.tick(); const c = g.getCellBytes(); for (let i = 130 * 80; i < 80 * 140; i++) if (p[i * 8] === M.Meteor && c[i * 8 + 2] === 0 && (c[i * 8] === M.Stone || c[i * 8] === M.Stardust)) landed++; p = c.slice(); } share.push(Math.round(100 * landed / painted));
  }
  console.log(label, JSON.stringify(tally), `| trail sparks ${sparks}, of them near the ledge ${far}, rock-ticks more than 3 off the column ${wide} | landed % per seed, sorted: ${share.sort((x, y) => x - y).join(" ")}`);
}
