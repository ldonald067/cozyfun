import { CELL_FLAG, CELL_STRIDE, MATERIAL, MATERIAL_BY_ID, MUSHROOM_BASE, MUSHROOM_FRUIT, POLLEN_PETAL, WELLSPRING_TAUGHT, type MaterialId } from "../materials";
import { adjustRgb, hexToRgb, mixRgb, type Rgb, type Rgba } from "./color";
import { cardinalNeighborCount, contactInfo, edgeInfo, hasNearbyKind, kindAt, readU16, sameKind, sameLiquid } from "./cells";
import { hashCell } from "./hash";
import { washAt } from "./nightWash";
import { FRACTURE_LINE, FRACTURE_SHADE, GRAIN_KNOT, GRAIN_LINE, ICE_BUBBLE, ICE_MARK, MOSS_CUSHION, MYCELIUM, SEAM_CRACK, SEAM_LIP, SOIL_PEBBLE, STONE_SEAM, STONE_TONE, tileIndex, WOOD_MARK, WOOD_TONE } from "./solidFields";

export type ShapeContext = {
  kind: number;
  color: Rgb;
  variant: number;
  age: number;
  energy: number;
  flags: number;
  time: number;
  cells: Uint8Array;
  width: number;
  height: number;
  x: number;
  y: number;
};

const HOT_LIGHT_KINDS = [MATERIAL.Fire, MATERIAL.Lava, MATERIAL.Meteor, MATERIAL.Spark] as const;
const COSMIC_LIGHT_KINDS = [MATERIAL.Stardust, MATERIAL.Moonwater] as const;
const COOL_LIQUID_KINDS = [MATERIAL.Water, MATERIAL.Moonwater, MATERIAL.Ice] as const;
const LIFE_KINDS = [MATERIAL.Moss, MATERIAL.Seed, MATERIAL.Fungus, MATERIAL.Flower, MATERIAL.Soil] as const;
const PLANT_KINDS = [MATERIAL.Moss, MATERIAL.Seed, MATERIAL.Fungus, MATERIAL.Flower] as const;
const MOONWATER_KINDS = [MATERIAL.Moonwater] as const;
const STARDUST_KINDS = [MATERIAL.Stardust] as const;
const WATER_KINDS = [MATERIAL.Water] as const;
const OIL_KINDS = [MATERIAL.Oil] as const;
// What a living mat can be buried under: itself, its neighbours in the soil loop, and the grains
// and timber it grows on. Anything else above it (air, water, a stalk) leaves it at the surface.
const MAT_COVER = new Uint8Array(256);
for (const kind of [MATERIAL.Moss, MATERIAL.Fungus, MATERIAL.Soil, MATERIAL.Seed, MATERIAL.Wood, MATERIAL.Sand, MATERIAL.Stone]) MAT_COVER[kind] = 1;
function coverAbove(cells: Uint8Array, width: number, height: number, x: number, y: number, max: number) {
  let depth = 0;
  while (depth < max && y - 1 - depth >= 0 && MAT_COVER[cells[((y - 1 - depth) * width + x) * CELL_STRIDE]]) depth++;
  return depth;
}
const EMBER_KINDS = [MATERIAL.Ember] as const;
const ICE_KINDS = [MATERIAL.Ice] as const;
const STEAM_KINDS = [MATERIAL.Steam] as const;
const EARTH_CONTACT_KINDS = [MATERIAL.Sand, MATERIAL.Soil, MATERIAL.Stone, MATERIAL.Wall, MATERIAL.Wood] as const;
// Where a one-deep oil slick shows its film (see liquidColor): soil, and char's ash. Not stone,
// where the same film lands on the grey (`renderer:probe` gate 12 has the numbers).
const DARK_GROUND_KINDS = new Set<number>([MATERIAL.Soil, MATERIAL.Ember]);

// One species per plant, indexed by `variant & 7` — the same number that picks its
// silhouette in BLOOM_SHAPES (sim/src/lib.rs). Keep these two tables in the same order:
// index 3 must be the sunflower in both, or plants get a shape from one species and a
// colour from another. The hue is per plant; within a head a cell's tone comes from the
// head's grid (HEAD_ART), never from a per-cell hash, which once turned a head into confetti.
//
// `eye` is the colour of a head's centre, its C cells in HEAD_ART, or null for the three
// heads with no centre (tulip, lavender, bluebell).
// The end of the arc has no species in it. A seed head is dry husk, and every plant's is
// the same dry husk — which is exactly what makes it read as an ending rather than as a
// small flower of some eighth colour.
const SEED_HEAD_STRAW: Rgb = [156, 136, 98];
const SEED_HEAD_HUSK: Rgb = [82, 68, 46];
// A head's outline is a deep shade of the plant's own colour, pushed toward this violet the
// way a pixel-art shadow shifts hue rather than going grey.
const HEAD_RING_SHADE: Rgb = [44, 12, 64];
// A ring lets 0.3 of the night behind it through.
const HEAD_RING_OPACITY = 0.7;
const RING_ALPHA = Math.round(HEAD_RING_OPACITY * 255) / 255;
// How far (redmean) a ring stays from the sky it is drawn on: the worst any ring reached on the
// old flat night, measured by renderer:probe before the wash.
const RING_FROM_SKY = 120;

// Mirrored from `sim/src/lib.rs` (and `app/src/engine.ts`), where they decide when a crown
// stops pollinating, when its petals let go, and — in `slow_step` — when it sows. The
// renderer reads them so a seed head is drawn under exactly the condition that makes it
// one; if these move in the sim, they must move here or the picture starts lying.
export const PETAL_SHED_AGE = 3600;
export const POLLEN_RESERVE = 40;

type Species = { readonly light: Rgb; readonly dark: Rgb; readonly eye: Rgb | null };
// Exported so `scripts/make-favicon.mjs` can colour the site icon from the real
// cornflower rather than a hand-copied hex triple that silently goes stale.
export const SPECIES: readonly Species[] = [
  { light: [126, 188, 242], dark: [58, 122, 200], eye: [255, 216, 104] },  // 0 cornflower
  { light: [236, 92, 86], dark: [172, 38, 44], eye: [46, 32, 30] },        // 1 poppy, dark heart
  { light: [248, 247, 238], dark: [198, 196, 182], eye: [255, 216, 104] }, // 2 daisy
  { light: [250, 206, 88], dark: [210, 150, 34], eye: [92, 58, 30] },      // 3 sunflower, brown disc
  { light: [244, 140, 178], dark: [196, 66, 116], eye: null },             // 4 tulip
  { light: [190, 130, 236], dark: [126, 70, 182], eye: null },             // 5 lavender
  { light: [96, 108, 214], dark: [52, 60, 156], eye: null },              // 6 bluebell, deep
  { light: [222, 86, 152], dark: [172, 44, 110], eye: [255, 216, 104] }   // 7 cosmos
];
// Slots 0, 6 and 7 used to be three shades of blue. Measured on the rendered showcase
// rather than on these triples — the contrast gate sees one "Flower" material and cannot
// look inside it — the heads sat 77, 107 and 126 apart while every other pairing in the
// row was 168 or more. A third of the garden's variety went to one hue family, and a
// player who grows three plants could easily get three blues and conclude the species
// system was not there.
//
// Two edits rather than one, because re-hueing a single slot cannot fix a trio. The
// bluebell went deep — botanically truer anyway — which lifts the worst pair off 77, and
// the forget-me-not became a COSMOS, the only change here that renames a species. Pale
// blue had nowhere to go: lighten it and it collides with the daisy at 79, leave it and it
// stays in the cluster. Orange was tried first and lands 81 from the poppy; magenta is the
// one direction with real room.

// Open air is the night wash behind the board (nightWash.ts), so air draws nothing of its own
// unless something lights it or edges it: then it is a colour laid OVER the wash at an opacity,
// which is what each of these was as a mix into the old flat night, to within a level (the
// opacity is stored as a byte: 0.7 is 179/255).
const CLEAR_AIR: Rgba = [0, 0, 0, 0];

const overlay = (color: Rgb, opacity: number): Rgba => [color[0], color[1], color[2], Math.round(Math.max(0, Math.min(1, opacity)) * 255)];

/** `backdrop` is the night this air is seen against; left out, the wash at (x, y). */
export function airColor(cells: Uint8Array, width: number, height: number, x: number, y: number, time: number, backdrop?: Rgb): Rgba {
  if (kindAt(cells, width, height, x, y + 1) === MATERIAL.Ember) {
    const emberEnergy = readU16(cells, ((y + 1) * width + x) * 8 + 4);
    if (emberEnergy > 90) {
      const hash = hashCell(x, y, 3);
      const spark = Math.sin(time * 0.03 + hash * 1.7 + x * 0.9);
      if (spark > 0.92 && (hash & 3) === 0) {
        return overlay([255, 196, 90], 0.62);
      }
    }
  }
  if (kindAt(cells, width, height, x, y + 1) === MATERIAL.Meteor) {
    const flicker = (Math.sin(time * 0.02 + x * 1.3) + 1) * 0.5;
    return overlay([255, 170, 80], 0.2 + flicker * 0.14);
  }
  if (kindAt(cells, width, height, x, y + 2) === MATERIAL.Meteor) {
    return overlay([255, 150, 70], 0.1);
  }
  const directions = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0]
  ];
  // The petal this cell outlines, if any. Read in the same pass as stardust so the ring costs
  // one more comparison per neighbour rather than a second walk round every empty cell
  // (measured: 0.15 ms a frame on the full board against 0.42 ms for a loop of its own).
  let petal = -1;
  for (let i = 0; i < directions.length; i++) {
    const [dx, dy] = directions[i];
    const near = kindAt(cells, width, height, x + dx, y + dy);
    if (near === MATERIAL.Flower && petal < 0) {
      const base = ((y + dy) * width + x + dx) * CELL_STRIDE;
      if (!(readU16(cells, base + 6) & CELL_FLAG.Rooted)) petal = base;
    }
    if (near !== MATERIAL.Stardust) continue;
    const hash = hashCell(x, y, i);
    if ((hash & 3) === 0) {
      const twinkle = (Math.sin(time * 0.018 + hash * 0.0001) + 1) * 0.5;
      return overlay([255, 214, 138], 0.24 + twinkle * 0.16);
    }
  }
  if (petal >= 0) return overlay(headRing(cells[petal + 1], readU16(cells, petal + 6), backdrop ?? washAt(x, y)), HEAD_RING_OPACITY);
  return CLEAR_AIR;
}

// Redmean, the colour distance renderer:probe and material:contrast measure in.
function redmean([r1, g1, b1]: Rgb, [r2, g2, b2]: Rgb) {
  const rm = (r1 + r2) / 2;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db);
}

// A head's outline (the owner's pick from the design canvas, 2026-10-22): open air touching a
// petal is drawn in a deep shade of the plant's own colour, so a head reads as a drawn shape
// with an edge, the way the reference sheets outline theirs. Big heads (2026-10-29) carry a
// dark rim of their own inside the head (HEAD_ART's O cells); the ring sits outside it.
// Only petals are ringed, never a rooted crown, so a bud and a seed head stay single cells on
// a stalk. The ring follows the weather on the petal it touches: frosted, silvered under
// moonlight, and gone into the night when charred, since a burnt head has no lit edge. The
// states stack in `flowerColor`'s order, so frost on a charred petal frosts its ring too
// (review: the ring stayed black, 20 from the night, round a petal drawn as pale frost).
//
// The shade's violet push is the outline's depth on a dark night and its undoing on a bright
// one: where the wash lays indigo or violet behind a blue, red or magenta head, a ring pushed
// toward violet sinks into the sky (the bluebell's measured 75 from the violet wash, against 128
// from the old night). So a ring gives back just as much of the push as keeps it RING_FROM_SKY
// from the sky behind it, and no more. Distance is not linear in the mix (interpolating left a
// bluebell ring at 117.9, review), so the give-back is searched for on the colour as composited. On the deep night, where the old flat night was, every
// ring is the one the owner picked; a pale or golden head never needs to give any back, and
// keeps the push that holds its ring darker than its petals.
function headRing(variant: number, flags: number, behind: Rgb): Rgb {
  const own = SPECIES[variant & 7].dark;
  const pushed = mixRgb(own, HEAD_RING_SHADE, 0.42);
  const fromSky = (giveBack: number) => redmean(mixRgb(behind, mixRgb(pushed, own, giveBack), RING_ALPHA), behind);
  let ring = pushed;
  if (fromSky(0) < RING_FROM_SKY && fromSky(1) > fromSky(0)) {
    let enough = 1;
    let short = 0;
    for (let step = 0; step < 8; step++) {
      const mid = (enough + short) / 2;
      if (fromSky(mid) >= RING_FROM_SKY) enough = mid;
      else short = mid;
    }
    ring = mixRgb(pushed, own, enough);
  }
  if (flags & CELL_FLAG.Cosmic) ring = mixRgb(ring, STARLIGHT, 0.4);
  if (flags & CELL_FLAG.Scorched) ring = mixRgb(CHAR, BLACK, 0.3);
  if (flags & CELL_FLAG.Frozen) ring = mixRgb(FROST, ring, 0.55);
  return ring;
}

export function applyShapeLanguage(context: ShapeContext): Rgb {
  const { kind } = context;
  let out = context.color;
  if (kind === MATERIAL.Wall) out = wallColor(context);
  else if (kind === MATERIAL.Sand) out = sandColor(context);
  else if (kind === MATERIAL.Soil) out = soilColor(context);
  else if (kind === MATERIAL.Fire) out = fireColor(context);
  else if (kind === MATERIAL.Lava) out = lavaColor(context);
  else if (kind === MATERIAL.Meteor) out = meteorColor(context);
  else if (kind === MATERIAL.Rocket) out = rocketColor(context);
  else if (kind === MATERIAL.Spark) out = sparkColor(context);
  else if (kind === MATERIAL.Wellspring) out = wellspringColor(context);
  else if (kind === MATERIAL.Smoke || kind === MATERIAL.Steam) out = vaporColor(context);
  else if (kind === MATERIAL.Seed) out = seedColor(context);
  else if (kind === MATERIAL.Stem) out = stemColor(context);
  else if (kind === MATERIAL.Flower) out = flowerColor(context);
  else if (kind === MATERIAL.Ice) out = iceColor(context);
  else if (kind === MATERIAL.Glass) out = glassColor(context);
  else if (kind === MATERIAL.Ember) out = emberColor(context);
  else if (kind === MATERIAL.Stone) out = stoneColor(context);
  else if (kind === MATERIAL.Water || kind === MATERIAL.Moonwater || kind === MATERIAL.Oil) out = liquidColor(context);
  else if (kind === MATERIAL.Moss || kind === MATERIAL.Fungus) out = growthColor(context);
  else if (kind === MATERIAL.Wood) out = woodColor(context);
  else if (kind === MATERIAL.Stardust) out = stardustColor(context);
  else if (kind === MATERIAL.Pollen) out = pollenColor(context);
  return nearbyLight(context, out);
}

// A solid's body takes one colour from its palette and earns its texture from a tile or a block.
// `color` is picked per cell by variant, and that pick is what striped wood and speckled stone.
function paletteMean(kind: number): Rgb {
  const swatches = (MATERIAL_BY_ID.get(kind as MaterialId)?.palette ?? []).map(hexToRgb);
  const mean = (i: 0 | 1 | 2) => Math.round(swatches.reduce((sum, c) => sum + c[i], 0) / Math.max(1, swatches.length));
  return [mean(0), mean(1), mean(2)];
}
const WALL_FACE = paletteMean(MATERIAL.Wall);
const STONE_FACE = paletteMean(MATERIAL.Stone);
const WOOD_FACE = paletteMean(MATERIAL.Wood);

// Branching frost veins for frozen solids, so deep cold reads as growth instead of a flat tint.
function frostFerns(out: Rgb, hash: number, x: number, y: number): Rgb {
  const branch = (x * 3 + y * 5 + (hash & 7)) % 11 === 0 || ((x ^ y) + (hash >> 3)) % 13 === 0;
  const vein = ((x + y * 2 + hash) & 7) === 0;
  if (branch) return mixRgb(out, [228, 249, 255], 0.5);
  if (vein) return mixRgb(out, [178, 224, 242], 0.35);
  return out;
}

function nearbyLight({ kind, cells, width, height, x, y }: ShapeContext, color: Rgb): Rgb {
  if (kind === MATERIAL.Fire || kind === MATERIAL.Lava || kind === MATERIAL.Meteor || kind === MATERIAL.Stardust || kind === MATERIAL.Spark)
    return color;
  let out = color;
  if (hasNearbyKind(cells, width, height, x, y, HOT_LIGHT_KINDS)) {
    out = mixRgb(out, [255, 166, 82], kind === MATERIAL.Smoke || kind === MATERIAL.Steam ? 0.2 : 0.11);
  }
  if (kind !== MATERIAL.Moonwater && hasNearbyKind(cells, width, height, x, y, COSMIC_LIGHT_KINDS)) {
    const amount = kind === MATERIAL.Water || kind === MATERIAL.Ice ? 0.18 : kind === MATERIAL.Smoke || kind === MATERIAL.Steam ? 0.16 : 0.1;
    out = mixRgb(out, [150, 181, 255], amount);
  }
  if (kind === MATERIAL.Stone && hasNearbyKind(cells, width, height, x, y, COOL_LIQUID_KINDS)) {
    out = mixRgb(out, [126, 164, 183], 0.14);
  }
  return out;
}

