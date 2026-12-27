import { colorForCell, runCheck, CHECKS, loadWasmEngine, M, F } from "../../scripts/interaction-scenes.mjs";
const e = await loadWasmEngine(), c = CHECKS.find((c) => c.role === "cracks the ice it lands on"); let t = 0;
const o = c.outcome; c.outcome = (g, b, m, p) => { t++; const star = g.all(M.Ice).filter((i) => g.hasFlag(i, F.Bedded)), xs = star.map((i) => i % g.w), shown = star.filter((i) => g.ageAt(i) >= 1000); if (t > 60 && t % 12 === 0) console.log(t, "cracked", star.length, "shown", shown.length, "x", Math.min(...xs), Math.max(...xs), "ages", star.slice(0, 4).map((i) => g.ageAt(i)).join()); return o(g, b, m, p); };
runCheck(c, { engine: e, colorForCell });
