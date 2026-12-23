import { CELL_FLAG, CELL_STRIDE, MATERIAL } from "../materials";
import { readU16 } from "./cells";
import type { Rgb } from "./color";
import { crustHeat } from "./freshCrust";
import { glowColorFor, hasGlow } from "./materialColor";

// Light that lands. The glow canvas is a haze: it fogs the air round a fire, and moves the face of the
// stone beside it by less than an eye can see. This works out how much light reaches each cell and lays
// it on the surface there, so a fire lights the yard and a wall leaves the garden behind it in the dark.
//
// It reads cells and moves nothing. Open air is left alone, because it is the night showing through.

/** What a light does to a white wall. Paler than its haze: stone tinted with the haze colours went pink. */
const CAST: Partial<Record<number, Rgb>> = {
  [MATERIAL.Fire]: [255, 178, 98],
  [MATERIAL.Lava]: [255, 128, 58],
  [MATERIAL.Ember]: [255, 120, 56],
  // New rock, still hot from being lava.
  [MATERIAL.Stone]: [255, 128, 58],
  [MATERIAL.Meteor]: [255, 160, 88],
  [MATERIAL.Rocket]: [255, 208, 140],
  [MATERIAL.Moonwater]: [150, 176, 255],
  [MATERIAL.Stardust]: [226, 168, 255]
};

// Squared where it is used, so rock that only smoulders in its splits does not light the heap round them.
const CRUST_BURNS = 0.4;
// Freshly fused glass stops being a light at this age, as in `hasGlow`.
const GLASS_COOL = 70;

/** How bright one cell burns, 0-1. The soft night lights (flowers, pollen, etched stone) keep to their haze. */
function burns(kind: number, energy: number, age: number) {
  switch (kind) {
    case MATERIAL.Meteor:
    case MATERIAL.Rocket:
      return 1;
    case MATERIAL.Fire:
      return 0.9;
    case MATERIAL.Spark:
      return 0.8;
    case MATERIAL.Lava:
      return 0.6;
    case MATERIAL.Ember:
      return Math.min(0.5, energy / 320);
    case MATERIAL.Glass:
      return 0.4 * (1 - age / GLASS_COOL);
    case MATERIAL.Stardust:
    case MATERIAL.Wellspring:
      return 0.2;
    // Pools are large and always lit. Any brighter and a pond whitewashes the walls that hold it.
    case MATERIAL.Moonwater:
      return 0.035;
    default:
      return 0;
  }
}

/**
 * How much of the light that arrives shows on a material. Nothing on what burns: it is brighter than
 * anything falling on it, and an ember's heat is told by how bright it is. A spring's states are told
 * by brightness too, so a dormant one takes little.
 */
function takes(kind: number, energy: number, age: number) {
  switch (kind) {
    case MATERIAL.Empty:
    case MATERIAL.Fire:
    case MATERIAL.Lava:
    case MATERIAL.Meteor:
    case MATERIAL.Spark:
    case MATERIAL.Ember:
    case MATERIAL.Stardust:
      return 0;
    case MATERIAL.Rocket:
      return energy > 0 ? 0 : 1;
    case MATERIAL.Wellspring:
      return hasGlow(kind, 0, energy, age) ? 0 : 0.4;
    case MATERIAL.Moonwater:
      return 0.6;
    // Living things and ice are told apart by hue more than by grain, and smoke and steam have no grain
    // at all: in full firelight ice went beige, fungus red, smoke the brown of soil, and a wisp of steam
    // the orange of a flame.
    case MATERIAL.Moss:
    case MATERIAL.Fungus:
    case MATERIAL.Flower:
    case MATERIAL.Stem:
    case MATERIAL.Seed:
      return 0.7;
    // A log lit in full is the orange of a hot coal, and which of them is burning has to show.
    case MATERIAL.Wood:
      return 0.55;
    case MATERIAL.Smoke:
      return 0.5;
    case MATERIAL.Ice:
      return 0.4;
    case MATERIAL.Steam:
      return 0.25;
    case MATERIAL.Glass:
      return 0.55 * Math.min(1, age / GLASS_COOL);
    default:
      return 1;
  }
}