function wallColor({ variant, age, energy, flags, cells, width, height, x, y }: ShapeContext) {
  const hash = hashCell(x >> 2, y >> 1, variant);
  const brickOffset = ((y >> 2) & 1) * 2;
  const brickX = (x + brickOffset) & 7;
  const brickY = y & 3;
  const edge = edgeInfo(cells, width, height, x, y, MATERIAL.Wall);
  const heatContact = contactInfo(cells, width, height, x, y, HOT_LIGHT_KINDS);
  const dampContact = contactInfo(cells, width, height, x, y, COOL_LIQUID_KINDS);
  const plantContact = contactInfo(cells, width, height, x, y, PLANT_KINDS);
  const moonContact = contactInfo(cells, width, height, x, y, MOONWATER_KINDS);
  const frozen = Boolean(flags & CELL_FLAG.Frozen);
  const scorched = Boolean(flags & CELL_FLAG.Scorched);
  const cosmic = Boolean(flags & CELL_FLAG.Cosmic);
  const chipped = edge.count > 0 && ((hash + x * 3 + y * 5) % 37 === 0 || (brickX === 6 && brickY === 2));
  const damp = dampContact.count > 0 || Boolean(flags & CELL_FLAG.Wet) || energy > 30;

  // A block was cut as one piece, so it keeps one tone from end to end.
  const block = hashCell((x + brickOffset) >> 3, y >> 2, 9);
  let out = adjustRgb(WALL_FACE, (block % 7) * 5 - 15);
  if (brickX === 0 || brickY === 0) out = mixRgb(out, [24, 30, 39], 0.68);
  if (brickX === 1 || brickY === 1) out = mixRgb(out, [225, 232, 241], 0.22);
  if (brickX === 4 && brickY === 2 && hash % 3 === 0) out = mixRgb(out, [132, 142, 156], 0.22);
  if (edge.top || edge.left) out = mixRgb(out, [236, 241, 248], 0.3);
  if (edge.right || edge.bottom) out = mixRgb(out, [28, 32, 41], 0.24);
  if (chipped) out = mixRgb(out, [20, 24, 31], 0.48);
  if (damp) {
    out = mixRgb(out, [83, 105, 114], dampContact.bottom ? 0.34 : 0.26);
    if (brickX === 0 || brickY === 0 || dampContact.top) out = mixRgb(out, [129, 164, 173], 0.18);
    if ((brickX === 1 || brickY === 3) && hash % 4 === 0) out = mixRgb(out, [154, 184, 188], 0.18);
  }
  if (flags & CELL_FLAG.Wet) {
    // Condensation proper — the Wet flag steam leaves — reads as beads, not just a tint.
    // The flag branch used to share the mild damp wash above, and the whole interaction
    // measured a colour delta of 37: it fired constantly and showed almost nothing. Beads
    // echo the glass-dew language so "condensed" looks like the same physics everywhere.
    // Water runs down a face and gathers at its lower edge, so the dark drips sit along the
    // bottom of each block: scattered over the face they read as broken joints.
    out = mixRgb(out, [66, 88, 99], 0.3);
    if (hash % 5 === 0) out = mixRgb(out, [196, 226, 234], 0.5);
    else if (brickY === 3 && (hash + x) % 3 === 0) out = mixRgb(out, [44, 58, 68], 0.34);
  }
  if (plantContact.count > 0 && (brickY === 3 || plantContact.bottom)) {
    out = mixRgb(out, [70, 112, 70], 0.28);
    if (hash % 11 === 0) out = mixRgb(out, [116, 151, 91], 0.36);
  }
  if (heatContact.count > 0) {
    out = mixRgb(out, heatContact.bottom ? [46, 37, 34] : [90, 58, 47], heatContact.bottom ? 0.4 : 0.28);
    if (brickY === 0 && hash % 3 === 0) out = mixRgb(out, [171, 89, 57], 0.26);
  }
  if (scorched) {
    out = mixRgb(out, [38, 31, 29], 0.46);
    if ((brickX === 0 || brickY === 0) && hash % 3 === 0) out = mixRgb(out, [16, 15, 16], 0.42);
    if (brickY === 3 && hash % 5 === 0) out = mixRgb(out, [82, 52, 38], 0.22);
  }
  if (frozen) {
    out = mixRgb(out, [172, 215, 228], edge.top ? 0.52 : 0.36);
    if (brickY === 0 || (brickX === 1 && hash % 2 === 0)) out = mixRgb(out, [235, 252, 255], 0.3);
    if (brickY === 3 && hash % 4 === 0) out = mixRgb(out, [122, 190, 211], 0.18);
    out = frostFerns(out, hash, x, y);
  }
  if (energy > 130) {
    // High freeze-thaw stress: the wall is about to crumble into stone. Draw
    // spatially coherent fracture veins — a dark fissure with a pale relief lip —
    // that thread continuously across neighboring cells, so a cracking wall reads
    // distinctly from the flat bluish damp tint above. Deepens as it nears crumble.
    const stress = Math.min(1, (energy - 130) / 40);
    const vein = (x * 3 + y * 2) % 9;
    const branch = (x * 2 - y * 3 + 33) % 11;
    if (vein === 0 || branch === 0) out = mixRgb(out, [4, 6, 10], 0.58 + 0.28 * stress);
    else if (vein === 1 || branch === 1) out = mixRgb(out, [172, 180, 194], 0.32 + 0.2 * stress);
  }
  if (cosmic) {
    // Same star density as stone's etching — see the note there.
    out = mixRgb(out, [119, 139, 211], 0.26);
    if (hash % 5 === 0) out = mixRgb(out, [236, 226, 255], 0.48);
    else if (((x + y * 2) & 7) === 3) out = mixRgb(out, [168, 176, 238], 0.24);
  }
  if (moonContact.count > 0) {
    out = mixRgb(out, [93, 125, 184], 0.18);
    if ((brickX === 0 || brickY === 0 || moonContact.top) && hash % 5 === 0) out = mixRgb(out, [184, 196, 255], 0.34);
  }
  // Weather lies on a wall and does not fill it: the joints show through, or a wet, frozen or starry
  // wall reads as static (scorch never hid them). A bead or a star that lands in a joint goes under.
  if ((damp || frozen || cosmic) && (brickX === 0 || brickY === 0)) out = mixRgb(out, [24, 30, 39], 0.4);
  if ((hash + x + y) % 23 === 0) out = mixRgb(out, [70, 78, 91], 0.26);
  const patina = Math.min(1, age / 12000);
  if (patina > 0.1) {
    // Long-standing walls weather visibly: mortar darkens, faces stain, corners chip.
    if (brickX === 0 || brickY === 0) out = mixRgb(out, [26, 27, 30], 0.3 * patina);
    if ((hash + brickX * 3 + brickY) % 9 === 0) out = mixRgb(out, [88, 90, 96], 0.35 * patina);
    if (patina > 0.5 && (hash + x * 5 + y * 7) % 23 === 0) out = mixRgb(out, [20, 24, 31], 0.4 * patina);
  }
  return out;
}

// How close open air sits along a line up and to one side: 3 touching, 0 none in reach. The scene's
// light comes from the upper left, as every lit edge here does, so a pile has a sunny slope and a
// shaded one, and the shade reaches a few grains in rather than stopping at the skin.
function airReach(cells: Uint8Array, width: number, height: number, x: number, y: number, side: number) {
  for (let step = 1; step <= 3; step++) if (kindAt(cells, width, height, x + side * step, y - step) === MATERIAL.Empty) return 4 - step;
  return 0;
}

// A point of light swells and dies over a third of a second, or it reads as a flash.
function glint(phase: number) {
  return Math.max(0, (Math.sin(phase) - 0.8) * 3.6);
}

function sandColor({ color, variant, energy, flags, time, cells, width, height, x, y }: ShapeContext) {
  const hash = hashCell(x, y, variant);
  const localX = (x + (hash & 1)) & 3;
  const localY = (y + ((hash >> 3) & 1)) & 3;
  const surface = !sameKind(cells, width, height, x, y - 1, MATERIAL.Sand);
  const edge = edgeInfo(cells, width, height, x, y, MATERIAL.Sand);
  const damp = Boolean(flags & CELL_FLAG.Wet) || energy > 35 || hasNearbyKind(cells, width, height, x, y, COOL_LIQUID_KINDS);
  const warm = hasNearbyKind(cells, width, height, x, y, HOT_LIGHT_KINDS);
  const frozen = Boolean(flags & CELL_FLAG.Frozen);
  const scorched = Boolean(flags & CELL_FLAG.Scorched);
  const cosmic = Boolean(flags & CELL_FLAG.Cosmic);
  let out = adjustRgb(color, (hash % 5) * 3 - 6);
  if (surface || edge.left || edge.right) out = mixRgb(out, [238, 208, 124], 0.24);
  if (localY === 3 || hash % 11 === 0) out = mixRgb(out, [115, 82, 43], 0.24);
  if (localX === 0 && hash % 3 === 0) out = mixRgb(out, [250, 229, 151], 0.28);
  if (hash % 17 === 0) out = mixRgb(out, [84, 62, 38], 0.32);
  const sunlit = airReach(cells, width, height, x, y, -1);
  const shaded = airReach(cells, width, height, x, y, 1);
  if (sunlit > shaded) out = mixRgb(out, [252, 228, 164], sunlit * 0.1);
  else if (shaded > sunlit) out = mixRgb(out, [120, 86, 58], shaded * 0.13);
  // A quartz grain turns to the light now and then. Dry sand on the surface only: wet grains lie flat.
  if (surface && !damp && hash % 29 === 0) out = mixRgb(out, [255, 250, 226], glint(time * 0.0031 + hash * 0.7));
  if (damp) {
    out = mixRgb(out, [111, 91, 69], 0.32);
    if ((localX === 2 || edge.bottom) && hash % 3 !== 0) out = mixRgb(out, [77, 65, 52], 0.24);
    if (surface || edge.top) out = mixRgb(out, [94, 113, 110], 0.16);
  }
  if (warm) out = mixRgb(out, [225, 137, 75], 0.18);
  if (scorched) {
    out = mixRgb(out, [91, 63, 45], 0.36);
    if (surface || hash % 5 === 0) out = mixRgb(out, [42, 30, 23], 0.28);
  }
  if (frozen) {
    out = mixRgb(out, [194, 225, 229], surface ? 0.48 : 0.32);
    if (surface || localY === 0) out = mixRgb(out, [239, 252, 255], 0.22);
    out = frostFerns(out, hash, x, y);
  }
  if (cosmic) {
    out = mixRgb(out, [142, 154, 215], 0.18);
    if (hash % 23 === 0) out = mixRgb(out, [219, 209, 255], 0.32);
  }
  return out;
}

// Soil is SEDIMENT, and sediment lies in BEDS. It used to lie on the DIAGONAL, which was
// nobody's design decision — it is an artefact of how the simulation picks a variant.
//
// `variant_for` is `(x*73856093 + y*19349663 + kind*83492791 + rng) % 8`, which reads like a
// hash and is a LINEAR FORM. Taken mod 8 a linear form is constant along a diagonal, and
// `materialColor` picks the palette entry with `palette[variant % length]` — so every
// material with a multi-entry palette gets diagonal stripes for free, whether or not anyone
// wanted them. Measured through the renderer, the step across soil's stripes was 98 redmean
// and the step along them 32: a 3.06x anisotropy, stronger structure than Wall's actual
// brickwork at 1.63x. Proved by substituting the variant source — with a genuinely random
// variant the same field measures 1.03, i.e. flat.
//
// That is a problem because WOOD gets the identical treatment (2.69x, same axis) out of a
// palette of four browns that overlaps soil's four browns. The two softest substrates were
// the same fabric in two shades, and they are the pair the game puts together most often: a
// wooden trough holding a soil bed reads as one brown mass at play zoom, with the bottom
// rail invisible against the bed. They are also the closest pair in the group by colour
// (p10 29 redmean, under the 45 floor), so nothing was separating them at all.
//
// The fix is deliberately NOT to make `variant_for` a real hash. That is a simulation change
// the parity harness would have to carry, it would change every material at once, and it
// would leave soil and wood BOTH as flat per-cell noise — separating them by removing the
// only texture either one has. Instead soil stops keying its body colour on the variant and
// beds horizontally, which is what soil actually does. Wood kept that diagonal until the solids
// batch gave it upright grain (`solidFields.ts`), and it still may not lie along soil's axis.
//
// The bed index is jittered by one bit of the cell hash so the seams wander a little rather
// than ruling perfect lines across the tray.
//
// DERIVED from the material's own palette, never copied. These four browns were hand-copied
// here once, which quietly made soil two sources of truth: `soilColor` no longer reads the
// variant-picked `color` at all, so editing `materials.ts` would have moved what
// `material:contrast` measures without moving a single pixel on screen. Reading the palette
// keeps the contrast gate honest about the thing that is actually drawn.
const SOIL_BEDS: Rgb[] = (() => {
  const soil = MATERIAL_BY_ID.get(MATERIAL.Soil as MaterialId);
  const beds = (soil?.palette ?? []).map(hexToRgb);
  return beds.length ? beds : [hexToRgb(soil?.color ?? "#765238")];
})();

function soilColor({ variant, energy, flags, cells, width, height, x, y }: ShapeContext) {
  const hash = hashCell(x, y, variant);
  const surface = !sameKind(cells, width, height, x, y - 1, MATERIAL.Soil);
  const edge = edgeInfo(cells, width, height, x, y, MATERIAL.Soil);
  const looseEdge = edge.count > 0 || cardinalNeighborCount(cells, width, height, x, y, MATERIAL.Soil) < 3;
  const rootContact = contactInfo(cells, width, height, x, y, PLANT_KINDS);
  const waterContact = contactInfo(cells, width, height, x, y, COOL_LIQUID_KINDS);
  const wet = energy > 40 || Boolean(flags & CELL_FLAG.Wet) || waterContact.count > 0;
  const cosmic = Boolean(flags & CELL_FLAG.Cosmic);
  const frozen = Boolean(flags & CELL_FLAG.Frozen);
  const scorched = Boolean(flags & CELL_FLAG.Scorched);
  const localX = (x + hash) & 3;
  const localY = (y + (hash >> 2)) & 3;
  const bed = SOIL_BEDS[((y >> 1) + (hash & 1)) % SOIL_BEDS.length];
  let out = adjustRgb(bed, (hash % 7) * 4 - 14);

  // Topsoil is dark with rot; the earth under it is paler and stonier.
  const topsoil = !sameKind(cells, width, height, x, y - 3, MATERIAL.Soil) || !sameKind(cells, width, height, x, y - 2, MATERIAL.Soil);
  out = topsoil ? mixRgb(out, [44, 29, 22], 0.34) : mixRgb(out, [150, 112, 78], 0.14);
  if (!topsoil && SOIL_PEBBLE[tileIndex(x, y)]) out = mixRgb(out, [150, 142, 126], 0.66);
  if (surface) out = mixRgb(out, [141, 96, 61], 0.32);
  if (looseEdge || hash % 11 === 0) out = mixRgb(out, [43, 27, 21], 0.34);
  if ((localX === 1 && hash % 5 === 0) || rootContact.count > 0) out = mixRgb(out, [83, 61, 39], rootContact.count > 0 ? 0.24 : 0.16);
  if (localY === 2 && rootContact.count > 0) out = mixRgb(out, [39, 30, 23], 0.24);
  if (wet) {
    out = mixRgb(out, [48, 43, 38], waterContact.top ? 0.32 : 0.24);
    if (surface || waterContact.top) out = mixRgb(out, [73, 87, 74], 0.22);
  }
  if (flags & CELL_FLAG.Wet) {
    // Soaked earth goes properly dark, the way real soil does, with a glisten on the
    // surface row. The shared wet tint above also fires on mere water adjacency, so the
    // flag alone measured a delta of 81 — hydration is the root of the whole garden loop
    // and deserves to be seen landing.
    out = mixRgb(out, [30, 25, 22], 0.34);
    if (surface) out = mixRgb(out, [104, 122, 108], 0.3);
    else if (hash % 7 === 0) out = mixRgb(out, [118, 136, 124], 0.26);
  }
  if (hash % 19 === 0 || (kindAt(cells, width, height, x, y - 1) === MATERIAL.Moss && hash % 5 === 0)) {
    out = mixRgb(out, [89, 126, 70], wet ? 0.44 : 0.32);
  }
  if (cosmic) {
    out = mixRgb(out, [132, 151, 215], 0.24);
    if (hash % 17 === 0) out = mixRgb(out, [213, 203, 255], 0.34);
  }
  if (scorched) {
    out = mixRgb(out, [34, 25, 22], 0.46);
    if (looseEdge || hash % 7 === 0) out = mixRgb(out, [17, 16, 15], 0.28);
  }
  if (frozen) {
    out = mixRgb(out, [172, 214, 230], surface ? 0.52 : 0.38);
    if (surface || localY === 0) out = mixRgb(out, [233, 252, 255], 0.22);
    out = frostFerns(out, hash, x, y);
  }
  return out;
}

// A petal a flower shed is a pollen cell the sim marks POLLEN_PETAL, with the species in its
// variant. It used to be drawn as pollen, so a wilting garden dusted the ground gold. It is
// drawn as its flower's petal, as dulled as it was on the head when it let go, browning as it
// lies until it ages out. Falling, it tumbles, showing its pale face and its dark one by turns.
function shedPetalColor({ variant, age, time, cells, width, height, x, y }: ShapeContext) {
  const species = SPECIES[variant & 7];
  const hash = hashCell(x, y, variant);
  const falling = kindAt(cells, width, height, x, y + 1) === MATERIAL.Empty;
  const turn = falling ? (Math.sin(time * 0.012 + hash * 1.7) + 1) * 0.5 : (hash & 3) === 0 ? 0.7 : 0.15;
  let out = mixRgb(species.light, species.dark, turn);
  // A shed petal is spent, so it leaves the head at the head's full fade (0.4) and browns on.
  out = mixRgb(out, [122, 108, 88], 0.4 + Math.min(1, age / 150) * 0.25);
  // No moonlit tint: starlight pulled a white daisy petal to 48 from a moonlit puff, and a
  // petal is rarely still moonlit when it lets go (its energy, and the flag, run out first).
  const fade = Math.max(0, 1 - age / 150);
  return mixRgb([9, 14, 20], out, 0.55 + fade * 0.45);
}

// By species: cornflower cream, poppy lilac, daisy gold, sunflower orange, tulip dusky pink,
// lavender pale yellow, bluebell cream, cosmos gold. All of them light, as pollen is against the night.
const POLLEN_TINTS: readonly Rgb[] = [
  [238, 230, 196], [168, 160, 214], [255, 212, 92], [255, 172, 60],
  [214, 150, 196], [244, 232, 168], [244, 238, 206], [255, 196, 84],
];

function pollenColor(context: ShapeContext) {
  if (context.flags & POLLEN_PETAL) return shedPetalColor(context);
  const { variant, age, flags, time, x, y } = context;
  const hash = hashCell(x, y, variant);
  const bob = (Math.sin(time * 0.01 + hash * 1.3 + x) + 1) * 0.5;
  // Pollen is the colour of its own flower's (realism pass, 2026-12-17): the sim gives a puff
  // its flower's variant, so a poppy's drifts lilac and a sunflower's orange. Now and then a
  // grain catches the light as it turns.
  let out = mixRgb(POLLEN_TINTS[variant & 7], [255, 250, 230], 0.08 + bob * 0.18);
  const glint = Math.sin(time * 0.02 + hash * 2.3);
  if (glint > 0.9) out = mixRgb(out, WHITE, (glint - 0.9) * 6);
  // Cosmic pollen carries a moonlit sheen so the cosmic lineage reads mid-flight.
  if (flags & CELL_FLAG.Cosmic) out = mixRgb(out, [178, 190, 255], 0.35 + bob * 0.15);
  const fade = Math.max(0, 1 - age / 150);
  return mixRgb([9, 14, 20], out, 0.55 + fade * 0.45);
}

// Everything hot shares one scale, as in real life: colour IS temperature. Black-red, deep red,
// orange, yellow, white. Fire, lava and embers each read their own heat off it, which is what
// makes them one family, and each keeps its own shape: flicker, crust, grain.
const HEAT_STOPS: [number, Rgb][] = [[0, [20, 10, 12]], [0.25, [120, 24, 14]], [0.5, [226, 74, 20]], [0.7, [255, 146, 40]], [0.85, [255, 214, 96]], [1, [255, 246, 205]]];
const HEAT_STEPS = 63;
const HEAT_RAMP: Rgb[] = Array.from({ length: HEAT_STEPS + 1 }, (_, i) => {
  const t = i / HEAT_STEPS;
  const upper = HEAT_STOPS.findIndex(([at]) => at >= t);
  if (upper <= 0) return HEAT_STOPS[0][1];
  const [fromAt, from] = HEAT_STOPS[upper - 1];
  const [toAt, to] = HEAT_STOPS[upper];
  return from.map((c, k) => Math.round(c + (to[k] - c) * ((t - fromAt) / (toAt - fromAt)))) as Rgb;
});
const heatColor = (heat: number) => HEAT_RAMP[Math.round(Math.max(0, Math.min(1, heat)) * HEAT_STEPS)];

function fireColor({ age, energy, flags, variant, time, cells, width, height, x, y }: ShapeContext) {
  const hash = hashCell(x, y, variant);
  const edge = edgeInfo(cells, width, height, x, y, MATERIAL.Fire);
  const wetContact = contactInfo(cells, width, height, x, y, COOL_LIQUID_KINDS);
  // A flame is hottest inside and coolest at its tips, so heat follows the fire above this cell.
  let inside = 0;
  while (inside < 4 && kindAt(cells, width, height, x, y - inside - 1) === MATERIAL.Fire) inside++;
  // Licks run UP the flame, not along it.
  const lick = Math.sin(time * 0.02 + y * 0.9 + (hashCell(x >> 1, 0) % 13));
  const young = age < 12 || energy > 200 ? 0.14 : 0;
  let out = heatColor(0.52 + inside * 0.09 + lick * 0.13 + young);
  // A tip that has cooled past glowing is gone: the flame's outline breaks up against the night.
  if (edge.top && lick < -0.55) out = mixRgb(out, [9, 14, 20], 0.6);
  if (wetContact.count > 0) out = mixRgb(out, [196, 231, 255], wetContact.top ? 0.34 : 0.26);
  if (hash % 17 === 0) out = [255, 248, 205];
  // A slick stardust gave a sheen burns like a firework, in the shell's colours. Keyed on the
  // cell and drifting with time, so a burning sheen flickers through all four. Applied after the
  // white-hot fleck, which otherwise left one cell in 17 plain at every phase.
  if (flags & CELL_FLAG.Cosmic) out = mixRgb(out, FIREWORK_HUES[(hash + Math.floor(time * 0.01)) & 3], 0.7);
  return out;
}

