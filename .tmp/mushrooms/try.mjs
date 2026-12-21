// Scratch: fungus painted with the app's brush on a wood log and a soil bed; counts mushroom cells
// and bases over time, and checks the wasm and the JS mirror agree byte for byte.
// node .tmp/mushrooms/try.mjs [seed] [ticks]
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { compileApp } from "../../scripts/compile-app.mjs";
const root = resolve(import.meta.dirname, "../..");
const app = compileApp("shroom-try", ["engine.ts", "materials.ts"]);
const { createFallbackEngine } = app.load("engine");
const { MATERIAL: M, MUSHROOM_FRUIT, MUSHROOM_BASE } = app.load("materials");
const seed = Number(process.argv[2] ?? 11), TICKS = Number(process.argv[3] ?? 4000);
const W = 120, H = 60;
const wasmBytes = await readFile(resolve(root, "app/public/sim/cozy_sandbox_sim.wasm"));
const { instance } = await WebAssembly.instantiate(wasmBytes, {});
const wasm = instance.exports;
const uni = wasm.universe_new(W, H, seed);
const wasmEngine = {
  paint: (x, y, r, m, d) => wasm.universe_paint(uni, x, y, r, m, d),
  tick: () => wasm.universe_tick(uni),
  getCellBytes: () => new Uint8Array(wasm.memory.buffer, wasm.universe_cells_ptr(uni), wasm.universe_cells_byte_len(uni)).slice(),
};
const engines = [createFallbackEngine(W, H, seed), wasmEngine];
const paint = (e) => {
  const p = (x, y, r, m, d = 100) => e.paint(x, y, r, m, d);
  for (let x = 0; x < W; x += 2) p(x, 57, 2, M.Wall);
  for (let x = 6; x <= 50; x++) for (let y = 50; y <= 54; y++) p(x, y, 0, M.Wood);
  p(14, 46, 4, M.Fungus, 55);
  for (let x = 64; x <= 112; x++) p(x, 53, 2, M.Soil);
  p(88, 47, 4, M.Fungus, 55);
};
engines.forEach(paint);
let diverged = -1;
for (let t = 1; t <= TICKS; t++) {
  engines.forEach((e) => e.tick());
  if (engines.length > 1 && diverged < 0) {
    const a = engines[0].getCellBytes(), b = engines[1].getCellBytes();
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { diverged = t; break; }
  }
  if (t % 400 === 0) {
    const c = engines[0].getCellBytes();
    let fruit = 0, bases = [], fungus = 0;
    for (let i = 0; i < W * H; i++) {
      if (c[i * 8] !== M.Fungus) continue;
      const f = c[i * 8 + 6] | (c[i * 8 + 7] << 8);
      if (f & MUSHROOM_FRUIT) { fruit++; if (f & MUSHROOM_BASE) bases.push(`${i % W},${Math.floor(i / W)}:v${c[i * 8 + 1]}`); } else fungus++;
    }
    console.log(`t=${t} mat=${fungus} mushroom cells=${fruit} bases=[${bases.join(" ")}]`);
  }
}
console.log("engines", engines.length, diverged < 0 ? "agree" : `DIVERGED at tick ${diverged}`);
