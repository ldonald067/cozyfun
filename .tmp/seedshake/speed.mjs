// Scratch: ms a tick on a garden gone to seed, and the frame that draws it; today and the build by turns.
import { readFileSync } from "node:fs"; import { resolve } from "node:path"; import { compileApp } from "../../scripts/compile-app.mjs"; import { W, H } from "./scenes.mjs";
const A = ["base", "../.."].map((r, k) => compileApp(`seed-speed-${k}`, ["engine.ts", "materials.ts"], { root: resolve(import.meta.dirname, r) })), out = [[], []];
for (let turn = 0; turn < 12; turn++) for (const k of turn % 2 ? [1, 0] : [0, 1]) { const e = A[k].load("engine").createFallbackEngine(W, H, 19); e.loadCellBytes(new Uint8Array(readFileSync(resolve(import.meta.dirname, `gardens/${k ? "real-" : ""}shower-19.bin`)))); for (let t = 0; t < 60; t++) e.tick(); const s = performance.now(); for (let t = 0; t < 300; t++) e.tick(); out[k].push((performance.now() - s) / 300); }
console.log(out.map((o, k) => `${k ? "build" : "today"} ${o.sort((a, b) => a - b)[6].toFixed(3)} ms a tick`).join(", "));