function lavaColor({ energy, time, cells, width, height, x, y }: ShapeContext) {
  const edge = edgeInfo(cells, width, height, x, y, MATERIAL.Lava);
  const cooling = hasNearbyKind(cells, width, height, x, y, COOL_LIQUID_KINDS);
  // Mostly dark skin with heat breaking through, hotter further in, and slowly churning: a calm
  // body rather than a per-cell speckle, which read as confetti and never moved. Bright all over
  // it read as a heater, and as fire.
  let inside = 0;
  while (inside < 6 && kindAt(cells, width, height, x, y - inside - 1) === MATERIAL.Lava) inside++;
  const churn = Math.sin(x * 0.35 + Math.sin(y * 0.5 + time * 0.0007) * 2 + time * 0.0009);
  const veins = Math.abs(Math.sin(x * 0.27 + y * 0.13 + time * 0.0005) + Math.sin(y * 0.41 - x * 0.09 - time * 0.0004));
  // Lava's energy is how far it has cooled, and all of it dims on the way to stone, crust included.
  const dimmed = 0.5 + (energy / 255) * 0.5;
  // Veins and cracks cross-fade as they move. A hard threshold made them flash on in a single frame.
  const vein = Math.max(0, Math.min(1, (0.42 - veins) / 0.24));
  const body = 0.34 + inside * 0.035 + churn * 0.08;
  let out = heatColor((body + (0.62 + inside * 0.03 - body) * vein) * dimmed);
  // The crust is two rows deep: dark plates of uneven width that creep, with the heat showing through
  // the cracks between them. A seam stays clear of a plate's ends, so a crack never jumps.
  if (inside < 2 || cooling) {
    const drift = x + (y >> 1) + time / 1400;
    const seam = 2 + hashCell(Math.floor(drift / 7), y >> 2) % 4;
    const crack = Math.max(0, Math.min(1, 1.6 - Math.abs(drift % 7 - seam)));
    const skin = mixRgb(heatColor(0.12), [24, 16, 18], cooling ? 0.7 : 0.4);
    out = crack > 0 ? mixRgb(skin, heatColor((cooling ? 0.3 : 0.72 + churn * 0.08) * dimmed), crack) : skin;
  }
  if (edge.bottom || edge.left || edge.right) out = mixRgb(out, [30, 12, 12], 0.3);
  return out;
}

// The cosmic core of a meteor in flight. A meteor is a COSMIC body that happens to be
// hot, and it used to render as neither: a cream-gold cell that measured 53 redmean from
// FIRE at the median and never rose above 61 across its whole state range, against a
// floor of 45. That matters more than the number looks, because `meteor.impacts` rings
// the landing with fire and the fall sheds sparks — so the one event that puts a meteor
// on screen also puts the two things it looks like right beside it.
//
// The heat stays in the GLOW layer (`#ff7a30`, untouched) rather than being painted into
// the rock, which makes the pair cool-body/hot-light — a combination nothing else in the
// roster has. Fire is a warm body under a warm glow; Stardust is a violet body under a
// violet one.
//
// **DARK cold blue, and that is the whole trick.** Two brighter cores were tried first and
// both failed by walking into a different neighbour: a violet-white landed the rock at
// `#debfdd` and **41 redmean from STARDUST**, and an ice-white landed it **22 from SPARK**,
// which is worse than the fire collision it was fixing — a spark is white-hot at birth, so
// anything pale collides with one. Fixing a pair by breaking its neighbour is not a fix.
//
// Sweeping candidate cores through this renderer against the whole neighbourhood found the
// free space, and it is not a hue — it is a LUMINANCE. Every other hot or cosmic material
// here is a light SOURCE and therefore bright; nothing in the roster is dark and cold. A
// meteor is a rock, and the heat belongs to the air around it, so dark is also the honest
// reading. `#3c4377` sits 404 from fire, 184 from stardust, 160 from spark and 196 from the
// night sky, worst pair 98 against stone — more than double the floor, where the warm rock
// cleared it by 8.
const METEOR_CORE: Rgb = [48, 68, 124];

function meteorColor({ color, variant, time, cells, width, height, x, y }: ShapeContext) {
  const hash = hashCell(x, y, variant);
  const edge = edgeInfo(cells, width, height, x, y, MATERIAL.Meteor);
  // AIRBORNE MIRRORS THE SIM'S OWN MOVEMENT TEST rather than guessing at it. `update_meteor`
  // moves with `try_move(..., can_sink_through_gas = true)`, which accepts an empty target
  // OR Smoke OR Steam — so a rock descending through its own impact smoke is still falling
  // while a plain `=== Empty` test called it landed and painted it with the hot crust. The
  // fourth term is a deliberate ADDITION, not part of try_move: a cell with meteor beneath
  // it cannot move, but it is part of a falling mass, and a mass that renders a cold nose on
  // a warm body is two objects. At the default brush only 18% of a painted meteor has empty
  // space below it, so without this the fix covered less than a fifth of what a player makes.
  const below = kindAt(cells, width, height, x, y + 1);
  const airborne = below === MATERIAL.Empty || below === MATERIAL.Smoke
    || below === MATERIAL.Steam || below === MATERIAL.Meteor;
  let out = airborne ? color : mixRgb(color, [255, 214, 120], 0.35);
  if (airborne) {
    // No hot nose. One was tried — a 50% orange mix on any cell with meteor above it, as a
    // leading-face burn — and it REGRESSED the pair this whole treatment exists to protect.
    // Measured by driving the real engine (220x140, seed 1107, paint(110,10,4,Meteor,55),
    // four ticks), the worst meteor/spark pair in an ordinary painted shower went from 79
    // redmean BEFORE the cold core to 29 WITH the nose, under the 45 floor: the warm brown
    // it produced landed on the meteor's own decayed trail sparks. The rock is uniformly
    // cold now and the heat is the glow layer's job, which is the design anyway.
    out = mixRgb(out, METEOR_CORE, 0.94);
  } else {
    if (edge.bottom || edge.right || hash % 7 === 0) out = mixRgb(out, [45, 38, 43], 0.58);
    if (edge.top || edge.left) out = mixRgb(out, [255, 238, 158], 0.4);
  }
  // NO GLINT IN FLIGHT, and the two failed attempts are the argument. This was a GOLD wash
  // on both branches, left over from the warm rock, and it was the single biggest hole in
  // the gate: sweeping position and variant so `hash % 11 === 0` actually fires dropped the
  // meteor/spark score from 183 to 55. Recolouring it to a cold blue-white was worse, 10,
  // because it walked straight into the SKY spark (`#7fb0ff`).
  //
  // The lesson generalises: a spark can be gold, rose, mint, sky OR white-hot at birth, so a
  // BRIGHT glint of any hue collides with one of them. A meteor's whole identity here is that
  // it is the one dark, cold thing in a roster of light sources — a twinkle is the one
  // decoration it cannot afford. It keeps its halo on the glow layer, which is brighter than
  // any glint would have been and costs the base layer nothing.
  if (hash % 11 === 0 && !airborne) {
    out = mixRgb(out, [255, 229, 124], 0.36 + (Math.sin(time * 0.02 + x) + 1) * 0.1);
  }
  return out;
}

// Rune glint tints for an attuned wellspring, keyed by the remembered material id.
// The hue a wellspring shows for each material it can remember. Shared with the glow
// layer (materialColor.ts) so the carved rune and its night bloom can never drift
// apart, and so the key set stays the single source of truth for "is this attuned".
export const WELLSPRING_TINTS: Record<number, Rgb> = {
  [MATERIAL.Water]: [120, 178, 255],
  [MATERIAL.Moonwater]: [170, 180, 242],
  [MATERIAL.Lava]: [255, 122, 48],
  [MATERIAL.Fire]: [255, 214, 120],
  [MATERIAL.Sand]: [228, 200, 130],
  [MATERIAL.Soil]: [170, 128, 90],
  [MATERIAL.Oil]: [140, 160, 128],
  [MATERIAL.Seed]: [150, 210, 120],
  [MATERIAL.Stardust]: [180, 140, 255],
  [MATERIAL.Meteor]: [255, 155, 77],
  [MATERIAL.Rocket]: [216, 92, 106]
};

function wellspringColor({ color, variant, energy, flags, time, cells, width, height, x, y }: ShapeContext) {
  const hash = hashCell(x, y, variant);
  const edge = edgeInfo(cells, width, height, x, y, MATERIAL.Wellspring);
  // Dark basalt, lifted just enough to silhouette against the night (a flat #091018 then). It used to
  // be slate-BLUE, which was the whole problem: the block's own colour sat in the same
  // hue family as the water it pours, so an attuned spring measured 77 redmean from its
  // own fountain and disappeared into it. A near-neutral dark body means the remembered
  // tint always reads as an inlay of light on stone, whichever material it remembers.
  let out = mixRgb(color, [112, 106, 126], 0.3 - (hash & 3) * 0.05);
  // Chiselled rim: bright top/left, deep shadow bottom/right — a carved block reads
  // from its edges even at a two-cell placement.
  //
  // A cell exposed on OPPOSITE faces of an axis is a thin section, not a corner. It used to
  // take the highlight and the shadow both and they averaged back to a flat mid grey:
  // measured, all four arms of a five-cell stamp (the brush at its smallest radius) came
  // out at 124-125,
  // identical, with the rune lattice erased. Stone's own mottle spans luminance 45 to 136,
  // so a dormant spring set into a stone wall had no cell anywhere outside the band stone
  // already occupies, and a player could not find the block they had just painted.
  //
  // The test is OPPOSITE faces, not "exposed on both a lit and a shadowed side" — those are
  // different cells and conflating them was the first fix's mistake. A bank's bottom-left
  // corner is exposed left and bottom, which are ADJACENT faces: it is a real corner and
  // still takes its highlight and its shadow exactly as it always did. Suppressing the
  // shadow there silently re-lit every such corner while the commit message claimed a large
  // bank was untouched.
  const thinSection = (edge.top && edge.bottom) || (edge.left && edge.right);
  if (edge.top || edge.left) out = mixRgb(out, [168, 186, 218], 0.42);
  if ((edge.bottom || edge.right) && !thinSection) out = mixRgb(out, [8, 12, 22], 0.44);
  const chilled = hasNearbyKind(cells, width, height, x, y, ICE_KINDS);
  const tint = WELLSPRING_TINTS[energy & 255];
  // The state has to live in the BODY, not only in the rune marks, or it does not survive
  // the brush. Runes are ~19% of a block's cells once it is bigger than a couple of stamps
  // (the two lattices below, plus every cell of a small placement via `edge.count`), so a
  // treatment applied only to rune cells is a treatment applied to one cell in five. Measured
  // whole-block, dormant against attuned fell from 75 at radius 1 to 25 at the default brush
  // and stayed there: every cell of the block knows it is attuned -- `energy` is the same on
  // all of them -- and the block barely changed colour.
  //
  // So the body takes a WEAK wash of the same lifted tint the runes glow with. Weak is
  // load-bearing in both directions. Too strong and the block becomes the material it pours,
  // which is the mistake recorded below: an attuned water spring measured 25-77 redmean from
  // its own fountain and vanished into it. Too weak and it does not survive being averaged
  // over 197 cells. The runes stay the bright, characterful marks on top.
  //
  // Chill gets the same treatment for the same reason, on the cells the sim actually stills.
  // `chilled` is a per-cell ice-neighbour test in both the sim and here, so only the rim of a
  // large block is listening and only the rim may be drawn that way -- but within that rim it
  // has to reach every cell, not just the lattice ones. Measured on rim cells alone, dormant
  // against chilled was 140 at radius 1 and 19-32 above it, because the frost was landing on
  // one rim cell in five.
  const BODY_WASH = 0.3;
  const CHILL_WASH = 0.6;
  // A chilled spring that has LEARNED something is drawn lit with it, under a light rime. The
  // ice holds the lesson until it is gone, and a water spring's own pool usually freezes solid
  // around it, so without this a player who did everything right saw nothing change. It
  // starts from the attuned look rather than from frost on purpose: frost with a little tint
  // passes through the dormant spring's pewter on the way, and for some materials it landed
  // within a few redmean of it, which reads as a spring that forgot everything.
  const learned = chilled && Boolean(flags & WELLSPRING_TAUGHT) && Boolean(tint);
  const LEARNED_RIME = 0.2;
  if (chilled && !learned) out = mixRgb(out, [40, 56, 74], CHILL_WASH);
  else if (tint) out = mixRgb(out, mixRgb(tint, [255, 255, 255], 0.55), BODY_WASH);
  if (learned) out = mixRgb(out, [40, 56, 74], LEARNED_RIME);
  // Small placements (1-2 cells, mostly exposed) always carve: a lone block must
  // still read as runed stone, and attuned-vs-dormant must survive at that size.
  const rune =
    edge.count >= 3 ||
    (x * 5 + y * 3 + (hash & 7)) % 9 === 0 ||
    ((x ^ y) + (hash >> 2)) % 11 === 0;
  if (!rune) return out;
  // A spring held under a chill is LISTENING: the sim stills it and reopens its drinking
  // branch, so a misattuned spring can be re-taught. Nothing said so on screen, and it is
  // the least discoverable rule in the game — only two gestures and about six seconds
  // (docs/MATERIAL_AUDIT.md), but nothing in play suggests trying them. This is a third
  // rune state, distinct from both dormant pewter and the attuned glow: a cold blue-white
  // breathing on its own slow clock, which reads as waiting rather than as either sleeping
  // or lit.
  //
  // Presentation only. Reading neighbours is allowed; the stilling itself is the sim's.
  if (chilled && !learned) {
    // Frosted DARK with bright pips, not lit. A pale blue glow was the obvious first choice
    // and it measured 22 from a water-attuned spring — under every contrast floor in the
    // repo, so a chilled dormant block read as "attuned to water". Hue cannot solve this:
    // attunement borrows the remembered material's colour, so every hue is already spoken
    // for. Lightness is free. Attuned is lit, dormant is plain pewter, listening is a cold
    // block gone dark under a rime of frost pips — three states no two of which are the
    // same brightness.
    const listen = (Math.sin(time * 0.0022 + hash * 0.6) + 1) * 0.5;
    out = mixRgb(out, [40, 56, 74], 0.52);
    if (hash % 3 === 0) out = mixRgb(out, [214, 238, 250], 0.34 + listen * 0.22);
    return out;
  }
  if (tint) {
    const pulse = (Math.sin(time * 0.006 + hash * 0.9) + 1) * 0.5;
    // The tint is an INLAY in carved stone, not a coat of paint. At 0.55-0.85 an
    // attuned block took on the full colour of the material it pours: a water spring
    // measured only 77 redmean from its own fountain — a lighter blue standing in a
    // blue stream — so the source of the water was invisible in the water. Capped
    // here, the stone body still reads through and the block stays a carved thing
    // that happens to be lit, which is what "remembers what it drank" should look
    // like. Legibility moves to the rune cores below, which are hue-independent.
    // A rune GLOWS with the memory rather than being painted in it. Mixing the raw
    // material colour in — at any strength — just makes the block that material: an
    // attuned water spring measured 25-55 redmean from its own fountain even after the
    // body went basalt, because a cell tinted water-blue is water-blue. Lifting the
    // hue toward light first gives a pale, lit version that keeps the material's
    // identity while reading unmistakably as carved stone lit from within.
    const emberGlow = mixRgb(tint, [255, 255, 255], 0.55);
    out = mixRgb(out, emberGlow, 0.46 + pulse * 0.2);
    // Lit rune cores: a few near-white pixels make attunement legible when the
    // spring is only a couple of cells on screen, and they read against ANY
    // remembered material rather than depending on its hue.
    if (hash % 5 === 0) out = mixRgb(out, [255, 253, 244], 0.5 + pulse * 0.24);
    // Learned and still held by the ice: the same frost pips the listening state wears.
    if (learned && hash % 3 === 0) out = mixRgb(out, [214, 238, 250], 0.4);
    return out;
  }
  // Dormant runes sleep in colourless pewter. Deliberately desaturated rather than
  // blue-silver: an unlit rune must not be mistakable for the palest attunement
  // (Moonwater's lavender), which a cool silver was too close to at one-cell sizes.
  return mixRgb(out, [176, 178, 174], 0.5);
}

// Classic firework hues; each spark picks one deterministically, so every
// burst blooms as a multicolor shell.
// Warm-leaning festive hues (gold, rose, mint, sky) that read apart from Stardust's cool
// blue-violet. Keep app/src/materials.ts Spark.palette in sync.
//
// FOUR, not five, and the count is load-bearing rather than a trim: `sparkColor` indexes
// this by `variant & 3`, and SPARK_DIRS is a compass in order, so four hues are exactly
// what makes opposite arms of a shell match and neighbouring arms differ. Five would leave
// the shell asymmetric. The hue that went was the magenta, the closest of the set to
// Stardust — and a burst throws stardust into its own shell, so those two are judged where
// they actually touch. Dropping it then pulled Spark's AVERAGED palette down to 42 from
// Steam, under the 45 floor, which is `material:contrast` earning its keep on a change made
// for reasons it cannot see; deepening the sky from `#a4c6ff` to `#7fb0ff` puts that pair
// back at 50 and leaves the roster's closest pair where it was.
export const FIREWORK_HUES: Rgb[] = [
  [255, 210, 126],
  [255, 133, 173],
  [127, 230, 189],
  [127, 176, 255]
];

// A spark's hue belongs to the SPARK, not to the cell it happens to be standing in. Keying
// it on position — which this did — re-rolled the colour every time the spark moved, so a
// single spark strobed gold, mint, magenta on its way across the sky and a shell had no
// colour identity at all. Proved on a board of identical spark cells laid out in a row:
// same kind, same variant, same age, same energy, and the row came out a rainbow.
//
// `variant` is the spark's birth direction and the only thing constant for its whole
// flight, so hue rides on that. SPARK_DIRS is a compass in order, so `& 3` gives opposite
// arms the same colour and neighbouring arms different ones: the shell reads as a
// four-fold starburst rather than as confetti, and every spark holds its colour until it
// twinkles out. One hue for the WHOLE shell would be truer still, but the shell's identity
// has nowhere to live — `variant` is a 3-bit field by contract (`load_cells` masks imported
// bytes to `& 7`) and it is already spent on direction.
function sparkColor({ variant, age, energy, flags, time, x, y }: ShapeContext) {
  const hash = hashCell(x, y, variant);
  if (flags & CELL_FLAG.Cosmic) return starSparkColor(hash, variant, age, energy, time);
  const hue = FIREWORK_HUES[variant & 3];
  if (age < 3) return mixRgb([255, 250, 230], hue, 0.25);
  const life = Math.min(1, energy / 235);
  let out = mixRgb([96, 44, 34], hue, 0.2 + life * 0.8);
  const blink = (hash + age + Math.floor(time * 0.02)) % 5 === 0;
  if (blink) out = mixRgb(out, [255, 255, 240], 0.55);
  return out;
}

