// Scratch: the light pass. Cells in, light per cell (rgb, 0..1ish) out, then laid on the surface colours.
//   soft: passes through everything. shadow: travels through air and water, sinks a few cells into a solid. step: shadow, in flat bands.
const u16 = (c, o) => c[o] | (c[o + 1] << 8);
export function strengths(M) { return (kind, energy, age) => { switch (kind) {
  case M.Fire: return 0.9; case M.Lava: return 0.6; case M.Meteor: return 1; case M.Ember: return Math.min(0.5, energy / 320); case M.Spark: return 0.8;
  case M.Rocket: return energy > 0 ? 1 : 0; case M.Stardust: return 0.2; case M.Moonwater: return 0.035; case M.Wellspring: return 0.2; case M.Glass: return age < 70 ? 0.4 * (1 - age / 70) : 0; default: return 0; } }; }
// What a light does to a white wall. The haze colours are deeper: tinting stone with them turned it pink.
export function hues(M) { const T = { [M.Fire]: [255, 178, 98], [M.Lava]: [255, 128, 58], [M.Ember]: [255, 120, 56], [M.Meteor]: [255, 160, 88], [M.Rocket]: [255, 208, 140], [M.Moonwater]: [150, 176, 255], [M.Stardust]: [226, 168, 255] }; return (k, own) => T[k] ?? own; }
export function lightField(s, c, W, H, mode, P) {
  const M = s.M, str = strengths(M), hue = hues(M), N = W * H, src = [new Float32Array(N), new Float32Array(N), new Float32Array(N)], amt = new Float32Array(N); let any = false;
  for (let i = 0; i < N; i++) { const o = i * 8, k = c[o]; if (!k) continue; const e = u16(c, o + 4), a = u16(c, o + 2), v = str(k, e, a); if (!v) continue; const g = hue(k, s.R.glowColorFor(k, u16(c, o + 6), e, a)); if (k === M.Fire && u16(c, o + 6) & 8) g;  any = true; amt[i] = v; for (let j = 0; j < 3; j++) src[j][i] = v * g[j] / 255; }
  if (!any) return null;
  // A lone spark is a glimmer and a bonfire lights the yard: gather what burns nearby, then let it saturate.
  const blur = (a, r) => { const t = new Float32Array(N), b = new Float32Array(N); for (let y = 0; y < H; y++) { let q = 0; for (let x = -r; x < W; x++) { if (x + r < W) q += a[y * W + x + r]; if (x - r - 1 >= 0) q -= a[y * W + x - r - 1]; if (x >= 0) t[y * W + x] = q; } } for (let x = 0; x < W; x++) { let q = 0; for (let y = -r; y < H; y++) { if (y + r < H) q += t[(y + r) * W + x]; if (y - r - 1 >= 0) q -= t[(y - r - 1) * W + x]; if (y >= 0) b[y * W + x] = q; } } return b; };
  const near = blur(amt, P.gather);
  const L = src.map(() => new Float32Array(N));
  if (mode === "soft") { let k = 0; for (const [r, w] of [[4, 0.5], [10, 0.35], [18, 0.15]]) { for (let j = 0; j < 3; j++) { let b = blur(blur(src[j], r), r); const n = w / ((2 * r + 1) ** 2) ** 1; for (let i = 0; i < N; i++) L[j][i] += b[i] * n / (2 * r + 1) * P.softGain; } k++; } for (let j = 0; j < 3; j++) for (let i = 0; i < N; i++) L[j][i] = 1 - Math.exp(-L[j][i]); return L; }
  // How much of the light a cell passes on. 0 = solid: light sinks into it and never comes out the far side, so walls cast shadows.
  const T = new Float32Array(N); for (let i = 0; i < N; i++) { const k = c[i * 8]; T[i] = !k || k === M.Smoke || k === M.Steam || k === M.Pollen || amt[i] ? P.air : k === M.Water || k === M.Moonwater || k === M.Glass || k === M.Ice ? P.clear : k === M.Stem || k === M.Flower || k === M.Seed ? P.leaf : 0; }
    const sum = src.map((a) => blur(a, P.gather)); // the hue of everything burning nearby, so a grain of dust in a meteor's fire does not light the room pink
  for (let i = 0; i < N; i++) if (amt[i]) { const q = 1 - Math.exp(-near[i] * P.gain); const m = Math.max(sum[0][i], sum[1][i], sum[2][i]) || 1; for (let j = 0; j < 3; j++) L[j][i] = q * sum[j][i] / m; }
  const D = 1.41421, Td = T.map((t) => t ** D), S = P.solid, Sd = S ** D;
  const sweep = (l, solids) => { // forward then back over open cells (or, second, over solid ones, which take from anything beside them)
    for (let y = 0; y < H; y++) for (let x = 0, i = y * W; x < W; x++, i++) { let t = T[i], d = Td[i]; if (solids) { if (t) continue; t = S; d = Sd; } else if (!t) continue; let v = l[i], q; if (x && (q = l[i - 1] * t) > v) v = q; if (y) { if ((q = l[i - W] * t) > v) v = q; if (x && (q = l[i - W - 1] * d) > v) v = q; if (x < W - 1 && (q = l[i - W + 1] * d) > v) v = q; } l[i] = v; }
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1, i = y * W + x; x >= 0; x--, i--) { let t = T[i], d = Td[i]; if (solids) { if (t) continue; t = S; d = Sd; } else if (!t) continue; let v = l[i], q; if (x < W - 1 && (q = l[i + 1] * t) > v) v = q; if (y < H - 1) { if ((q = l[i + W] * t) > v) v = q; if (x && (q = l[i + W - 1] * d) > v) v = q; if (x < W - 1 && (q = l[i + W + 1] * d) > v) v = q; } l[i] = v; } };
  for (const l of L) { for (let k = 0; k < P.passes; k++) sweep(l, false); sweep(l, true); }
  if (mode === "step") for (let i = 0; i < N; i++) { const m = Math.max(L[0][i], L[1][i], L[2][i]); const x = i % W, y = (i / W) | 0, e = m + ((x + y) & 1 ? P.dither : -P.dither) * m; if (e < P.levels[0] * 0.75) { L[0][i] = L[1][i] = L[2][i] = 0; continue; } let q = P.levels[0]; for (let v = 1; v < P.levels.length; v++) if (e >= (P.levels[v] + P.levels[v - 1]) / 2) q = P.levels[v]; for (let j = 0; j < 3; j++) L[j][i] *= q / m; }
  return L;
}
export function lay(s, base, air, c, L, W, H, P, time) { if (!L) return base; const M = s.M, out = base.slice(), str = strengths(M);
  for (let i = 0; i < W * H; i++) { const k = c[i * 8]; if (air[i] || k === M.Fire || k === M.Lava || k === M.Spark || k === M.Meteor || k === M.Rocket || k === M.Ember || k === M.Stardust) continue;
    const m = Math.max(L[0][i], L[1][i], L[2][i]); if (m <= 0.01) continue; let w = Math.min(P.most, m * P.power); if (k === M.Moonwater) { if (L[0][i] <= L[2][i]) continue; w *= 0.6; } if (k === M.Ice || k === M.Glass) w *= 0.55;
    if (k === M.Water) { const x = i % W, y = (i / W) | 0; // light on water is glints that drift, on a body that keeps its blue
      const g = Math.sin(x * 0.55 + y * 2.1 + time * 0.0021) + Math.sin(x * 0.23 - y * 1.3 - time * 0.0013); const on = g > 1.15 - m * 0.7;
      if (on) { const a = Math.min(0.9, m * P.glint); for (let j = 0; j < 3; j++) out[i * 3 + j] = base[i * 3 + j] + a * (L[j][i] / m * 262 - base[i * 3 + j]); continue; } w *= 0.35; }
    // Coloured light on a surface: its own colour seen under that light, plus a little sheen, laid over by how much light arrives.
    for (let j = 0; j < 3; j++) { const b = base[i * 3 + j], q = L[j][i] / m; out[i * 3 + j] = b + w * (q * (255 * (1 - (1 - b / 255) ** P.curve) + P.flat * 255 * (1 - b / 255)) - b); } }
  return out; }
export const PARAMS = { gather: 3, softGain: 1.8, gain: 0.2, air: 0.96, clear: 0.93, leaf: 0.9, solid: 0.82, passes: 2, dither: 0.09, levels: [0.16, 0.38, 0.66], power: 1.4, most: 0.88, flat: 0.1, curve: 2.1, glint: 1.25 };
