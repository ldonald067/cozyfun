// Could a player tell the loose materials apart by one dot's colour? Every lone cell (no neighbour of
// its own kind) each material shows while falling from the app's brush, against every other's.
import { compileApp } from "../../scripts/compile-app.mjs";
import { redmeanDistance } from "../../scripts/redmean.mjs";
const app = compileApp("review-confuse", ["engine.ts", "materials.ts", "rendering/materialColor.ts"]);
const { createFallbackEngine, BLOOM_SHAPES } = app.load("engine"), { MATERIAL: M, CELL_FLAG: F } = app.load("materials"), { colorForCell } = app.load("rendering/materialColor");
const W = 90, H = 70, dens = { Meteor: 100 };
const want = ["Stardust", "Pollen", "Spark", "Rocket", "Meteor", "Seed", "Sand", "Moonwater", "Smoke"];
const got = Object.fromEntries(want.map((k) => [k, []]));
const grab = (e, t, only) => { const c = e.getCellBytes(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const o = (y * W + x) * 8, k = want.find((n) => M[n] === c[o]); if (!k || !only.includes(k)) continue; if ([o - 8, o + 8, o - W * 8, o + W * 8].some((q) => c[q] === c[o])) continue; got[k].push(colorForCell({ kind: c[o], variant: c[o + 1], age: c[o + 2] | (c[o + 3] << 8), energy: c[o + 4] | (c[o + 5] << 8), flags: c[o + 6] | (c[o + 7] << 8), time: t * 50, cells: c, width: W, height: H, x, y })); } };
for (let seed = 1; seed <= 6; seed++) {
  for (const k of ["Stardust", "Rocket", "Meteor", "Seed", "Sand", "Moonwater"]) { const e = createFallbackEngine(W, H, seed); for (let t = 0; t < 26; t++) { if (t < 12) e.paint(45, 8, k === "Meteor" ? 1 : 4, M[k], k === "Meteor" ? 100 : 25); e.tick(); if (t > 3) grab(e, t, [k]); } }
  { const e = createFallbackEngine(W, H, seed); for (let x = 0; x < W; x += 2) e.paint(x, 67, 1, M.Wall); for (let i = 0; i < 4; i++) e.paint(45, 58, 2, M.Rocket, 55); for (let i = 0; i < 20; i++) e.tick(); e.paint(45, 62, 1, M.Fire, 100); for (let t = 0; t < 60; t++) { e.tick(); grab(e, t, ["Spark", "Smoke"]); } }
  { const e = createFallbackEngine(W, H, seed), c = new Uint8Array(W * H * 8); const set = (x, y, k, en, age, fl, v) => { const o = (y * W + x) * 8; c.set([k, v, age & 255, age >> 8, en & 255, en >> 8, fl & 255, fl >> 8], o); }; for (let v = 0; v < 6; v++) { const bx = 8 + v * 14, vv = (v + seed) & 7; set(bx, 66, M.Soil, 120, 40, F.Wet, 0); set(bx, 67, M.Wall, 0, 0, 0, 0); for (let i = 1; i <= 7; i++) set(bx, 66 - i, M.Stem, 20, 50, i === 1 ? F.Rooted : 0, vv); set(bx, 58, M.Flower, 95, 400, F.Rooted, vv); for (const [dx, dy] of BLOOM_SHAPES[vv]) set(bx + dx, 58 + dy, M.Flower, 90, 380, 0, vv); } e.loadCellBytes(c); for (let t = 0; t < 200; t++) { e.tick(); if (t % 5 === 0) grab(e, t, ["Pollen"]); } }
}
const pick = (a, n) => Array.from({ length: Math.min(n, a.length) }, (_, i) => a[Math.floor(i * a.length / Math.min(n, a.length))]);
const S = Object.fromEntries(want.map((k) => [k, pick(got[k], 500)]));
console.log("lone dots sampled:", want.map((k) => `${k} ${got[k].length}`).join(", "));
console.log("\nshare of random dot pairs closer than 45 redmean (the repo's floor)");
let rs = 12345; const rnd = (n) => { rs = (rs * 1103515245 + 12345) & 0x7fffffff; return rs % n; };
console.log("".padEnd(10) + want.map((k) => k.slice(0, 8).padStart(9)).join(""));
for (const a of want) console.log(a.padEnd(10) + want.map((b) => { let n = 0; for (let i = 0; i < 4000; i++) if (redmeanDistance(got[a][rnd(got[a].length)], got[b][rnd(got[b].length)]) < 45) n++; return ((a === b ? "self " : "") + Math.round(n / 40) + "%").padStart(9); }).join(""));
console.log("\nmean colour and spread"); for (const k of want) { const m = [0, 1, 2].map((i) => Math.round(S[k].reduce((s, p) => s + p[i], 0) / S[k].length)); console.log(k.padEnd(10), m.join(","), "spread", Math.round(S[k].reduce((s, p) => s + redmeanDistance(p, m), 0) / S[k].length)); }
