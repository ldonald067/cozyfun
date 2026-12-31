import { CELL_FLAG, CELL_STRIDE, MATERIAL } from "../materials";
import type { LightField } from "./castLight";
import { kindAt, readU16 } from "./cells";
import { mixRgb, type Rgb } from "./color";

// Smoke and steam, drawn as air and not as cells. The sim lets vapour out a cell at a time and every cell climbs
// one row a tick, so drawn as cells it is columns of dots. Here each is a soft puff that widens, thins and sways as
// it climbs (docs/decisions/0051-curling-smoke.md). It moves nothing: soot, frost and dew still go by the cells.

/** Ticks a puff takes to reach its full width and sway. */
const GROWS = 80;
// `lasts` is the age at which the sim takes the cell away, so a puff has faded out by the time it goes.
const SMOKE = { width: 1.7, spreads: 3, strength: 0.6, lasts: 180 };
const STEAM = { width: 1.5, spreads: 2, strength: 0.62, lasts: 150 };
// Mirrors PUFF_ENERGY in the sim: steam that billowed fades on its energy, not its age.
export const PUFF_ENERGY = 120;
const YOUNG_SMOKE: Rgb = [92, 93, 98];
const OLD_SMOKE: Rgb = [136, 137, 142];
const STEAM_BODY: Rgb = [222, 223, 228];
/** Steps of opacity. Smooth air on a board of cells looks like a blur laid over it. */
const TONES = 7;
const THICKEST = 0.92;
/** Vapour on this share of the board draws in full; a great fire's thins, or it would hide the night. */
const CROWDED = 0.04;
const THINS = 12;
/** A solid cell shows all the light it takes: in full firelight a boiling pond glared white. */
const BUBBLE_TAKES = 0.25;

// What a puff spreads through: air, what burns or flies in it, and liquids, whose drops would cut holes in it. A
// puff stops at anything else, or smoke in a room would show outside.
const LIQUIDS: readonly number[] = [MATERIAL.Water, MATERIAL.Moonwater, MATERIAL.Oil, MATERIAL.Lava];
const OPEN = new Uint8Array(256);
for (const kind of [
  MATERIAL.Empty, MATERIAL.Smoke, MATERIAL.Steam, MATERIAL.Fire, MATERIAL.Spark, MATERIAL.Stardust, MATERIAL.Pollen,
  MATERIAL.Meteor, MATERIAL.Rocket, ...LIQUIDS
]) OPEN[kind] = 1;

export const isVapor = (kind: number) => kind === MATERIAL.Smoke || kind === MATERIAL.Steam;

/** How much of the sky vapour this thick hides. */
const shows = (thick: number) => (Math.round((1 - Math.exp(-thick * 1.15)) * TONES) / TONES) * THICKEST;

/** What one cell of vapour adds to the air: how far it has grown, how thick it is, and its colour, unlit. */
function puffOf(kind: number, age: number, energy: number, flags: number) {
  const steam = kind === MATERIAL.Steam;
  const { width, spreads, strength, lasts } = steam ? STEAM : SMOKE;
  const grown = Math.min(1, age / GROWS);
  const left = steam && flags & CELL_FLAG.Rooted ? energy / PUFF_ENERGY : Math.max(0, 1 - age / lasts);
  // Smoke starts dense and sooty and pales as it climbs; steam starts white and only thins.
  const body = steam ? STEAM_BODY : mixRgb(YOUNG_SMOKE, OLD_SMOKE, grown);
  return { grown, reach: width + grown * spreads, thick: strength * Math.min(1, left * 1.7) * (1 - 0.62 * grown), body };
}

/** One cell of vapour with none beside it, for whoever asks about a cell and not a board. */
export const vaporColor = (kind: number, age: number, energy: number, flags: number, sky: Rgb): Rgb => {
  const { thick, body } = puffOf(kind, age, energy, flags);
  return mixRgb(sky, body, shows(thick));
};

// Kept between frames: the four together are half a megabyte.
let density = new Float32Array(0);
let red = density;
let green = density;
let blue = density;

