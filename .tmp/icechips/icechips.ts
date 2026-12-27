// Scratch: three ways ice answers a meteor. mode 0 today, 1 splinters skate away over the ice, 2 cracks race out through it, 3 it bursts up in a glittering spray that comes down and slides. Mixes of 1 and 2: 4 both at once, 5 the cracks first, and splinters breaking loose along them as they pass.
export const RING = { mode: 0 };
type Roll = (n: number) => boolean;
// How many cells deep the strike breaks, by how many columns off it is. The last column goes half the time.
export const DIG: Record<number, number[]> = { 1: [2, 2, 1, 1], 2: [1, 1, 1], 3: [4, 3, 2, 2, 1], 4: [2, 2, 1, 1], 5: [2, 2, 1, 1] };
// A splinter on the ice carries its age from here up. Below it, it is in the air.
export const SKATE = 100;
export const startAge = (mode: number, rand: () => number) => mode === 3 ? rand() % 5 : SKATE + (rand() % 7) + (mode === 2 ? 14 : 0);
// Cells a tick it slides, by how long it has been skating; -1 once it stops.
export function speed(skated: number) {
  if (skated < 10) return 2;
  if (skated < 24) return 1;
  if (skated < 38) return skated & 1;
  return -1;
}
// Where a splinter in the air tries to go this tick, best first.
export function flight(age: number, away: number, roll: Roll): [number, number][] {
  if (age < 13) return [[roll(3) ? away : 0, -1], [0, -1], [away, -1], [away, 0]];
  if (age < 17) return [[roll(2) ? away : 0, roll(2) ? -1 : 0], [away, 0]];
  return [[roll(3) ? away : 0, 1], [0, 1], [away, 1]];
}
export const FALLS = 17;
// A crack is drawn on ice whose age has reached this, and has healed this many ticks later.
export const CRACKED = 1000;
export const HEALS = 150;
// In mix 5 a piece sits where it is, counting up from here, until the crack has gone by; at LOOSE it goes.
export const WAITS = 300;
export const LOOSE = 340;
