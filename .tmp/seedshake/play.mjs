// Scratch: play checks over many dice. play.mjs <text in role> <lane> <lanes> [seeds]
import { CHECKS, auditVerdict, colorForCell, loadWasmEngine, runCheck } from "../../scripts/interaction-scenes.mjs";
const [text, lane, lanes, n = 32] = process.argv.slice(2);
const engine = await loadWasmEngine();
for (const c of CHECKS.filter((c) => c.role.includes(text))) for (let s = +lane; s < +n; s += +lanes) {
  const r = runCheck({ ...c, seed: c.seed + s * 101 }, { engine, colorForCell });
  console.log(JSON.stringify({ role: c.role.slice(0, 40), s, v: auditVerdict(r), first: r.firstTick, cells: r.peakCells, ticks: r.visibleTicks, d: r.contrast && Math.round(r.contrast) }));
}
