// Scratch: where every splash of the parity pond scene struck. node strikes.mjs
import { readFileSync } from "node:fs"; import { compileApp } from "../../scripts/compile-app.mjs";
const app = compileApp("pondcrown-strikes", ["engine.ts", "materials.ts"]); const { createFallbackEngine } = app.load("engine"); const { MATERIAL: M, WATER_AIRBORNE, CELL_FLAG } = app.load("materials");
const src = readFileSync(new URL("../../scripts/smoke-parity.mjs", import.meta.url), "utf8"); const i = src.indexOf('name: "a landing in a pond throws'), j = src.indexOf("    observe(seen", i);
const sc = new Function("M", `return {${src.slice(i, j)}}`)(M); const e = createFallbackEngine(sc.w, sc.h, sc.seed), p = (x, y, r, m, d = 100) => e.paint(x, y, r, m, d); sc.paint(p); const seen = new Set();
const ch = Object.fromEntries(Object.entries(M).map(([k, v]) => [v, k[0]])); ch[0] = "."; ch[M.Moonwater] = "m"; ch[M.Water] = "w"; ch[M.Wall] = "#"; ch[M.Stardust] = "*"; ch[M.Soil] = "g"; ch[M.Moss] = "g";
for (let t = 1; t <= sc.ticks; t++) { sc.act(p, t); e.tick(); for (const s of e.splashes ?? []) if (!seen.has(s)) { seen.add(s); console.log("t", t, "x", s.x, "y", s.y, s.big ? "big" : "small", "waiting", s.waiting.length); if (s.x > 100 && s.x < 119) { const c = e.getCellBytes(); for (let y = 54; y < 72; y++) console.log([...Array(30)].map((_, k) => ch[c[(y * sc.w + 96 + k) * 8]]).join("")); } } }
