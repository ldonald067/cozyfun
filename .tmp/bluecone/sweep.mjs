// The audit's own blue cone check over seeds, today against candidate rules patched into copies of engine.ts.
// node .tmp/bluecone/sweep.mjs [seeds] [name,...]. In a candidate, a plain cell that wins the fruiting roll
// comes up as the cone when a charged mat cell lies within R across and RY up or down.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { CHECKS, jsEngine, runCheck, auditVerdict, colorForCell } from "../../scripts/interaction-scenes.mjs";
import { compileApp } from "../../scripts/compile-app.mjs";
const N = Number(process.argv[2] ?? 32), only = process.argv[3]?.split(",");
const FIND = "if (design >= 0 && this.chance(FRUIT_ODDS) && this.fruitFits(x, y - 1, design, old, next)) {";
const FLAGS = "MUSHROOM_FRUIT | MUSHROOM_BASE | (readU16(old, idx + 6) & CELL_FLAG.Cosmic)";
const variant = (name, R, RY) => {
  const root = resolve(`.tmp/bluecone/v-${name}`); rmSync(root, { recursive: true, force: true }); mkdirSync(root + "/app", { recursive: true }); cpSync("app/src", root + "/app/src", { recursive: true });
  if (R) {
    const p = root + "/app/src/engine.ts"; let s = readFileSync(p, "utf8");
    for (const a of [FIND, FLAGS, "const design = this.fruitDesign("]) if (s.split(a).length !== 2) throw new Error("anchor " + a);
    s = s.replace(FIND, `const won = design >= 0 && this.chance(FRUIT_ODDS); if (won) { for (let cy = Math.max(0, y - ${RY}); cy <= Math.min(this.h - 1, y + ${RY}); cy++) for (let cx = Math.max(0, x - ${R}); cx <= Math.min(this.w - 1, x + ${R}); cx++) { const q = this.index(cx, cy); if (old[q] === MATERIAL.Fungus && (readU16(old, q + 6) & (CELL_FLAG.Cosmic | MUSHROOM_FRUIT)) === CELL_FLAG.Cosmic) design = FRUIT_COSMIC_DESIGN; } } if (won && this.fruitFits(x, y - 1, design, old, next)) {`)
      .replace(FLAGS, "MUSHROOM_FRUIT | MUSHROOM_BASE | (design === FRUIT_COSMIC_DESIGN ? CELL_FLAG.Cosmic : 0)").replace("const design = this.fruitDesign(", "let design = this.fruitDesign(");
    writeFileSync(p, s);
  }
  return compileApp(`bluecone-${name}`, ["engine.ts", "materials.ts"], { root });
};
const check = CHECKS.find((c) => c.role === "fruits the blue cone when moonwater feeds it");
for (const [name, R, RY] of [["today", 0, 0], ["r2", 2, 2], ["r4", 4, 3], ["r6", 6, 3], ["r11", 11, 4]]) {
  if (only && !only.includes(name)) continue;
  const engine = jsEngine(variant(name, R, RY).load("engine").createFallbackEngine); let pass = 0; const why = [], first = [];
  for (let k = 0; k < N; k++) { const r = runCheck({ ...check, seed: check.seed + 1000 * k }, { engine, colorForCell }), v = auditVerdict({ ...check, ...r }); if (v.kind === "pass") { pass++; first.push(r.first ?? r.tick ?? -1); } else why.push(`#${k} ${v.kind}`); }
  first.sort((a, b) => a - b); console.log(`${name.padEnd(6)} ${pass}/${N}  median first tick ${first[first.length >> 1]}  misses: ${why.join(" ")}`);
}
