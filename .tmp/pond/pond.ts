import { CELL_STRIDE, MATERIAL } from "../materials";
// Scratch: three ways a pond's violet could spread. mode 0 today, 1 a round bloom, 2 ink falling, 3 a ring of light (drawn only).
export const POND = { mode: 0, bloom: 36, heads: 9, head: 116, rest: 4 };
const FULL = 130;
type Rnd = () => number;
export function firstCharge(rnd: Rnd, x: number) {
  if (POND.mode === 1) return FULL + POND.bloom;
  if (POND.mode === 2) return FULL + (x % POND.heads === 3 ? POND.head - Math.floor(rnd() * 50) : POND.rest);
  return FULL;
}
/** One tick of spreading. The charge above FULL is what is left to spend: each new violet cell costs one, so a pinch cannot run away. */
export function spread(cells: Uint8Array, w: number, h: number, rnd: Rnd) {
  if (POND.mode === 1) for (let k = 0; k < 5; k++) once(cells, w, h, rnd);
  if (POND.mode === 2) once(cells, w, h, rnd);
}
function once(cells: Uint8Array, w: number, h: number, rnd: Rnd) {
  const charge = (i: number) => (cells[i * CELL_STRIDE] === MATERIAL.Moonwater ? Math.max(0, cells[i * CELL_STRIDE + 4] - FULL) : 0);
  const set = (i: number, x: number) => { cells[i * CELL_STRIDE + 4] = FULL + Math.min(125, x); };
  const turn = (i: number, x: number) => { const o = i * CELL_STRIDE; cells[o] = MATERIAL.Moonwater; cells[o + 2] = cells[o + 3] = 0; cells[o + 5] = 0; cells[o + 6] = 4; cells[o + 7] = 0; set(i, x); };
  const live: number[] = [];
  for (let i = 0; i < w * h; i++) if (charge(i) > 0) live.push(i);
  const step = (i: number, dx: number, dy: number) => { const x = (i % w) + dx, y = Math.floor(i / w) + dy; return x < 0 || y < 0 || x >= w || y >= h ? -1 : y * w + x; };
  for (const i of live) {
    const have = charge(i);
    if (have < 1) continue;
    if (POND.mode === 2 && have > 30) {
      if (rnd() > 0.4) continue;
      const r = rnd(), sway = Math.sin(have * 0.17 + (i % w) * 0.08) > 0 ? 1 : -1;
      const to = r < 0.42 ? step(i, 0, 1) : r < 0.8 ? step(i, sway, 1) : r < 0.85 ? step(i, -sway, 1) : step(i, sway, 0);
      if (to < 0) continue;
      const kind = cells[to * CELL_STRIDE], keep = 2;
      if (kind === MATERIAL.Water) turn(to, have - keep - 1); else if (kind === MATERIAL.Moonwater && charge(to) <= 30) set(to, charge(to) + have - keep); else { if (rnd() < 0.2) set(i, 30); continue; }
      set(i, keep);
      continue;
    }
    if (rnd() > (POND.mode === 1 ? 0.3 : 0.1)) continue;
    const d = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(rnd() * 4)], to = step(i, d[0], d[1]);
    if (to < 0) continue;
    if (cells[to * CELL_STRIDE] === MATERIAL.Water) { const give = Math.floor((have - 1) / 2); turn(to, give); set(i, have - 1 - give); }
    else if (cells[to * CELL_STRIDE] === MATERIAL.Moonwater) { const other = charge(to); if (other < have) { const all = have + other; set(to, Math.ceil(all / 2)); set(i, Math.floor(all / 2)); } }
  }
}
// The ring: where dust has just charged the water, a band of violet light runs out through the pond and is gone.
type Ring = { born: number; at: number; far: Int16Array };
let rings: Ring[] = [], was: Uint8Array | null = null;
export function ripple(cells: Uint8Array, w: number, h: number, tick: number, data: Uint8ClampedArray) {
  if (POND.mode !== 3) return;
  rings = rings.filter((r) => tick - r.born < 150);
  if (was) for (let i = 0; i < w * h; i++) {
    if (cells[i * CELL_STRIDE] !== MATERIAL.Moonwater || was[i] !== MATERIAL.Water) continue;
    if (rings.some((r) => tick - r.born < 70 && Math.abs((r.at % w) - (i % w)) < 40)) continue;
    const far = new Int16Array(w * h).fill(-1), queue = [i]; far[i] = 0;
    for (let q = 0; q < queue.length; q++) { const c = queue[q], x = c % w, y = Math.floor(c / w); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, n = ny * w + nx; if (nx < 0 || ny < 0 || nx >= w || ny >= h || far[n] >= 0) continue; const k = cells[n * CELL_STRIDE]; if (k !== MATERIAL.Water && k !== MATERIAL.Moonwater) continue; far[n] = far[c] + 1; queue.push(n); } }
    const sx = i % w, sy = Math.floor(i / w); for (let c = 0; c < w * h; c++) if (far[c] >= 0) far[c] = Math.round(Math.max(Math.hypot((c % w) - sx, Math.floor(c / w) - sy), far[c] * 0.6) * 4);
    rings.push({ born: tick, at: i, far });
  }
  was ??= new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) was[i] = cells[i * CELL_STRIDE];
  for (const r of rings) {
    const front = 1.5 * (tick - r.born) ** 0.86;
    for (let c = 0; c < w * h; c++) {
      if (r.far[c] < 0 || cells[c * CELL_STRIDE] !== MATERIAL.Water) continue;
      const back = front - r.far[c] / 4; if (back < -3 || back > 26) continue;
      const crest = Math.exp(-((back - 1.5) ** 2) / 7), k = Math.min(0.8, crest * 0.5 + (back > 0 ? 0.62 * (1 - back / 26) : 0)) * Math.max(0.2, 1 - r.far[c] / 4 / 110), to = [122 + crest * 66, 92 + crest * 72, 232 + crest * 20];
      for (let j = 0; j < 3; j++) data[c * 4 + j] += (to[j] - data[c * 4 + j]) * k;
    }
  }
}
