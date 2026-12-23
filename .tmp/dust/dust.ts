import { CELL_FLAG, CELL_STRIDE, MATERIAL } from "../materials";
import { kindAt, readU16 } from "./cells";
import type { Rgb } from "./color";
import { hashCell } from "./hash";

// MOCK. 0 today, 1 soft puff, 2 rolls along the ground, 3 a splash of grit.
export const DUST = { mode: 0 };
type Puff = { x: number; y: number; born: number; rgb: Rgb; seed: number; wet: boolean };
export type PaintDust = (x: number, y: number, color: Rgb, opacity: number) => void;
const PALE: Partial<Record<number, Rgb>> = {
  [MATERIAL.Soil]: [168, 134, 104], [MATERIAL.Sand]: [226, 200, 146], [MATERIAL.Stone]: [158, 160, 170], [MATERIAL.Wall]: [176, 172, 172],
  [MATERIAL.Moss]: [138, 146, 104], [MATERIAL.Fungus]: [190, 150, 170], [MATERIAL.Wood]: [180, 142, 106], [MATERIAL.Ember]: [112, 104, 106], [MATERIAL.Ice]: [206, 230, 244],
  [MATERIAL.Glass]: [214, 206, 176], [MATERIAL.Seed]: [168, 134, 104]
};
const LOOSE = new Set<number>([MATERIAL.Empty, MATERIAL.Stardust, MATERIAL.Smoke, MATERIAL.Steam, MATERIAL.Spark, MATERIAL.Fire, MATERIAL.Meteor, MATERIAL.Pollen]);
const LIFE = [0, 32, 38, 26];
let puffs: Puff[] = [];
let falling: number[] = [];
let at = -1;

export function noteLandings(cells: Uint8Array, width: number, height: number, tick: number) {
  if (tick === at) return;
  if (tick < at || tick > at + 3) { puffs = []; falling = []; }
  at = tick;
  puffs = puffs.filter((p) => tick - p.born < LIFE[DUST.mode]);
  for (const i of falling) {
    const kind = cells[i * CELL_STRIDE];
    if ((kind !== MATERIAL.Stone && kind !== MATERIAL.Stardust) || readU16(cells, i * CELL_STRIDE + 2) > 1) continue;
    const x = i % width, y = Math.floor(i / width);
    let gy = y + 1;
    while (gy <= y + 4 && gy < height && LOOSE.has(cells[(gy * width + x) * CELL_STRIDE])) gy++;
    if (gy > y + 4 || gy >= height) continue;
    // A pebble its own shower left is not the ground: look under it.
    for (let d = gy; d < Math.min(height, gy + 3); d++) {
      const o = (d * width + x) * CELL_STRIDE;
      if (cells[o] === MATERIAL.Stone && readU16(cells, o + 2) < 200) continue;
      if (!LOOSE.has(cells[o])) gy = d;
      break;
    }
    const g = (gy * width + x) * CELL_STRIDE, rgb = PALE[cells[g]];
    if (rgb) puffs.push({ x, y: y, born: tick, rgb, seed: (i * 31 + tick * 7) & 1023, wet: (readU16(cells, g + 6) & CELL_FLAG.Wet) !== 0 });
  }
  falling = [];
  for (let i = 0; i < width * height; i++) if (cells[i * CELL_STRIDE] === MATERIAL.Meteor) falling.push(i);
}

const shade = (c: Rgb, by: number): Rgb => [Math.min(255, c[0] * by), Math.min(255, c[1] * by), Math.min(255, c[2] * by)];

