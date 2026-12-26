import { CELL_FLAG, CELL_STRIDE, MATERIAL } from "../materials";
import { kindAt, readU16 } from "./cells";
import { mixRgb, type Rgb } from "./color";
import { hashCell } from "./hash";
import { colorForCell } from "./materialColor";

// The dust a meteor throws up where it lands: low, rolling out both ways along the ground, in a pale
// version of whatever was hit. It is drawn only into open air and moves nothing.
//
// The one drawing here that remembers. A rock that has landed is a stone or a grain of stardust like
// any other, and the stardust wanders off, so where it came down can only be told by setting a tick
// beside the one before. A frame is drawn for every tick in play, so nothing is missed.

// In ticks, 20 to a second.
const LIFE = 38;
// How far it rolls, in cells, and how quickly it slows on the way.
const REACH = 12;
const EASE = 9;
// It follows a slope, and stops at a wall or a drop.
const STEP_UP = 2;
const STEP_DOWN = 3;

// A shower lands a rock in every other cell for a second. One roll stands for all that land this close
// together: more would not show, and a board painted full of meteors would be drawing hundreds.
const TOGETHER = 2;
const AT_ONCE = 5;

const THROWS_DUST = new Set<number>([
  MATERIAL.Wall, MATERIAL.Soil, MATERIAL.Stone, MATERIAL.Wood, MATERIAL.Ember,
  MATERIAL.Moss, MATERIAL.Fungus, MATERIAL.Seed, MATERIAL.Glass
]);
// What a rock falls through or leaves lying about, and dust rolls past.
const LOOSE = new Set<number>([
  MATERIAL.Empty, MATERIAL.Meteor, MATERIAL.Spark, MATERIAL.Fire, MATERIAL.Smoke, MATERIAL.Steam, MATERIAL.Stardust, MATERIAL.Pollen
]);
const PEBBLE_AGE = 200;
// Off the bottom of an empty board there is no ground to take a colour from: this is the rock's own.
const ROCK_DUST: Rgb = [170, 160, 155];

type Roll = { x: number; y: number; born: number; color: Rgb; seed: number };
export type PaintDust = (x: number, y: number, color: Rgb, opacity: number) => void;

let board: object | null = null;
let seen = 0;
let falling: number[] = [];
let rolls: Roll[] = [];

/**
 * Ice cracks and sheds splinters, and has no dust in it. Sand is thrown up itself, from under a dent's glass floor
 * too (`sand_under` in the sim), and dust would hide it. Frozen sand holds and gets dust; the rock has thawed the grain it touched, so the one below is asked too.
 */
function throwsDust(cells: Uint8Array, width: number, at: number) {
  const under = at + width * CELL_STRIDE;
  if (cells[at] === MATERIAL.Sand) return Boolean((readU16(cells, at + 6) | readU16(cells, under + 6)) & CELL_FLAG.Frozen);
  if (cells[at] === MATERIAL.Glass && cells[under] === MATERIAL.Sand) return Boolean(readU16(cells, under + 6) & CELL_FLAG.Frozen);
  return THROWS_DUST.has(cells[at]);
}

/**
 * The row of the ground under a rock that has just stopped, or -1 where it burst in the air. The bottom of
 * the board is ground too, and its row is `height`.
 */
function groundUnder(cells: Uint8Array, width: number, height: number, x: number, y: number) {
  let ground = y + 1;
  while (ground <= y + 4 && LOOSE.has(kindAt(cells, width, height, x, ground))) ground++;
  if (ground > y + 4) return -1;
  if (ground >= height) return height;
  // A pebble left by the rock before is not the ground: that is what the pebble lies on, if it lies on
  // anything. It may be falling too.
  for (let under = ground; under < Math.min(height, ground + 3); under++) {
    const at = (under * width + x) * CELL_STRIDE;
    if (cells[at] === MATERIAL.Stone && readU16(cells, at + 2) < PEBBLE_AGE) continue;
    return LOOSE.has(cells[at]) ? -1 : under;
  }
  return ground;
}

/** The ground's own colour, evened out over a few cells of it, then lifted and paled as powder is. */
function dustOf(cells: Uint8Array, width: number, height: number, x: number, y: number, time: number): Rgb {
  const kind = kindAt(cells, width, height, x, y);
  const sum: Rgb = [0, 0, 0];
  let count = 0;
  for (let ny = y; ny <= y + 1; ny++) {
    for (let nx = x - 2; nx <= x + 2; nx++) {
      if (kindAt(cells, width, height, nx, ny) !== kind) continue;
      const at = (ny * width + nx) * CELL_STRIDE;
      const color = colorForCell({
        kind, variant: cells[at + 1], age: readU16(cells, at + 2), energy: readU16(cells, at + 4), flags: readU16(cells, at + 6),
        time, cells, width, height, x: nx, y: ny
      });
      for (let channel = 0; channel < 3; channel++) sum[channel] += color[channel];
      count++;
    }
  }
  const lifted = 1.2 / count;
  return mixRgb([sum[0] * lifted, sum[1] * lifted, sum[2] * lifted], [244, 234, 214], 0.3);
}

