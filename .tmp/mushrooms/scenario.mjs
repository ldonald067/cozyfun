// Scratch: the parity mushroom scenario in the JS engine, with variants. Prints designs seen.
import { compileApp } from "../../scripts/compile-app.mjs";
const app = compileApp("shroom-scen", ["engine.ts", "materials.ts"]);
const { createFallbackEngine, MUSHROOM_SHAPES } = app.load("engine");
const { MATERIAL: M, MUSHROOM_FRUIT: FR, MUSHROOM_BASE: BA, CELL_FLAG } = app.load("materials");
const variant = process.argv[2] ?? "asis", seed = Number(process.argv[3] ?? 61);
const W = variant === "asis" ? 96 : 120, H = 48, e = createFallbackEngine(W, H, seed), p = (x, y, r, m, d = 100) => e.paint(x, y, r, m, d);
for (let x = 0; x < W; x += 2) p(x, 46, 1, M.Wall);
for (let x = 4; x <= 40; x++) for (let y = 40; y <= 43; y++) p(x, y, 0, M.Wood);
p(12, 36, 4, M.Fungus, 55);
for (let x = 52; x <= 92; x++) p(x, 43, 2, M.Soil);
p(64, 37, 4, M.Fungus, 55);
const cx = variant === "asis" ? 84 : 106;
if (variant !== "asis") for (let x = 98; x <= 116; x++) p(x, 43, 2, M.Soil);
if (variant === "puddle") p(cx, 38, 3, M.Moonwater);
if (variant === "puddle2") { p(cx, 38, 3, M.Moonwater); for (let x = 97; x <= 117; x += 20) for (let y = 34; y <= 44; y++) p(x, y, 0, M.Wall); }
p(cx, 37, 3, M.Fungus, 55);
const seen = new Map();
for (let t = 1; t <= 3600; t++) {
  if (variant.startsWith("puddle")) {} else if (variant === "wide" ? t < 2400 && t % 20 === 0 : t < 1600 && t % 40 === 0) p(variant === "wide" ? cx + ((t / 20) % 9) - 4 : cx, 30, 1, M.Moonwater);
  e.tick();
  if (t % 100) continue;
  const c = e.getCellBytes();
  for (let i = 0; i < W * H; i++) {
    const f = c[i * 8 + 6] | (c[i * 8 + 7] << 8);
    if (c[i * 8] === M.Fungus && (f & (FR | BA)) === (FR | BA)) { const k = `${c[i * 8 + 1]}@${i % W}`; if (!seen.has(k)) seen.set(k, t); }
  }
}
console.log(variant, seed, [...seen].map(([k, t]) => `${k} t${t}`).join("  "));