// A star shell's sparks: the shell of a rocket a meteor lit. Violet starlight in four tints,
// keyed on direction like the firework hues so the shell keeps its four-fold symmetry,
// twinkling as it flies and fading toward the violet of the stardust each one burns out into
// instead of to ember red. The owner asked for a colour of their own (2026-10-18): in the
// firework hues a meteor-lit volley looked like a flame-lit one until it had landed.
//
// Violet because no plain spark ever passes through it. The first try was silver, and it read
// apart at its best moment (190) but not at its worst: a plain spark blinks toward white, and
// a silver one came within 17 of it. These hold 81 apart at the worst moment (probe gate 11).
export const STAR_HUES: Rgb[] = [
  [160, 108, 255],
  [190, 132, 255],
  [142, 96, 236],
  [208, 150, 255]
];

function starSparkColor(hash: number, variant: number, age: number, energy: number, time: number) {
  const hue = STAR_HUES[variant & 3];
  if (age < 3) return mixRgb([255, 255, 255], hue, 0.4);
  const life = Math.min(1, energy / 235);
  const out = mixRgb([78, 60, 156], hue, 0.3 + life * 0.7);
  const twinkle = (hash + age + Math.floor(time * 0.03)) % 2 === 0;
  return twinkle ? adjustRgb(out, 30) : out;
}

function rocketColor({ color, variant, energy, time, x, y }: ShapeContext) {
  const hash = hashCell(x, y, variant);
  if (energy > 0) {
    // A lit grain is the bright climbing head of the firework.
    const flicker = (Math.sin(time * 0.03 + hash * 1.7) + 1) * 0.5;
    let out = mixRgb(color, [255, 236, 176], 0.55 + flicker * 0.25);
    if (hash % 5 === 0) out = [255, 248, 214];
    return out;
  }
  let out = mixRgb(color, [58, 18, 22], (hash & 3) * 0.09);
  if (hash % 6 === 0) out = mixRgb(out, [232, 220, 210], 0.55);
  return out;
}

function vaporColor({ kind, color, variant, age, time, cells, width, height, x, y }: ShapeContext) {
  const hash = hashCell(x, y, variant);
  const sameNeighbors = cardinalNeighborCount(cells, width, height, x, y, kind);
  const edge = sameNeighbors < 3;
  const fade = Math.max(0, 1 - age / (kind === MATERIAL.Steam ? 155 : 210));
  const hotContact = contactInfo(cells, width, height, x, y, HOT_LIGHT_KINDS);
  const cosmicContact = contactInfo(cells, width, height, x, y, COSMIC_LIGHT_KINDS);
  const warm = hotContact.count > 0;
  const cosmic = cosmicContact.count > 0;

  const steam = kind === MATERIAL.Steam;
  // Young smoke is dense and sooty and pales as it rises; steam starts white and only thins. A soft
  // billow rolls up through either, in place of a fixed speckle that never moved.
  const billow = Math.sin(y * 0.6 + x * 0.3 + time * 0.0025 + (hash & 3) * 0.4);
  let out: Rgb = steam ? [226, 234, 238] : mixRgb([66, 62, 60], [134, 136, 140], 1 - fade);
  out = mixRgb(out, steam ? [255, 255, 255] : [168, 170, 172], Math.max(0, billow) * 0.2);
  if (edge) out = mixRgb(out, steam ? [188, 208, 220] : [54, 52, 54], 0.3);
  if (warm) out = mixRgb(out, [255, 183, 116], steam ? (hotContact.bottom ? 0.24 : 0.18) : 0.1);
  if (cosmic) out = mixRgb(out, [178, 186, 255], steam ? (cosmicContact.bottom ? 0.28 : 0.22) : 0.12);
  // Thin vapour is see-through: it fades into the sky behind it, not into a flat dark.
  return mixRgb(washAt(x, y), out, steam ? 0.58 + fade * 0.38 : 0.5 + fade * 0.42);
}

// A seed is drawn as the seed of the flower it will grow into (realism pass, 2026-12-17, the
// owner's pick from `.tmp/heads/seeds-pollen.png`). That reads state, it does not invent it:
// a painted cell takes its variant at paint time and germinates into a stalk of that variant,
// so a painted patch is a mix, like a packet of wildflower seed. [body, the lit side of a grain].
// Measured as rendered mounds painted and settled by the engine: the mix sits 50 redmean from
// stone by mean, the nearest loose material, with 22% of its cells within 30 of a stone cell; the
// old green-flecked seed sat 48 from moss, with 53% of its cells within 30 of a moss cell. The
// palettes were moved apart until a single grain of each species reads from every other at the
// same cell (renderer:probe, worst 27); the black seeds are lifted off the night they lie on.
const SEED_LOOKS: readonly (readonly [Rgb, Rgb])[] = [
  [[140, 146, 152], [208, 214, 220]], // 0 cornflower: blue-grey silver, a pale tuft
  [[92, 104, 144], [140, 152, 196]],  // 1 poppy: tiny slate-blue
  [[192, 176, 134], [226, 214, 176]], // 2 daisy: pale ribbed buff
  [[70, 66, 64], [222, 216, 200]],    // 3 sunflower: black with white stripes
  [[150, 106, 64], [196, 152, 98]],   // 4 tulip: flat papery brown
  [[94, 52, 40], [128, 80, 62]],      // 5 lavender: dark glossy chestnut
  [[54, 52, 76], [140, 146, 192]],    // 6 bluebell: glossy blue-black
  [[100, 96, 50], [162, 154, 88]],    // 7 cosmos: dark olive needle
];

function seedColor({ variant, age, energy, flags, cells, width, height, x, y }: ShapeContext) {
  const hash = hashCell(x, y, variant);
  const neighbors = cardinalNeighborCount(cells, width, height, x, y, MATERIAL.Seed);
  const localX = (x + (hash & 1)) & 3;
  const localY = (y + ((hash >> 2) & 1)) & 3;
  const edge = neighbors < 3;
  const below = kindAt(cells, width, height, x, y + 1);
  const soilContact = contactInfo(cells, width, height, x, y, [MATERIAL.Soil, MATERIAL.Moss]);
  const moonContact = contactInfo(cells, width, height, x, y, MOONWATER_KINDS);
  const oilContact = contactInfo(cells, width, height, x, y, OIL_KINDS);
  const wet = energy > 70 || Boolean(flags & CELL_FLAG.Wet);
  const cosmic = Boolean(flags & CELL_FLAG.Cosmic) || moonContact.count > 0;
  // A seed on soil reads as rooted once it is wet, as the sim roots it; before that it is a dry
  // seed lying on the ground and keeps its own colour (review: touching soil alone used to turn
  // a dry seed green, the commonest case in play, since seeds are sown onto beds).
  const rooted = Boolean(flags & CELL_FLAG.Rooted) || ((below === MATERIAL.Soil || soilContact.count > 0) && (wet || cosmic));
  const frozen = Boolean(flags & CELL_FLAG.Frozen);
  const scorched = Boolean(flags & CELL_FLAG.Scorched);
  const fed = wet || rooted || cosmic;
  // One grain a cell: lit on its top left, and a seam where it sits on another seed. A lone
  // grain has no seam: shaded like one, every species darkened toward the same brown (review:
  // a lone poppy and bluebell seed came out 14 apart). A sunflower seed's light is a stripe.
  const [body, mark] = SEED_LOOKS[variant & 7];
  let out = body;
  if ((variant & 7) === 3) out = localX === 1 || localX === 3 ? mixRgb(body, mark, 0.6) : body;
  else if (localX === 1 && localY <= 1) out = mixRgb(body, mark, 0.45);
  else if (localY === 0) out = mixRgb(body, mark, 0.15);
  if (localY === 3 && below === MATERIAL.Seed) out = mixRgb(out, [24, 16, 12], 0.18);
  if (edge) out = mixRgb(out, [24, 16, 12], 0.12);
  if ((hash & 7) === 5) out = mixRgb(out, WHITE, 0.12);
  if (wet) out = mixRgb(out, [168, 117, 58], 0.34);
  // Green only once the seed is fed. A third of dry seeds used to carry a green fleck, which
  // drew a dry pile as a grassy mound (48 redmean from moss by mean).
  if (fed) out = mixRgb(out, [95, 181, 82], rooted ? 0.82 : 0.56);
  if (below === MATERIAL.Soil && localY === 3) out = mixRgb(out, [39, 27, 18], 0.24);
  if (rooted && (localY === 3 || soilContact.bottom)) out = mixRgb(out, [35, 73, 32], 0.46);
  if (rooted && localY === 0 && hash % 4 === 0) out = mixRgb(out, [174, 227, 115], 0.32);
  if (rooted && wet) {
    // Germination arc: the shoot visibly climbs and pales toward a bud as the seed feeds.
    const growth = Math.min(1, (energy - 40) / 160) * Math.min(1, age / 60);
    if (growth > 0.15) out = mixRgb(out, [104, 178, 84], 0.25 + growth * 0.3);
    if (growth > 0.35 && localY <= 1) out = mixRgb(out, [138, 214, 102], 0.4 + growth * 0.3);
    if (growth > 0.6 && localY === 0) out = mixRgb(out, [196, 240, 134], 0.45 + growth * 0.3);
    if (growth > 0.85 && (localY === 0 || localX === 1) && (hash & 3) !== 1) out = mixRgb(out, [240, 252, 186], 0.55);
  }
  if (cosmic) out = mixRgb(out, [184, 211, 255], moonContact.bottom ? 0.3 : 0.24);
  if (oilContact.count > 0) {
    out = mixRgb(out, [38, 42, 27], oilContact.top ? 0.56 : 0.42);
    if (edge || localY === 0 || hash % 6 === 0) out = mixRgb(out, [88, 86, 48], 0.22);
    if (!wet && hash % 5 === 0) out = mixRgb(out, [18, 22, 15], 0.34);
  }
  if (scorched) out = mixRgb(out, [42, 26, 19], 0.62);
  if (frozen) out = mixRgb(out, [186, 225, 237], 0.58);
  return out;
}

function stemColor({ color, variant, energy, flags, cells, width, height, x, y }: ShapeContext) {
  const hash = hashCell(x, y, variant);
  const localX = (x + (hash & 1)) & 3;
  const above = kindAt(cells, width, height, x, y - 1);
  const below = kindAt(cells, width, height, x, y + 1);
  const growingTip = energy > 20 && above !== MATERIAL.Stem && above !== MATERIAL.Flower;
  // A stalk cell only ever gains a horizontal Stem neighbour when a leaf unfurls beside
  // it, and the leaf itself is the one of the pair with no stalk running through it.
  const leftStem = sameKind(cells, width, height, x - 1, y, MATERIAL.Stem);
  const rightStem = sameKind(cells, width, height, x + 1, y, MATERIAL.Stem);
  const isLeaf =
    (leftStem || rightStem) && !(above === MATERIAL.Stem && below === MATERIAL.Stem);

  // A real stalk is a cooler, bluer green than the leaves on it, which are thin and catch the
  // light (realism pass, 2026-12-16; it used to be the other way round, a lit lime stalk with
  // flat deeper leaves). It is woody and olive where it leaves the ground and darkens into a
  // collar under the head.
  let out = mixRgb(color, [46, 110, 84], 0.7);
  if (isLeaf) {
    // A leaf is told by age, not veining (a cell is too small for veins): how far its stalk
    // runs on above it. A young leaf near the head is a fresh yellow-green, an older one lower
    // down a deeper green. Its stalk is the nearest cell beside it with stalk above and below,
    // one or two cells away, so a leaf two cells long has a tip, and the tip catches the light.
    const stalkAt = (dx: number) =>
      kindAt(cells, width, height, x + dx, y - 1) === MATERIAL.Stem && kindAt(cells, width, height, x + dx, y + 1) === MATERIAL.Stem;
    const reach = stalkAt(-1) ? -1 : stalkAt(1) ? 1 : stalkAt(-2) ? -2 : stalkAt(2) ? 2 : leftStem ? -1 : 1;
    const stalkX = x + reach;
    let up = 0;
    while (up < 10 && kindAt(cells, width, height, stalkX, y - 1 - up) === MATERIAL.Stem) up++;
    // The ramp spans where leaves actually sit: a grown plant's top leaf has two stalk cells
    // or fewer above it and its bottom leaf five or more, so every plant, seven cells tall or
    // eleven, runs from fresh to deep. (Ramped over 0-6 instead, a seven-cell plant's two
    // leaves were a third and five sixths of the way, too close for the light to leave alone.)
    out = mixRgb([172, 224, 98], [58, 122, 46], Math.min(1, Math.max(0, (up - 2) / 4)));
    // Light falls from above and a little to the left: a leaf left of its stalk faces it. It is
    // the lesser cue on purpose. A short plant's two leaves face opposite ways, the old one
    // often lit and the young one shaded, and at 0.24 and 0.2 the light cancelled the age
    // between them: 12 to 25 redmean on seven- and eight-cell plants (review, 2026-12-16).
    out = stalkX > x ? mixRgb(out, [214, 240, 150], 0.12) : mixRgb(out, [32, 78, 46], 0.1);
    if (Math.abs(reach) === 2) out = mixRgb(out, [226, 246, 168], 0.3);
    if ((hash & 3) === 0) out = mixRgb(out, [120, 186, 80], 0.12);
  } else {
    let down = 0;
    while (down < 3 && kindAt(cells, width, height, x, y + 1 + down) === MATERIAL.Stem) down++;
    if (down < 3 && below !== MATERIAL.Stem) out = mixRgb(out, [92, 96, 54], 0.42);
    else if (down < 2) out = mixRgb(out, [92, 96, 54], 0.34);
    if (localX === 1 || localX === 2) out = mixRgb(out, [98, 168, 128], 0.26);
    // A darker node every third cell, so a stalk reads as something growing rather than as
    // a green line.
    if (y % 3 === 0) out = mixRgb(out, [26, 66, 50], 0.32);
    if (above === MATERIAL.Flower) out = mixRgb(out, [28, 76, 48], 0.4);
    else if (growingTip) out = mixRgb(out, [196, 236, 168], 0.45);
  }
  if (flags & CELL_FLAG.Cosmic) out = mixRgb(out, [165, 220, 255], 0.2);
  if (flags & CELL_FLAG.Scorched) out = mixRgb(out, [52, 40, 26], 0.6);
  if (flags & CELL_FLAG.Frozen) out = mixRgb(out, [190, 228, 238], 0.55);
  return out;
}

// A bloom is a small cluster of Flower cells, so a cell's job is read off state the sim
// already keeps — no new cell data:
//   rooted, past the shed age, budget empty -> a dry seed head, the arc's end
//   rooted, still budgeted, no neighbours   -> an unopened bud, the arc's start
//   rooted, with petals around it           -> the disc, the bright eye of an open head
//   anything else                           -> a petal
// Rooted is exactly the crown the stalk produced, and the crown is the cell the petals
// opened around, so it is the middle of the head by construction. Counting neighbours
// alone cannot find it: the stem occupies one of the crown's four cardinal sides, so no
// cell in a real head ever has four Flower neighbours.
//
// The count is over all EIGHT faces, not the four cardinals. Petals can open into corners,
// and a crown whose only petal sits diagonally has zero cardinal neighbours — counting
// cardinals rendered that half-open bloom as two separate buds.
//
// A petal is drawn by WHERE it sits in its head, found by looking for its crown: the ring
// round the crown is the heart, a petal with nothing beyond it is a tip, one with nothing
// under it is shaded, and neighbouring petals alternate a little so they read as petals
// rather than as one block. Each species then has the mark it is known by — a poppy's
// black blotch round a grey-green capsule, a sunflower's speckled seed disc, a daisy's
// wide gold eye, a cornflower's violet heart and frilled rim, a tulip's lit streak, a
// lavender's alternating buds, a bluebell's lit bell mouths, a cosmos's magenta heart.
// The owner chose these from a design canvas on 2026-10-18. Colour only: every cell drawn
// here is a cell the sim grew.
const DEW: Rgb = [236, 246, 255];
const FROST: Rgb = [176, 218, 246];
const CHAR: Rgb = [40, 28, 26];
const EMBER_LINE: Rgb = [232, 110, 40];
const STARLIGHT: Rgb = [176, 196, 255];
const POLLEN_GOLD: Rgb = [255, 214, 96];
const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];

// Each species' head drawn as a grid, the owner's pick (2026-10-29) from a close-up against the
// old heads of 3 to 7 cells, which read as blobs of one colour. X is the crown, on the stalk's
// tip at the bottom of the head; every other letter is a petal and its tone: O rim, P petal,
// L light, C centre, D dark centre, G green (scape, sepal or cup), S the poppy's seed capsule.
// The sim grows exactly these cells (BLOOM_SHAPES in sim/src/lib.rs); renderer:probe holds the
// two to each other cell for cell. Our own designs of our own species: the stock sheet they were
// compared against is not shipped.
export const HEAD_ART: readonly (readonly string[])[] = [
  // 0 cornflower: a ragged ball of florets on a green scaly cup
  [
    "...O.O.O.O...",
    "..OLOLPLOLO..",
    ".OLPPLPLPPLO.",
    "..LPPOPOPPL..",
    ".OLPOPPPOPLO.",
    "..OLPPOPPLO..",
    "...OGGGGGO...",
    "....GGGGG....",
    ".....GGG.....",
    ".....GXG.....",
  ],
  // 1 poppy: a wide low bowl, a dark heart round a green seed capsule
  [
    "OO.........OO",
    "OPO..OPO..OPO",
    "OPLOOPLPOOLPO",
    "OPLLPDDDPLLPO",
    ".OPLDDSDDLPO.",
    "..OPPDDDPPO..",
    "...OOPXPOO...",
  ],
  // 2 daisy: a star of thin white rays with gaps, a gold eye
  [
    ".....LLL.....",
    "..L..LPL..L..",
    ".LPL.LPL.LPL.",
    "..LPLCCCLPL..",
    "LLLPPCDCPPLLL",
    "..LPLCCCLPL..",
    ".LPL.LPL.LPL.",
    "..L..LPL..L..",
    ".....LXL.....",
  ],
  // 3 sunflower: the biggest, a seeded disc in a ring of rays
  [
    "...P.P.P.P...",
    "..PLPLPLPLP..",
    ".PLOOOOOOOLP.",
    "PLODCDCDCDOLP",
    ".PODDCDCDDOP.",
    "PLOCDDDDDCOLP",
    ".PODDCDCDDOP.",
    "PLODCDCDCDOLP",
    ".PLOOOOOOOLP.",
    "..PLPLPLPLP..",
    "...P.PXP.P...",
  ],
  // 4 tulip: a tall cup with three pointed lips
  [
    "..O...O...O..",
    "..PO.OPO.OP..",
    "..PLOPLPOLP..",
    "..PLPPLPPLP..",
    "..PLPPLPPLP..",
    "..OPLPPPLPO..",
    "...OPPPPPO...",
    "....OPPPO....",
    ".....OXO.....",
  ],
  // 5 lavender: a tall narrow spike of florets
  [
    "......L......",
    ".....LPL.....",
    "......P......",
    ".....PLP.....",
    "....LPPPL....",
    ".....PLP.....",
    "....LPDPL....",
    ".....PDP.....",
    "....LPPPL....",
    ".....PDP.....",
    ".....GXG.....",
  ],
  // 6 bluebell: a scape that arches over, bells hanging off it
  [
    ".......GGGG..",
    "......GG..G..",
    "......G..OPO.",
    "......G..PLP.",
    "....GGG..O.O.",
    "..OPO.G......",
    "..PLP.G......",
    "..O.O.GGG....",
    "......G.OPO..",
    "......G.PLP..",
    "......X.O.O..",
  ],
  // 7 cosmos: broad petals with open gaps between, round a gold centre
  [
    "....OPPPO....",
    "....PLLLP....",
    ".O...PLP...O.",
    "OLO..OPO..OLO",
    "OLLPPOCOPPLLO",
    ".OPPPCDCPPPO.",
    "OLLPPOCOPPLLO",
    "OLO..OPO..OLO",
    ".O...PLP...O.",
    "....PLLLP....",
    "....OPXPO....",
  ],
];

