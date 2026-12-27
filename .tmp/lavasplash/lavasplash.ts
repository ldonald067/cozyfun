// Scratch: ways a pool of lava answers a meteor. mode 0 today, 1 glowing blobs thrown out on strings, that cool as they fly and drop back as rock, 2 a thick crown that slumps, then one fat blob off a neck, 3 the crust breaks and its plates are pushed away from a white-hot pool.
export const RING = { mode: 0 };
// One cell on its way. Where it leaves from (cells out from the strike and how high in its lump), how fast it goes up and out (hundredths of a cell a tick), what pulls it down, when it sets off, how hot it starts and how much of that it loses a tick, and what it is when it comes down.
export type Shot = { from: number; lift: number; up: number; out: number; pull: number; late: number; heat: number; cool: number; rock: boolean };
const SWELLS = -1, SWELL_LASTS = 46;
export const SHOTS: Record<string, Shot[]> = {};
const disc = (r: number, off = 0) => { const c: [number, number, number][] = []; const w = Math.ceil(r) + 1; for (let y = -w; y <= w; y += 1) for (let x = -w; x <= w; x += 1) { const d = Math.hypot(x + off, y + off); if (d <= r) c.push([x, y, d / (r + 0.01)]); } return c; };
for (const big of [0, 1]) {
  const fast = big ? 1.18 : 1, wide = big ? 1.2 : 1;
  // A. Blobs, each on a string that stretches, thins and snaps.
  const a: Shot[] = [];
  const blobs: [number, number, number, number, number][] = [[5, 256, 66, 1.6, 0], [-5, 232, -92, 1.6, 1], [2, 318, 20, 2.3, 3], [-2, 284, -38, 1.6, 6], [6, 190, 118, 1.5, 2], [-6, 172, -134, 1.5, 0], ...(big ? ([[1, 340, -8, 2.3, 10], [7, 226, 142, 1.6, 4], [-7, 252, -120, 2.3, 6], [3, 270, 46, 1.6, 12]] as [number, number, number, number, number][]) : [])];
  for (const [from, up, out, r, late] of blobs) {
    for (const [x, y, d] of disc(r, r === 1.6 ? 0.5 : 0)) a.push({ from: from + x, lift: y, up: up * fast, out: out * wide, pull: 20, late, heat: 0.98 - d * 0.12, cool: 0.0125 + d * 0.003, rock: true });
    const n = Math.round((up * fast) / 17);
    for (let k = 1; k < n; k += 1) { const part = 1 - k / n; a.push({ from, lift: 0, up: 50 + (up * fast - 50) * part, out: out * wide * part, pull: 20, late, heat: 0.86, cool: 0.017, rock: k < 3 }); }
  }
  SHOTS[`1${big}`] = a;
  // B. Thick: slow to rise, slow to fall, and never a loose drop. A collar three deep, then a lump that a neck holds on to until it lets go.
  const b: Shot[] = [], pull = 7.5;
  const rows = big ? 34 : 27;
  for (const side of [1, -1]) for (let k = 0; k < rows; k += 1) for (let w = 0; w < 4; w += 1) {
    const part = 1 - k / rows; if (w === 3 && part < 0.25) continue;
    b.push({ from: side * (4 + (big ? 2 : 0) + w), lift: 0, up: 30 + (big ? 116 : 96) * part, out: side * (4 + 40 * part ** 1.6 * wide), pull, late: 0, heat: 0.88 - w * 0.07, cool: 0.0065, rock: false });
  }
  b.sort((p, q) => q.up - p.up);
  const r = big ? 3.3 : 2.6, top = big ? 200 : 176;
  for (const [x, y, d] of disc(r)) b.push({ from: x, lift: y, up: top, out: 0, pull, late: 22, heat: 0.99 - d * 0.2, cool: 0.0055, rock: false });
  for (let k = 1; k < 34; k += 1) for (const x of k > 24 ? [0, 1, -1, 2, -2] : k > 11 ? [0, 1, -1] : k > 6 ? [0, 1] : [0]) b.push({ from: x, lift: 0, up: top - k * (top - 30) / 34, out: 0, pull, late: 22, heat: 0.84 - Math.abs(x) * 0.07, cool: 0.0065, rock: false });
  SHOTS[`2${big}`] = b;
  // C. A few drops only: the crust is the show.
  const c: Shot[] = [];
  for (const [from, up, out] of [[1, 190, 26], [-2, 166, -44], [3, 140, 70], [-3, 126, -84], [0, 214, -8], [4, 100, 96], [-4, 96, -106]] as number[][]) for (const lag of [0, 1, 2]) c.push({ from, lift: 0, up: up * fast - lag * 14, out: out * wide * (1 - lag * 0.08), pull: 20, late: 0, heat: 1 - lag * 0.1, cool: 0.014, rock: false });
  // And a swell of bare lava that rises where the crust was.
  // It rises and sinks as one body: up is how high the cell gets, in hundredths, and out nothing.
  const half = big ? 11 : 8;
  for (let k = 0; k < 14; k += 1) for (let x = -half; x <= half; x += 1) { const high = (big ? 12 : 9.5) * (1 - (x / (half + 1)) ** 2); if (k < high) c.push({ from: x, lift: 3, up: (high - k) * 100, out: 0, pull: SWELLS, late: 2, heat: 1 - k * 0.012, cool: 0.0035, rock: false }); }
  SHOTS[`3${big}`] = c;
  // Mixes of A and B. 4: the blobs fly first, and as they come down the big one climbs out. 5: the crown goes up, its lip lets go of blobs on strings, and as it slumps the big one climbs out.
  const lump = (late: number) => b.filter((s) => s.late === 22).map((s) => ({ ...s, late }));
  const strung = (list: [number, number, number, number, number][], pull: number, cool: number) => { const out3: Shot[] = [];
    for (const [from, up, out, r, late] of list) {
      for (const [x, y, d] of disc(r, r === 1.6 ? 0.5 : 0)) out3.push({ from: from + x, lift: y, up: up * fast, out: out * wide, pull, late, heat: 0.98 - d * 0.12, cool: cool + d * 0.002, rock: true });
      const n = Math.round((up * fast) / 15);
      for (let k = 1; k < n; k += 1) { const part = 1 - k / n; out3.push({ from, lift: 0, up: 50 + (up * fast - 50) * part, out: out * wide * part, pull, late, heat: 0.88, cool: cool * 1.25, rock: false }); }
    } return out3; };
  SHOTS[`4${big}`] = [...strung([[5, 246, 74, 1.6, 0], [-5, 226, -92, 1.6, 1], [3, 300, 34, 2.3, 3], [-3, 284, -46, 1.6, 5], ...(big ? ([[7, 214, 122, 1.6, 3], [-7, 262, -112, 2.3, 6]] as [number, number, number, number, number][]) : [])], 18, 0.0115), ...lump(big ? 25 : 22)];
  SHOTS[`5${big}`] = [...strung([[6, 208, 62, 1.6, 4], [-6, 222, -52, 1.6, 6], [8, 168, 98, 1.5, 7], [-8, 156, -106, 1.5, 5], ...(big ? ([[7, 240, 82, 2.3, 9], [-7, 214, -90, 2.3, 8]] as [number, number, number, number, number][]) : [])], 12, 0.0095), ...b.filter((s) => s.late === 0), ...lump(big ? 30 : 27)];
}
export const outAt = (s: Shot, t: number) => Math.round((s.out * t) / 100);
export const upAt = (s: Shot, t: number) => (s.pull === SWELLS ? Math.round((s.up / 100) * Math.sin((Math.PI * Math.min(t, SWELL_LASTS)) / SWELL_LASTS)) : Math.round((s.up * t - (s.pull * t * t) / 2) / 100)) - s.lift;
/** Whether it would be coming down by now. */
export const isLate = (s: Shot, t: number) => (s.pull === SWELLS ? t > SWELL_LASTS / 2 : s.up <= s.pull * t);
export const lowest = (s: Shot) => (s.pull === SWELLS ? -2 : 1);
export const heatAt = (s: Shot, t: number) => Math.max(0.2, s.heat - s.cool * t);
// The columns lava comes out of, in turn: a bowl, row by row from the middle.
const bowl = (deeps: number[]) => { const dig: number[] = []; for (let deep = 0; deep < 9; deep += 1) for (let off = 0; off < deeps.length; off += 1) if (deep < deeps[off]) dig.push(...(off ? [off, -off] : [0])); return dig; };
export const DIG = [bowl([7, 7, 6, 6, 5, 5, 4, 3, 2, 1]), bowl([8, 8, 8, 7, 7, 6, 6, 5, 4, 3, 2, 1]), bowl(Array.from({ length: 34 }, (_, i) => (i < 9 ? 0 : i < 30 ? 4 : 2))), bowl([9, 9, 9, 9, 8, 8, 8, 7, 7, 6, 5, 4, 3, 2, 1])];
// C's slabs of crust: how far out the far end of each is, how long it is, how far it slides, how steeply it tips up toward the strike, and when. Only a shower lifts the third.
export const SLABS = [[10, 9, 8, 0.95, 0], [19, 8, 9, 0.6, 3], [28, 8, 8, 0.4, 6]] as const;
export const tipped = (steep: number, t: number) => (t <= 0 ? 0 : t < 6 ? (steep * t) / 6 : steep * Math.exp(-(((t - 6) / 20) ** 2)));
export const slid = (push: number, t: number, big: boolean) => push * (big ? 1.25 : 1) * (1 - Math.exp(-Math.max(0, t) / 14));
export const SHOWER = 8;
// On lava: FLYING by the windborne bit, its age how far it has cooled (thousandths). BARE by the bedded bit, its age the ticks since its crust came off. A PLATE has both.
export type Plate = { side: number; at: number; push: number; idx: number; row: number; steep: number; late: number; long: number };
export type Hit = { x: number; level: number; t: number; big: boolean; dug: number; waiting: Shot[]; plates: Plate[] };
export type Flier = { shot: Shot; x: number; level: number; t: number; idx: number };
