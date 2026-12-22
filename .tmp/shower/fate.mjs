// Scratch: where every rock of a dab ends up, today against the build. node .tmp/shower/fate.mjs [seeds] [brush radius] [density]
import { resolve } from "node:path"; import { compileApp } from "../../scripts/compile-app.mjs";
const repo = resolve(import.meta.dirname, "../.."), N = +(process.argv[2] ?? 24), R = +(process.argv[3] ?? 4), D = +(process.argv[4] ?? 55), W = 80, H = 140;
for (const [label, root] of [["today", resolve(repo, ".tmp/shower/base")], ["build", repo]]) {
  const a = compileApp(`shower-fate-${label}`, ["engine.ts", "materials.ts"], { root }), M = a.load("materials").MATERIAL, name = Object.fromEntries(Object.entries(M).map(([k, v]) => [v, k]));
  let painted = 0, ground = 0, erased = 0, last = 0, stop = 0; const air = {}, left = {};
  for (let seed = 1; seed <= N; seed++) {
    const e = a.load("engine").createFallbackEngine(W, H, seed); for (let x = 0; x < W; x += 2) e.paint(x, 136, 3, M.Soil, 100); for (let t = 0; t < 10; t++) e.tick();
    e.paint(40, 10, R, M.Meteor, D); let prev = e.getCellBytes().slice(), n = 0; for (let i = 0; i < W * H; i++) if (prev[i * 8] === M.Meteor) n++; painted += n;
    for (let t = 1; t < 420; t++) {
      e.tick(); const now = e.getCellBytes().slice(); let was = 0, live = 0, burst = 0;
      // A burst is a rock's own cell turned to NEW stone or dust (age 0 or 1); what is left of the drop in the count was erased.
      for (let i = 0; i < W * H; i++) { const o = i * 8; if (now[o] === M.Meteor) live++; if (prev[o] !== M.Meteor) continue; was++;
        const fresh = (now[o + 2] | (now[o + 3] << 8)) <= 1, en = now[o + 4] | (now[o + 5] << 8);
        if (fresh && (now[o] === M.Stone || (now[o] === M.Stardust && en >= 178))) { burst++; if (((i / W) | 0) > 122) ground++; else { stop++; const u = name[now[(i + W) * 8]]; air[u] = (air[u] ?? 0) + 1; } } }
      erased += was - live - burst; if (live) last = Math.max(last, t); prev = now;
    }
    for (let i = 0; i < W * H; i++) { const k = name[prev[i * 8]]; if (k !== "Empty" && k !== "Soil") left[k] = (left[k] ?? 0) + 1; }
  }
  const f = (v) => (v / N).toFixed(1); console.log(`${label}: painted ${f(painted)} | reached the ground ${f(ground)} | burst in the air ${f(stop)} on ${JSON.stringify(Object.fromEntries(Object.entries(air).map(([k, v]) => [k, +f(v)])))} | erased ${f(erased)} | last rock at ${(last / 20).toFixed(1)}s | 21s later ${JSON.stringify(Object.fromEntries(Object.entries(left).map(([k, v]) => [k, +f(v)])))}`);
}
