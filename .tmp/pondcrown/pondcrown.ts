// Scratch: ways a pond answers a meteor. mode 0 today, 1 a crown with a small ring, 2 a tall jet out of the middle, 3 a big swell that runs to the banks. Mixes of 1 and 2: 4 the jet comes up through the crown while it stands, 5 the crown falls first, and the jet answers it.
export const RING = { mode: 0 };
export const PULL = 22; // hundredths of a cell a tick a tick
// Three marks, by age alone. HEART: a cell under the strike that sends the splash up, a few cells a tick. FLY: a cell in the air, FLY + shot * SPAN + ticks. RIDE: a cell of a swell, RIDE + (how high in it, how long it lasts) * RIDE_SPAN + ticks.
export const HEART = 1000, FLY = 2000, RIDE = 50000, SPAN = 80, RIDE_SPAN = 100, HEART_DEEP = 9, HEART_LASTS = 60;
export type Shot = { from: number; out: number; up: number; tip: number; side: number; leaves: number };
// A wall of water goes up all at once, each cell a little slower than the one above it, so it is one sheet from the pond to its tip for as long as it stands. Leaning further out toward the top.
type Wall = { from: number; n: number; low: number; up: number; out: number; curl: number; late: number; drops: number };
const WALLS: Record<number, Wall[]> = {
  1: [
    { from: 4, n: 40, low: 40, up: 268, out: 84, curl: 2, late: 0, drops: 4 }, { from: 3, n: 38, low: 40, up: 244, out: 74, curl: 2, late: 0, drops: 1 },
    { from: 5, n: 28, low: 40, up: 206, out: 84, curl: 1.7, late: 0, drops: 2 }, { from: 2, n: 24, low: 40, up: 176, out: 40, curl: 1.6, late: 0, drops: 0 }
  ],
  2: [{ from: 3, n: 14, low: 40, up: 160, out: 78, curl: 1.4, late: 0, drops: 2 }],
  3: [{ from: 4, n: 14, low: 40, up: 150, out: 92, curl: 1.3, late: 0, drops: 2 }]
};
const JET: Record<number, { x: number; n: number; low: number; up: number }[]> = { 1: [], 2: [{ x: 0, n: 52, low: 40, up: 350 }, { x: 1, n: 40, low: 40, up: 296 }, { x: -1, n: 40, low: 40, up: 286 }, { x: 2, n: 20, low: 40, up: 196 }, { x: -2, n: 20, low: 40, up: 188 }], 3: [] };
WALLS[4] = WALLS[1]; WALLS[5] = WALLS[1]; JET[4] = JET[2]; JET[5] = JET[2];
const JET_LATE: Record<number, number> = { 1: 0, 2: 9, 3: 0, 4: 9, 5: 19 };
export const SWELL: Record<number, { high: number[]; late: number; lasts: number }> = { 1: { high: [1, 2, 2, 1], late: 5, lasts: 48 }, 2: { high: [1, 1, 1], late: 5, lasts: 36 }, 3: { high: [1, 1, 2, 3, 4, 4, 3, 2, 1], late: 2, lasts: 92 } };
SWELL[4] = SWELL[1]; SWELL[5] = SWELL[1];
export const outAt = (s: Shot, t: number) => Math.round((s.out * t) / 100);
export const upAt = (s: Shot, t: number) => Math.round((s.up * t - (PULL * t * t) / 2) / 100);
export const SHOTS: Record<number, Shot[]> = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [] };
const START: Record<number, number[]> = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [] };
// Where a shower's launches begin in the list: a small meteor's come first.
const BIG: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
export const SHOWER = 8;
// Every cell leaves the first moment its own place is above the pond and no other cell is in it, the quickest first. Worked out once, so nothing in the pond has to remember it.
for (const mode of [1, 2, 3, 4, 5]) for (const big of [0, 1]) {
  if (big) BIG[mode] = SHOTS[mode].length;
  const n = big ? 1.35 : 1, fast = big ? 1.2 : 1, wide = big ? 1.3 : 1, off = big ? 3 : 0;
  const all: (Shot & { late: number })[] = [];
  for (const w of WALLS[mode]) for (let k = 0; k < w.n * n; k += 1) for (const side of [1, -1]) {
    const part = (w.n * n - k) / (w.n * n), loose = k < w.drops;
    all.push({ from: side * (w.from + off), side, late: w.late, tip: part * (w.up / 268), leaves: 0, up: w.low + (w.up * fast - w.low) * part + (loose ? 14 * (w.drops - k) : 0), out: wide * w.out * part ** w.curl + (loose ? 5 * (w.drops - k) : 0) + side * 2 });
  }
  for (const j of JET[mode]) for (let k = 0; k < j.n * n; k += 1) {
    const part = (j.n * n - k) / (j.n * n);
    all.push({ from: j.x, side: j.x < 0 ? -1 : 1, late: JET_LATE[mode], tip: part * (j.up / 350), leaves: 0, up: j.low + (j.up * fast - j.low) * part + (j.x === 0 && k < 4 ? 15 * (4 - k) : 0), out: Math.abs(j.x) * 3 + (k < 4 ? k * 2 : 0) });
  }
  all.sort((a, b) => b.up - a.up);
  const up = new Set<Shot>(), at = (s: Shot, t: number) => `${s.from + s.side * outAt(s, t)},${upAt(s, t)}`;
  for (let beat = 1; beat < 50; beat += 1) {
    const full = new Set(all.filter((s) => up.has(s)).map((s) => at(s, beat - s.late)));
    for (const s of all) {
      const t = beat - s.late;
      if (up.has(s) || t < 1 || upAt(s, t) < 1 || s.up <= PULL * t || full.has(at(s, t))) continue;
      up.add(s); full.add(at(s, t)); s.leaves = t; SHOTS[mode].push(s); START[mode].push(beat);
    }
  }
}
export const dueAt = (mode: number, big: boolean, t: number) => SHOTS[mode].map((s, i) => [s, i] as const).filter((_, i) => i >= BIG[mode] === big && START[mode][i] === t);
// The columns the water comes out of, in turn: a bowl, row by row from the middle.
const BOWL = [7, 7, 6, 6, 5, 4, 3, 2, 1];
export const DIG: number[] = [];
for (let deep = 0; deep < 7; deep += 1) for (let off = 0; off < BOWL.length; off += 1) if (deep < BOWL[off]) DIG.push(...(off ? [off, -off] : [0]));
export const tally = { due: 0, dry: 0, shut: 0 };