/**
 * Forget the board so far. For a scene loaded over it: that keeps the engine and its tick, so nothing
 * here would notice, and dust from the old scene would lie on the new one for as long as it was paused.
 */
export function forgetLandings() {
  board = null;
}

/**
 * Take in this frame's board: start a roll where a meteor has landed since the last tick. `lights` are
 * the cells the frame found giving light, which every meteor is among.
 */
export function noteLandings(engine: object, tick: number, cells: Uint8Array, width: number, height: number, lights: readonly number[], time: number) {
  if (engine !== board || tick < seen || tick > seen + 3) {
    board = engine;
    rolls = [];
    falling = [];
  }
  if (tick !== seen) {
    rolls = rolls.filter((roll) => tick - roll.born < LIFE);
    for (const i of falling) {
      const at = i * CELL_STRIDE;
      if ((cells[at] !== MATERIAL.Stone && cells[at] !== MATERIAL.Stardust) || readU16(cells, at + 2) > 1) continue;
      const x = i % width;
      const y = Math.floor(i / width);
      const ground = groundUnder(cells, width, height, x, y);
      if (ground < 0 || (ground < height && !throwsDust(cells, width, (ground * width + x) * CELL_STRIDE))) continue;
      if (rolls.some((roll) => tick - roll.born < AT_ONCE && Math.abs(roll.x - x) <= TOGETHER && Math.abs(roll.y - y) <= TOGETHER)) continue;
      rolls.push({ x, y, born: tick, color: ground < height ? dustOf(cells, width, height, x, ground, time) : ROCK_DUST, seed: hashCell(x, y, tick) & 1023 });
    }
  }
  seen = tick;
  falling = lights.filter((i) => cells[i * CELL_STRIDE] === MATERIAL.Meteor);
}

/** Low swells along the ground, 0-1, each about four cells across. */
function lumpAt(x: number, seed: number) {
  const step = x >> 2;
  const between = (x & 3) / 4;
  const swell = (at: number) => (hashCell(at, seed, 7) & 15) / 15;
  return swell(step) * (1 - between) + swell(step + 1) * between;
}

export function drawDust(cells: Uint8Array, width: number, height: number, paint: PaintDust) {
  for (const roll of rolls) {
    const age = seen - roll.born;
    const front = REACH * (1 - Math.exp(-age / EASE));
    const left = (1 - age / LIFE) ** 0.7;
    const risen = Math.min(1, (age + 2) / 5) * (0.45 + left * 0.55);
    for (const side of [-1, 1]) {
      let ground = roll.y + 1;
      for (let out = side < 0 ? 0 : 1; out <= front + 4; out++) {
        const x = roll.x + side * out;
        if (x < 0 || x >= width) break;
        const from = ground;
        while (ground > from - STEP_UP - 1 && !LOOSE.has(kindAt(cells, width, height, x, ground - 1))) ground--;
        while (ground < from + STEP_DOWN + 1 && LOOSE.has(kindAt(cells, width, height, x, ground))) ground++;
        if (out > 0 && (ground < from - STEP_UP || ground > from + STEP_DOWN)) break;
        // Thickest at the front it rolls behind, in lumps a few cells wide, so it is a cloud and not a wedge.
        const crest = Math.exp(-(((out - front) / 3.4) ** 2));
        const lump = lumpAt(x, roll.seed);
        const tall = (crest * (3.3 + lump * 1.7) + (out < front ? 1.3 * left + lump * 0.8 : 0)) * risen;
        for (let up = 0; up < tall; up++) {
          const y = ground - 1 - up;
          const body = (1.25 - (up / tall) * 0.6) * left * (0.55 + crest * 0.6);
          // It thins by losing cells as well as by fading: a fade alone turns it to grey glass.
          if (body < ((hashCell(x, y, roll.seed & 63) & 255) / 255) * 0.8) continue;
          const lift = 0.78 + ((up + 1) / (tall + 1)) * 0.36;
          paint(x, y, [roll.color[0] * lift, roll.color[1] * lift, roll.color[2] * lift], 0.78 * (0.35 + left * 0.65));
        }
      }
    }
  }
}
