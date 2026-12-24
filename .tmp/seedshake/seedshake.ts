// Scratch: three ways a landing shakes the seeds out of a dry seed head. mode 0 today, 1 pepper pot, 2 flung, 3 on fluff.
export const SEEDS = { mode: 0, stop: 5, fade: 8, chaff: 2 };
type Roll = (n: number) => boolean;
// Where a shaken seed tries to go this tick, best first; null once its flight is over and it falls as any seed does.
export function flight(mode: number, age: number, away: number, ticks: number, roll: Roll): [number, number][] | null {
  const side = roll(2) ? 1 : -1;
  if (mode === 1) {
    if (age < 4) return [[side, -1], [0, -1], [-side, 0]];
    if (age > 60) return null;
    if (ticks % 2) return [];
    return roll(3) ? [[side, 1], [0, 1], [-side, 1]] : [[0, 1], [side, 1], [-side, 1]];
  }
  if (mode === 2) {
    if (age < 9) return [[away, roll(3) ? 0 : -1], [away, 0], [0, -1]];
    if (age < 16) return [[away, roll(4) ? 1 : 0], [away, 1], [0, 1]];
    if (age > 70) return null;
    return [[roll(3) ? 0 : away, 1], [0, 1], [away, 1]];
  }
  if (age < 26) return ticks % 2 ? [[roll(3) ? side : 0, roll(5) ? 0 : -1], [0, -1]] : [];
  if (age < 34) return [];
  if (age > 260) return null;
  if (age < 84) return ticks % 2 ? [[away, roll(6) ? 1 : roll(6) ? -1 : 0], [away, 1]] : [];
  return ticks % 4 === 0 ? [[roll(2) ? away : 0, 1], [0, 1], [away, 1]] : ticks % 4 === 2 && roll(3) ? [[away, 0]] : [];
}
// How many of a flower's first petals dry on the stalk as its seed head, by species.
export const HEAD_KEEPS = [6, 6, 6, 11, 6, 12, 5, 6];