/** Draw the vapour in `vapors` (cell numbers) into the open air of the board's colours, four bytes a cell. */
export function drawPlumes(cells: Uint8Array, width: number, height: number, vapors: readonly number[], tick: number, field: LightField | null, pixels: Uint8ClampedArray) {
  if (!vapors.length) return;
  const size = width * height;
  if (density.length !== size) [density, red, green, blue] = [0, 0, 0, 0].map(() => new Float32Array(size));
  else for (const layer of [density, red, green, blue]) layer.fill(0);

  const open = (x: number, y: number) => OPEN[cells[(y * width + x) * CELL_STRIDE]] === 1;
  /** Whether air joins two cells, along the straight line between them. */
  const joined = (x: number, y: number, tx: number, ty: number) => {
    const steps = Math.max(Math.abs(tx - x), Math.abs(ty - y));
    for (let step = 1; step < steps; step++) {
      if (!open(Math.round(x + ((tx - x) * step) / steps), Math.round(y + ((ty - y) * step) / steps))) return false;
    }
    return true;
  };

  /** Whether the first thing past the vapour, that way, is liquid. */
  const meetsLiquid = (x: number, y: number, dx: number, dy: number) => {
    do {
      x += dx;
      y += dy;
    } while (isVapor(kindAt(cells, width, height, x, y)));
    return LIQUIDS.includes(kindAt(cells, width, height, x, y));
  };
  /** Colour a cell with vapour of this colour, taking this share of the light that falls there. */
  const lay = (i: number, r: number, g: number, b: number, alpha: number, takes: number) => {
    const f = field ? (Math.floor(i / width) + 1) * field.stride + (i % width) + 1 : 0;
    const red = field ? field.light[0][f] * takes : 0;
    const green = field ? field.light[1][f] * takes : 0;
    const blue = field ? field.light[2][f] * takes : 0;
    pixels[i * 4] = r * (0.9 + red * 0.5) + red * 40;
    pixels[i * 4 + 1] = g * (0.9 + green * 0.5) + green * 30;
    pixels[i * 4 + 2] = b * (0.9 + blue * 0.5) + blue * 24;
    pixels[i * 4 + 3] = alpha;
  };

  const thin = 1 / (1 + THINS * Math.max(0, vapors.length / size - CROWDED));
  for (const i of vapors) {
    const at = i * CELL_STRIDE;
    const x = i % width;
    const y = Math.floor(i / width);
    const age = readU16(cells, at + 2);
    const { grown, reach, thick, body } = puffOf(cells[at], age, readU16(cells, at + 4), readU16(cells, at + 6));
    // Under water it is a bubble, and solid: see-through, it is a hole in the pond with the night in it.
    if (meetsLiquid(x, y, 0, -1) && (meetsLiquid(x, y, -1, 0) || meetsLiquid(x, y, 1, 0))) {
      lay(i, body[0], body[1], body[2], 255, BUBBLE_TAKES);
      continue;
    }
    const strength = thick * thin;
    // The breeze a puff met as it left the fire climbs with it, so neighbours sway together and a curl rises whole.
    const born = tick - age;
    const sway = grown * (0.35 + 0.65 * grown) * (4.6 * Math.sin(born * 0.13 + x * 0.02) + 2.4 * Math.sin(born * 0.31 + 1.7));
    const lift = grown * 1.6 * Math.cos(born * 0.23);
    let cx = x;
    let cy = y;
    // Out to where it sways, or to the last open cell on the way: in a chimney it stays in the flue.
    const steps = Math.ceil(Math.max(Math.abs(sway), Math.abs(lift)));
    for (let step = 1; step <= steps; step++) {
      const nx = x + (sway * step) / steps;
      const ny = y + (lift * step) / steps;
      const column = Math.round(nx);
      const row = Math.round(ny);
      if (column < 0 || row < 0 || column >= width || row >= height || !open(column, row)) break;
      cx = nx;
      cy = ny;
    }
    const left = Math.max(0, Math.ceil(cx - reach));
    const right = Math.min(width - 1, Math.floor(cx + reach));
    const top = Math.max(0, Math.ceil(cy - reach));
    const bottom = Math.min(height - 1, Math.floor(cy + reach));
    // Asking whether air joins each cell to the puff is slow, and only matters beside something solid.
    let clear = true;
    for (let py = Math.min(top, y); clear && py <= Math.max(bottom, y); py++) {
      for (let px = Math.min(left, x); clear && px <= Math.max(right, x); px++) clear = open(px, py);
    }
    for (let py = top; py <= bottom; py++) {
      for (let px = left; px <= right; px++) {
        const far = ((px - cx) ** 2 + (py - cy) ** 2) / (reach * reach);
        if (far >= 1 || (!clear && !joined(x, y, px, py))) continue;
        const amount = strength * (1 - far) * (1 - far);
        const cell = py * width + px;
        density[cell] += amount;
        red[cell] += amount * body[0];
        green[cell] += amount * body[1];
        blue[cell] += amount * body[2];
      }
    }
  }

  const thickness = (x: number, y: number) => (x < 0 || y < 0 || x >= width || y >= height ? 0 : density[y * width + x]);
  for (let i = 0; i < size; i++) {
    const total = density[i];
    if (total < 0.02) continue;
    const alpha = Math.round(shows(total) * 255);
    // The stronger shows, as with dust and streaks: a spark's ray crosses smoke whole, and a cell is always the stronger.
    if (alpha <= pixels[i * 4 + 3]) continue;
    const x = i % width;
    const y = Math.floor(i / width);
    // Lit from the upper left, so a thick part has a side.
    const side = Math.max(-1, Math.min(1, (thickness(x + 1, y + 1) - thickness(x - 1, y - 1)) * 1.6)) * 20;
    lay(i, red[i] / total + side, green[i] / total + side, blue[i] / total + side, alpha, 1);
  }
}
