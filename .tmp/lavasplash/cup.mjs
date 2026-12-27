// Scratch: the parity scene's trays, tick by tick: lava, and lava in the air, by tray.
import { compileApp } from "../../scripts/compile-app.mjs"; const a = compileApp("lavasplash-cup", ["engine.ts", "materials.ts"]), M = a.load("materials").MATERIAL, w = 176, h = 70, e = a.load("engine").createFallbackEngine(w, h, 98), p = (x, y, r, k, d = 100) => e.paint(x, y, r, k, d);
const trays = [[4, 44, 1], [48, 88, 2], [92, 132, 3], [136, 144, 4]];
for (const [west, east, deep] of trays) for (let x = west; x <= east; x++) for (let y = 53; y < 53 + deep; y++) p(x, y, 0, M.Lava);
for (let x = 0; x < w; x++) for (let y = 48; y < h; y++) { const t = trays.find(([a, b]) => x >= a - 1 && x <= b + 1); if (!t || y > 52 + t[2]) p(x, y, 0, M.Wall); }
const at = (x) => (x < 46 ? 0 : x < 90 ? 1 : x < 134 ? 2 : 3); let most = 0;
for (let t = 0; t < 90; t++) { if (t === 20) for (const x of [24, 68, 112, 140]) p(x, 14, 0, M.Meteor); e.tick(); const c = e.getCellBytes(), all = [0, 0, 0, 0], up = [0, 0, 0, 0]; let xs = [];
  for (let i = 0; i < w * h; i++) if (c[i * 8] === M.Lava) { all[at(i % w)]++; if (c[i * 8 + 6] & 64) { up[at(i % w)]++; if (at(i % w) === 3) xs.push(i % w); } }
  if (t < 2 || (up[3] && t % 4 === 0)) console.log(t, "lava", all.join(" "), "up", up.join(" "), "cup spans", Math.min(...xs), Math.max(...xs), e.splashes.map((s) => `${s.x}:${s.size}`).join(" ")); }
