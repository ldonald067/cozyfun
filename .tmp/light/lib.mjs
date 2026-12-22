// Scratch: light that fades with distance. The frame as the app draws it (base, streaks, glow approximated), plus a light pass over it.
import { resolve } from "node:path"; import { compileApp } from "../../scripts/compile-app.mjs";
export const repo = resolve(import.meta.dirname, "../..");
const F = ["engine.ts", "materials.ts", "rendering/materialColor.ts", "rendering/nightWash.ts", "rendering/wakes.ts"];
export function load(name) { const a = compileApp(`light-${name}`, F, { root: resolve(repo, ".tmp/light/base") }); return { M: a.load("materials").MATERIAL, make: a.load("engine").createFallbackEngine, R: a.load("rendering/materialColor"), K: a.load("rendering/wakes"), washAt: a.load("rendering/nightWash").washAt }; }
const u16 = (c, o) => c[o] | (c[o + 1] << 8);
// Base colours as floats, air flagged. `glowK` scales the haze.
export function frame(s, c, W, H, time) {
  const base = new Float32Array(W * H * 3), air = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) { const o = i * 8, x = i % W, y = (i / W) | 0; air[i] = c[o] === 0 ? 1 : 0;
    base.set(s.R.colorForCell({ kind: c[o], variant: c[o + 1], age: u16(c, o + 2), energy: u16(c, o + 4), flags: u16(c, o + 6), time, cells: c, width: W, height: H, x, y }), i * 3); }
  const al = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) { const o = i * 8; if (!c[o] || !s.K.leavesWake(c[o], u16(c, o + 4))) continue;
    s.K.drawWake(c, W, H, i % W, (i / W) | 0, time, (x, y, col, a) => { const j = y * W + x; if (a <= al[j]) return; al[j] = a; const w = s.washAt(x, y); for (let k = 0; k < 3; k++) base[j * 3 + k] = w[k] + (col[k] - w[k]) * a; }); }
  return { base, air };
}
export function haze(s, c, W, H, time, sigma = 4) { // the CSS blur, separable, as premultiplied light
  const src = new Float32Array(W * H * 3);
  for (let i = 0; i < W * H; i++) { const o = i * 8; if (!c[o]) continue; const e = u16(c, o + 4), a = u16(c, o + 2), f = u16(c, o + 6); if (!s.R.hasGlow(c[o], f, e, a)) continue;
    const k = s.R.glowIntensity(c[o], e, a, time) / 255, g = s.R.glowColorFor(c[o], f, e, a); for (let j = 0; j < 3; j++) src[i * 3 + j] = g[j] * k; }
  const r = Math.ceil(sigma * 3), ker = []; let sum = 0; for (let d = -r; d <= r; d++) { const v = Math.exp(-d * d / (2 * sigma * sigma)); ker.push(v); sum += v; }
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let d = -r; d <= r; d++) { const X = x + d; if (X < 0 || X >= W) continue; const k = ker[d + r] / sum, a = (y * W + x) * 3, b = (y * W + X) * 3; tmp[a] += src[b] * k; tmp[a + 1] += src[b + 1] * k; tmp[a + 2] += src[b + 2] * k; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let d = -r; d <= r; d++) { const Y = y + d; if (Y < 0 || Y >= H) continue; const k = ker[d + r] / sum, a = (y * W + x) * 3, b = (Y * W + x) * 3; out[a] += tmp[b] * k; out[a + 1] += tmp[b + 1] * k; out[a + 2] += tmp[b + 2] * k; }
  return out;
}
export const screen = (b, h, k = 0.9) => 255 * (1 - (1 - Math.min(1, b / 255)) * (1 - Math.min(1, (h * k) / 255)));
export const redmean = (a, b) => { const r = (a[0] + b[0]) / 2, d = [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; return Math.sqrt((2 + r / 256) * d[0] ** 2 + 4 * d[1] ** 2 + (2 + (255 - r) / 256) * d[2] ** 2); };