type HeadTone = "O" | "P" | "L" | "C" | "D" | "G" | "S";
// Each head's tone by offset from its crown, keyed "dx,dy". The crown takes its neighbours'
// tone: green where the head meets a green scape or cup, petal otherwise.
const HEAD_TONES: readonly ReadonlyMap<string, HeadTone>[] = HEAD_ART.map((rows) => {
  const cy = rows.length - 1;
  const cx = rows[cy].indexOf("X");
  const at = (x: number, y: number) => rows[y]?.[x] ?? ".";
  const tones = new Map<string, HeadTone>();
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === ".") return;
    const crownTone = [at(cx - 1, cy), at(cx + 1, cy), at(cx, cy - 1)].includes("G") ? "G" : "P";
    tones.set(`${x - cx},${y - cy}`, (ch === "X" ? crownTone : ch) as HeadTone);
  }));
  return tones;
});

// How far each species' petals reach from their crown, as [minDx, maxDx, minDy, maxDy]: the
// bounding box of its head. renderer:probe checks it against the engine's shapes.
export const FLOWER_REACH: readonly (readonly [number, number, number, number])[] = HEAD_TONES.map((tones) => {
  const offsets = [...tones.keys()].map((key) => key.split(",").map(Number));
  const xs = offsets.map(([dx]) => dx), ys = offsets.map(([, dy]) => dy);
  return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)] as const;
});

// The green of a head's scape, sepals or cup, a shade brighter than the stalk it grows from.
const HEAD_GREEN: Rgb = [92, 156, 76];
const HEAD_RIM_SHADE: Rgb = [24, 16, 34];
const POPPY_CAPSULE: Rgb = [128, 150, 96];

function headColour(species: Species, tone: HeadTone): Rgb {
  const eye = species.eye;
  switch (tone) {
    case "O": return mixRgb(species.dark, HEAD_RIM_SHADE, 0.24);
    case "P": return mixRgb(species.light, species.dark, 0.32);
    case "L": return mixRgb(species.light, WHITE, 0.22);
    case "C": return eye ?? mixRgb(species.light, WHITE, 0.5);
    // A near-black eye (the poppy's) would match the night sky, so its dark is the petal's own,
    // deepened: drawn black, 11 of the poppy's cells sat within 34 redmean of the sky
    // (2026-10-29); this deep red stays clear of it and of the petals round it.
    case "D":
      if (!eye) return mixRgb(species.dark, BLACK, 0.45);
      return eye[0] + eye[1] + eye[2] > 200 ? mixRgb(eye, BLACK, 0.42) : mixRgb(species.dark, BLACK, 0.56);
    case "G": return HEAD_GREEN;
    case "S": return POPPY_CAPSULE;
  }
}

// Sculpted heads (realism pass, 2026-12-17, the owner's pick from `.tmp/heads/heads.png`): a
// head is lit as a dome from the top left, in four tones of its own colour, and its rim gives
// way to mid petal on the lit side, the way a pixel artist outlines a lit form. HEAD_ART still
// says which cells are light petal, petal, heart and rim; this decides only how lit each one
// is, from where it sits on the head. On a meadow grown to t=3660 at play zoom it moved the
// changed head cells a median 45 redmean from the flat tones, where light from straight above
// moved them 28, barely past the 24 this repo counts as visible.
const HEAD_LIGHT: readonly ReadonlyMap<string, number>[] = HEAD_TONES.map((tones, v) => {
  const [minDx, maxDx, minDy, maxDy] = FLOWER_REACH[v];
  const light = new Map<string, number>();
  for (const key of tones.keys()) {
    const [dx, dy] = key.split(",").map(Number);
    const nx = (dx - (minDx + maxDx) / 2) / Math.max(1, (maxDx - minDx) / 2);
    const ny = (dy - (minDy + maxDy) / 2) / Math.max(1, (maxDy - minDy) / 2);
    const r = Math.min(1, Math.hypot(nx, ny));
    light.set(key, -0.55 * nx - 0.65 * ny + 0.52 * Math.sqrt(1 - r * r));
  }
  return light;
});
// Per species: shade, mid, lit and highlight petal, then the rim in shade and the rim in half light.
// The shade and highlight stop short of black and white, which pull every species toward the
// same two colours: at 0.35 and 0.5 the worst species pair fell from 74 to 60, two moonlit pinks
// to 28, and a poppy's dark heart sank into its own shaded petals (131 to 96).
const HEAD_RAMPS: readonly Rgb[][] = SPECIES.map((s) => [
  mixRgb(s.dark, BLACK, 0.18), mixRgb(s.light, s.dark, 0.62), mixRgb(s.light, s.dark, 0.15), mixRgb(s.light, WHITE, 0.32),
  mixRgb(s.dark, HEAD_RIM_SHADE, 0.55), mixRgb(s.dark, HEAD_RIM_SHADE, 0.28),
]);

function sculptedHead(species: Species, variant: number, tone: HeadTone, key: string, x: number, y: number): Rgb {
  const flat = headColour(species, tone);
  const lit = HEAD_LIGHT[variant & 7].get(key) ?? 0.3;
  const ramp = HEAD_RAMPS[variant & 7];
  switch (tone) {
    case "O": return lit > 0.45 ? ramp[1] : lit < 0 ? ramp[4] : ramp[5];
    case "P":
    case "L": return ramp[Math.max(0, Math.min(3, (tone === "L" ? 2 : 1) + Math.round((lit - 0.3) * 3)))];
    // A heart of florets rather than a flat disc.
    case "C": return species.eye ? ((x + y) & 1 ? mixRgb(flat, BLACK, 0.26) : mixRgb(flat, WHITE, 0.12)) : flat;
    default: return flat;
  }
}

// The crown a petal belongs to: the nearest rooted Flower cell of the same species that the
// petal could have grown from, i.e. with the petal on that species' head. Nearest alone was
// not enough (review): two plants of one species standing at different heights — a cosmic
// plant grows a cell taller — put a lavender's top petal two cells from its neighbour's crown
// and five from its own. And with heads 13 across on plants seven apart, an edge petal can
// be nearer a neighbour's bud waiting its turn, so a crown with no petal beside it is not one.
type Crown = { dx: number; dy: number; open: number };
function crownOf(cells: Uint8Array, width: number, height: number, x: number, y: number, variant: number): Crown | null {
  const [minDx, maxDx, minDy, maxDy] = FLOWER_REACH[variant & 7];
  let best: Crown | null = null;
  let bestDistance = Infinity;
  for (let cy = Math.max(0, y - maxDy); cy <= Math.min(height - 1, y - minDy); cy++) {
    for (let cx = Math.max(0, x - maxDx); cx <= Math.min(width - 1, x - minDx); cx++) {
      const base = (cy * width + cx) * CELL_STRIDE;
      if (cells[base] !== MATERIAL.Flower || (cells[base + 1] & 7) !== (variant & 7)) continue;
      if (!(readU16(cells, base + 6) & CELL_FLAG.Rooted)) continue;
      const distance = Math.max(Math.abs(x - cx), Math.abs(y - cy));
      if (distance >= bestDistance || !HEAD_TONES[variant & 7].has(`${x - cx},${y - cy}`)) continue;
      const open = flowerNeighbours(cells, width, height, cx, cy);
      if (!open) continue;
      bestDistance = distance;
      best = { dx: x - cx, dy: y - cy, open };
    }
  }
  return best;
}

function flowerNeighbours(cells: Uint8Array, width: number, height: number, x: number, y: number) {
  let count = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if ((dx || dy) && sameKind(cells, width, height, x + dx, y + dy, MATERIAL.Flower)) count++;
    }
  }
  return count;
}

// A head with a centre is OPENING while its crown has two petals or fewer: its crown is
// still drawn as a bud, and its centre is not dusted gold until the head is properly under
// way. A full head's crown touches five petals. The three heads with no centre are buds only
// while their crown has none.
const OPENING_PETALS = 2;
const isOpening = (species: Species, crownPetals: number) => species.eye !== null && crownPetals <= OPENING_PETALS;

// How each species goes to seed. Dry and speciesless by design — a seed head reads as an
// ending, never as a ninth flower colour, and renderer:probe holds every one 60 or more
// from its own bloom — but the two whose seed heads everyone knows keep theirs: a poppy's
// green capsule dries to a pale tan one and a sunflower's olive middle ripens into a dark
// disc of grey seeds. The rest are husk. The crown is the cell that changes stage, so each
// living centre has to stay well apart from the seed head it becomes (review: a first
// pass had the poppy's 25 apart and the sunflower's 12); renderer:probe gates that pair.
function seedHeadColour(variant: number, x: number, y: number, hash: number): Rgb {
  const speck = ((x * 5 + y * 3) & 3) === 0;
  if ((variant & 7) === 1) return mixRgb([176, 160, 120], [132, 116, 86], speck ? 0.5 : 0.1);
  if ((variant & 7) === 3) return mixRgb([58, 40, 26], [124, 114, 98], speck ? 0.5 : 0.08);
  let out = mixRgb(SEED_HEAD_STRAW, SEED_HEAD_HUSK, speck ? 0.58 : 0.14);
  if ((hash & 3) === 0) out = mixRgb(out, SEED_HEAD_HUSK, 0.44);
  if ((hash & 7) === 1) out = mixRgb(out, [214, 198, 156], 0.4);
  return out;
}

function flowerColor({ variant, age, energy, flags, time, cells, width, height, x, y }: ShapeContext) {
  const hash = hashCell(x, y, variant);
  const edge = edgeInfo(cells, width, height, x, y, MATERIAL.Flower);
  const neighbours = flowerNeighbours(cells, width, height, x, y);
  const cosmic = Boolean(flags & CELL_FLAG.Cosmic) || hasNearbyKind(cells, width, height, x, y, COSMIC_LIGHT_KINDS);
  // Energy is the bloom's remaining lifetime, not moisture. Reading it as wetness — the
  // old `energy > 70` — now tints every healthy flower, because a fresh bloom starts at 200.
  const wet = Boolean(flags & CELL_FLAG.Wet) || hasNearbyKind(cells, width, height, x, y, COOL_LIQUID_KINDS);
  const oilContact = contactInfo(cells, width, height, x, y, OIL_KINDS);
  const frozen = Boolean(flags & CELL_FLAG.Frozen);
  const scorched = Boolean(flags & CELL_FLAG.Scorched);
  const bloom = Math.min(1, age / 28);
  // Moonlight no longer swaps the species out for one shared lilac palette, which drew
  // every moonlit flower alike. It silvers the plant's own colours below, so a moonlit
  // poppy is still a poppy.
  const species = SPECIES[variant & 7];
  const petalLight = species.light;
  const petalDark = species.dark;
  // The last of the arc: a bloom dulls toward grey before its petals let go, so a garden
  // past its peak reads as past its peak rather than staying showroom-fresh until cells
  // start vanishing.
  const fade = energy < 80 ? Math.min(0.4, (80 - energy) / 150) : 0;

  const rooted = Boolean(flags & CELL_FLAG.Rooted);
  // Spent is the SIM's own three-term test — rooted, past PETAL_SHED_AGE, budget below
  // POLLEN_RESERVE — and not "has no petals left". That distinction is the whole point of
  // this branch. Measured on a real garden, crowns run their budget to zero by ~1200 ticks
  // but a head almost always keeps one stubborn petal, so a bare-crown test would render
  // the seed head essentially never; `Universe::slow_step` learned the same thing when its
  // bare-crown sow rule turned out to be dead on arrival. Reading the same three terms the
  // sow rule reads means the picture and the rule cannot drift: what looks like a seed head
  // IS what sows while you are away.
  const spent = rooted && age > PETAL_SHED_AGE && energy < POLLEN_RESERVE;
  // A bud says wait for it; so does a crown with only its first petal or two out, whose
  // heart is still hidden under them.
  const budding = rooted && !spent && (neighbours === 0 || isOpening(species, neighbours));
  let out: Rgb;
  // How much paler sculpting made a head cell than its flat tone (moonlight, below).
  let sculptLift = 0;
  if (spent) {
    // A dry seed head. A bud and a spent crown are both a lone Flower cell on a stalk, and
    // they used to render 5-8 redmean apart — against a floor of 24 for "visible" anywhere
    // else in this repo — so the two ends of a plant's life were the same picture. That is
    // the one reading a returning player most needs: a bud says wait for it, a seed head
    // says this one is already over and will sow.
    out = seedHeadColour(variant, x, y, hash);
    // Idle life, in the same idiom as the cold-char wink: a head this dry is FULL, and a
    // slow deterministic gleam on a ripe pip is what says so at one cell. One cell per
    // finished plant, well under a quarter of the cycle, so a seedy meadow glints rather
    // than strobes. Being brown separates a seed head from a bud; being ripe is what makes
    // it worth looking at, and it is the cell the slow world sows from.
    const ripe = Math.max(0, Math.sin(time * 0.0011 + hash * 0.97));
    if (ripe > 0.86) out = mixRgb(out, [236, 220, 168], (ripe - 0.86) * 2.4);
  } else if (budding) {
    // Unopened bud. A bud is one cell, so it gets one flat colour and cannot show sepals
    // wrapping a tip — all four of its edges face open air, so top/bottom shading would
    // just average back out. It leads with the plant's own hue under a green wash: a knob
    // of the colour about to open, clearly not the lit stalk beneath it. Leading with green
    // instead put a muddy olive dot on the stem, and leading with `dark` alone left it too
    // close to the husk this cell becomes at the other end of the arc.
    out = mixRgb(mixRgb(petalDark, petalLight, 0.34), [58, 104, 58], 0.26 - bloom * 0.1);
    if ((hash & 3) === 0) out = mixRgb(out, [104, 160, 82], 0.18);
  } else if (rooted) {
    // The crown stays flat: it sits at the foot of the dome, where sculpting shades it, and it is
    // the cell that turns into the seed head. Shaded, an open crown came within 45 of the husk
    // it becomes (101 flat; renderer:probe).
    out = headColour(species, HEAD_TONES[variant & 7].get("0,0") ?? "P");
  } else {
    const crown = crownOf(cells, width, height, x, y, variant);
    const tone = crown && HEAD_TONES[variant & 7].get(`${crown.dx},${crown.dy}`);
    if (crown && tone) {
      const flat = headColour(species, tone);
      out = sculptedHead(species, variant, tone, `${crown.dx},${crown.dy}`, x, y);
      sculptLift = (out[0] + out[1] + out[2] - flat[0] - flat[1] - flat[2]) / 765;
      // Gold dusts a centre cell while that cell is puffing pollen. Every Flower cell puffs
      // on its own budget — the sim's test is the cell's own energy over POLLEN_RESERVE and
      // age past 24 — so this reads the petal's state, not the crown's (review: keyed to the
      // crown, the gold went while petals were still puffing). Never while still opening.
      if (tone === "C" && species.eye && !isOpening(species, crown.open) && energy > POLLEN_RESERVE && age > 24 && (hash & 7) === 1) {
        out = mixRgb(out, POLLEN_GOLD, 0.7);
      }
    } else {
      // A petal whose crown is gone: drawn as before, the plant's hue darkening to the rim.
      // A petal exposed both above and below is a bell hanging free, lit like a crest.
      out = petalLight;
      const hanging = edge.top && edge.bottom;
      const rim = hanging ? 0.16 : edge.count >= 2 ? 0.42 : edge.count === 1 ? 0.2 : 0.06;
      out = mixRgb(out, petalDark, rim);
      if (edge.top) out = mixRgb(out, [255, 255, 255], 0.16 * bloom);
      else if (edge.bottom) out = mixRgb(out, petalDark, 0.22);
    }
    if ((hash & 7) === 0) out = mixRgb(out, petalDark, 0.12);
  }

  // The generic dulling is the APPROACH to spent; once a head is actually spent it has its
  // own finished palette and mixing more grey into husk only mutes the pips.
  if (fade > 0 && !spent) out = mixRgb(out, [122, 108, 88], fade);
  // Each state is drawn as what it is rather than as one tint over the whole head. The rim
  // is any cell open to the air on a side, which is where weather lands.
  const rimCell = edge.count > 0;
  if (wet) {
    // Wet petals deepen, and a few rim cells hold a bead of dew: a regular lattice of them
    // rather than a hash, so every head gets its share wherever it stands (review: a
    // hashed choice left one placement with almost none). One cell in three along any row:
    // one in four by (3x + y) missed every rim cell of a big sunflower's spaced rays at one
    // placement (renderer:probe, 2026-10-29).
    out = mixRgb(out, BLACK, 0.16);
    if (rimCell && (x + 2 * y) % 3 === 0) out = mixRgb(out, DEW, 0.85);
  }
  if (cosmic) {
    // Moonlit: the plant's own colours cool toward starlight, brightest at the rim.
    const pulse = (Math.sin(time * 0.012 + hash * 0.001) + 1) * 0.5;
    // Paler petals take more of it, so a white daisy is plainly moonlit while the deep pinks
    // keep enough of their own hue to stay apart (tulip and cosmos, renderer:probe). Paleness
    // is the flower's, not the light's: a sculpted highlight taking more starlight pulled the
    // two pinks to 33 (36 flat).
    const pale = Math.max(0, (out[0] + out[1] + out[2]) / 765 - sculptLift);
    out = mixRgb(out, STARLIGHT, 0.06 + 0.62 * pale);
    if (rimCell) out = mixRgb(out, WHITE, 0.18 + pulse * 0.1);
  }
  if (oilContact.count > 0) {
    out = mixRgb(out, [45, 49, 31], oilContact.top ? 0.44 : 0.3);
    if ((edge.top || edge.left) && hash % 3 === 0) out = mixRgb(out, [126, 121, 64], 0.28);
  }
  if (scorched) {
    // Char eats in from the rim, with a live ember line where it meets the petal.
    out = edge.count >= 2 ? mixRgb(out, CHAR, 0.86) : edge.count === 1 ? mixRgb(out, EMBER_LINE, 0.72) : mixRgb(out, [55, 37, 31], 0.82);
  }
  if (frozen) {
    // Frost grows in from the rims and glints; the heart keeps its colour, dimmed.
    out = rimCell ? mixRgb(out, FROST, 0.78) : mixRgb(out, [120, 150, 190], 0.55);
    if (rimCell && (hash & 7) === 3) out = WHITE;
  }
  if (age < 8) out = mixRgb(out, [255, 252, 224], 0.55 * (1 - age / 8));
  return out;
}

// Ice is clear, so what you see is how much of it the light went through: pale at a thin rim, blue
// through a thick block. Sampled at two distances rather than walked, since a block is all interior.
const ICE_TONES: Rgb[] = [[206, 240, 247], [176, 228, 242], [154, 216, 236], [138, 204, 230]];
function iceDepth(cells: Uint8Array, width: number, height: number, x: number, y: number, edges: number) {
  if (edges > 0) return 0;
  // The reach wanders in patches, or the tones nest as a rectangle inside the block.
  const wander = hashCell(x >> 1, y >> 1, 5) & 3;
  const thin = (reach: number) =>
    !sameKind(cells, width, height, x - reach, y, MATERIAL.Ice) || !sameKind(cells, width, height, x + reach, y, MATERIAL.Ice) ||
    !sameKind(cells, width, height, x, y - reach, MATERIAL.Ice) || !sameKind(cells, width, height, x, y + reach, MATERIAL.Ice);
  if (thin(1 + (wander & 1))) return 1;
  return thin(3 + wander) ? 2 : 3;
}

