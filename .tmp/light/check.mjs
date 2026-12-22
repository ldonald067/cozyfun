// Flicker: how much of what is NOT burning changes from one twentieth of a second to the next, per version. node check.mjs
import { readFileSync } from "node:fs"; import { redmean } from "./lib.mjs";
const D = new URL("./out/", import.meta.url).pathname, L = ["today", "soft", "shadow", "step"];
for (const [n, boxes] of [["yard", { "stone by the fire": [5, 18, 52, 76], "the pond": [57, 89, 71, 77] }], ["cave", { "stone past the lava": [9, 33, 60, 78], "ice behind a pillar": [79, 91, 62, 78], "ceiling": [40, 110, 4, 9] }]]) {
  const { W, H, T, n: N } = JSON.parse(readFileSync(D + n + ".json")), a = readFileSync(D + n + ".raw"), px = (f, p, x, y) => { const o = ((f * N + p) * H * W + y * W + x) * 3; return [a[o], a[o + 1], a[o + 2]]; };
  for (const [k, [x0, x1, y0, y1]] of Object.entries(boxes)) console.log(`${n}, ${k}: ` + L.map((l, p) => { let mv = 0, jump = 0, lit = 0, c = 0; for (let f = 41; f < T; f++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const v = px(f, p, x, y), d = redmean(v, px(f - 1, p, x, y)); mv += d; if (d > 45) jump++; lit += redmean(v, px(f, 0, x, y)); c++; } return `${l} moves ${(mv / c).toFixed(1)}, ${(100 * jump / c).toFixed(1)}% jump, ${(lit / c).toFixed(0)} from today`; }).join(" | "));
}
