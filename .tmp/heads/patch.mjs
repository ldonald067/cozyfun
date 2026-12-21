// Scratch (2026-12-17): turns .tmp/heads/opt's copy of the renderer into an options mock.
// globalThis.__HEAD_OPT picks the heads (0 today, 1 sunlit, 2 veined, 3 sculpted);
// globalThis.__SEED_OPT (0/1) picks today's or species-true seeds and pollen.
import { readFileSync, writeFileSync } from "node:fs";
const file = new URL("./opt/app/src/rendering/shapeLanguage.ts", import.meta.url);
let src = readFileSync(file, "utf8");
const swap = (from, to) => {
  if (src.split(from).length !== 2) throw new Error("not exactly once: " + from);
  src = src.replace(from, to);
};
swap(
  `out = headColour(species, HEAD_TONES[variant & 7].get("0,0") ?? "P");`,
  `out = headColour(species, HEAD_TONES[variant & 7].get("0,0") ?? "P");
    if (HEAD_OPT() > 0) out = realHead(HEAD_OPT(), species, variant & 7, HEAD_TONES[variant & 7].get("0,0") ?? "P", 0, 0, x, y, hash, out, edge.count);`,
);
swap(
  `out = headColour(species, tone);`,
  `out = headColour(species, tone);
      if (HEAD_OPT() > 0) out = realHead(HEAD_OPT(), species, variant & 7, tone, crown.dx, crown.dy, x, y, hash, out, edge.count);`,
);
swap(
  `let out = edge ? mixRgb(color, [47, 25, 17], 0.64) : mixRgb(color, [119, 68, 34], 0.46);`,
  `let out = edge ? mixRgb(color, [47, 25, 17], 0.64) : mixRgb(color, [119, 68, 34], 0.46);
  if (SEED_OPT() > 0) out = realSeed(SEED_OPT() === 2 ? 8 : variant & 7, localX, localY, edge, hash);`,
);
// Today's seeds take a green fleck on a third of the dry ones; species-true seeds only green when fed.
swap(
  `if (fed || hash % 3 === 0 || (age > 24 && hash % 4 === 0)) out =`,
  `if (fed || (SEED_OPT() === 0 && (hash % 3 === 0 || (age > 24 && hash % 4 === 0)))) out =`,
);
swap(
  `if (localX === 1 && localY <= 2) out = mixRgb(out, [222, 154, 82], 0.26);
  if (localY === 3 || hash % 7 === 0) out = mixRgb(out, [51, 27, 16], 0.3);`,
  `if (SEED_OPT() === 0 && localX === 1 && localY <= 2) out = mixRgb(out, [222, 154, 82], 0.26);
  if (SEED_OPT() === 0 && (localY === 3 || hash % 7 === 0)) out = mixRgb(out, [51, 27, 16], 0.3);`,
);
swap(
  `let out = mixRgb(color, [255, 246, 214], 0.3 + bob * 0.25);`,
  `let out = mixRgb(color, [255, 246, 214], 0.3 + bob * 0.25);
  if (POLLEN_OPT() > 0) out = realPollen(variant & 7, hash, bob, time);`,
);
src += `
const HEAD_OPT = () => ((globalThis as any).__HEAD_OPT ?? 0) as number;
const SEED_OPT = () => ((globalThis as any).__SEED_OPT ?? 0) as number;
const POLLEN_OPT = () => ((globalThis as any).__POLLEN_OPT ?? 0) as number;

// Heads, three ways. The head's own tone grid is kept; only how each tone is lit changes.
function realHead(opt: number, species: Species, v: number, tone: HeadTone, dx: number, dy: number, x: number, y: number, hash: number, base: Rgb, rim: number): Rgb {
  const [minDx, maxDx, minDy, maxDy] = FLOWER_REACH[v];
  const nx = (dx - (minDx + maxDx) / 2) / Math.max(1, (maxDx - minDx) / 2);
  const ny = (dy - (minDy + maxDy) / 2) / Math.max(1, (maxDy - minDy) / 2);
  const r = Math.min(1, Math.hypot(nx, ny));
  const petal = tone === "P" || tone === "L";
  const deep = mixRgb(species.dark, BLACK, 0.35);
  let out = base;
  if (opt === 1 && petal) {
    // Sunlit: bright where the head faces the sky, in shadow underneath, deep in the throat.
    out = ny < 0 ? mixRgb(out, mixRgb(species.light, WHITE, 0.5), -ny * 0.55) : mixRgb(out, deep, ny * 0.5);
    if (r < 0.45) out = mixRgb(out, deep, (0.45 - r) * 1.1);
  }
  if (opt === 2 && (petal || tone === "O")) {
    // Backlit: moonlight from behind shines through the thin edges of each petal, and the
    // body of the head sits in its own shade.
    out = rim > 0 ? mixRgb(mixRgb(species.light, WHITE, 0.45), base, tone === "O" ? 0.5 : 0.2) : mixRgb(out, deep, 0.32 + (1 - r) * 0.25);
  }
  if (opt === 3 && (petal || tone === "O")) {
    // Sculpted: the head as a dome lit from the top left, in four tones of its own colour,
    // and an outline that gives way to petal on the lit side (selective outlining).
    const nz = Math.sqrt(Math.max(0, 1 - r * r));
    const lit = -0.55 * nx - 0.65 * ny + 0.52 * nz;
    const ramp: Rgb[] = [deep, mixRgb(species.light, species.dark, 0.7), mixRgb(species.light, species.dark, 0.15), mixRgb(species.light, WHITE, 0.5)];
    if (tone === "O") return lit > 0.45 ? ramp[1] : mixRgb(species.dark, HEAD_RIM_SHADE, lit < 0 ? 0.55 : 0.28);
    out = ramp[Math.max(0, Math.min(3, (tone === "L" ? 2 : 1) + Math.round((lit - 0.3) * 3)))];
  }
  // Every option: a little grain cell to cell, and a heart of florets rather than a flat disc.
  if (petal && opt !== 3) {
    if ((hash & 3) === 0) out = mixRgb(out, WHITE, 0.08);
    else if ((hash & 3) === 1) out = mixRgb(out, BLACK, 0.08);
  }
  if (tone === "C" && species.eye) out = (x + y) & 1 ? mixRgb(out, BLACK, 0.26) : mixRgb(out, WHITE, 0.12);
  if (tone === "D" && (x * 3 + y) % 4 === 0) out = mixRgb(out, WHITE, 0.16);
  return out;
}

// A seed drawn as the seed of the flower it will grow into: a painted seed already carries
// its species (variant_for), so this reads state rather than inventing it.
const SEED_LOOKS: readonly [Rgb, Rgb][] = [
  [[170, 152, 120], [228, 220, 198]], // cornflower: grey-tan, a pale tuft
  [[104, 112, 130], [150, 158, 176]], // poppy: tiny slate-blue
  [[192, 176, 134], [226, 214, 176]], // daisy: pale ribbed buff
  [[70, 66, 64], [222, 216, 200]],    // sunflower: black with white stripes
  [[150, 106, 64], [196, 152, 98]],   // tulip: flat papery brown
  [[86, 58, 40], [140, 104, 74]],     // lavender: dark glossy brown
  [[74, 70, 88], [160, 160, 184]],    // bluebell: glossy black, lifted off the night
  [[92, 76, 46], [146, 128, 80]],     // cosmos: dark olive needle
  [[136, 94, 56], [198, 152, 98]],    // (8) plain grains: one warm brown for every species
];
function realSeed(v: number, localX: number, localY: number, edge: boolean, hash: number): Rgb {
  const [body, mark] = SEED_LOOKS[v];
  let out = body;
  // One grain per cell: lit on its top left, a seam below it. The sunflower's light is a stripe.
  if (v === 3) out = localX === 1 || localX === 3 ? mixRgb(body, mark, 0.7) : body;
  else if (localX === 1 && localY <= 1) out = mixRgb(body, mark, 0.75);
  else if (localY === 0) out = mixRgb(body, mark, 0.3);
  if (localY === 3) out = mixRgb(out, [24, 16, 12], 0.4);
  if (edge) out = mixRgb(out, [24, 16, 12], 0.12);
  if ((hash & 7) === 5) out = mixRgb(out, WHITE, 0.12);
  return out;
}

// Pollen the colour of its own flower's (the sim gives it the flower's variant), and a grain
// now and then catching the light as it turns.
const POLLEN_LOOKS: readonly Rgb[] = [
  [238, 230, 196], [168, 160, 214], [255, 212, 92], [255, 172, 60],
  [214, 150, 196], [244, 232, 168], [244, 238, 206], [255, 196, 84],
];
function realPollen(v: number, hash: number, bob: number, time: number): Rgb {
  let out = mixRgb(POLLEN_LOOKS[v], [255, 250, 230], 0.08 + bob * 0.18);
  const glint = Math.sin(time * 0.02 + hash * 2.3);
  if (glint > 0.9) out = mixRgb(out, WHITE, (glint - 0.9) * 6);
  return out;
}
`;
writeFileSync(file, src);
console.log("patched");