function iceColor({ variant, cells, width, height, x, y }: ShapeContext) {
  const hash = hashCell(x, y, variant);
  const edge = edgeInfo(cells, width, height, x, y, MATERIAL.Ice);
  const heatContact = hasNearbyKind(cells, width, height, x, y, HOT_LIGHT_KINDS);
  const mark = ICE_MARK[tileIndex(x, y)];
  let out = adjustRgb(ICE_TONES[iceDepth(cells, width, height, x, y, edge.count)], hash % 3);

  if (mark === FRACTURE_LINE) out = mixRgb(out, [246, 253, 255], 0.74);
  else if (mark === FRACTURE_SHADE) out = mixRgb(out, [58, 124, 168], 0.3);
  else if (mark === ICE_BUBBLE) out = mixRgb(out, [238, 250, 255], 0.56);
  if (edge.top || edge.left) out = mixRgb(out, [245, 254, 255], 0.62);
  if (edge.right || edge.bottom) out = mixRgb(out, [42, 93, 132], 0.34);
  if (heatContact) out = mixRgb(out, [183, 224, 236], 0.34);
  return out;
}

// Cold char used to measure 52 redmean from the EMPTY TRAY — against a palette floor of 45
// for two different materials, and with every other element in the roster sitting 185-578
// from the night. A body of it read as a hole in the scene, which matters more here than
// for any other dark material: char is where every fire a player lights ends up, the slow
// world's headline rule acts on it, and `ember.cools` promises relightable fuel a player
// could not find. A burnt-out hearth read as ERASED rather than as spent.
//
// The fix is a hearth's own physics rather than a brightness dial: char that has gone out
// wears ASH. The mass stays dark so a cosy scene keeps its dark hearth, and the top surface
// — the one a cooling bed actually powders over — takes a matte grey skin, the same trick
// stone uses for its lit exposed edges. Matte is doing real work: ash must read as spent,
// not as lit, so this deliberately lands on the base layer and touches no glow (an ember at
// energy 0 emits none, and that stays true).
const CHAR_BODY: Rgb = [46, 36, 30];
// Pale grey, which is what wood ash actually is — and the mid warm grey this used to be
// landed on top of Stone. Measured across the whole neighbourhood rather than one pair: at
// [132,124,118] a spent bed sat **29 redmean from stone**, under the 45 palette floor, and a
// hearth is precisely char against a stone firebox. The trade had been made blind — the ash
// treatment fixed char-against-the-NIGHT (52 to 213) while quietly breaking
// char-against-STONE (152 to 29), which is the commoner adjacency of the two. Every pair now
// clears 70: night 281, stone 93, wall 231, wood 71, soil 159, sand 225, smoke 166, steam 70,
// ice 185, wet char 194. Still matte and still glowless, so a dead hearth reads as ash rather
// than as light.
const CHAR_ASH: Rgb = [186, 180, 172];
/// Mirrored from `sim/src/lib.rs`: below this an ember has gone out. The ash reaches full
/// exactly there, so what a player sees going grey is the same line the sim calls dead.
export const COLD_CHAR_ENERGY = 30;
function emberColor({ variant, energy, flags, time, cells, width, height, x, y }: ShapeContext) {
  const hash = hashCell(x, y, variant);
  const heat = Math.min(1, energy / 220);
  let out: Rgb = CHAR_BODY;
  if ((x + (hash & 1)) % 3 === 0) out = mixRgb(out, [60, 41, 25], 0.5);
  if ((hash & 15) === 2) out = mixRgb(out, [74, 50, 29], 0.4);
  // Ash builds as the bed cools rather than switching on at a threshold, so a hearth powders
  // over while it dies instead of snapping grey in one frame — and it is FULL by the moment
  // the sim calls the ember out, not on the way to zero afterwards. Ramping to full at
  // energy 0 instead put only 3% ash on a newly dead ember at energy 29, so the state the
  // sim already treats as cold char, and that the slow world converts to soil, still read as
  // the near-black hole this was meant to fix. Ash forms only where the bed meets air, so a
  // deep pile keeps a dark mass under a powdered crust rather than a uniformly grey slab.
  //
  // A soaked bed grows no ash at all: wet ash is a slurry, not a powder. That is physically
  // the obvious call and it is also what keeps `ember.quenched` visible — laying the full
  // ash under the wet wash instead pulled dry char and wet char back to 23 redmean apart,
  // under the interaction audit's own 24 floor, which is the state this whole treatment was
  // meant to rescue in the first place.
  const ashed =
    flags & CELL_FLAG.Wet
      ? 0
      : Math.min(1, Math.max(0, (COLD_CHAR_ENERGY * 2 - energy) / COLD_CHAR_ENERGY));
  if (ashed > 0) {
    const edge = edgeInfo(cells, width, height, x, y, MATERIAL.Ember);
    if (edge.top) out = mixRgb(out, CHAR_ASH, ashed * ((hash & 3) === 0 ? 0.34 : 0.56));
    else if (edge.left || edge.right) out = mixRgb(out, CHAR_ASH, ashed * 0.26);
    if (edge.top && (hash & 7) === 3) out = mixRgb(out, [222, 216, 208], ashed * 0.4);
  }
  if (heat > 0.05) {
    // Coals breathe: a slow wave of heat crosses the bed, on the same scale as the fire that lit it.
    const pulse = (Math.sin(time * 0.003 + x * 0.5 + y * 0.3) + 1) * 0.5;
    // The char stays in the mix, so a log keeps the glowing cracks along its grain at full heat.
    out = mixRgb(out, heatColor(0.22 + heat * 0.42 + pulse * 0.18), Math.min(0.85, heat * (0.5 + pulse * 0.4)));
    if ((hash & 7) === 0) out = mixRgb(out, heatColor(0.5 + heat * 0.4), heat * 0.6);
  } else if (!(flags & CELL_FLAG.Wet) && (hash % 13 === 0 || hash % 17 === 0)) {
    // Idle life: cold dry char keeps a memory of fire. A few scattered cells wink a dim
    // orange on a slow cycle — far below live ember so a dead hearth never reads as lit,
    // but a settled scene keeps breathing instead of going entirely still.
    const wink = Math.max(0, Math.sin(time * 0.0012 + hash * 1.31));
    if (wink > 0.82) out = mixRgb(out, [141, 74, 32], (wink - 0.82) * 2.2);
  }
  if (flags & CELL_FLAG.Wet) out = mixRgb(out, [40, 52, 58], 0.4);
  return out;
}

function glassColor({ color, variant, age, energy, flags, time, cells, width, height, x, y }: ShapeContext) {
  const hash = hashCell(x >> 1, y >> 1, variant);
  const edge = edgeInfo(cells, width, height, x, y, MATERIAL.Glass);
  // A pane is mostly the night behind it: start from the sky and lay only a whisper
  // of mint film over it, so glass reads transparent instead of as solid chalk.
  //
  // The film was 0.18, which put the interior 90 redmean units from the night behind
  // it — twice the distance `material:contrast` demands between two DIFFERENT
  // materials, so a sealed dome went murky inside and the fill was doing the rim's
  // job. Measured, not eyeballed: at 0.085 the interior sits ~45 from night while the
  // rim stays ~590, which is what "the rims carry the identity" was supposed to mean.
  let out = mixRgb([9, 14, 20], color, 0.085);
  // A slow diagonal sheen drifts across the pane — the moving band of caught light
  // that says "glass" even where the interior is nearly see-through.
  // Hand-fused glass is never flat, so the band jogs a cell as it crosses the pane.
  const band = (x + y + (hashCell(0, y >> 2, 3) & 1) + Math.floor(time * 0.004)) % 11;
  if (band === 0) out = mixRgb(out, [214, 240, 236], 0.3);
  else if (band === 1) out = mixRgb(out, [214, 240, 236], 0.14);
  if (((x + y * 2 + (hash & 3)) & 7) === 0) out = mixRgb(out, [216, 252, 240], 0.3);
  // The frame carries the identity: bright lit rim up top, deep teal shadow below.
  if (edge.top || edge.left) out = mixRgb(out, [234, 255, 246], 0.5);
  if (edge.bottom || edge.right) out = mixRgb(out, [46, 116, 98], 0.42);
  if ((hash & 31) === 5) out = mixRgb(out, [255, 255, 255], 0.6);
  const misting = hasNearbyKind(cells, width, height, x, y, STEAM_KINDS);
  const dewed = (flags & CELL_FLAG.Wet) !== 0;
  if (misting || dewed) {
    // Condensation is a field of micro-droplets, not a coat of paint. Two flat
    // washes used to stack here and turn a steamy dome back into grey chalk, so
    // instead: keep the dark see-through body under only a breath of haze, scatter
    // beads that catch the light, and — once there is enough water to move — carve
    // the vertical tracks where drops have slid down and wiped the pane clear.
    // Bright speckle over dark glass, streaked by even darker runs, is a texture
    // nothing else in the roster wears.
    const dew = dewed ? Math.min(1, energy / 46) : 0;
    const drop = hashCell(x, y, variant + 5);
    // The haze stays deliberately thin — most of the pane must still read through.
    out = mixRgb(out, [188, 214, 220], (misting ? 0.11 : 0.05) + dew * 0.07);
    // Beads first, over the whole pane, so a track cell is a wiped bead rather than a
    // cell that took a different branch. Keeping these independent is what lets the
    // track fade in continuously below.
    if ((drop & 3) === 1) out = mixRgb(out, [224, 240, 244], 0.24 + dew * 0.32);
    else if ((drop & 7) === 4) out = mixRgb(out, [198, 222, 228], 0.12 + dew * 0.14);
    // A track has to be stable down a column or it reads as speckle instead of a run,
    // so it can only be seeded on x: both `variant` and the 2x2 block hash change as y
    // advances, and folding either one in chops the track into two-row dashes. Spacing
    // is modular rather than a hash test, because hashed columns clump and leave gaps
    // wide enough for a small pane to contain no track at all; the jitter keeps that
    // spacing from looking ruled, and the jog lets a track wander a column every eight
    // rows the way a real drip does.
    const jog = hashCell(0, y >> 3, 7) & 1;
    const jitter = hashCell(x >> 3, 0, 11) & 3;
    const track = (x + jog + jitter) % 5 === 0;
    // Wipe strength ramps with dew rather than switching on at a threshold, so a pane
    // does not darken all at once when one more unit of water lands on it.
    const wipe = Math.max(0, Math.min(1, (dew - 0.2) / 0.45));
    if (track && wipe > 0) {
      // A track reads DARKER than the fog around it: the glass behind it has been
      // wiped clear, so the night shows through the runs.
      out = mixRgb(out, [11, 19, 25], (0.38 + dew * 0.24) * wipe);
      // The bead riding down that track is the brightest thing on the pane.
      if (((y * 5 + (drop >> 2)) & 7) === 0) out = mixRgb(out, [238, 250, 255], 0.72 * wipe);
    }
  }
  if (age < 8) out = mixRgb(out, [255, 244, 214], 0.6 * (1 - age / 8));
  if (age < 70) out = mixRgb(out, [255, 176, 96], 0.36 * (1 - age / 70));
  return out;
}

// Sandstone: stone that was laid down as sediment rather than cooled from lava, carried by
// `CELL_FLAG.Bedded`, which the slow world sets when a flooded sand bed compacts.
//
// A light warm buff, and the colour was the hard part, because texture could only do half
// the job. Sandstone is striped — but so are SAND (1.60x), SOIL (1.14x) and WALL (1.63x), all
// horizontal, so strata separate it only from the igneous stone it is not, which is
// isotropic (1.08x). Against everything else colour has to carry it alone, and the loose sand
// floor sits DIRECTLY on this rock. Eleven palettes were swept through this renderer on a
// 72x40 board, and they split along exactly that line. Every warm brown landed on soil (p10
// 24-31, under the 45 floor) where no texture could rescue it; the first buff-grey landed on
// plain stone (36) where texture could. Lifting that grey lighter and warmer cleared both.
//
// Measured on cells that actually TOUCH, in the geometry each neighbour has in play, these
// four sit at p10 73 from the lake's wet sand floor and 89-94 from dry sand, which is the
// pair colour has to carry. They do NOT clear lava rock (44) or wall (47) on colour alone:
// both have pale lit edges that land on this buff, and strata — 5.65x against lava rock's
// 1.08x — are what separate those two. An earlier version of this note said "every
// neighbour clear on colour alone"; that was true of field MEANS, which is not what anyone
// sees. `npm run renderer:probe` gates both halves.
const SANDSTONE_BEDS: Rgb[] = [
  [192, 184, 166],
  [164, 158, 142],
  [208, 200, 182],
  [146, 142, 136]
];

function stoneColor({ variant, energy, flags, cells, width, height, x, y }: ShapeContext) {
  const blockHash = hashCell(x >> 1, y >> 1, variant);
  const facet = hashCell(x >> 2, y >> 2, variant);
  const edge = edgeInfo(cells, width, height, x, y, MATERIAL.Stone);
  const dampContact = contactInfo(cells, width, height, x, y, COOL_LIQUID_KINDS);
  const plantContact = contactInfo(cells, width, height, x, y, PLANT_KINDS);
  const heatContact = contactInfo(cells, width, height, x, y, HOT_LIGHT_KINDS);
  const moonContact = contactInfo(cells, width, height, x, y, MOONWATER_KINDS);
  const frozen = Boolean(flags & CELL_FLAG.Frozen);
  const scorched = Boolean(flags & CELL_FLAG.Scorched);
  const cosmic = Boolean(flags & CELL_FLAG.Cosmic);
  const localX = (x + (facet & 1)) & 3;
  const localY = (y + ((facet >> 2) & 1)) & 3;
  let out: Rgb;
  if (flags & CELL_FLAG.Bedded) {
    // Laid down in beds, so it is drawn in beds: two-row strata with a dark bedding plane
    // every fourth row, and NONE of the igneous block/crack/vein structure below, which is
    // isotropic and would drown the one thing that says this rock was sediment.
    //
    // The seam wanders by RUNS OF COLUMNS, not per cell, and that one decision is most of
    // the look. The first version jittered each cell's band independently — the same shape
    // soil uses — and it made speckle rather than layers: measured, only 31% of adjacent
    // cells along a row held the same stratum, and the rock came out LESS stratified than the
    // loose sand it formed from (v/h 1.26 against sand's 1.59). The rock whose whole identity
    // is layers was the mottled one. Stepping the seam once per 8-column block keeps each
    // layer continuous for a run and lets it drift like a real bed: 58% of pairs hold their
    // stratum and v/h is 5.0. Quieting the grain further pushed runs to 94%, which is the
    // ruled-line look the soil bedding was written to avoid.
    const grain = hashCell(x, y, variant);
    const seam = hashCell(x >> 3, y >> 3, 7) & 1;
    out = adjustRgb(SANDSTONE_BEDS[((y >> 1) + seam) % SANDSTONE_BEDS.length], (grain % 5) * 2 - 4);
    // A bedding plane lies BETWEEN layers, so it is never drawn on the bed's exposed top.
    // There it also sat right under the lake's wet sand floor and dragged the rock toward it:
    // measured on a real lake, the worst floor/rock pair was 44, one under the 45 floor.
    if (((y + seam) & 3) === 0 && !edge.top) out = mixRgb(out, [72, 60, 48], 0.35);
  } else {
    const tile = tileIndex(x, y);
    // Sits a little under the palette's mean: sandstone meets this rock with no lit edge between
    // them, since both are Stone, so the body tone alone keeps the two apart.
    out = adjustRgb(STONE_FACE, STONE_TONE[tile] + (blockHash % 3) * 3 - 11);
    if (STONE_SEAM[tile] === SEAM_CRACK) out = mixRgb(out, [18, 20, 26], 0.6);
    else if (STONE_SEAM[tile] === SEAM_LIP) out = mixRgb(out, [188, 190, 186], 0.26);
    if (edge.top || edge.left) out = mixRgb(out, [171, 172, 168], 0.34);
    if (edge.right || edge.bottom) out = mixRgb(out, [28, 31, 37], 0.38);
    if (((x ^ y ^ blockHash) & 31) === 3) out = mixRgb(out, [192, 187, 169], 0.22);
    if (edge.count === 0) {
      // Mineral veins: rare clustered strata glint inside larger stone masses only.
      const veinSeed = hashCell(x >> 3, y >> 3, 1);
      if ((veinSeed & 15) === 3 && (x * 2 + y * 3 + (veinSeed & 7)) % 19 < 2) {
        out = mixRgb(out, (veinSeed & 16) !== 0 ? [212, 190, 140] : [176, 196, 214], 0.4);
        if (((x ^ y) & 7) === 2) out = mixRgb(out, [236, 226, 190], 0.35);
      }
    }
  }
  if (dampContact.count > 0 || flags & CELL_FLAG.Wet || energy > 30) {
    out = mixRgb(out, [86, 111, 122], dampContact.top ? 0.36 : 0.26);
    if (edge.top || localY === 0 || dampContact.bottom) out = mixRgb(out, [128, 166, 179], 0.22);
    if ((localX === 1 || localY === 0) && facet % 4 === 0) out = mixRgb(out, [150, 181, 185], 0.18);
  }
  if (flags & CELL_FLAG.Wet) {
    // Condensation beads for the Wet flag itself — see the matching note on wallColor.
    // Stone condenses harder than wall, so its beads sit a touch denser.
    out = mixRgb(out, [64, 90, 102], 0.32);
    if (facet % 4 === 0) out = mixRgb(out, [192, 224, 232], 0.5);
    else if ((facet + x) % 7 === 0) out = mixRgb(out, [42, 60, 70], 0.34);
  }
  if (plantContact.count > 0 && (edge.top || edge.left || plantContact.bottom)) {
    out = mixRgb(out, [78, 105, 75], 0.24);
    if (facet % 9 === 0 || localX === 1) out = mixRgb(out, [109, 145, 83], 0.34);
  }
  if (heatContact.count > 0 && (localX === 0 || localY === 0 || edge.top)) {
    out = mixRgb(out, [152, 96, 68], 0.28);
    if (facet % 5 === 0) out = mixRgb(out, [211, 119, 72], 0.22);
  }
  if (scorched) {
    out = mixRgb(out, [63, 46, 41], 0.48);
    if (localX === localY || facet % 11 === 0) out = mixRgb(out, [22, 20, 22], 0.44);
    if (edge.top && facet % 5 === 0) out = mixRgb(out, [119, 72, 50], 0.22);
  }
  if (frozen) {
    out = mixRgb(out, [179, 220, 232], edge.top || localY === 0 ? 0.54 : 0.38);
    if (localX + localY === 3 || facet % 13 === 0) out = mixRgb(out, [237, 253, 255], 0.3);
    if (edge.left || localX === 0) out = mixRgb(out, [123, 190, 211], 0.16);
    out = frostFerns(out, facet, x, y);
  }
  if (cosmic) {
    // A constellation needs visible stars: at 1-in-17 flecks a ten-cell etching drew
    // none at all (measured delta 77 against plain stone). Star density is 1-in-5 now,
    // with a faint diagonal glimmer threading between them like a chart line.
    out = mixRgb(out, [118, 134, 204], 0.28);
    if (facet % 5 === 0) out = mixRgb(out, [235, 226, 255], 0.5);
    else if (((x + y * 2) & 7) === 3) out = mixRgb(out, [166, 172, 236], 0.26);
  }
  if (moonContact.count > 0) {
    out = mixRgb(out, [94, 145, 203], 0.24);
    if (localX === localY || facet % 11 === 0 || moonContact.bottom) out = mixRgb(out, [202, 193, 255], 0.32);
  }
  // Weather lies on a rock and does not fill it: its cracks show through, or wet stone is static again.
  if (!(flags & CELL_FLAG.Bedded) && STONE_SEAM[tileIndex(x, y)] === SEAM_CRACK) out = mixRgb(out, [18, 20, 26], 0.34);
  return out;
}

const STARDUST_SHEEN: Rgb[] = [
  [255, 104, 104],
  [255, 174, 76],
  [246, 230, 96],
  [104, 218, 132],
  [94, 160, 255],
  [178, 112, 255]
];