// How much light a cell keeps of what the cell beside it had. Light sinks a few cells into a solid and
// never comes back out to the air on the far side, which is what makes a shadow.
const SOLID = 0;
const AIR = 1;
const CLEAR = 2;
const LEAF = 3;
const STRAIGHT = [0.82, 0.96, 0.93, 0.9];
const SLANT = STRAIGHT.map((kept) => kept ** Math.SQRT2);

function clarity(kind: number) {
  switch (kind) {
    case MATERIAL.Empty:
    case MATERIAL.Smoke:
    case MATERIAL.Steam:
    case MATERIAL.Pollen:
      return AIR;
    case MATERIAL.Water:
    case MATERIAL.Moonwater:
    case MATERIAL.Ice:
    case MATERIAL.Glass:
      return CLEAR;
    case MATERIAL.Stem:
    case MATERIAL.Flower:
    case MATERIAL.Seed:
      return LEAF;
    default:
      return SOLID;
  }
}

// A lone spark is a glimmer and a bonfire lights the yard: what burns within GATHER cells is added up,
// then levels off, so a lake of lava is no brighter than a good fire.
const GATHER = 3;
const GAIN = 0.2 / 255;
// Below this a light is not worth laying.
const FAINT = 0.04;

const POWER = 1.45;
const MOST = 0.82;
/** A surface seen in full light: its own colour lifted, with a little sheen so black still shows some. */
const LIFTED = Float32Array.from({ length: 256 }, (_, value) => {
  const dark = 1 - value / 255;
  return 255 * (1 - dark ** 2.1) + 25.5 * dark;
});

/** Light per cell and channel, 0-1, on a board with a one-cell margin. Good until the next `castLight`. */
export type LightField = { stride: number; light: readonly Float32Array[]; left: number; right: number; top: number; bottom: number };

let columns = 0;
let rows = 0;
let through = new Uint8Array(0);
let source: Uint8Array[] = [];
let light: Float32Array[] = [];
let summed: Int32Array[] = [];
let held: LightField | null = null;

/**
 * How much light reaches every cell, or null on a board with nothing burning. A frame is drawn about
 * three times for each tick of the sim, so an unchanged board gets the last answer back.
 */
export function castLight(cells: Uint8Array, width: number, height: number): LightField | null {
  const stride = width + 2;
  let changed = false;
  if (columns !== width || rows !== height) {
    const size = stride * (height + 2);
    columns = width;
    rows = height;
    through = new Uint8Array(size);
    source = [0, 1, 2].map(() => new Uint8Array(size));
    light = [0, 1, 2].map(() => new Float32Array(size));
    summed = [0, 1, 2].map(() => new Int32Array(size));
    changed = true;
  }
  const [red, green, blue] = source;
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  for (let y = 0, at = 0; y < height; y++) {
    for (let x = 0, i = (y + 1) * stride + 1; x < width; x++, i++, at += CELL_STRIDE) {
      const kind = cells[at];
      let open = clarity(kind);
      let r = 0;
      let g = 0;
      let b = 0;
      if (kind !== MATERIAL.Empty) {
        const energy = readU16(cells, at + 4);
        const age = readU16(cells, at + 2);
        const flags = readU16(cells, at + 6);
        const strength = kind === MATERIAL.Stone
          ? CRUST_BURNS * crustHeat(cells, width, height, x, y, cells[at + 1], age, flags) ** 2
          : hasGlow(kind, flags, energy, age) ? burns(kind, energy, age) : 0;
        if (strength > 0) {
          const plain = kind === MATERIAL.Fire && (flags & CELL_FLAG.Cosmic) !== 0 ? undefined : CAST[kind];
          const hue = plain ?? glowColorFor(kind, flags, energy, age);
          r = Math.round(hue[0] * strength);
          g = Math.round(hue[1] * strength);
          b = Math.round(hue[2] * strength);
          // What burns does not shade what burns behind it.
          if (open === SOLID) open = AIR;
          if (x < left) left = x;
          if (x > right) right = x;
          if (y < top) top = y;
          if (y > bottom) bottom = y;
        }
      }
      if (through[i] !== open || red[i] !== r || green[i] !== g || blue[i] !== b) {
        changed = true;
        through[i] = open;
        red[i] = r;
        green[i] = g;
        blue[i] = b;
      }
    }
  }
  if (!changed) return held;
  if (right < 0) return (held = null);

  for (const channel of light) channel.fill(0);
  for (let c = 0; c < 3; c++) gather(source[c], summed[c], stride, left, right, top, bottom);
  let brightest = 0;
  for (let y = top; y <= bottom; y++) {
    for (let x = left, i = (y + 1) * stride + left + 1; x <= right; x++, i++) {
      if (!(red[i] | green[i] | blue[i])) continue;
      const most = Math.max(summed[0][i], summed[1][i], summed[2][i]);
      if (most > brightest) brightest = most;
      const level = (1 - Math.exp(-most * GAIN)) / most;
      light[0][i] = summed[0][i] * level;
      light[1][i] = summed[1][i] * level;
      light[2][i] = summed[2][i] * level;
    }
  }
  // How far the brightest of it gets through open air before it is too faint to lay.
  const reach = Math.max(0, Math.ceil(Math.log(FAINT / (1 - Math.exp(-brightest * GAIN))) / Math.log(STRAIGHT[AIR])));
  left = Math.max(0, left - reach);
  right = Math.min(width - 1, right + reach);
  top = Math.max(0, top - reach);
  bottom = Math.min(height - 1, bottom + reach);
  held = { stride, light, left, right, top, bottom };
  for (const channel of light) {
    // Twice, so light that has turned one corner can turn a second.
    for (const solid of [false, false, true]) {
      sweepDown(channel, solid, held);
      sweepUp(channel, solid, held);
    }
  }
  return held;
}

