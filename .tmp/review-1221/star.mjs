// How often does one default dab of meteor over a rocket pile make a STAR rocket (cosmic flag), by drop height?
import { compileApp } from "../../scripts/compile-app.mjs";
const app = compileApp("review-star", ["engine.ts", "materials.ts"]);
const { createFallbackEngine } = app.load("engine"), { MATERIAL: M, CELL_FLAG: F } = app.load("materials");
const W = 100, H = 140, N = 32;
for (const drop of [20, 50, 110]) {
  let star = 0, plain = 0, none = 0;
  for (let seed = 1; seed <= N; seed++) {
    const e = createFallbackEngine(W, H, seed); for (let x = 0; x < W; x += 2) e.paint(x, 138, 2, M.Wall, 100);
    for (let i = 0; i < 3; i++) { e.paint(50, 128, 4, M.Rocket, 55); for (let t = 0; t < 12; t++) e.tick(); }
    e.paint(50, 130 - drop, 4, M.Meteor, 55); let s = 0, l = 0;
    for (let t = 0; t < 220 && !s; t++) { e.tick(); const c = e.getCellBytes(); for (let i = 0; i < W * H; i++) if (c[i * 8] === M.Rocket && (c[i * 8 + 4] | (c[i * 8 + 5] << 8)) > 0) { (c[i * 8 + 6] | (c[i * 8 + 7] << 8)) & F.Cosmic ? s++ : l++; } }
    s ? star++ : l ? plain++ : none++;
  }
  console.log(`dropped from ${drop} cells up: star rocket ${star}/${N}, lit but plain ${plain}/${N}, never lit ${none}/${N}`);
}
