import { CELL_FLAG, CELL_STRIDE, MATERIAL } from "../materials";
import { kindAt, readU16 } from "./cells";
import { mixRgb, type Rgb } from "./color";
import { isVapor } from "./plume";
import { FIREWORK_HUES, heatColor, skating, SPARK_SPENT, SPLINTER_DRAGS, SPLINTER_SLOWS, STAR_HUES, STAR_SPENT, trailHeat } from "./shapeLanguage";

// The streak a fast light leaves behind it: a meteor's burning tail, a lit rocket's exhaust, a spark's
// ray, a splinter of ice catching the light as it skates. One cell of light has no shape, so at play size
// a shower or a shell reads as scattered dots, and what an eye follows in the real things is the streak.
// It is drawn only into open air, from state the sim already keeps (which way a spark was thrown, how old
// it is), and it moves nothing.
//
// Walked from the lights, not asked of every empty cell: a board painted full of meteors holds about
// 600 lights, against 30,000 cells of air.

// Mirrors SPARK_DIRS, SHELL_FLIGHT and STAR_SHELL_FLIGHT in engine.ts; `renderer:probe` fails if
// they part, because a ray drawn off the line its spark flies is worse than none.
export const RAY_DIRS: readonly (readonly [number, number])[] = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
export const RAY_FLIGHT = 6;
export const STAR_RAY_FLIGHT = 10;

const METEOR_TAIL = 7;
const ROCKET_TAIL = 4;
const RAY = 4;
const SKATE_TRAIL = 4;
const SKATE_LIGHT: Rgb = [170, 222, 242];

// What a streak shows past without being cut off by it: the light's own litter.
const SEE_PAST = new Set<number>([MATERIAL.Spark, MATERIAL.Stardust]);

export type PaintWake = (x: number, y: number, color: Rgb, opacity: number) => void;

export const leavesWake = (kind: number, energy: number, age: number, flags: number) =>
  kind === MATERIAL.Meteor || kind === MATERIAL.Spark || (kind === MATERIAL.Rocket && energy > 0) || skating(kind, age, flags);

export function drawWake(cells: Uint8Array, width: number, height: number, x: number, y: number, time: number, paint: PaintWake) {
  const at = (y * width + x) * CELL_STRIDE;
  const kind = cells[at];
  const variant = cells[at + 1] & 7;
  const age = readU16(cells, at + 2);
  const energy = readU16(cells, at + 4);
  const flags = readU16(cells, at + 6);
  const star = (flags & CELL_FLAG.Cosmic) !== 0;
  // One step back along the way it came, and how many of them.
  let backX = 0;
  let backY = -1;
  let length = 1;
  if (kind === MATERIAL.Meteor) {
    // The tip wavers, so a shower's tails do not all end on one line.
    length = Math.min(METEOR_TAIL, age + 1) - (Math.sin(time * 0.012 + x * 2.1) > 0.3 ? 1 : 0);
  } else if (kind === MATERIAL.Rocket) {
    backY = 1;
    length = ROCKET_TAIL;
  } else if (kind === MATERIAL.Ice) {
    backX = flags & CELL_FLAG.DriftEast ? -1 : 1;
    backY = 0;
    length = age < SPLINTER_SLOWS ? SKATE_TRAIL : age < SPLINTER_DRAGS ? 1 : age & 1;
  } else {
    if (trailHeat(energy, age) > 0.5) return;
    const flight = star ? STAR_RAY_FLIGHT : RAY_FLIGHT;
    // Its last step along the ray is the one that brings it to `flight`.
    if (age <= flight) {
      // A ray draws out behind its spark, then closes up as the spark slows.
      backX = -RAY_DIRS[variant][0];
      backY = -RAY_DIRS[variant][1];
      length = Math.min(RAY, age + 1, flight - age + 1);
    }
  }
  const life = Math.min(1, energy / 235);
  for (let step = 1; step <= length; step++) {
    const nx = x + backX * step;
    const ny = y + backY * step;
    const there = kindAt(cells, width, height, nx, ny);
    if (SEE_PAST.has(there)) continue;
    // Vapour is see-through, so a streak left out of its cells would show as a gap in it.
    if (there !== MATERIAL.Empty && !isVapor(there)) return;
    const from = step / (length + 1);
    if (kind === MATERIAL.Meteor) paint(nx, ny, heatColor(0.92 - from * 0.62), 0.9 * (1 - from));
    else if (kind === MATERIAL.Ice) paint(nx, ny, SKATE_LIGHT, 0.75 * (1 - from));
    else if (kind === MATERIAL.Rocket) paint(nx, ny, heatColor(0.95 - from * 0.5), 0.8 * (1 - from));
    else paint(nx, ny, mixRgb((star ? STAR_HUES : FIREWORK_HUES)[variant & 3], star ? STAR_SPENT : SPARK_SPENT, from * 0.5 + (1 - life) * 0.4), (0.3 + life * 0.45) * (1 - from));
  }
}
