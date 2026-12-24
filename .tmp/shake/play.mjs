// Scratch: one interaction check over many seeds on the wasm engine. node play.mjs "<role text>" <first> <count>
import { CHECKS, runCheck, auditVerdict, loadWasmEngine, colorForCell } from "../../scripts/interaction-scenes.mjs";
const [text, first, n] = [process.argv[2], +process.argv[3], +process.argv[4]], engine = await loadWasmEngine(), c = CHECKS.find((k) => k.role.includes(text)); const out = [];
for (let seed = first; seed < first + n; seed++) { const r = runCheck({ ...c, seed }, { engine, colorForCell }); out.push(`${auditVerdict(r).kind}:${r.firstTick}/${r.spreadCells}/${r.visibleTicks}/${r.contrast?.toFixed(0)}`); }
console.log(out.join(" "));
