// Scratch: three ways sand answers a meteor. mode 0 today, 1 a low ring, 2 a tall splash, 3 the ground heaves open into a bowl with a high rim. Mixes of 1 and 2: 4 both at once, 5 up tall and then skipping out as it lands.
export const RING = { mode: 0 };
type Roll = (n: number) => boolean;
// How many grains deep the strike digs, by how many columns off it is. The last column loses its grain half the time.
export const DIG: Record<number, number[]> = { 1: [2, 2, 2, 1, 1], 2: [3, 3, 2, 1, 1], 3: [5, 5, 5, 4, 4, 3, 1], 4: [4, 4, 3, 2, 2, 1], 5: [3, 3, 2, 1, 1] };
// The age a grain is thrown at: the older, the shorter its flight.
export const START: Record<number, number> = { 1: 4, 2: 6, 3: 3, 4: 5, 5: 5 };
// In the mixes a grain that flies low carries its age from here up, so nothing else has to be stored on it.
export const LOW = 100;
// Which grains of a mix go low from the start: the edges of the dig, and a few from the middle.
export const goesLow = (mode: number, off: number, roll: Roll) => mode === 4 && (off > 2 || (off === 2 && roll(2)));
// Whether a grain at this age has gone over the top, and can come to rest on what it meets.
export const isFalling = (mode: number, age: number) => mode > 3 ? (age >= LOW ? age >= LOW + 10 : age >= 18) : mode === 1 ? age >= 10 : age >= 18;
// Where a thrown grain tries to go this tick, best first; null once its flight is over and it falls as sand does.
export function flight(mode: number, age: number, away: number, ticks: number, roll: Roll): [number, number][] | null {
  if (mode > 3) return age >= LOW ? flight(1, age - LOW, away, ticks, roll) : flight(2, age, away, ticks, roll);
  if (mode === 1) {
    if (age < 6) return [[away, -1], [0, -1], [away, 0]];
    if (age < 10) return [[away, roll(3) ? -1 : 0], [away, 0]];
    if (age < 40) return [[roll(4) ? 0 : away, 1], [away, 1], [0, 1]];
    return null;
  }
  if (mode === 2) {
    if (age < 14) return [[roll(3) ? away : 0, -1], [0, -1], [away, -1], [away, 0]];
    if (age < 18) return [[roll(2) ? away : 0, roll(2) ? -1 : 0], [away, 0]];
    if (age < 60) return [[roll(3) ? away : 0, 1], [0, 1], [away, 1]];
    return null;
  }
  if (age < 7) return [[roll(4) ? 0 : away, -1], [away, -1], [0, -1]];
  if (age < 9) return [[away, 0], [away, -1]];
  return null;
}
