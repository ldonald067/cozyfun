// Scratch: with no lava on the board the game is byte for byte what it was before the lava splash. node pondsame.mjs <first seed> <boards>
import { resolve } from "node:path"; import { compileApp } from "../../scripts/compile-app.mjs"; import { repo } from "../light/lib.mjs";
const first = +process.argv[2], n = +process.argv[3], W = 130, H = 84;
const [a, b] = [resolve(repo, ".tmp/lavasplash/base"), repo].map((root, i) => compileApp(`lavasplash-same-${first}-${i}`, ["engine.ts", "materials.ts"], { root })), M = b.load("materials").MATERIAL;
const kinds = Object.entries(M).filter(([k]) => k !== "Empty").map(([, v]) => v); let splashed = 0, bad = 0, lava = 0, cut = 0;
for (let s = first; s < first + n; s++) { let r = s * 2654435761 >>> 0; const R = (k) => (r = (Math.imul(r, 1664525) + 1013904223) >>> 0, (r >>> 8) % k);
  const E = [a, b].map((x) => x.load("engine").createFallbackEngine(W, H, s)), p = (...q) => E.forEach((e) => e.paint(...q)), top = 40 + R(20), wet = R(3) ? M.Water : M.Moonwater;
  for (let x = 0; x < W; x++) for (let y = top - 6; y < H; y++) if (x < 2 || x >= W - 2 || y >= H - 3) p(x, y, 0, M.Wall); for (let x = 2; x < W - 2; x++) for (let y = top; y < H - 3; y++) p(x, y, 0, wet);
  for (let k = 0; k < 10; k++) p(R(W), R(H), R(5), kinds[R(kinds.length)], 60 + R(40)); let up = 0;
  for (let t = 0; t < 260; t++) { if (t % 40 === 5) p(10 + R(W - 20), 6, R(5), M.Meteor, 55); if (R(30) === 0) p(R(W), R(H), R(4), kinds[R(kinds.length)], 70); E.forEach((e) => e.tick()); if (E[1].splashes.some((q) => q.lava)) { cut++; break; } const [c, d] = E.map((e) => e.getCellBytes()); for (let i = 0; i < c.length; i += 8) { if ((c[i] === M.Water || c[i] === M.Moonwater) && c[i + 6] & 64) up++; if (c[i] === M.Lava) lava++; } if (Buffer.compare(Buffer.from(c), Buffer.from(d))) { console.log(`board ${s} tick ${t} differs`); bad++; break; } } if (up) splashed++; }
console.log(`${n} boards from ${first}: ${bad ? bad + " DIFFER" : "the same as before"}; ${splashed} splashed; ${lava} lava cells seen, ${cut} stopped at a landing in lava`);