// Plain water moves as a body, not cell by cell: the owner's pick from a moving mock of a pour
// (2026-10-30, "currents"). None of this is sim state. It reads neighbours and the clock, so a
// still pond keeps drifting, and it is drawn under the contact tints so every cue stays on top.
// Depth is absorption, as in real water: red goes first, then green, and blue last, so a tone
// falls fast near the surface and flattens toward deep blue. A straight fade reads as a gradient.
const WATER_DEPTH_CELLS = 20;
const WATER_SHALLOW: Rgb = [104, 184, 232];
const WATER_DEEP: Rgb = [10, 40, 112];
const WATER_ABSORPTION: Rgb = [0.22, 0.13, 0.07];
const WATER_DEPTH_TONE: Rgb[] = Array.from({ length: WATER_DEPTH_CELLS + 2 }, (_, depth) =>
  WATER_SHALLOW.map((c, i) => Math.round(WATER_DEEP[i] + (c - WATER_DEEP[i]) * Math.exp(-WATER_ABSORPTION[i] * depth))) as Rgb);
// A stream is at its whitest after this fall.
const WATER_WHITE_CELLS = 20;
// Moonwater absorbs the same way toward indigo, keeping red longer than water does and giving up
// green first, so a deep pool goes violet where a deep pond goes navy.
const MOONWATER_SHALLOW: Rgb = [176, 182, 248];
const MOONWATER_DEEP: Rgb = [44, 26, 122];
const MOONWATER_ABSORPTION: Rgb = [0.13, 0.2, 0.07];
const MOONWATER_DEPTH_TONE: Rgb[] = Array.from({ length: WATER_DEPTH_CELLS + 2 }, (_, depth) =>
  MOONWATER_SHALLOW.map((c, i) => Math.round(MOONWATER_DEEP[i] + (c - MOONWATER_DEEP[i]) * Math.exp(-MOONWATER_ABSORPTION[i] * depth))) as Rgb);
// Oil's film follows its thickness, as a real one does: light splits on a thin slick into the
// interference order, gold through magenta and blue to green, and a pool is too thick to split it.
const OIL_FILM: Rgb[] = [[176, 150, 74], [168, 92, 104], [124, 76, 152], [62, 96, 168], [48, 136, 136], [104, 150, 84]];
const OIL_THIN_CELLS = 2;
// A pool under its skin: amber just below the surface, where light still gets in, then black.
const OIL_BODY: Rgb[] = [[56, 46, 24], [30, 26, 16], [9, 11, 10]];

// Open air beside a one-wide column. Without it the still neck of a sealed bottle read as a
// stream: dashes down the neck and foam at its foot, for ever.
function threadBesideAir(cells: Uint8Array, width: number, height: number, x: number, y: number) {
  const left = kindAt(cells, width, height, x - 1, y);
  const right = kindAt(cells, width, height, x + 1, y);
  return left !== MATERIAL.Water && right !== MATERIAL.Water && (left === MATERIAL.Empty || right === MATERIAL.Empty);
}

// How far this water has fallen, followed back up its thread to where it left a body, with no
// limit: at a limit, every cell below shares one strand position and a tall stream flashes. A thread
// wanders a column either way as it falls, so a walk straight up lost it within a few cells and
// no stream ever reached its fast, white end. Up to three empty rows are allowed: about four rows
// in ten of a thread are empty at any moment, and stopping at a gap reset most of it to no fall.
function fallDistance(cells: Uint8Array, width: number, height: number, x: number, y: number) {
  let fallen = 0;
  let gaps = 0;
  let column = x;
  for (let up = y - 1; up >= 0; up--, fallen++) {
    if (kindAt(cells, width, height, column, up) !== MATERIAL.Water) {
      if (kindAt(cells, width, height, column - 1, up) === MATERIAL.Water) column--;
      else if (kindAt(cells, width, height, column + 1, up) === MATERIAL.Water) column++;
      else if (kindAt(cells, width, height, column, up) === MATERIAL.Empty && ++gaps < 4) continue;
      else break;
    }
    gaps = 0;
    if (kindAt(cells, width, height, column - 1, up) === MATERIAL.Water && kindAt(cells, width, height, column + 1, up) === MATERIAL.Water) break;
  }
  return fallen;
}

function airBeside(cells: Uint8Array, width: number, height: number, x: number, y: number) {
  return kindAt(cells, width, height, x - 1, y) === MATERIAL.Empty || kindAt(cells, width, height, x + 1, y) === MATERIAL.Empty
    || kindAt(cells, width, height, x - 2, y) === MATERIAL.Empty || kindAt(cells, width, height, x + 2, y) === MATERIAL.Empty;
}

// Depth is distance to air, up or down, up to the deepest tone. Counting only upward drew a falling
// mass as the bottom of a lake: on a held brush a fifth of the water in the air came out darker than
// any stream should. Now such a mass is pale at both ends and only its core darkens, as a thick
// body of water does. It reads every other row past eight, where the tone barely changes.
// Open air beside the column ends the count, sampled every fourth row: without that, a clump in a
// stream read up to the pool the stream left, and a stream on a pond drew a dark stripe through it.
function waterDepth(cells: Uint8Array, width: number, height: number, x: number, y: number, moon = false) {
  let depth = 1;
  while (depth < WATER_DEPTH_CELLS) {
    const next = depth + (depth < 8 ? 1 : 2);
    const row = y - next + 1;
    const above = kindAt(cells, width, height, x, row);
    if (above !== MATERIAL.Water && !(moon && above === MATERIAL.Moonwater)) break;
    if (next % 4 === 0 && airBeside(cells, width, height, x, row)) break;
    depth = next;
  }
  // Shallow tones are fine in the air, and past ten cells the tone has flattened, so no need to look.
  if (depth < 6) return depth;
  for (let below = 1; below < Math.min(depth, 10); below++) {
    const kind = kindAt(cells, width, height, x, y + below);
    if (kind === MATERIAL.Empty) return below;
    if (kind !== MATERIAL.Water && !(moon && kind === MATERIAL.Moonwater)) break;
  }
  return depth;
}

function fallsInto(cells: Uint8Array, width: number, height: number, x: number, y: number) {
  const above = kindAt(cells, width, height, x, y - 1);
  if (above === MATERIAL.Water) return kindAt(cells, width, height, x, y - 2) === MATERIAL.Water && threadBesideAir(cells, width, height, x, y - 1);
  return above === MATERIAL.Empty && kindAt(cells, width, height, x, y - 2) === MATERIAL.Water;
}

function waterCurrent(out: Rgb, time: number, cells: Uint8Array, width: number, height: number, x: number, y: number, top: boolean, left: boolean, right: boolean) {
  // In the air, or inside a one-wide thread. Reading only "air below" lost every cell of a
  // stream that had caught up with the cell ahead of it. Water above as well, or a one-cell bump
  // on a settled surface would count as a thread. A broad pour is not traced: it falls broken
  // up, and its clumps read as tumbling water without a search along every row.
  const below = kindAt(cells, width, height, x, y + 1);
  if (below === MATERIAL.Empty || (!top && below === MATERIAL.Water && threadBesideAir(cells, width, height, x, y))) {
    // Gravity: the strand pattern runs through the square root of the distance fallen, so strands
    // leave the lip short and slow, then stretch and quicken. Each has a bright head and a fading
    // tail, and the stream takes on air, going whiter, as it drops.
    const fallen = fallDistance(cells, width, height, x, y);
    const drop = Math.min(1, fallen / WATER_WHITE_CELLS);
    const strand = 2.4 * Math.sqrt(fallen + 1) - time / 160 + (hashCell(x >> 3, 0) % 97) / 97;
    const head = strand - Math.floor(strand);
    const aerated = mixRgb(out, [226, 240, 250], 0.06 + 0.64 * drop);
    return head > 0.6 ? mixRgb(aerated, [240, 250, 255], ((head - 0.6) / 0.4) * (0.3 + 0.5 * drop)) : aerated;
  }
  // Foam only under water that is really falling. A one-cell bump is common on a settled
  // surface, so a thread must be two cells tall, or a settled pond would foam for ever.
  if ((left || right) && (fallsInto(cells, width, height, x, y)
    || (top && (fallsInto(cells, width, height, x - 1, y) || fallsInto(cells, width, height, x + 1, y))))) {
    return mixRgb(out, [240, 250, 255], 0.6);
  }
  if (top) {
    const glint = ((x - Math.floor(time / 140)) % 13 + 13) % 13;
    return glint < 2 ? mixRgb(out, [235, 248, 255], glint === 0 ? 0.55 : 0.3) : out;
  }
  const depth = waterDepth(cells, width, height, x, y);
  const deep = depth / WATER_DEPTH_CELLS;
  // The speckle has to go first: over a per-cell palette these bands were not visible at all.
  // It goes further with depth, or the bright palette holds the deep end up.
  const calm = mixRgb(out, WATER_DEPTH_TONE[depth], 0.6 + 0.3 * deep);
  const wobble = Math.sin(y * 0.7 + x * 0.15 + time * 0.0018) * 1.6;
  const band = (Math.floor((x + y * 0.5 + wobble + time / 220) / 3) % 4 + 4) % 4;
  // Light fades with depth as well, so the current dims toward the bottom and never leaves it.
  const light = 1 - 0.65 * deep;
  if (band === 0) return mixRgb(calm, [160, 212, 252], 0.3 * light);
  return band === 2 ? mixRgb(calm, [24, 60, 120], 0.22 * light) : calm;
}

// Moonwater's body, water's depth in its own hue. The bands run slower than water's and the other
// way, so the two read apart in one pool. In the air and at the surface it keeps its crescents.
function moonwaterCurrent(out: Rgb, time: number, cells: Uint8Array, width: number, height: number, x: number, y: number, top: boolean) {
  if (top || kindAt(cells, width, height, x, y + 1) === MATERIAL.Empty) return out;
  const depth = waterDepth(cells, width, height, x, y, true);
  const deep = depth / WATER_DEPTH_CELLS;
  const calm = mixRgb(out, MOONWATER_DEPTH_TONE[depth], 0.6 + 0.3 * deep);
  const wobble = Math.sin(y * 0.7 - x * 0.15 + time * 0.0011) * 1.6;
  const band = (Math.floor((x - y * 0.5 + wobble - time / 380) / 3) % 4 + 4) % 4;
  const light = 1 - 0.65 * deep;
  if (band === 0) return mixRgb(calm, [222, 214, 255], 0.3 * light);
  return band === 2 ? mixRgb(calm, [46, 28, 118], 0.22 * light) : calm;
}

// Oil cells in this cell's column, up to one past thin: a slick lying on water or ground is one
// or two cells, and only a pool goes further.
function oilThickness(cells: Uint8Array, width: number, height: number, x: number, y: number) {
  let thick = 1;
  while (thick <= OIL_THIN_CELLS && kindAt(cells, width, height, x, y + thick) === MATERIAL.Oil) thick++;
  return thick;
}

// Long lazy swirls, not cell noise: a film's thickness changes slowly across a slick. The two
// waves drift against each other so the colours slide and fold rather than scroll.
function oilFilm(x: number, y: number, time: number) {
  const swirl = Math.sin(x * 0.11 + time * 0.00035) + 0.6 * Math.sin(x * 0.037 - time * 0.00021 + 1.3);
  const phase = (x * 0.05 + y * 0.2 + swirl * 1.3) % OIL_FILM.length;
  return OIL_FILM[Math.floor(phase + OIL_FILM.length) % OIL_FILM.length];
}

function liquidColor({ kind, color, variant, energy, flags, time, cells, width, height, x, y }: ShapeContext) {
  const top = !sameLiquid(cells, width, height, x, y - 1, kind);
  const left = sameLiquid(cells, width, height, x - 1, y, kind);
  const right = sameLiquid(cells, width, height, x + 1, y, kind);
  const bottom = sameLiquid(cells, width, height, x, y + 1, kind);
  const hash = hashCell(x, y, variant);
  const ripple = (x + y * 2 + Math.floor(time * 0.012) + hash) % 17 === 0;
  const heatContact = contactInfo(cells, width, height, x, y, HOT_LIGHT_KINDS);
  const lifeContact = contactInfo(cells, width, height, x, y, LIFE_KINDS);
  const earthContact = contactInfo(cells, width, height, x, y, EARTH_CONTACT_KINDS);
  const oilContact = contactInfo(cells, width, height, x, y, OIL_KINDS);
  let out = color;
  const sooty = kind === MATERIAL.Water && hasNearbyKind(cells, width, height, x, y, EMBER_KINDS);
  if (sooty) {
    // Charcoal ink: water running over char picks up a sooty murk.
    out = mixRgb(out, [31, 29, 27], 0.32);
  }
  if (kind === MATERIAL.Oil && top) {
    // Iridescent slick: real oil films split light into faint green-violet-blue bands.
    const phase = (x * 2 + y + Math.floor(time * 0.006)) % 9;
    const sheen: Rgb = phase < 3 ? [96, 122, 90] : phase < 6 ? [110, 92, 128] : [80, 108, 130];
    out = mixRgb(out, sheen, 0.35);
    if ((hash + phase) % 7 === 0) out = mixRgb(out, [150, 160, 172], 0.3);
  }
  if (kind === MATERIAL.Water && energy > 120) {
    // Water's energy is temperature: simmering water warms and bubbles, boiling water churns.
    const rolling = energy > 190;
    out = mixRgb(out, [186, 170, 158], 0.1 + (energy / 255) * 0.1);
    const bubble = (x * 7 + y * 13 + Math.floor(time * 0.02) + hash) % (rolling ? 4 : 9) === 0;
    if (bubble) out = mixRgb(out, [240, 252, 255], rolling ? 0.66 : 0.5);
  }

  if (kind === MATERIAL.Oil) {
    const nearHeat = heatContact.count > 0;
    const frozen = Boolean(flags & CELL_FLAG.Frozen);
    const sheen = top || ((left || right) && (hash % 13 === 0 || ripple));
    out = mixRgb(out, [8, 13, 12], 0.18);
    if (top) out = mixRgb(out, [73, 88, 62], 0.3);
    if (!bottom) out = mixRgb(out, [3, 7, 7], 0.48);
    if (sheen) out = mixRgb(out, nearHeat ? [218, 132, 78] : [166, 158, 93], nearHeat ? 0.36 : 0.34);
    if (hash % 17 === 0 && (top || left || right)) out = mixRgb(out, [214, 192, 116], 0.24);
    const onDarkGround = top && !bottom && !nearHeat && DARK_GROUND_KINDS.has(kindAt(cells, width, height, x, y + 1));
    if (top) {
      // Not on dark ground: gold and rose sit too close to soil's browns, and the slick that
      // smothers a garden has to stay the one you can see.
      if (!nearHeat && !onDarkGround) out = mixRgb(out, oilFilm(x, y, time), oilThickness(cells, width, height, x, y) <= OIL_THIN_CELLS ? 0.62 : 0.3);
    } else {
      const under = kindAt(cells, width, height, x, y - 2) !== MATERIAL.Oil ? 0 : kindAt(cells, width, height, x, y - 3) !== MATERIAL.Oil ? 1 : 2;
      out = mixRgb(out, OIL_BODY[under], 0.7);
    }
    if (nearHeat) out = mixRgb(out, heatContact.top ? [240, 158, 82] : [95, 49, 30], heatContact.top ? 0.42 : 0.28);
    if (lifeContact.count > 0) out = mixRgb(out, [19, 24, 18], lifeContact.bottom ? 0.38 : 0.24);
    // A thin slick on soil shows its film, as a real one does on wet asphalt. Poured oil rests one
    // cell deep, and that sheet sat within the 45 floor of the soil under it on most cells: the
    // slick that smothers a garden was the one slick you could not see. Only a cell that is both
    // the surface and lying on the ground takes it, so a deeper pool on soil looks as it did.
    if (onDarkGround) out = mixRgb(out, [70, 150, 170], 0.55);
    if (frozen) out = mixRgb(out, [158, 190, 190], 0.44);
    if (flags & CELL_FLAG.Cosmic) {
      // Stardust's sheen: a rainbow film over the WHOLE slick, not the faint green-violet
      // banding every slick's top shows, drifting slowly and glinting. Last, so the heat, life
      // and frost tints above cannot wash it out: under them it fell to 30 from plain oil.
      const band = Math.floor((x + y * 2 + Math.floor(time * 0.008)) / 2) % STARDUST_SHEEN.length;
      out = mixRgb(out, STARDUST_SHEEN[band], top ? 0.78 : 0.68);
      if ((hash + Math.floor(time * 0.02)) % 7 === 0) out = mixRgb(out, [255, 255, 240], 0.55);
    }
    return out;
  }

  if (left || right) out = mixRgb(out, kind === MATERIAL.Moonwater ? [126, 164, 244] : [72, 148, 218], kind === MATERIAL.Moonwater ? 0.28 : 0.2);
  if (top) out = mixRgb(out, kind === MATERIAL.Moonwater ? [238, 250, 255] : [166, 226, 255], kind === MATERIAL.Moonwater ? 0.54 : 0.44);
  if (!bottom) out = mixRgb(out, [24, 58, 106], kind === MATERIAL.Moonwater ? 0.1 : 0.2);
  if (!left || !right) out = mixRgb(out, [20, 56, 96], kind === MATERIAL.Moonwater ? 0.08 : 0.12);
  // Hot and sooty water keep their own cues: the calm would wash out the bubbles and the murk.
  const flowing = kind === MATERIAL.Water && energy <= 120 && !sooty;
  if (flowing) out = waterCurrent(out, time, cells, width, height, x, y, top, left, right);
  if (kind === MATERIAL.Moonwater) out = moonwaterCurrent(out, time, cells, width, height, x, y, top);
  if (heatContact.count > 0) {
    out = mixRgb(out, [226, 245, 255], kind === MATERIAL.Moonwater ? 0.34 : 0.28);
    if (top || heatContact.top) out = mixRgb(out, [255, 255, 255], 0.18);
  }
  if (kind === MATERIAL.Water) {
    if (earthContact.count > 0) {
      out = mixRgb(out, [76, 116, 120], earthContact.bottom ? 0.22 : 0.14);
      if ((top || ripple) && hash % 5 === 0) out = mixRgb(out, [139, 183, 185], 0.18);
    }
    if (lifeContact.count > 0) out = mixRgb(out, [89, 151, 128], lifeContact.bottom ? 0.18 : 0.12);
    if (oilContact.count > 0) {
      out = mixRgb(out, [68, 76, 62], oilContact.top ? 0.36 : 0.24);
      if (top || ripple || hash % 11 === 0) out = mixRgb(out, [156, 171, 136], 0.28);
    }
  }
  if (!flowing && (left || right) && (ripple || hash % 29 === 0)) out = adjustRgb(out, 24 + Math.sin(time * 0.005 + variant) * 10);
  if (kind === MATERIAL.Moonwater) {
    const moonPulse = (Math.sin(time * 0.006 + hash * 0.0004) + 1) * 0.5;
    const crescent = (top && (x + hash) % 5 <= 1) || (!left && y % 3 === 0) || (!right && y % 4 === 0);
    out = mixRgb(out, [141, 143, 255], 0.12);
    if (crescent) out = mixRgb(out, [250, 243, 255], 0.56 + moonPulse * 0.16);
    if (hash % 19 === 0) out = mixRgb(out, [229, 203, 255], 0.56);
    if (lifeContact.count > 0) out = mixRgb(out, [180, 255, 207], lifeContact.top ? 0.32 : 0.24);
    if (oilContact.count > 0) {
      out = mixRgb(out, [216, 199, 255], 0.34);
      if (top || hash % 7 === 0) out = mixRgb(out, [255, 242, 191], 0.24);
    }
  }
  return out;
}

