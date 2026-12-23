export const CRUST = { mode: 0 };
const CRUST_LIFE = [0, 36, 170, 170];
export const freshCrust = (kind: number, flags: number, age: number) =>
  CRUST.mode > 0 && kind === MATERIAL.Stone && (flags & CELL_FLAG.Scorched) !== 0 && age < CRUST_LIFE[CRUST.mode];
// Light given off, 0-1, from what every cell knows of itself.
export function crustWarmth(age: number) {
  const life = CRUST_LIFE[CRUST.mode];
  if (!life || age >= life) return 0;
  const left = 1 - age / life;
  if (CRUST.mode === 3) return 0.4 * Math.min(1, age / 8) * left * left;
  return CRUST.mode === 1 ? 0.8 * left * left : 0.75 * left ** 4;
}
const CRUST_AROUND = [[0, -3], [0, 3], [-3, 0], [3, 0], [-2, -2], [2, -2], [-2, 2], [2, 2], [-5, 0], [5, 0], [0, -6], [0, 6]] as const;
// How deep in the new rock this cell is, 0-1. Sinking rock is a sieve, one row stone and one row water, so either of two rows counts.
function crustDepth(cells: Uint8Array, width: number, height: number, x: number, y: number) {
  let found = 0;
  for (const [dx, dy] of CRUST_AROUND) for (let row = 0; row < 2; row++) {
    const nx = x + dx, ny = y + dy + row;
    if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
    const at = (ny * width + nx) * 8;
    if (cells[at] === MATERIAL.Lava || (cells[at] === MATERIAL.Stone && cells[at + 2] + (cells[at + 3] << 8) < 200)) { found++; break; }
  }
  return found / CRUST_AROUND.length;
}
const JAG = [0, 1, 1, 2, 1, 1, 0, 0];
// Soot marks a stone just painted over a fire the same way, so new rock is known by what made it: water, steam or lava close by.
function quenchedHere(cells: Uint8Array, width: number, height: number, x: number, y: number) {
  for (const [dx, dy] of CRUST_AROUND) for (let row = 0; row < 2; row++) {
    const nx = x + dx, ny = y + dy + row;
    if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
    const kind = cells[(ny * width + nx) * 8];
    if (kind === MATERIAL.Water || kind === MATERIAL.Moonwater || kind === MATERIAL.Steam || kind === MATERIAL.Lava) return true;
  }
  return false;
}
// Splits run up and down, because rock sinks straight down and a split in its column goes with it.
function splitAt(x: number, y: number) {
  const jag = JAG[(y >> 1) & 7];
  const at = x + jag, plate = Math.floor(at / 8), seam = 2 + hashCell(plate, 4, 9) % 4;
  return { off: Math.abs(at - plate * 8 - seam), plate };
}
function crustColor(cold: Rgb, variant: number, age: number, time: number, cells: Uint8Array, width: number, height: number, x: number, y: number): Rgb {
  if (!quenchedHere(cells, width, height, x, y)) return cold;
  const hash = hashCell(x, variant, 5);
  if (CRUST.mode === 1) {
    const left = Math.max(0, 1 - age / (22 + hash % 14));
    return mixRgb(cold, heatColor(0.22 + left * 0.55), Math.min(1, left * 1.7));
  }
  const { off, plate } = splitAt(x, y);
  if (CRUST.mode === 2) {
    const depth = crustDepth(cells, width, height, x, y);
    const life = 14 + depth * 62 + (off === 0 ? 84 : 0) + hash % 8;
    const left = Math.max(0, 1 - age / life);
    const breath = Math.sin(time * 0.004 + x * 0.4 + y * 0.25) * 0.05;
    return mixRgb(cold, heatColor(0.2 + left * 0.56 + (off === 0 ? 0.06 : 0) + breath), Math.min(1, left * 2.2));
  }
  const skin = mixRgb(cold, [20, 22, 32], 0.8 * Math.max(0, 1 - age / 170));
  const opens = 5 + hashCell(plate, 6, 11) % 26;
  if (age < opens || off > 1) return skin;
  const since = age - opens, flare = Math.min(1, (since + 1) / 3) * Math.max(0, 1 - since / 125);
  // The split is widest as it opens and closes to a line.
  if (off === 1) { const near = Math.max(0, 1 - since / 60); return mixRgb(skin, heatColor(0.3 + near * 0.34), Math.min(1, near * 1.6)); }
  return mixRgb(skin, heatColor(0.22 + flare * 0.72), Math.min(1, flare * 2.6));
}
