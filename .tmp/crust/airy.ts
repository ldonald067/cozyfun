import { CELL_FLAG, CELL_STRIDE, MATERIAL } from "../materials";
import { readU16 } from "./cells";
import { hashCell } from "./hash";

// The rock water makes of lava, while it is still hot. It cools from the outside in: the skin of the
// mass darkens first, then its heart, and the splits in it last. The sim keeps no heat in stone, but a
// quenched cell starts scorched and at age nought, and that is enough to draw it by.
//
// One answer for the rock's colour, the light it throws and its haze, so they cannot disagree.

// In ticks, 20 to a second. The skin goes first; each part of the mass around a cell keeps it hot longer.
const SKIN = 14;
const HEART = 62;
const SPLIT = 100;
const UNEVEN = 8;
/** No cell is hot past this age. */
const COLD = SKIN + HEART + SPLIT + UNEVEN;

// Looked at in a ring and not cell by cell, so a mass reads as deep from a dozen looks.
const AROUND = [[0, -3], [0, 3], [-3, 0], [3, 0], [-2, -2], [2, -2], [-2, 2], [2, 2], [-5, 0], [5, 0], [0, -6], [0, 6]] as const;

// Sideways steps a split takes on its way down, two rows to a step, so it is a crack and not a rule.
const JAG = [0, 1, 1, 2, 1, 1, 0, 0];
const PLATE = 8;

/** Splits run up and down: rock sinks straight down, so a split keeps its column all the way. */
function onSplit(x: number, y: number) {
  const across = x + JAG[(y >> 1) & 7];
  const plate = Math.floor(across / PLATE);
  return across - plate * PLATE === 2 + hashCell(plate, 4, 9) % 4;
}

/** How hot a Stone cell still is from being lava, 1 down to 0. Nought for any other stone. */
export function crustHeat(cells: Uint8Array, width: number, height: number, x: number, y: number, variant: number, age: number, flags: number) {
  if (age >= COLD || !(flags & CELL_FLAG.Scorched)) return 0;
  let mass = 0;
  let lava = false;
  let wet = false;
  let smoky = false;
  let airy = false;
  for (const [dx, dy] of AROUND) {
    const nx = x + dx;
    if (nx < 0 || nx >= width) continue;
    let rock = false;
    // Sinking rock is a sieve, one row stone and one row water, so either of two rows will do.
    for (let ny = y + dy; ny <= y + dy + 1; ny++) {
      if (ny < 0 || ny >= height) continue;
      const at = (ny * width + nx) * CELL_STRIDE;
      const other = cells[at];
      if (other === MATERIAL.Lava) rock = lava = true;
      else if (other === MATERIAL.Stone) rock ||= readU16(cells, at + 2) < COLD;
      else if (other === MATERIAL.Water || other === MATERIAL.Moonwater || other === MATERIAL.Steam) wet = true;
      else if (other === MATERIAL.Smoke) smoky = true;
      else if (other === MATERIAL.Empty) airy = true;
    }
    if (rock) mass++;
  }
  // Smoke leaves the same scorch on a stone just painted over a fire. What tells them apart is what is
  // still close by: the lava, or the water and steam that quenched it and no smoke. The heart of a big
  // heap has no water left near it and no air either, and its splits have to fade, not blink out.
  if (!lava && (smoky || (airy && !wet))) return 0;
  const life = SKIN + (mass / AROUND.length) * HEART + (onSplit(x, y) ? SPLIT : 0) + hashCell(x, variant, 5) % UNEVEN;
  return Math.max(0, 1 - age / life);
}
