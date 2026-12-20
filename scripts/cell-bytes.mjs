// A harness's view of the engines' cell buffer: 8 bytes a cell, laid out as kind, variant,
// age (u16 little-endian), energy (u16) and flags (u16).
export const CELL_STRIDE = 8;

export function writeU16(cells, offset, value) {
  cells[offset] = value & 255;
  cells[offset + 1] = (value >> 8) & 255;
}

export function readU16(cells, offset) {
  return cells[offset] | (cells[offset + 1] << 8);
}

export function setCell(cells, width, x, y, kind, { age = 0, energy = 0, flags = 0 } = {}) {
  const offset = (y * width + x) * CELL_STRIDE;
  cells[offset] = kind;
  cells[offset + 1] = 0;
  writeU16(cells, offset + 2, age);
  writeU16(cells, offset + 4, energy);
  writeU16(cells, offset + 6, flags);
}

export function kindAt(cells, width, x, y) {
  return cells[(y * width + x) * CELL_STRIDE];
}
