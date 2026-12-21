// Scratch (2026-12-21): shared by the canvas picture scripts. One PNG pixel is one cell.
import { writeFileSync } from "node:fs"; import { deflateSync, crc32 } from "node:zlib"; import { resolve } from "node:path";
import { compileApp } from "../../scripts/compile-app.mjs";
export const repo = resolve(import.meta.dirname, "../..");
export function side(name, root = repo) {
  const a = compileApp("canvas-" + name, ["engine.ts", "materials.ts", "rendering/materialColor.ts", "rendering/nightWash.ts"], { root });
  return { ...a.load("engine"), ...a.load("materials"), color: a.load("rendering/materialColor").colorForCell, washAt: a.load("rendering/nightWash").washAt };
}
export const u16 = (c, o) => c[o] | (c[o + 1] << 8);
export function draw(s, cells, W, H, x0, y0, w, h, time = 0, wash = true) {
  const px = Buffer.alloc(w * h * 3);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = x0 + i, y = y0 + j, at = (j * w + i) * 3; let c = [13, 18, 32];
    if (x >= 0 && y >= 0 && x < W && y < H) { const o = (y * W + x) * 8, kind = cells[o];
      c = (kind && s.color({ kind, variant: cells[o + 1], age: u16(cells, o + 2), energy: u16(cells, o + 4), flags: u16(cells, o + 6), time, cells, width: W, height: H, x, y })) || (wash ? s.washAt(x, y) : c); }
    for (let k = 0; k < 3; k++) px[at + k] = Math.max(0, Math.min(255, Math.round(c[k])));
  }
  return { w, h, px };
}
export function png(name, { w, h, px }) {
  const raw = Buffer.alloc(h * (w * 3 + 1)); for (let y = 0; y < h; y++) px.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length, 0); b.copy(o, 4); o.writeUInt32BE(crc32(b), b.length + 4); return o; };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  writeFileSync(resolve(repo, ".tmp/canvas/png", name + ".png"), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ih), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]));
}