/** A running sum of a square round every cell, a row at a time and then a column at a time. */
function gather(from: Uint8Array, into: Int32Array, stride: number, left: number, right: number, top: number, bottom: number) {
  const rowsSummed = new Int32Array(right - left + 1);
  const at = (x: number, y: number) => (y + 1) * stride + x + 1;
  for (let y = top - GATHER; y <= bottom; y++) {
    const enters = y + GATHER <= bottom ? at(left, y + GATHER) : -1;
    const leaves = y - GATHER - 1 >= top ? at(left, y - GATHER - 1) : -1;
    for (let x = 0; x < rowsSummed.length; x++) {
      if (enters >= 0) rowsSummed[x] += from[enters + x];
      if (leaves >= 0) rowsSummed[x] -= from[leaves + x];
    }
    if (y < top) continue;
    let sum = 0;
    for (let x = -GATHER, i = at(left - GATHER, y); x < rowsSummed.length; x++, i++) {
      if (x + GATHER < rowsSummed.length) sum += rowsSummed[x + GATHER];
      if (x - GATHER - 1 >= 0) sum -= rowsSummed[x - GATHER - 1];
      if (x >= 0) into[i] = sum;
    }
  }
}

// Each cell takes the brightest of what its neighbours pass on: once down the board from the cells
// already done, once back up. With `solid`, the same for light sinking into the solids it reached. The
// margin is dark, so the edges need no check of their own.
//
// These two are most of the cost, so they are written for speed: one loop that could walk either way
// took twice as long, and `Math.max` on the arrays half as long again.

/** Down the board, left to right. */
function sweepDown(l: Float32Array, solid: boolean, { stride, left, right, top, bottom }: LightField) {
  const open = through;
  const [straightSolid, straightAir, straightClear, straightLeaf] = STRAIGHT;
  const [slantSolid, slantAir, slantClear, slantLeaf] = SLANT;
  for (let y = top; y <= bottom; y++) {
    let last = 0;
    for (let i = (y + 1) * stride + left + 1, end = i + right - left; i <= end; i++) {
      const way = open[i];
      if ((way === SOLID) !== solid) {
        last = solid ? l[i] : 0;
        continue;
      }
      const over = l[i - stride];
      const one = l[i - stride - 1];
      const other = l[i - stride + 1];
      let most = (last > over ? last : over) * (way === AIR ? straightAir : way === SOLID ? straightSolid : way === CLEAR ? straightClear : straightLeaf);
      const slant = (one > other ? one : other) * (way === AIR ? slantAir : way === SOLID ? slantSolid : way === CLEAR ? slantClear : slantLeaf);
      if (slant > most) most = slant;
      const now = l[i];
      if (most > now) l[i] = last = most;
      else last = now;
    }
  }
}

