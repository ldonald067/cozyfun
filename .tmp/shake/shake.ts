import { CELL_FLAG, CELL_STRIDE, MATERIAL, POLLEN_PETAL } from "./materials";
// Scratch: three ways a landing could shake a garden. mode 0 today, 1 a few petals and motes drop, 2 a golden burst off each head, 3 a gust that carries petals and pollen away from the rock, 4 petals ride the gust while pollen hangs in a cloud, 5 the cloud bursts off the head and then drifts away with the petals.
export const SHAKE = { mode: 0, reach: 26, near: 5, puff: 7, tall: 34 };
type Rnd = () => number;
const LIFT = CELL_FLAG.Bedded, BLOWN = CELL_FLAG.Windborne, EAST = CELL_FLAG.DriftEast, S = CELL_STRIDE;
const put = (c: Uint8Array, o: number, variant: number, flags: number, energy = 150) => { c[o] = MATERIAL.Pollen; c[o + 1] = variant; c[o + 2] = c[o + 3] = 0; c[o + 4] = energy; c[o + 5] = 0; c[o + 6] = flags & 255; c[o + 7] = flags >> 8; };
/** A rock landed at (x, y): every open head within reach feels it, less the farther it is. */
export function shake(x: number, y: number, w: number, h: number, old: Uint8Array, next: Uint8Array, rnd: Rnd) {
  if (!SHAKE.mode) return;
  const at = (a: number, b: number) => (a < 0 || b < 0 || a >= w || b >= h ? -1 : (b * w + a) * S), open = (o: number) => o >= 0 && old[o] === MATERIAL.Empty && next[o] === MATERIAL.Empty;
  for (let fy = Math.max(0, y - SHAKE.tall); fy <= Math.min(h - 1, y + 8); fy++) for (let fx = Math.max(0, x - SHAKE.reach); fx <= Math.min(w - 1, x + SHAKE.reach); fx++) {
    const o = at(fx, fy); if (old[o] !== MATERIAL.Flower || next[o] !== MATERIAL.Flower) continue;
    const flags = old[o + 6], crown = Boolean(flags & CELL_FLAG.Rooted), far = Math.abs(fx - x) / SHAKE.reach, cosmic = flags & CELL_FLAG.Cosmic, away = fx >= x ? 1 : -1;
    if (flags & CELL_FLAG.Frozen) continue;
    const faces = [[0, 1], [1, 0], [-1, 0], [0, -1]].filter(([dx, dy]) => open(at(fx + dx, fy + dy)));
    if (SHAKE.mode === 1) {
      if (!crown && faces.length && rnd() < 0.24 * (1 - far * 0.7)) { const [dx, dy] = faces[Math.floor(rnd() * faces.length)]; put(next, at(fx + dx, fy + dy), old[o + 1], cosmic | POLLEN_PETAL | LIFT | BLOWN | (dx > 0 || (!dx && rnd() < 0.5) ? EAST : 0), 200); }
      else if (faces.length && rnd() < 0.08 * (1 - far * 0.75)) { const [dx, dy] = faces[Math.floor(rnd() * faces.length)]; put(next, at(fx + dx, fy + dy), old[o + 1], cosmic); }
    } else if (SHAKE.mode === 2) {
      if (!crown && faces.length && rnd() < 0.04 * (1 - far * 0.75)) { const [dx, dy] = faces[Math.floor(rnd() * faces.length)]; put(next, at(fx + dx, fy + dy), old[o + 1], cosmic | POLLEN_PETAL | LIFT | BLOWN | (rnd() < 0.5 ? EAST : 0), 200); }
      else if (!crown && faces.length && rnd() < 0.42 * (1 - far * 0.75)) { const [dx, dy] = faces[Math.floor(rnd() * faces.length)]; put(next, at(fx + dx, fy + dy), old[o + 1], cosmic | LIFT | (dx > 0 || (!dx && rnd() < 0.5) ? EAST : 0)); }
    } else if (SHAKE.mode >= 4) {
      if (crown || !faces.length) continue; const [dx, dy] = faces[Math.floor(rnd() * faces.length)], to = at(fx + dx, fy + dy), wind = BLOWN | (away > 0 ? EAST : 0);
      if (rnd() < 0.2 * (1 - far * 0.7)) put(next, to, old[o + 1], cosmic | POLLEN_PETAL | wind, 200);
      else if (rnd() < 0.46 * (1 - far * 0.7)) put(next, to, old[o + 1], cosmic | LIFT | (SHAKE.mode === 5 ? wind : dx > 0 || (!dx && rnd() < 0.5) ? EAST : 0));
    } else if (SHAKE.mode === 3) {
      if (crown || !faces.length) continue; const wind = BLOWN | (away > 0 ? EAST : 0);
      if (rnd() < 0.26 * (1 - far * 0.7)) { const [dx, dy] = faces[Math.floor(rnd() * faces.length)]; put(next, at(fx + dx, fy + dy), old[o + 1], cosmic | POLLEN_PETAL | wind, 200); }
      else if (rnd() < 0.18 * (1 - far * 0.7)) { const [dx, dy] = faces[Math.floor(rnd() * faces.length)]; put(next, at(fx + dx, fy + dy), old[o + 1], cosmic | wind); }
    }
  }
}
/** Where a shaken mote goes this tick, while it is still being carried: null when it falls as any mote does. */
export function carried(age: number, flags: number, ticks: number, rnd: Rnd): [number, number][] | null {
  const side = flags & EAST ? 1 : -1;
  // Burst off the head on every side, a breath at the top, then the whole cloud leaves on the wind.
  if (SHAKE.mode === 5 && flags & LIFT) {
    if (age < 18) return ticks % 2 ? [[rnd() < 0.6 ? (rnd() < 0.5 ? side : -side) : 0, rnd() < 0.85 ? -1 : 0], [0, -1]] : [];
    if (age < 24) return [];
    // Against a head it climbs over rather than sticking to it.
    if (age < 46) return rnd() < 0.7 ? [[side, rnd() < 0.12 ? 1 : 0], [side, -1], [0, -1]] : [];
    return age < 95 ? (ticks % 3 ? [] : [[rnd() < 0.6 ? side : 0, 1], [0, 1]]) : null;
  }
  // Fluttering: out from the head, then down in wide swings.
  if (flags & LIFT && flags & BLOWN) {
    if (age < 5) return [[side, 0], [side, 1], [0, 1]];
    if (age > 110) return null;
    return ticks % 2 ? [] : [[Math.sin(age * 0.17) * side > -0.1 ? side : -side, Math.floor(age / 2) % 3 ? 1 : 0], [0, 1], [side, 0], [-side, 0]];
  }
  if (flags & LIFT) {
    if (age < 16) return ticks % 2 ? [[rnd() < 0.55 ? side : 0, rnd() < 0.8 ? -1 : 0]] : [];
    return age < 60 ? (ticks % 5 ? [] : [[rnd() < 0.5 ? side : 0, rnd() < 0.5 ? 1 : 0]]) : null;
  }
  if (flags & BLOWN) {
    if (age < 12) return [[side, rnd() < 0.6 ? -1 : 0], [side, 0], [0, -1]];
    if (age < 34) return ticks % 2 ? [[side, rnd() < 0.3 ? 1 : 0], [side, 0], [0, 1]] : [];
    return age < 80 ? (ticks % 3 ? [] : [[rnd() < 0.6 ? side : 0, 1], [0, 1]]) : null;
  }
  return null;
}