const LUMPS = [[0, 0, 0.8], [-2.3, -0.2, 0.72], [2.4, -0.1, 0.7], [-1.2, 1.1, 0.85], [1.3, 1.3, 0.8], [0.1, 2.5, 0.72], [-3.6, 0.3, 0.45], [3.5, 0.5, 0.42]];
function cloud(p: Puff, t: number, life: number, size: number, thick: number, lift: number, paint: PaintDust) {
  const grow = 1 - Math.exp(-(t + 1) / 6), fade = (1 - t / life) ** 0.75;
  LUMPS.forEach(([ox, oy, big], k) => {
    const h = hashCell(p.seed, k, 3), sway = Math.sin(t * 0.13 + k * 2 + p.seed) * 0.35;
    const r = (0.7 + 1.75 * grow) * big * size * (0.85 + (h & 7) * 0.04), cx = p.x + (ox + ((h >> 3) & 7) * 0.1 - 0.35 + sway) * grow * size * 1.25, cy = p.y + 0.5 - oy * grow * size * 1.35 - t * lift - r * 0.35;
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const d = Math.hypot(x - cx, y - cy) / r;
      if (d > 1) continue;
      if ((1.3 - d * d * 0.95) * fade * 1.5 < (hashCell(x - Math.round(cx), y - Math.round(cy), k) & 255) / 255) continue;
      const lit = 1.1 - ((y - cy) * 0.8 + (x - cx) * 0.35 + r) / (2 * r) * 0.5;
      paint(x, y, shade(p.rgb, lit > 0.95 ? 1.08 : lit > 0.75 ? 0.92 : 0.76), thick * (0.25 + fade * 0.75) * (1.05 - d * 0.3));
    }
  });
}

export function drawDust(cells: Uint8Array, width: number, height: number, paint: PaintDust) {
  if (!DUST.mode) return;
  for (const p of puffs) {
    const t = at - p.born, life = LIFE[DUST.mode] * (p.wet ? 0.6 : 1);
    if (t >= life) continue;
    if (DUST.mode === 1) cloud(p, t, life, 1.1, 0.86, 0.12, paint);
    if (DUST.mode === 2) {
      const far = 13 * (1 - Math.exp(-t / 9)), fade = (1 - t / life) ** 0.7;
      if (t > 1 && t < 12) cloud(p, t, 12, 0.55, 0.7, 0.02, paint);
      for (const side of [-1, 1]) {
        let ground = p.y + 1;
        for (let k = 0; k <= far + 2.5; k++) {
          const x = p.x + side * k;
          if (x < 0 || x >= width) break;
          while (ground > p.y - 6 && !LOOSE.has(kindAt(cells, width, height, x, ground - 1))) ground--;
          let drop = 0;
          while (drop < 4 && LOOSE.has(kindAt(cells, width, height, x, ground)) && ground < height) { ground++; drop++; }
          if (drop >= 4 || ground <= p.y - 5) break;
          const front = Math.exp(-(((k - far) / 2.4) ** 2)), wob = (hashCell(x >> 1, p.seed, 7) & 7) / 7;
          const tall = (front * (2.6 + wob * 1.6) + (k < far ? 1.1 * fade + wob * 0.6 : 0)) * Math.min(1, (t + 2) / 5) * (0.45 + fade * 0.55);
          for (let j = 0; j < tall; j++) {
            const y = ground - 1 - j, body = (1.25 - j / (tall + 0.01) * 0.6) * fade * (0.55 + front * 0.6);
            if (body < (hashCell(x, y, p.seed & 63) & 255) / 255 * 0.8) continue;
            paint(x, y, shade(p.rgb, 0.78 + (j + 1) / (tall + 1) * 0.36), 0.78 * (0.35 + fade * 0.65));
          }
        }
      }
    }
    if (DUST.mode === 3) {
      if (t < 16) cloud(p, t, 16, 0.6, 0.62, 0.02, paint);
      for (let k = 0; k < 7; k++) {
        const h = hashCell(p.seed, k, 11), side = k & 1 ? 1 : -1, vx = side * (0.1 + (k >> 1) * 0.13 + (h & 7) * 0.02), vy = 1.15 - (k >> 1) * 0.12 + ((h >> 4) & 7) * 0.05;
        let gx = p.x, gy = p.y, px = gx, py = gy, down = false;
        for (let s = 1; s <= t; s++) {
          const x = Math.round(p.x + vx * s), y = Math.round(p.y - vy * s + 0.056 * s * s);
          if (!LOOSE.has(kindAt(cells, width, height, x, y))) { down = true; break; }
          if (x !== gx || y !== gy) { px = gx; py = gy; }
          gx = x; gy = y;
        }
        if (down || t === 0) continue;
        paint(gx, gy, p.rgb, 0.95);
        paint(px, py, shade(p.rgb, 0.75), 0.55);
      }
    }
  }
}