/** Back up it, right to left. */
function sweepUp(l: Float32Array, solid: boolean, { stride, left, right, top, bottom }: LightField) {
  const open = through;
  const [straightSolid, straightAir, straightClear, straightLeaf] = STRAIGHT;
  const [slantSolid, slantAir, slantClear, slantLeaf] = SLANT;
  for (let y = bottom; y >= top; y--) {
    let last = 0;
    for (let end = (y + 1) * stride + left + 1, i = end + right - left; i >= end; i--) {
      const way = open[i];
      if ((way === SOLID) !== solid) {
        last = solid ? l[i] : 0;
        continue;
      }
      const over = l[i + stride];
      const one = l[i + stride - 1];
      const other = l[i + stride + 1];
      let most = (last > over ? last : over) * (way === AIR ? straightAir : way === SOLID ? straightSolid : way === CLEAR ? straightClear : straightLeaf);
      const slant = (one > other ? one : other) * (way === AIR ? slantAir : way === SOLID ? slantSolid : way === CLEAR ? slantClear : slantLeaf);
      if (slant > most) most = slant;
      const now = l[i];
      if (most > now) l[i] = last = most;
      else last = now;
    }
  }
}

/** Lay the light on the board's colours (four bytes a cell, as ImageData holds them). */
export function layLight(field: LightField | null, cells: Uint8Array, width: number, time: number, pixels: Uint8ClampedArray) {
  if (!field) return;
  const height = cells.length / CELL_STRIDE / width;
  const [red, green, blue] = field.light;
  for (let y = field.top; y <= field.bottom; y++) {
    for (let x = field.left, i = (y + 1) * field.stride + field.left + 1; x <= field.right; x++, i++) {
      const most = Math.max(red[i], green[i], blue[i]);
      if (most <= FAINT) continue;
      const cell = y * width + x;
      const at = cell * CELL_STRIDE;
      const kind = cells[at];
      const age = readU16(cells, at + 2);
      let share = takes(kind, readU16(cells, at + 4), age);
      // Rock takes light as it stops giving it.
      if (kind === MATERIAL.Stone) share -= Math.min(1, 2.2 * crustHeat(cells, width, height, x, y, cells[at + 1], age, readU16(cells, at + 6)));
      if (share <= 0) continue;
      // Moonwater lights itself, so only a warmer light than its own shows on it.
      if (kind === MATERIAL.Moonwater && red[i] <= blue[i]) continue;
      let amount = Math.min(MOST, (most - FAINT) * POWER) * share;
      const p = cell * 4;
      if (kind === MATERIAL.Water) {
        // Light on water is glints that drift over it, on a body that keeps its blue. Weak light makes
        // fewer of them, not fainter ones: orange laid thinly on blue is only mud.
        const ripple = Math.sin(x * 0.55 + y * 2.1 + time * 0.0021) + Math.sin(x * 0.23 - y * 1.3 - time * 0.0013);
        if (ripple > 2.05 - most * 1.75) {
          const glint = Math.min(0.9, 0.12 + most);
          pixels[p] += ((red[i] / most) * 262 - pixels[p]) * glint;
          pixels[p + 1] += ((green[i] / most) * 262 - pixels[p + 1]) * glint;
          pixels[p + 2] += ((blue[i] / most) * 262 - pixels[p + 2]) * glint;
          continue;
        }
        amount *= 0.25;
      }
      pixels[p] += ((red[i] / most) * LIFTED[pixels[p]] - pixels[p]) * amount;
      pixels[p + 1] += ((green[i] / most) * LIFTED[pixels[p + 1]] - pixels[p + 1]) * amount;
      pixels[p + 2] += ((blue[i] / most) * LIFTED[pixels[p + 2]] - pixels[p + 2]) * amount;
    }
  }
}