function growthColor({ kind, color, variant, age, energy, flags, time, cells, width, height, x, y }: ShapeContext) {
  const hash = hashCell(x, y, variant);
  const edge = edgeInfo(cells, width, height, x, y, kind);
  const moonFed = hasNearbyKind(cells, width, height, x, y, MOONWATER_KINDS);
  const starFed = hasNearbyKind(cells, width, height, x, y, STARDUST_KINDS);
  const cosmic = moonFed || starFed || Boolean(flags & CELL_FLAG.Cosmic);
  const damp = cosmic || Boolean(flags & CELL_FLAG.Wet) || energy > 70 || hasNearbyKind(cells, width, height, x, y, WATER_KINDS);
  const oilContact = contactInfo(cells, width, height, x, y, OIL_KINDS);
  const heatContact = contactInfo(cells, width, height, x, y, HOT_LIGHT_KINDS);
  const frozen = Boolean(flags & CELL_FLAG.Frozen);
  const scorched = Boolean(flags & CELL_FLAG.Scorched);
  let out = color;

  if (kind === MATERIAL.Moss) {
    const localX = (x + (hash & 1)) & 3;
    const localY = (y + ((hash >> 2) & 1)) & 3;
    const leafy = localY === 0 || localX === 1 || hash % 7 === 0 || age > 90;
    if (edge.top || edge.left || leafy) out = mixRgb(out, damp ? [153, 230, 108] : [124, 187, 78], leafy ? 0.44 : 0.34);
    if (edge.bottom || localY === 3 || hash % 9 === 0) out = mixRgb(out, [21, 68, 36], 0.38);
    if (hash % 13 === 0) out = mixRgb(out, [214, 235, 112], 0.38);
    if (damp) {
      out = mixRgb(out, [102, 180, 83], 0.22);
      if (edge.top || hash % 11 === 0) out = mixRgb(out, [207, 241, 153], 0.38);
    }
    if (Boolean(flags & CELL_FLAG.Wet) && energy > 150) {
      // Deeply hydrated moss reads vividly lush, so a generous watering shows at a glance.
      out = mixRgb(out, [96, 214, 118], 0.28);
    }
    // Real moss is a cushion: green tips catching the light on top, and under them the old
    // stems that hold it up, dark and olive. The top cell takes its cushion's shape, lit at
    // the crown and shadowed in the dip between two cushions; a cell under that is in the
    // cushion's shade, and anything deeper is the old growth.
    const depth = coverAbove(cells, width, height, x, y, 3);
    const cushion = MOSS_CUSHION[x & 255];
    if (depth === 0) {
      if (cushion > 0) out = mixRgb(out, damp ? [196, 246, 138] : [170, 214, 98], cushion === 2 ? 0.3 : 0.16);
      else if (cushion < 0) out = mixRgb(out, [28, 66, 34], 0.34);
    } else if (depth === 1) {
      out = mixRgb(out, [36, 84, 40], cushion < 0 ? 0.38 : 0.18);
    } else {
      out = mixRgb(out, [52, 62, 32], depth === 2 ? 0.42 : 0.6);
    }
    if (Boolean(flags & CELL_FLAG.Wet) && energy > 110 && (hash % 4 === 0 || (edge.top && hash % 3 === 0))) {
      out = mixRgb(out, [222, 248, 255], 0.55);
    }
    if (cosmic) {
      out = mixRgb(out, [143, 238, 177], moonFed ? 0.34 : 0.22);
      if (edge.top && hash % 3 !== 2) out = mixRgb(out, [196, 255, 219], 0.4);
    }
    if (edge.top && age > 150 && damp && hash % 5 === 0) {
      // Mature damp moss raises tiny sporophyte tufts, like the real plant.
      out = mixRgb(out, [186, 224, 120], 0.5);
    }
    if (edge.top && age > 120 && hash % 31 === 0) {
      // Idle life: a firefly blink over old moss. Rare cells, short duty cycle, so a
      // settled carpet twinkles once in a while rather than strobing.
      const blink = Math.sin(time * 0.0018 + hash * 2.7);
      if (blink > 0.88) out = mixRgb(out, [228, 255, 158], (blink - 0.88) * 6);
    }
    if (oilContact.count > 0) {
      out = mixRgb(out, [32, 42, 27], oilContact.top ? 0.42 : 0.28);
      if (edge.top || hash % 4 === 0) out = mixRgb(out, [86, 88, 47], 0.24);
    }
    if (heatContact.count > 0) out = mixRgb(out, [116, 68, 43], heatContact.top ? 0.34 : 0.22);
    if (scorched) out = mixRgb(out, [48, 39, 28], 0.58);
    if (frozen) {
      out = mixRgb(out, [176, 224, 232], 0.6);
      if (edge.top || localY === 0) out = mixRgb(out, [239, 252, 255], 0.34);
    }
    return out;
  }

  if (flags & MUSHROOM_FRUIT) return mushroomColor(variant, age, flags, cells, width, height, x, y);
  const seedContact = contactInfo(cells, width, height, x, y, [MATERIAL.Seed]);
  const mossContact = contactInfo(cells, width, height, x, y, [MATERIAL.Moss]);
  const woodContact = contactInfo(cells, width, height, x, y, [MATERIAL.Wood]);
  const soilContact = contactInfo(cells, width, height, x, y, [MATERIAL.Soil]);
  const rottingSeed = seedContact.count > 0;
  const digestingWood = woodContact.count > 0;
  const overtakingMoss = mossContact.count > 0;
  const soilDecomposer = soilContact.count > 0;
  // The mat is mycelium: a skin on top in the colour of what it is eating, the strongest mark
  // it has, over dark matter threaded with pale hyphae (`MYCELIUM`). The mushrooms it pushes up
  // are drawn by `mushroomColor`.
  const depth = coverAbove(cells, width, height, x, y, 1);
  const thread = MYCELIUM[tileIndex(x, y)] !== 0;
  const cap = depth === 0;
  const gill = false;
  const spore = hash % 23 === 0 || (age > 80 && hash % 17 === 0);

  // The palette runs from plum to pale pink cell by cell, a grain loud enough to drown any
  // shape drawn over it, so most of it is evened out first and the shapes carry the texture.
  out = mixRgb(out, [168, 92, 150], 0.55);
  if (cosmic) out = mixRgb(out, moonFed ? [158, 153, 255] : [190, 147, 255], 0.22);
  if (soilDecomposer) out = mixRgb(out, [176, 126, 103], 0.2);
  if (digestingWood) out = mixRgb(out, [196, 139, 82], 0.3);
  if (overtakingMoss) out = mixRgb(out, [132, 158, 96], 0.26);
  if (rottingSeed) out = mixRgb(out, [161, 67, 117], 0.34);
  if (oilContact.count > 0) {
    out = mixRgb(out, [42, 42, 31], oilContact.top ? 0.42 : 0.28);
    if (cap || hash % 5 === 0) out = mixRgb(out, [99, 90, 49], 0.22);
  }
  if (heatContact.count > 0) out = mixRgb(out, [111, 62, 50], heatContact.top ? 0.32 : 0.22);

  const capColor: Rgb = rottingSeed
    ? [216, 91, 151]
    : cosmic
      ? moonFed
        ? [158, 168, 255]
        : [198, 143, 255]
      : digestingWood
        ? [223, 160, 93]
        : overtakingMoss
          ? [181, 190, 104]
          : soilDecomposer
            ? [202, 143, 118]
            : [230, 164, 224];
  const gillColor: Rgb = rottingSeed
    ? [255, 181, 211]
    : cosmic
      ? [226, 215, 255]
      : digestingWood
        ? [252, 214, 159]
        : overtakingMoss
          ? [227, 232, 151]
          : [254, 218, 244];
  const sporeColor: Rgb = rottingSeed
    ? [255, 194, 220]
    : cosmic
      ? [235, 224, 255]
      : digestingWood
        ? [255, 226, 178]
        : overtakingMoss
          ? [229, 240, 173]
          : [250, 229, 239];

  const shade: Rgb = rottingSeed ? [86, 33, 65] : digestingWood ? [98, 58, 42] : [83, 45, 104];
  if (cap) {
    out = mixRgb(out, capColor, 0.6);
  } else {
    out = mixRgb(out, shade, 0.6);
    if (thread) out = mixRgb(out, gillColor, 0.46);
  }
  // Spores fleck the skin. In the mat they were a per-cell sparkle that hid the threads.
  if (spore && cap) out = mixRgb(out, sporeColor, 0.72);
  if (damp) out = mixRgb(out, cosmic ? [195, 190, 255] : [168, 216, 190], cosmic ? 0.36 : 0.22);
  if (flags & CELL_FLAG.Cosmic) {
    // The stored charge, as opposed to standing near something cosmic. Proximity already
    // drives every cosmic palette above, so a fungus that actually absorbed the charge
    // used to look identical to its merely-adjacent neighbour (measured delta 48). This
    // sits AFTER the cap/gill/spore painting on purpose — an earlier draft ran before it
    // and the 0.6-0.72 role mixes simply painted the charge back out. The charged one is
    // the one that sows fairy rings; it reads lit from within, with star-flecks.
    out = mixRgb(out, [150, 112, 244], 0.34);
    if (hash % 4 === 0) out = mixRgb(out, [240, 231, 255], 0.6);
  }
  if (age > 110 && !damp) out = mixRgb(out, [93, 68, 84], 0.24);
  if (scorched) {
    out = mixRgb(out, [50, 34, 38], 0.58);
    if (cap || hash % 7 === 0) out = mixRgb(out, [24, 20, 22], 0.26);
  }
  if (frozen) {
    out = mixRgb(out, [188, 222, 240], 0.5);
    if (cap || gill) out = mixRgb(out, [238, 251, 255], 0.22);
  }
  return out;
}

// Mushrooms (the owner's pick, 2026-12-15, from a mock of six on a fungus mat). The sim grows
// each one's cells (MUSHROOM_SHAPES in sim/src/lib.rs, written from these grids by
// .tmp/mushrooms/gen.py) and `renderer:probe` holds the two together. The base is the centre of
// the bottom row, the stalk's bottom cell; a design is the mushroom's variant. Letters: L lit cap,
// C cap, D shaded cap, S spot, U underside, G gill or rib, K ink drip, T stalk, t stalk shade,
// R ring. Original designs after real species; the reference art is never shipped.
export const MUSHROOM_ART: ReadonlyArray<{ name: string; rows: readonly string[]; tones: Readonly<Record<string, Rgb>> }> = [
  { name: "fly agaric", tones: { L: [236, 96, 80], C: [204, 46, 42], D: [146, 28, 34], S: [246, 236, 226], U: [238, 214, 168], G: [204, 172, 126], T: [236, 230, 218], t: [192, 182, 168], R: [252, 246, 238] },
    rows: ["....CCC....", "..CCSLLCC..", ".CCLLCCSCC.", "CSCCCCCCSCD", "CCCCSCCCCDD", ".UUGUUUGUU.", "....TTt....", "...RRRRR...", "....TTt....", "...TTTtt..."] },
  { name: "penny bun", tones: { L: [184, 128, 80], C: [142, 88, 52], D: [96, 56, 34], U: [218, 200, 144], T: [228, 216, 186], t: [186, 170, 138] },
    rows: ["..LLCCC..", ".LLLCCCD.", "LLCCCCCDD", "CCCCCCDDD", ".UUUUUUU.", "..TTTTt..", "..TTTTt..", ".TTTTTtt."] },
  { name: "inky cap", tones: { L: [246, 244, 238], C: [206, 206, 214], D: [122, 124, 142], G: [86, 88, 106], K: [18, 18, 26], T: [238, 238, 240], t: [198, 198, 206] },
    rows: ["..LLC..", ".LLCCD.", ".LCCCD.", "LLCCCDD", "LCCCCDD", "GDGDGDG", "K.KTK.K", "K.TTt.K", "..TTt.."] },
  { name: "lilac parasol", tones: { L: [248, 200, 238], C: [214, 140, 206], D: [158, 90, 158], G: [184, 108, 174], U: [116, 60, 116], T: [204, 156, 194], t: [160, 112, 152] },
    rows: ["....LLC....", "..CLLLCCC..", ".CGCLCCGCD.", "CGCCGCGCCGD", "UUUUUUUUUUU", ".....T.....", ".....T.....", ".....Tt....", "....TTTt..."] },
  { name: "chanterelle", tones: { L: [255, 214, 98], C: [240, 168, 40], D: [198, 118, 24], G: [214, 132, 26], T: [236, 160, 38], t: [196, 120, 26] },
    rows: ["CL.....LC", "CLLCCCLLC", ".CLLLLLD.", "..GCGCG..", "...GCG...", "...CGC...", "...TTt...", "...TTt..."] },
  { name: "blue cone", tones: { L: [126, 214, 255], C: [58, 150, 232], D: [30, 90, 170], U: [24, 58, 118], T: [44, 76, 88] },
    rows: ["....L....", "...LLC...", "..LLCCD..", ".LLCCCDD.", "LLCCCCDDD", ".UUUUUUU.", "....T....", "....T....", "....T...."] },
];
// Each design as offsets from its base, with the tone at each.
export const MUSHROOM_CELLS = MUSHROOM_ART.map(({ rows, tones }) => {
  const bx = rows[0].length >> 1, by = rows.length - 1;
  const cells: { dx: number; dy: number; tone: Rgb }[] = [];
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== ".") cells.push({ dx: x - bx, dy: y - by, tone: tones[ch] }); }));
  return cells;
});
// The flags a mushroom cell carries, for harnesses that stand one up.
export const MUSHROOM_FRUIT_FLAG = MUSHROOM_FRUIT;
export const MUSHROOM_BASE_FLAG = MUSHROOM_BASE;
// Exported for renderer:probe, which sweeps a mushroom across the age it starts to rot at.
export const MUSHROOM_LIFE_AGE = 1800;
// The sim's MUSHROOM_LIFE: past it a mushroom is rotting, and browns until it goes.
const MUSHROOM_LIFE = MUSHROOM_LIFE_AGE;
const MUSHROOM_ROT: Rgb = [88, 66, 48];

function mushroomColor(variant: number, age: number, flags: number, cells: Uint8Array, width: number, height: number, x: number, y: number): Rgb {
  const design = MUSHROOM_CELLS[variant % MUSHROOM_CELLS.length];
  let tone: Rgb | undefined;
  let baseAge = age;
  if (flags & MUSHROOM_BASE) {
    tone = design.find((c) => c.dx === 0 && c.dy === 0)?.tone;
  } else {
    for (const c of design) {
      if (c.dx === 0 && c.dy === 0) continue;
      const bx = x - c.dx, by = y - c.dy;
      if (bx < 0 || by < 0 || bx >= width || by >= height) continue;
      const at = (by * width + bx) * CELL_STRIDE;
      const baseFlags = readU16(cells, at + 6);
      if (cells[at] === MATERIAL.Fungus && (baseFlags & (MUSHROOM_FRUIT | MUSHROOM_BASE)) === (MUSHROOM_FRUIT | MUSHROOM_BASE) && cells[at + 1] === variant) {
        tone = c.tone;
        baseAge = readU16(cells, at + 2);
        break;
      }
    }
  }
  // A cell whose base has gone is crumbling.
  let out: Rgb = tone ?? mixRgb(design[0].tone, MUSHROOM_ROT, 0.62);
  // Browning ramps up from nothing, so a whole mushroom never changes colour on one tick.
  if (baseAge > MUSHROOM_LIFE) out = mixRgb(out, MUSHROOM_ROT, Math.min(0.5, (baseAge - MUSHROOM_LIFE) / 400));
  // Wet, a mushroom darkens, the way a cap does in rain.
  if (flags & CELL_FLAG.Wet) out = [Math.round(out[0] * 0.74), Math.round(out[1] * 0.74), Math.round(out[2] * 0.74)];
  if (flags & CELL_FLAG.Scorched) out = mixRgb(out, [44, 30, 26], 0.6);
  if (flags & CELL_FLAG.Frozen) out = mixRgb(out, [196, 228, 240], 0.5);
  return out;
}

function woodColor({ variant, energy, flags, cells, width, height, x, y }: ShapeContext) {
  const hash = hashCell(x >> 1, y, variant);
  const edge = edgeInfo(cells, width, height, x, y, MATERIAL.Wood);
  const tile = tileIndex(x, y);
  const ring = WOOD_MARK[tile] !== 0;
  const heatContact = contactInfo(cells, width, height, x, y, HOT_LIGHT_KINDS);
  const dampContact = contactInfo(cells, width, height, x, y, COOL_LIQUID_KINDS);
  const plantContact = contactInfo(cells, width, height, x, y, PLANT_KINDS);
  const charred = heatContact.count > 0;
  const damp = dampContact.count > 0 || Boolean(flags & CELL_FLAG.Wet) || energy > 30;
  const scorched = Boolean(flags & CELL_FLAG.Scorched);
  const frozen = Boolean(flags & CELL_FLAG.Frozen);
  const cosmic = Boolean(flags & CELL_FLAG.Cosmic);
  const endGrain = edge.left || edge.right;
  let out = adjustRgb(WOOD_FACE, WOOD_TONE[tile] + (hash % 3) * 2 - 2);
  if (WOOD_MARK[tile] === GRAIN_LINE) out = mixRgb(out, [57, 31, 20], 0.46);
  else if (WOOD_MARK[tile] === GRAIN_KNOT) out = mixRgb(out, [38, 21, 15], 0.72);
  if (edge.top || edge.left) out = mixRgb(out, [175, 119, 71], 0.2);
  if (edge.right || edge.bottom) out = mixRgb(out, [55, 31, 20], 0.2);
  if (endGrain && ((y + hash) & 3) === 0) out = mixRgb(out, [196, 140, 83], 0.22);
  if (charred || scorched) {
    out = mixRgb(out, heatContact.top || scorched ? [42, 23, 18] : [63, 34, 24], heatContact.top || scorched ? 0.54 : 0.4);
    if (ring || hash % 9 === 0) out = mixRgb(out, [16, 12, 11], 0.36);
    if (edge.top && hash % 5 === 0) out = mixRgb(out, [101, 51, 32], 0.2);
  }
  if (damp) {
    out = mixRgb(out, [66, 60, 47], dampContact.bottom ? 0.32 : 0.24);
    if (edge.bottom || dampContact.top) out = mixRgb(out, [86, 108, 83], 0.24);
    if (edge.top || endGrain) out = mixRgb(out, [112, 132, 104], 0.16);
  }
  if (plantContact.count > 0 && hash % 5 === 0) out = mixRgb(out, [74, 113, 64], 0.28);
  if (cosmic) {
    out = mixRgb(out, [116, 138, 201], 0.28);
    if (hash % 19 === 0) out = mixRgb(out, [182, 189, 255], 0.34);
    if (ring && hash % 5 === 0) out = mixRgb(out, [221, 212, 255], 0.24);
  }
  if (frozen) {
    out = mixRgb(out, [166, 205, 216], 0.48);
    if (edge.top || endGrain) out = mixRgb(out, [228, 248, 255], 0.3);
    out = frostFerns(out, hash, x, y);
  }
  return out;
}

function stardustColor({ color, variant, age, time, cells, width, height, x, y }: ShapeContext) {
  const hash = hashCell(x, y, variant);
  const twinkle = (Math.sin(time * 0.02 + age * 0.2 + hash * 0.0002) + 1) * 0.5;
  const moonContact = hasNearbyKind(cells, width, height, x, y, MOONWATER_KINDS);
  let out = mixRgb(color, hash % 3 === 0 ? [186, 214, 255] : [255, 224, 140], 0.32 + twinkle * 0.28);
  if (moonContact) out = mixRgb(out, [236, 222, 255], 0.34);
  if (hash % 9 === 0) out = [255, 240, 180];
  return adjustRgb(out, twinkle * 22);
}
