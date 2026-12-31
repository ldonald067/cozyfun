// Renderer probe: call the SHIPPED renderer as a pure function and assert the state pairs the
// design depends on, over the whole range the sim can actually produce.
//
// Capture-based measurement misleads in both directions. A box sampled round one 4px cell is
// mostly night sky and compresses every pair toward zero; a live showcase exhibit can be gone
// before the shutter; and a material measured in the wrong SHAPE lies either way (oil scores 78
// from the background as a solid block and 182 as the one-cell film it forms in play).
//
// `colorForCell` is a pure function of cell state. Nothing about these questions needs a browser,
// a capture, or the sim — so this asks it directly, sweeps the state space rather than sampling
// it, and reports the WORST case rather than a favourable one. It also checks that the renderer's
// copies of sim constants still agree with the sim.
//
//   node scripts/renderer-probe.mjs          # assert, print the table
//   node scripts/renderer-probe.mjs --quiet  # assert only

import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { rm, readFile } from "node:fs/promises";
import { compileApp } from "./compile-app.mjs";
import { redmeanDistance } from "./redmean.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const quiet = process.argv.includes("--quiet");
const failures = [];
const note = (line) => { if (!quiet) console.log(line); };

// ---------------------------------------------------------------- compile the real renderer
// Same invocation the interaction audit uses, for the same reason: reimplementing the colour
// rules here would only prove the harness agrees with itself.
const app = compileApp("probe-renderer", ["rendering/materialColor.ts", "rendering/wakes.ts", "materials.ts"]);
const { colorForCell } = app.load("rendering/materialColor");
const shape = app.load("rendering/shapeLanguage");
const nightWash = app.load("rendering/nightWash");
const wakes = app.load("rendering/wakes");
const plume = app.load("rendering/plume");
const { MATERIAL, CELL_FLAG, FLOWER_HUSK, ICE_CRACKED, ICE_SPLINTER, POLLEN_HUSK, SEED_FLYING, AIRBORNE, BIG_SPLASH, LAVA_LUMP, WELLSPRING_TAUGHT } = app.load("materials");

// ------------------------------------------------------------------ the mirrored constants
// The renderer reads a few numbers that BELONG to the simulation, so that a seed head is
// drawn under exactly the condition that makes it one and ash is full exactly when the sim
// calls an ember out. Mirroring them is the right call — the alternative is a renderer that
// guesses — but a mirror with nothing checking it is a promise, not a fact. Parity only
// compares Rust with engine.ts; neither knows this third copy exists.
const rust = await readFile(resolve(root, "sim/src/lib.rs"), "utf8");
const engine = await readFile(resolve(root, "app/src/engine.ts"), "utf8");
const MIRRORED = [
  { name: "PETAL_SHED_AGE", renderer: shape.PETAL_SHED_AGE },
  { name: "POLLEN_RESERVE", renderer: shape.POLLEN_RESERVE },
  { name: "COLD_CHAR_ENERGY", renderer: shape.COLD_CHAR_ENERGY },
  { name: "MUSHROOM_LIFE", renderer: shape.MUSHROOM_LIFE_AGE },
  { name: "SHELL_FLIGHT", renderer: wakes.RAY_FLIGHT },
  { name: "STAR_SHELL_FLIGHT", renderer: wakes.STAR_RAY_FLIGHT },
  { name: "MOONWATER_CHARGED", renderer: shape.MOONWATER_CHARGED },
  { name: "CRACK_SHOWS", renderer: shape.CRACK_SHOWS },
  { name: "CRACK_HEALS", renderer: shape.CRACK_HEALS },
  { name: "SPLINTER_GOES", renderer: shape.SPLINTER_GOES },
  { name: "SPLINTER_SLOWS", renderer: shape.SPLINTER_SLOWS },
  { name: "SPLINTER_DRAGS", renderer: shape.SPLINTER_DRAGS },
  { name: "SPRAY_TICKS", renderer: shape.SPRAY_TICKS },
  { name: "SPRAY_ROWS", renderer: shape.SPRAY_ROWS },
  { name: "LAVA_CROWN", renderer: shape.LAVA_CROWN },
  { name: "PUFF_ENERGY", renderer: plume.PUFF_ENERGY },
];
note("Simulation constants mirrored into the renderer:");
for (const { name, renderer } of MIRRORED) {
  const inRust = rust.match(new RegExp(`const ${name}: (?:u16|i32) = (\\d+);`))?.[1];
  const inEngine = engine.match(new RegExp(`const ${name} = (\\d+);`))?.[1];
  if (inRust === undefined) { failures.push(`${name}: not found in sim/src/lib.rs — has it been renamed?`); continue; }
  if (inEngine === undefined) { failures.push(`${name}: not found in app/src/engine.ts — has it been renamed?`); continue; }
  if (renderer === undefined) { failures.push(`${name}: not exported from app/src/rendering/shapeLanguage.ts`); continue; }
  const agree = Number(inRust) === Number(inEngine) && Number(inRust) === renderer;
  note(`  ${name.padEnd(18)} rust ${String(inRust).padStart(5)}   engine ${String(inEngine).padStart(5)}   renderer ${String(renderer).padStart(5)}   ${agree ? "agree" : "DISAGREE"}`);
  if (!agree) {
    failures.push(
      `${name} disagrees: sim=${inRust}, engine.ts=${inEngine}, renderer=${renderer}. ` +
      `The renderer draws a state under a condition the sim no longer uses — a crown that ` +
      `looks like a seed head without being eligible to sow, or ash on an ember the sim ` +
      `still calls hot. Update app/src/rendering/shapeLanguage.ts to match.`,
    );
  }
}

// The fabric check's fixture mirrors `variant_for` so it assigns variants the way paint()
// does — and a fixture that invents its own variant pattern invents texture the game never
// draws, which is exactly what the first version did. That makes this a FOURTH copy of a
// simulation rule, and the section above exists because a mirror with nothing checking it is
// a promise rather than a fact. So check it: if the sim's hash coefficients ever change, the
// fabric fixture stops reflecting reality and would go on reporting comfortable numbers.
const VARIANT_COEFFS = [73856093, 19349663, 83492791];
const VARIANT_MODULUS = 8;
{
  const fn = rust.match(/fn variant_for[\s\S]*?\n    \}/)?.[0];
  if (!fn) {
    failures.push("variant_for: not found in sim/src/lib.rs — has it been renamed? " +
      "scripts/renderer-probe.mjs mirrors its coefficients for the soil/wood fabric fixture.");
  } else {
    const coeffs = [...fn.matchAll(/wrapping_mul\((\d+)\)/g)].map((m) => Number(m[1]));
    const modulus = Number(fn.match(/%\s*(\d+)\)?\s*as u8/)?.[1]);
    const agree = coeffs.length === VARIANT_COEFFS.length
      && coeffs.every((c, i) => c === VARIANT_COEFFS[i])
      && modulus === VARIANT_MODULUS;
    note(`  ${"variant_for".padEnd(18)} rust [${coeffs.join(", ")}] % ${modulus}   probe [${VARIANT_COEFFS.join(", ")}] % ${VARIANT_MODULUS}   ${agree ? "agree" : "DISAGREE"}`);
    if (!agree) {
      failures.push(
        `variant_for disagrees: sim has [${coeffs.join(", ")}] % ${modulus}, this probe ` +
        `mirrors [${VARIANT_COEFFS.join(", ")}] % ${VARIANT_MODULUS}. The soil/wood fabric ` +
        `fixture would be measuring a texture the game does not draw. Update VARIANT_COEFFS.`,
      );
    }
  }
}

// ------------------------------------------------------------------------ rendered distance
// The night is not one colour any more: open air shows the watercolour wash (nightWash.ts). A
// floor "against the night" is held against every tone it reaches on the 220x140 board, as
// cells see it: its darkest and brightest cells, and its most violet and most indigo.
// WASH_TONES is every distinct colour the wash takes on that board, for a check cheap enough to
// sweep all of them.
const WASH_TONES = (() => {
  const seen = new Map();
  for (let y = 0; y < 140; y++) for (let x = 0; x < 220; x++) { const c = nightWash.washAt(x, y); seen.set(c.join(), c); }
  return [...seen.values()];
})();
const NIGHTS = (() => {
  const tones = WASH_TONES;
  const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const pick = (score) => tones.reduce((a, b) => (score(b) > score(a) ? b : a));
  const picked = [pick((c) => -luma(c)), pick(luma), pick(([r, g]) => r - g), pick(([r, , b]) => b - r)];
  return picked.filter((c, i) => picked.findIndex((d) => d.join() === c.join()) === i);
})();
// This probe reports whole numbers, so its distances are rounded.
const redmean = (a, b) => Math.round(redmeanDistance(a, b));

const W = 26, H = 14, STRIDE = 8;
// One board factory, so a check that needs its own size gets one without copying twenty lines:
// size the fixture to the thing being measured (docs/HARNESS.md).
function grid(w, h) {
  const board = (paint) => {
    const cells = new Uint8Array(w * h * STRIDE);
    const put = (x, y, kind, energy = 0, age = 0, flags = 0, variant = 0) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const o = (y * w + x) * STRIDE;
      cells[o] = kind; cells[o + 1] = variant & 7;
      cells[o + 2] = age & 255; cells[o + 3] = (age >> 8) & 255;
      cells[o + 4] = energy & 255; cells[o + 5] = (energy >> 8) & 255;
      cells[o + 6] = flags & 255; cells[o + 7] = (flags >> 8) & 255;
    };
    paint(put);
    return cells;
  };
  // `backdrop` is the night an air cell is seen against; left out, the wash at (x, y).
  const colourAt = (cells, x, y, time, backdrop) => {
    const o = (y * w + x) * STRIDE;
    return colorForCell({
      kind: cells[o], variant: cells[o + 1],
      age: cells[o + 2] | (cells[o + 3] << 8),
      energy: cells[o + 4] | (cells[o + 5] << 8),
      flags: cells[o + 6] | (cells[o + 7] << 8),
      time, cells, width: w, height: h, x, y, backdrop,
    });
  };
  return { width: w, height: h, board, colourAt };
}
const { board, colourAt } = grid(W, H);

// Sweep time across a full slow-pulse period. Several of these states animate, and the worst
// phase is the one that decides whether a cue reads — not the phase that happened to be 0.
const TIMES = [0, 700, 1400, 2100, 2800, 3500, 4200, 4900];

// A one-cell-deep ember bed on a wall floor: the shape a burnt log actually leaves, and the
// shape where every cell is air-facing, which is where the ash treatment lands.
const charBed = (energy, flags) => board((put) => {
  for (let x = 0; x < W; x++) put(x, 6, MATERIAL.Wall);
  for (let x = 3; x < 21; x++) put(x, 5, MATERIAL.Ember, energy, 200, flags, x);
});
const bedMean = (energy, flags, time) => {
  const cells = charBed(energy, flags);
  const cols = [];
  for (let x = 5; x < 19; x++) cols.push(colourAt(cells, x, 5, time));
  return cols.reduce((a, c) => [a[0] + c[0], a[1] + c[1], a[2] + c[2]], [0, 0, 0])
    .map((v) => Math.round(v / cols.length));
};

// A plant's crown alone on its stalk: a bud and the seed head it becomes are both exactly
// this, one lone rooted Flower cell, which is why they were the same picture.
const crown = (variant, energy, age) => board((put) => {
  for (let x = 0; x < W; x++) put(x, 8, MATERIAL.Wall);
  put(12, 7, MATERIAL.Soil, 120, 40, CELL_FLAG.Wet);
  for (let i = 2; i <= 5; i++) put(12, 8 - i, MATERIAL.Stem, 20, 50, i === 2 ? CELL_FLAG.Rooted : 0, variant);
  put(12, 2, MATERIAL.Flower, energy, age, CELL_FLAG.Rooted, variant);
});
const crownColour = (variant, energy, age, time) => colourAt(crown(variant, energy, age), 12, 2, time);

const checks = [];

// What a harness measures air against (`washAt`, at a cell's centre) must be the wash a player
// sees there. They are two code paths over the same fields: the bitmap interpolates them between
// cell centres and adds grain. A cell's mean on the bitmap must sit within 2 levels of washAt in
// every channel, or every "against the night" number below is measured against a sky no screen
// shows.
{
  const painted = nightWash.paintNightWash(220, 140), s = nightWash.WASH_PX_PER_CELL;
  let worst = 0, at = null;
  for (let y = 0; y < 140; y++) for (let x = 0; x < 220; x++) {
    const mean = [0, 0, 0];
    for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) {
      const o = ((painted.board.y + y * s + j) * painted.width + painted.board.x + x * s + i) * 4;
      for (let c = 0; c < 3; c++) mean[c] += painted.data[o + c] / (s * s);
    }
    const want = nightWash.washAt(x, y);
    const off = Math.max(...mean.map((m, c) => Math.abs(m - want[c])));
    if (off > worst) { worst = off; at = `cell (${x},${y}): painted ${mean.map(Math.round)}, measured ${want}`; }
  }
  if (worst > 2) failures.push(`the night wash on screen is ${worst.toFixed(1)} levels off the one harnesses measure, at ${at}`);
  else checks.push({ label: `the wash harnesses measure is the wash on screen (worst ${worst.toFixed(1)} levels off)`, floor: 0, worst: 0, detail: "" });
}

// The heads the sim grows, read ONCE out of the engine: the shape check just below holds
// them to the sim, and the flower checks further down build their heads from them.
const engineSrc = await readFile(resolve(root, "app/src/engine.ts"), "utf8");
const ENGINE_BLOOM_SHAPES = (() => {
  const declAt = engineSrc.indexOf("const BLOOM_SHAPES");
  if (declAt < 0) return [];
  const block = engineSrc.slice(engineSrc.indexOf("= [", declAt) + 3, engineSrc.indexOf("\n];", declAt));
  return [...block.matchAll(/^\s*\[((?:\s*\[-?\d+,\s*-?\d+\],?)+)\],\s*$/gm)]
    .map((m) => [...m[1].matchAll(/\[\s*(-?\d+)\s*,\s*(-?\d+)\s*\]/g)].map((q) => [Number(q[1]), Number(q[2])]));
})();

const SEED_HEADS = (engineSrc.match(/const SEED_HEADS: readonly number\[\] = \[([\d, ]+)\]/)?.[1] ?? "").split(",").filter(Boolean).map(Number);

// BLOOM_SHAPES exists in sim/src/lib.rs and app/src/engine.ts, and parity compares only the species
// its scenarios bloom. Parse both and compare all eight, the same way the mirrored constants above
// are compared. The showcase reads the engine's table, so it has no copy to check.
{
  const norm = (pairs) => pairs.map(([x, y]) => `${x},${y}`).sort().join(" ");
  const table = (text, open, pairRe, itemRe) => {
    const declAt = text.indexOf("const BLOOM_SHAPES");
    if (declAt < 0) return null;
    const from = text.indexOf(open, declAt) + open.length;
    const block = text.slice(from, text.indexOf("\n];", from));
    return [...block.matchAll(itemRe)].map((m) =>
      norm([...m[1].matchAll(pairRe)].map((q) => [Number(q[1]), Number(q[2])])));
  };
  const rustSrc = await readFile(resolve(root, "sim/src/lib.rs"), "utf8");
  const rustShapes = table(rustSrc, "= [", /\(\s*(-?\d+)\s*,\s*(-?\d+)\s*\)/g, /&\[([^\]]*(?:\][^\]]*)*?)\],/g);
  const engineShapes = ENGINE_BLOOM_SHAPES.length ? ENGINE_BLOOM_SHAPES.map(norm) : null;
  const rustHeads = rustSrc.match(/const SEED_HEADS: \[usize; 8\] = \[([\d, ]+)\]/)?.[1];
  if (!rustHeads || rustHeads !== SEED_HEADS.join(", ")) {
    failures.push(`SEED_HEADS is ${rustHeads ?? "missing"} in sim/src/lib.rs and ${SEED_HEADS.join(", ") || "missing"} in app/src/engine.ts.`);
  }
  const counts = [rustShapes?.length, engineShapes?.length];
  if (counts.some((n) => n !== 8)) {
    failures.push(`BLOOM_SHAPES: parsed ${counts.join("/")} shapes from sim/engine, expected 8 each. ` +
      `The tables moved and this check can no longer read them.`);
  } else {
    for (let i = 0; i < 8; i++) {
      if (rustShapes[i] !== engineShapes[i]) {
        failures.push(`BLOOM_SHAPES[${i}] differs between sim/src/lib.rs and app/src/engine.ts. ` +
          `The two engines would grow different flowers, which parity catches only if a scenario blooms that species.`);
      }
    }
    checks.push({ label: "BLOOM_SHAPES agree across sim and engine", floor: 8, worst: 8, detail: "" });
  }
}

// The renderer's FLOWER_REACH is each species' head as a bounding box, so a petal is only
// claimed by a crown it could have grown from. It mirrors the same shapes, so check it.
{
  const box = (cells) => [Math.min(...cells.map((c) => c[0])), Math.max(...cells.map((c) => c[0])),
    Math.min(...cells.map((c) => c[1])), Math.max(...cells.map((c) => c[1]))];
  const reach = shape.FLOWER_REACH ?? [];
  const bad = ENGINE_BLOOM_SHAPES.map((cells, i) => JSON.stringify(box(cells)) === JSON.stringify(reach[i] ? [...reach[i]] : null) ? -1 : i)
    .filter((i) => i >= 0);
  if (ENGINE_BLOOM_SHAPES.length !== 8 || bad.length) {
    failures.push(`FLOWER_REACH in app/src/rendering/shapeLanguage.ts disagrees with BLOOM_SHAPES for species ${bad.join(", ")}. ` +
      `A petal would be claimed by the wrong crown, or by none.`);
  } else {
    checks.push({ label: "FLOWER_REACH matches the heads the sim grows", floor: 8, worst: 8, detail: "" });
  }
}

// Mushrooms. The sim grows each design's cells, MUSHROOM_SHAPES in sim/src/lib.rs and
// app/src/engine.ts, and the renderer draws each cell by its offset from the base, from its own
// art (MUSHROOM_ART in shapeLanguage.ts). Parity compares the two engines only for the designs a
// scenario happens to fruit, and nothing else compares the art with either, so a cell the art
// places where the sim never opens one would draw nothing, and the reverse would draw a crumbling
// cell in the middle of a healthy cap. Parse all three and compare.
const MUSHROOM_DESIGNS = (() => {
  const norm = (pairs) => pairs.map(([x, y]) => `${x},${y}`).sort().join(" ");
  const table = (text, pairRe, itemRe) => {
    const declAt = text.indexOf("const MUSHROOM_SHAPES");
    if (declAt < 0) return null;
    const from = text.indexOf("= [", declAt) + 3;
    const block = text.slice(from, text.indexOf("\n];", from));
    return [...block.matchAll(itemRe)].map((m) => [...m[1].matchAll(pairRe)].map((q) => [Number(q[1]), Number(q[2])]));
  };
  const inRust = table(rust, /\(\s*(-?\d+)\s*,\s*(-?\d+)\s*\)/g, /&\[([^\]]*)\],/g);
  const inEngine = table(engine, /\[\s*(-?\d+)\s*,\s*(-?\d+)\s*\]/g, /^\s*\[((?:\[-?\d+, -?\d+\],? ?)+)\],\s*$/gm);
  const inArt = (shape.MUSHROOM_CELLS ?? []).map((cells) => cells.filter(({ dx, dy }) => dx || dy).map(({ dx, dy }) => [dx, dy]));
  const counts = [inRust?.length, inEngine?.length, inArt.length];
  if (counts.some((n) => n !== 6)) {
    failures.push(`MUSHROOM_SHAPES: parsed ${counts.join("/")} designs from sim/engine/renderer art, expected 6 each. ` +
      `The tables moved and this check can no longer read them.`);
    return [];
  }
  let agree = 0;
  for (let i = 0; i < 6; i++) {
    if (norm(inRust[i]) !== norm(inEngine[i])) {
      failures.push(`MUSHROOM_SHAPES[${i}] differs between sim/src/lib.rs and app/src/engine.ts. The two engines would grow different mushrooms.`);
    } else if (norm(inRust[i]) !== norm(inArt[i])) {
      failures.push(`MUSHROOM_ART[${i}] (${shape.MUSHROOM_ART[i].name}) draws a different mushroom from the one MUSHROOM_SHAPES[${i}] grows. ` +
        `Regenerate the tables from the art with .tmp/mushrooms/gen.py, or redraw the art.`);
    } else agree++;
  }
  if (agree === 6) checks.push({ label: "MUSHROOM_SHAPES agree across sim, engine and the renderer's art", floor: 6, worst: 6, detail: "" });
  return inRust;
})();

// What a player is shown of each design, standing whole on a mat. Measured per cell, so "the
// mushroom is drawn" means every cell the sim opened is drawn in its design's colour.
if (MUSHROOM_DESIGNS.length === 6) {
  const { board, colourAt, width: MW, height: MH } = grid(30, 18);
  const FRUIT = shape.MUSHROOM_FRUIT_FLAG, BASE = shape.MUSHROOM_BASE_FLAG;
  const base = [15, MH - 4];
  const stood = (v, age = 400, flags = 0) => board((put) => {
    for (let x = 0; x < MW; x++) put(x, MH - 2, MATERIAL.Wall);
    for (let x = 0; x < MW; x++) put(x, MH - 3, MATERIAL.Fungus, 80, 300, 0, x);
    put(base[0], base[1], MATERIAL.Fungus, 0, age, FRUIT | BASE | flags, v);
    for (const [dx, dy] of MUSHROOM_DESIGNS[v]) put(base[0] + dx, base[1] + dy, MATERIAL.Fungus, 0, age, FRUIT | flags, v);
  });
  let seen = 0, total = 0, offTone = null, fromMat = Infinity, matAt = null, fromNight = Infinity, nightAt = null;
  for (let v = 0; v < 6; v++) {
    const art = shape.MUSHROOM_CELLS[v], name = shape.MUSHROOM_ART[v].name;
    const cells = stood(v);
    const skin = [];
    for (let x = 0; x < MW; x++) if (Math.abs(x - base[0]) > 6) skin.push(colourAt(cells, x, MH - 3, 0));
    for (const t of TIMES) {
      const drawn = art.map(({ dx, dy, tone }) => ({ got: colourAt(cells, base[0] + dx, base[1] + dy, t), tone }));
      if (t === 0) {
        total += art.length;
        for (const { got, tone } of drawn) {
          if (redmean(got, tone) <= 8) seen++;
          else offTone ??= `${name}: drew ${got} where its art is ${tone}`;
        }
      }
      // The median cell, so a dark stalk shade does not decide whether the mushroom is seen.
      const median = (ds) => ds.sort((a, b) => a - b)[ds.length >> 1];
      const mat = median(drawn.map(({ got }) => Math.min(...skin.map((c) => redmean(got, c)))));
      if (mat < fromMat) { fromMat = mat; matAt = `${name}, time ${t}`; }
      const night = median(drawn.map(({ got }) => Math.min(...NIGHTS.map((n) => redmean(got, n)))));
      if (night < fromNight) { fromNight = night; nightAt = `${name}, time ${t}`; }
    }
  }
  assertFloor(`mushroom cells drawn in their design's colour (of ${total})`, total, seen,
    `${offTone ?? ""}. A cell drawn otherwise is one the art and the sim disagree about, or a state cue on a healthy mushroom.`);
  // The faintest design, the lilac parasol on a plain purple mat, measures 50; the floor is the
  // 45 the palette gate holds every pair of materials to. It is a design floor, not a sabotage
  // tripwire: drawn as plain mat the same cells measure 207, a buried stalk being dark mat under
  // a lit skin. The tone count above is what catches a renderer that stops drawing them (0 of
  // 288) or art moved off the sim's cells (288 of 289).
  assertFloor("a mushroom's median cell against the mat it stands on, faintest design", 45, fromMat,
    `worst at ${matAt}. Below this a mushroom melts into its mat, which is why the in-mat caps were replaced.`);
  assertFloor("a mushroom's median cell against the night, faintest design", 60, fromNight,
    `worst at ${nightAt}. Below this a mushroom is a hole in the sky.`);

  // A watered mushroom must draw apart from a dry one, and rot must brown gradually rather than
  // switch on in one tick. Wet is scored on the median cell, the way the other mushroom checks
  // are; the ceiling is on the single largest cell step between two ticks anywhere in the rotting
  // range.
  const life = shape.MUSHROOM_LIFE_AGE;
  let wet = Infinity, wetAt = null, step = 0, stepAt = null;
  for (let v = 0; v < 6; v++) {
    const art = shape.MUSHROOM_CELLS[v], name = shape.MUSHROOM_ART[v].name;
    const dry = stood(v), damp = stood(v, 400, CELL_FLAG.Wet);
    const ds = art.map(({ dx, dy }) => redmean(colourAt(dry, base[0] + dx, base[1] + dy, 0), colourAt(damp, base[0] + dx, base[1] + dy, 0)));
    const median = ds.sort((a, b) => a - b)[ds.length >> 1];
    if (median < wet) { wet = median; wetAt = name; }
    let prevCells = stood(v, life - 2);
    for (let age = life - 1; age <= life + 420; age++) {
      const now = stood(v, age);
      for (const { dx, dy } of art) {
        const d = redmean(colourAt(prevCells, base[0] + dx, base[1] + dy, 0), colourAt(now, base[0] + dx, base[1] + dy, 0));
        if (d > step) { step = d; stepAt = `${name}, age ${age - 1} to ${age}`; }
      }
      prevCells = now;
    }
  }
  assertFloor("a wet mushroom's median cell against the same mushroom dry, faintest design", 24, wet,
    `worst on the ${wetAt}. 24 is the interaction audit's contrast floor: below it the state is not seen.`);
  if (step > 4) failures.push(`a rotting mushroom changes ${step} in one tick at ${stepAt}; ceiling 4, so the browning is a ramp and not a pop.`);
  else checks.push({ label: `rot browning is a ramp: the largest one-tick cell step is ${step} (ceiling 4)`, floor: 0, worst: 0, detail: "" });
}

function assertFloor(label, floor, worst, detail) {
  checks.push({ label, floor, worst, detail });
  if (worst < floor) failures.push(`${label}: worst case ${worst}, floor ${floor}. ${detail}`);
}

// 1. A burnt-out hearth must be findable against the empty tray. Bare cold char sits close to the
//    night, where every other element in the roster sits far from it; the ash skin in
//    shapeLanguage.ts is what lifts it.
{
  let worst = Infinity, at = null;
  for (let e = 0; e <= shape.COLD_CHAR_ENERGY; e++) for (const t of TIMES) for (const night of NIGHTS) {
    const d = redmean(bedMean(e, 0, t), night);
    if (d < worst) { worst = d; at = `energy ${e}, time ${t}, night ${night}`; }
  }
  assertFloor("cold char vs the empty tray", 120, worst,
    `worst at ${at}. A hearth that burns out must read as spent, not erased.`);
}

// 2. `ember.quenched` documents that wet char reads apart from dry char. It has to survive
//    the ash treatment, which is why ash is suppressed on a soaked bed.
{
  let worst = Infinity, at = null;
  for (let e = 0; e <= shape.COLD_CHAR_ENERGY; e++) for (const t of TIMES) {
    const d = redmean(bedMean(e, 0, t), bedMean(e, CELL_FLAG.Wet, t));
    if (d < worst) { worst = d; at = `energy ${e}, time ${t}`; }
  }
  assertFloor("wet char vs dry char", 45, worst,
    `worst at ${at}. Quenching a hearth is a look somebody chose; it has to be visible.`);
}

// 2b. Char against the materials a HEARTH is built from. Check 1 asks whether a spent bed is
//     visible against the empty tray; this asks whether it is visible against the firebox around
//     it, which is the commoner adjacency of the two — nobody burns a log in mid-air. A fix for
//     check 1 can break this one: a mid-grey ash lands on stone.
{
  const hearth = {
    stone: [MATERIAL.Stone, 0, 60, 0],
    wall: [MATERIAL.Wall, 0, 40, 0],
    wood: [MATERIAL.Wood, 30, 48, 0],
  };
  const surround = (spec, time) => {
    const [kind, energy, age, flags] = spec;
    const cells = board((put) => {
      for (let x = 0; x < W; x++) put(x, 6, MATERIAL.Wall);
      for (let x = 3; x < 21; x++) put(x, 5, kind, energy, age, flags, x);
    });
    const cols = [];
    for (let x = 5; x < 19; x++) cols.push(colourAt(cells, x, 5, time));
    return cols.reduce((a, c) => [a[0] + c[0], a[1] + c[1], a[2] + c[2]], [0, 0, 0])
      .map((v) => Math.round(v / cols.length));
  };
  let worst = Infinity, at = null;
  for (const [name, spec] of Object.entries(hearth)) {
    for (let e = 0; e <= shape.COLD_CHAR_ENERGY; e += 5) for (const t of TIMES) {
      const d = redmean(bedMean(e, 0, t), surround(spec, t));
      if (d < worst) { worst = d; at = `${name}, energy ${e}, time ${t}`; }
    }
  }
  assertFloor("cold char vs its hearth surround", 45, worst,
    `worst at ${at}. A spent bed has to read against the firebox, not only against the night.`);
}

// 3. The two ends of a plant's life. A bud says wait for it; a seed head says this one is
//    over and will sow while you are away. They are both one lone rooted Flower cell, and
//    they rendered 52-66 apart — barely over the distance the contrast gate demands between
//    two different MATERIALS — until the seed head got a branch of its own.
{
  let worst = Infinity, at = null;
  for (let v = 0; v < 8; v++) for (const t of TIMES) {
    const bud = crownColour(v, 90, 20, t);
    for (const age of [shape.PETAL_SHED_AGE + 1, shape.PETAL_SHED_AGE + 400, 4000]) {
      for (const energy of [0, shape.POLLEN_RESERVE - 1]) {
        const d = redmean(bud, crownColour(v, energy, age, t));
        if (d < worst) { worst = d; at = `species ${v}, spent energy ${energy} age ${age}, time ${t}`; }
      }
    }
  }
  assertFloor("bud vs the seed head it becomes", 45, worst,
    `worst at ${at}. A returning player reads a garden off this pair.`);
}

// 4. A seed head carries NO species hue: every plant's ending is the same dry husk, which
//    is what makes it read as an ending rather than as a ninth flower colour. Tested as
//    "a husk never resembles its own flower" rather than "all husks are identical" — the
//    husk has speckle, and one cell per finished plant gleams on a ripe pip, so identical
//    they are not. What must never come back is the SPECIES in them.
{
  let worst = Infinity, at = null;
  for (const t of TIMES) for (let v = 0; v < 8; v++) {
    const d = redmean(crownColour(v, 0, 4000, t), shape.SPECIES[v].light);
    if (d < worst) { worst = d; at = `species ${v}, time ${t}`; }
  }
  assertFloor("seed head vs its own flower's hue", 60, worst,
    `worst at ${at}. A husk that resembles its own bloom is a ninth flower colour, not an ending.`);
}

// 5. The wellspring's three rune states must be mutually distinguishable AT THE SIZE A PLAYER
//    PAINTS THEM. Attunement borrows every material's colour, so the states are separated by
//    BRIGHTNESS rather than hue, and no palette gate can see them.
//
//    Swept over brush radius, because the design is an EDGE treatment — a chiselled rim with lit
//    and shadowed faces — and edge cells are 80% of a five-cell stamp, 41% of the default
//    radius-4 disc, 22% at radius 8 and 13% at radius 12: the block gets harder to read the more
//    of it you paint. A check at radius 1 alone once passed while the default brush measured 10.
//    Each state therefore washes the block's body as well as its runes (see `wellspringColor`).
//
//    The floors sit just under today's values, tighter than the 45 design bar on purpose: a drift
//    from 52 to 46 would pass a bar-level floor while being a real regression.
{
  // Its own board: a radius-12 disc is 25 cells across, which does not fit the shared one.
  const SW = 34, SH = 34;
  const { board: springBoard, colourAt: springColourAt } = grid(SW, SH);
  // The sim's brush is a Euclidean disc: dx^2 + dy^2 <= r^2, which is the 5 / 13 / 49 / 197
  // cell counts the harness doc records for radius 1 / 2 / 4 / 8.
  const disc = (r) => {
    const out = [];
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy <= r * r) out.push([dx, dy]);
    }
    return out;
  };
  const CX = 17, CY = 17;
  // A caveat this check cannot model: attunement is PER CELL and never reaches a block's
  // interior. Each wellspring cell drinks a source touching IT, and an interior cell is
  // surrounded by its own kind forever, so a painted block ends up an attuned shell round a
  // dormant heart. Driving the real sim with a pour on the crown, 5/5 cells attune at radius 1,
  // 12/13 at radius 2, 28/49 at the default brush and 60/197 at radius 8. So the uniformly
  // attuned block below is an UPPER BOUND on what a large spring can look like, reachable only at
  // radius 1-2. It is still the right thing to gate here — this file asks what the renderer does
  // with a given cell state — but the block-level claim weakens as the brush grows, and no floor
  // here can see that.
  //
  // `chilled` is a PER-CELL ice-neighbour test in the sim, so a big block's interior is not
  // stilled and must not be drawn as though it were. A whole-block mean averages a frosted rim
  // into a dormant middle and reports a number describing neither, falling with radius only
  // because the rim is a smaller share of a bigger disc. So pairs involving `chilled` are sampled
  // on the cells the sim actually stills — the ones touching ice — with the other state sampled
  // on that same cell set. Pairs without chill stay whole-block, because attunement really is on
  // every cell.
  const blockMean = (kind, r, time, rimOnly = false) => {
    const offsets = disc(r);
    const inBlock = new Set(offsets.map(([dx, dy]) => `${CX + dx},${CY + dy}`));
    const cells = springBoard((put) => {
      const energy = kind === "attuned" ? MATERIAL.Water : 0;
      for (const [dx, dy] of offsets) {
        put(CX + dx, CY + dy, MATERIAL.Wellspring, energy, 40, 0, (CX + dx) & 7);
      }
      // Ice RINGED right around the block, which is the most favourable fixture the chilled
      // state can get: `hasNearbyKind` is per-cell, so only cells touching ice read chilled
      // and a large block is mostly interior no matter how much ice you pile on.
      if (kind === "chilled") {
        for (const [dx, dy] of offsets) {
          for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = CX + dx + ax, ny = CY + dy + ay;
            if (!inBlock.has(`${nx},${ny}`)) put(nx, ny, MATERIAL.Ice, 0, 200, 0, nx & 7);
          }
        }
      }
    });
    const sampled = rimOnly
      ? offsets.filter(([dx, dy]) => [[1, 0], [-1, 0], [0, 1], [0, -1]]
          .some(([ax, ay]) => !inBlock.has(`${CX + dx + ax},${CY + dy + ay}`)))
      : offsets;
    const cols = sampled.map(([dx, dy]) => springColourAt(cells, CX + dx, CY + dy, time));
    return cols.reduce((a, c) => [a[0] + c[0], a[1] + c[1], a[2] + c[2]], [0, 0, 0])
      .map((v) => Math.round(v / cols.length));
  };

  // Today's measured worst-pair per radius, less a point of slack for arithmetic drift.
  const RATCHET = { 1: 120, 4: 48, 8: 64, 12: 52 };
  for (const r of [1, 4, 8, 12]) {
    let worst = Infinity, at = null;
    for (const [a, b] of [["dormant", "attuned"], ["dormant", "chilled"], ["attuned", "chilled"]]) {
      const rimOnly = a === "chilled" || b === "chilled";
      for (const t of TIMES) {
        const d = redmean(blockMean(a, r, t, rimOnly), blockMean(b, r, t, rimOnly));
        if (d < worst) { worst = d; at = `${a} vs ${b}, time ${t}`; }
      }
    }
    const label = r === 4 ? `wellspring rune states, radius ${r} (the DEFAULT brush)`
                          : `wellspring rune states, radius ${r}`;
    assertFloor(label, RATCHET[r], worst,
      `worst at ${at}. Sleeping, remembering and listening have to be three different blocks, ` +
      `and at radius ${r} they are ${worst} apart against a design bar of 45. This floor is a ` +
      `ratchet holding today's value, not the bar.`);
  }

  // A fourth state: a chilled spring that has LEARNED a new material and holds it until the
  // ice is gone (WELLSPRING_TAUGHT). It has to read apart from LISTENING, or a player cannot
  // tell the lesson took, and apart from DORMANT, or it reads as a spring that forgot
  // everything. It is deliberately close to ATTUNED — the same memory under a light rime — so
  // that pair is not gated. Every attunable material, because the tint is the material's.
  // Rim cells only, like every chill pair above.
  const SOURCES = [MATERIAL.Sand, MATERIAL.Water, MATERIAL.Soil, MATERIAL.Fire, MATERIAL.Lava, MATERIAL.Oil,
    MATERIAL.Seed, MATERIAL.Stardust, MATERIAL.Meteor, MATERIAL.Moonwater, MATERIAL.Rocket];
  const rimMean = (r, energy, flags, ice, time) => {
    const offsets = disc(r);
    const inBlock = new Set(offsets.map(([dx, dy]) => `${CX + dx},${CY + dy}`));
    const cells = springBoard((put) => {
      for (const [dx, dy] of offsets) put(CX + dx, CY + dy, MATERIAL.Wellspring, energy, 40, flags, (CX + dx) & 7);
      if (!ice) return;
      for (const [dx, dy] of offsets) {
        for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = CX + dx + ax, ny = CY + dy + ay;
          if (!inBlock.has(`${nx},${ny}`)) put(nx, ny, MATERIAL.Ice, 0, 200, 0, nx & 7);
        }
      }
    });
    const rim = offsets.filter(([dx, dy]) => [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .some(([ax, ay]) => !inBlock.has(`${CX + dx + ax},${CY + dy + ay}`)));
    const cols = rim.map(([dx, dy]) => springColourAt(cells, CX + dx, CY + dy, time));
    return cols.reduce((a, c) => [a[0] + c[0], a[1] + c[1], a[2] + c[2]], [0, 0, 0]).map((v) => v / cols.length);
  };
  // Worst per radius when the state was added, less a point of slack.
  const LEARNED_RATCHET = { 1: 75, 4: 90, 8: 87, 12: 85 };
  for (const r of [1, 4, 8, 12]) {
    let worst = Infinity, at = null;
    for (const source of SOURCES) {
      for (const t of TIMES) {
        const learned = rimMean(r, source, WELLSPRING_TAUGHT, true, t);
        for (const [name, other] of [["listening", rimMean(r, source, 0, true, t)], ["dormant", rimMean(r, 0, 0, false, t)]]) {
          const d = redmean(learned, other);
          if (d < worst) { worst = d; at = `learned vs ${name}, material ${source}, time ${t}`; }
        }
      }
    }
    assertFloor(`wellspring learned state, radius ${r}`, LEARNED_RATCHET[r], Math.round(worst),
      `worst at ${at}. A spring that learned under the ice must not look like one still listening ` +
      `or one that forgot; design bar 45, floor is a ratchet on today's value.`);
  }
}

// 6. The eight bloom species must stay mutually distinguishable; `material:contrast` sees one
//    Flower material and cannot check it. Measured on PETAL CELLS, not on a box around the head:
//    a box is mostly night sky and compresses every pair toward zero.
{
  // Heads stand up to 11 rows over their crown and reach six cells either side, so flowers get a
  // board of their own: the shared 26x14 one cuts big heads off at the top.
  const { board, colourAt, width: W, height: H } = grid(30, 26);
  // The heads the sim actually grows, read out of the engine (the first check above holds the
  // engine to the sim), never a hand-kept copy: petals are drawn by where they sit in a head, so
  // a stale shape is a wrong answer.
  const BLOOM_SHAPES = ENGINE_BLOOM_SHAPES;
  if (BLOOM_SHAPES.length !== 8) failures.push(`bloom species: read ${BLOOM_SHAPES.length} shapes from app/src/engine.ts, expected 8.`);
  // A planted head: its crown at `at`, on a stalk down to a soil cell on the wall floor.
  // `flags` go on every cell of the head, crown included, the way a state lands on a whole
  // plant; the petals carry `energy`, which a head drains through as it fades.
  const plantedHead = (variant, flags, [cx, cy], energy, crown = [95, 200], petalAge = 180) => board((put) => {
    for (let x = 0; x < W; x++) put(x, H - 2, MATERIAL.Wall, 0, 40, 0, x);
    put(cx, H - 3, MATERIAL.Soil, 120, 40, CELL_FLAG.Wet);
    for (let y = cy + 1; y <= H - 4; y++) put(cx, y, MATERIAL.Stem, 20, 50, y === H - 4 ? CELL_FLAG.Rooted : 0, variant);
    put(cx, cy, MATERIAL.Flower, crown[0], crown[1], CELL_FLAG.Rooted | flags, variant);
    for (const [dx, dy] of BLOOM_SHAPES[variant]) put(cx + dx, cy + dy, MATERIAL.Flower, energy, petalAge, flags, variant);
  });
  // Swept rather than pinned, because placement and petal energy both move the answer (dew 19 to
  // 28, a heart 95 to 159). Every flower check below takes its worst over these placements, and
  // the heart and weather checks over the energies a head drains through before it sheds.
  const POSITIONS = [[15, 16], [11, 16], [18, 17], [13, 17]];
  const ENERGIES = [90, 60, 40];
  // `pick` chooses which petals to average, by their offset from the crown.
  const headMean = (variant, time, flags = 0, pick = () => true, at = POSITIONS[0], energy = 90) => {
    const cells = plantedHead(variant, flags, at, energy);
    const petals = BLOOM_SHAPES[variant].filter(([dx, dy]) => pick(dx, dy)).map(([dx, dy]) => [at[0] + dx, at[1] + dy]);
    const cols = petals.map(([x, y]) => colourAt(cells, x, y, time));
    return cols.reduce((a, c) => [a[0] + c[0], a[1] + c[1], a[2] + c[2]], [0, 0, 0])
      .map((v) => Math.round(v / cols.length));
  };
  const NAMES = ["cornflower", "poppy", "daisy", "sunflower", "tulip", "lavender", "bluebell", "cosmos"];
  const speciesPairs = (label, floor, flags, why) => {
    let worst = Infinity, at = null;
    for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) for (const t of TIMES) for (const p of POSITIONS) {
      const d = redmean(headMean(a, t, flags, undefined, p), headMean(b, t, flags, undefined, p));
      if (d < worst) { worst = d; at = `${NAMES[a]} vs ${NAMES[b]}, time ${t}, crown at ${p}`; }
    }
    assertFloor(label, floor, worst, `worst at ${at}. ${why}`);
  };
  speciesPairs("bloom species, worst of all 28 pairs", 60, 0,
    "Two species a player cannot tell apart is variety that is not there.");

  // 6b. What each species is known by, and what weather does to a head. A petal is drawn by where
  //     it sits, so a head has a HEART that has to read against the rest of its petals: its
  //     centre cells in HEAD_ART (C, D, or the poppy's S), in the middle of the head rather than
  //     round the crown at its foot: a poppy's dark heart and capsule, a sunflower's seed disc, a
  //     daisy's gold eye, a cosmos's gold centre. The other four have no centre.
  {
    const hearts = shape.HEAD_ART.map((rows) => {
      const cy = rows.length - 1, cx = rows[cy].indexOf("X"), out = new Set();
      rows.forEach((row, y) => [...row].forEach((ch, x) => { if ("CDS".includes(ch)) out.add(`${x - cx},${y - cy}`); }));
      return out;
    });
    let worst = Infinity, at = null;
    for (let v = 0; v < 8; v++) if (hearts[v].size) for (const t of TIMES) for (const p of POSITIONS) for (const e of ENERGIES) {
      const heart = (dx, dy) => hearts[v].has(`${dx},${dy}`);
      const d = redmean(headMean(v, t, 0, heart, p, e), headMean(v, t, 0, (dx, dy) => !heart(dx, dy), p, e));
      if (d < worst) { worst = d; at = `${NAMES[v]}, time ${t}, crown at ${p}, petal energy ${e}`; }
    }
    assertFloor("a bloom's heart vs the rest of its petals", 120, worst,
      `worst at ${at}. The heart is the mark each species is known by; flattened, the head is a blob.`);
  }
  //     Each state is drawn as what it is — dew on the rim, frost in from the edges, char with an
  //     ember line, moonlight silvering the plant's own colours — and each has to stay well clear
  //     of the same head without it, in every species, worst over species, placement and petal
  //     energy (whole-head petal mean). A mean rewards turning the whole head one colour, which
  //     is what scorched and moonlit must not do: each is drawn at the rim over a head that keeps
  //     its species. Floors are ratchets just under today's swept values. When a state falls
  //     under one, strengthen the weather rather than move the floor.
  for (const [label, flag, floor] of [["frozen", CELL_FLAG.Frozen, 55],
    ["scorched", CELL_FLAG.Scorched, 95], ["moonlit", CELL_FLAG.Cosmic, 50]]) {
    let worst = Infinity, at = null;
    for (let v = 0; v < 8; v++) for (const t of TIMES) for (const p of POSITIONS) for (const e of ENERGIES) {
      const d = redmean(headMean(v, t, 0, undefined, p, e), headMean(v, t, flag, undefined, p, e));
      if (d < worst) { worst = d; at = `${NAMES[v]}, time ${t}, crown at ${p}, petal energy ${e}`; }
    }
    assertFloor(`a ${label} head vs the same head without it`, floor, worst,
      `worst at ${at}. A state a player cannot see on the flower is a state the flower does not have.`);
  }
  //     Wet is beads of dew, a few bright points over a slightly deepened head, and a whole-head
  //     mean cannot see points: it barely moves while the beads plainly show. So this asks what
  //     the cue is — does the head carry a bead you can see — as the brightest cell's change, at
  //     its worst over every species, placement and energy.
  {
    let worst = Infinity, at = null;
    for (let v = 0; v < 8; v++) for (const t of TIMES) for (const p of POSITIONS) for (const e of ENERGIES) {
      const dry = plantedHead(v, 0, p, e), wet = plantedHead(v, CELL_FLAG.Wet, p, e);
      let bead = 0;
      for (const [dx, dy] of BLOOM_SHAPES[v]) {
        bead = Math.max(bead, redmean(colourAt(dry, p[0] + dx, p[1] + dy, t), colourAt(wet, p[0] + dx, p[1] + dy, t)));
      }
      if (bead < worst) { worst = bead; at = `${NAMES[v]}, time ${t}, crown at ${p}, petal energy ${e}`; }
    }
    assertFloor("a wet head shows a bead of dew (brightest cell)", 90, worst,
      `worst at ${at}. Dew a player cannot find on the head is not dew.`);
  }
  //     A moonlit garden has to keep its variety: moonlight silvers each plant's own colours,
  //     where one shared moonlit palette would make all eight the same flower.
  speciesPairs("moonlit bloom species, worst of all 28 pairs", 35, CELL_FLAG.Cosmic,
    "Moonlight that makes every species the same flower erases the garden.");

  //     The crown is the cell that changes stage, so a living centre has to read against the
  //     seed head it becomes, with its last petals still on, as a head almost always keeps
  //     one. Review found the first pass's poppy 25 apart and its sunflower 12 while the
  //     seed-head check above, which compares against the petal colour, passed at 168.
  {
    let worst = Infinity, at = null;
    for (let v = 0; v < 8; v++) for (const t of TIMES) for (const p of POSITIONS) {
      const open = colourAt(plantedHead(v, 0, p, 45, [95, 200], 1300), p[0], p[1], t);
      const spent = colourAt(plantedHead(v, 0, p, 45, [0, 4000], 1300), p[0], p[1], t);
      const d = redmean(open, spent);
      if (d < worst) { worst = d; at = `${NAMES[v]}, time ${t}, crown at ${p}`; }
    }
    assertFloor("an open crown vs the seed head it becomes, petals still on", 45, worst,
      `worst at ${at}. The end of a plant's life has to read on the cell where it happens.`);
  }

  //     The petals that dry round that crown are the seed head a player sees, so together they have
  //     to read against the same petals alive, each one has to read against the night, and no head's outline
  //     goes round them. Together, because two cells of a sunflower's brown disc hardly change as it dries.
  {
    let live = Infinity, liveAt = null, night = Infinity, nightAt = null, ringed = 0;
    const dry = (v, p) => board((put) => {
      put(p[0], p[1], MATERIAL.Flower, 0, 4000, CELL_FLAG.Rooted, v);
      for (const [dx, dy] of BLOOM_SHAPES[v].slice(0, SEED_HEADS[v])) put(p[0] + dx, p[1] + dy, MATERIAL.Flower, 0, 4000, FLOWER_HUSK, v);
    });
    for (let v = 0; v < 8; v++) for (const p of POSITIONS) {
      const [cells, open] = [dry(v, p), plantedHead(v, 0, p, 90)];
      const sites = BLOOM_SHAPES[v].slice(0, SEED_HEADS[v]).map(([dx, dy]) => [p[0] + dx, p[1] + dy]);
      for (const t of TIMES) {
        const head = (c) => sites.map(([x, y]) => colourAt(c, x, y, t)).reduce((sum, rgb) => sum.map((n, i) => n + rgb[i] / sites.length), [0, 0, 0]);
        const d = redmean(head(cells), head(open));
        if (d < live) { live = d; liveAt = `${NAMES[v]}, time ${t}, crown at ${p}`; }
        for (const [x, y] of sites) for (const behind of NIGHTS) {
          const n = redmean(colourAt(cells, x, y, t), behind);
          if (n < night) { night = n; nightAt = `${NAMES[v]}, time ${t}, crown at ${p}, cell (${x},${y}), night ${behind}`; }
        }
      }
      for (const [x, y] of sites) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1]]) {
        const o = ((y + dy) * W + x + dx) * STRIDE;
        if (cells[o] === MATERIAL.Empty && redmean(colourAt(cells, x + dx, y + dy, 0, NIGHTS[0]), NIGHTS[0]) > 0) ringed++;
      }
    }
    assertFloor("a dry seed head vs the same petals alive, by mean", 75, live,
      `worst at ${liveAt}. A seed head that keeps its flower's colour reads as a small flower, not as an ending.`);
    assertFloor("a dried petal vs the night", 45, night, `worst at ${nightAt}.`);
    if (ringed) failures.push(`${ringed} cells of air round dry seed heads are drawn as an outline, in the colour of the flower that is gone.`);
    else checks.push({ label: "no outline round the petals of a dry seed head", floor: 0, worst: 0, detail: "" });
  }
}

// 8. A METEOR IN FLIGHT must not read as the fire it creates, as the sparks it sheds, or as the
//    stardust it bursts into. `interaction:audit` cannot see this: it scores each outcome against
//    WHAT IT REPLACED, and a meteor is far from the night sky it replaces.
//
//    Sweep the shape AND the state on both sides of a pair. The rock is swept over position and
//    variant, because `hash % 11` gates a glint that never fires at some cells; the sparks over
//    every energy from the 90 `leave_meteor_trail` spawns them at down through their decay, the
//    one spark state a meteor is guaranteed to be beside. A floor measured through a pinned
//    fixture is a floor on the fixture, not on the design. This one is 70, set from the swept
//    worst case of 78.
{
  // `under` is what the rock is falling THROUGH. Empty is the obvious case; Smoke and Steam
  // matter because `update_meteor` moves with `try_move(..., can_sink_through_gas = true)` and
  // sinks through both, so a rock descending through its own impact smoke is airborne, which a
  // plain `=== Empty` test gets wrong. Meteor is the interior of a painted mass, which is 82% of
  // a default-brush stamp.
  const rock = (x, y, variant, age, under = MATERIAL.Empty, capped = false) => board((put) => {
    for (let i = 0; i < W; i++) put(i, H - 1, MATERIAL.Wall);   // a floor well clear of the rock
    put(x, y, MATERIAL.Meteor, 255, age, 0, variant);
    if (under !== MATERIAL.Empty) put(x, y + 1, under, 80, 20, 0, variant);
    // `capped` puts more rock ABOVE the sampled cell, which is the interior of a painted
    // mass and the ONLY geometry where a leading-face treatment keyed on "meteor above"
    // fires. Without it this gate passed with the regressing hot nose restored -- the
    // vacuity test caught that, which is the entire reason to run one.
    if (capped) put(x, y - 1, MATERIAL.Meteor, 255, age, 0, variant);
  });
  const fireOnFuel = (energy, age) => board((put) => {
    for (let i = 0; i < W; i++) put(i, 8, MATERIAL.Wall);
    for (let i = 10; i <= 14; i++) { put(i, 7, MATERIAL.Wood, 0, 40); put(i, 6, MATERIAL.Fire, energy, age, 0, i); }
  });
  const lone = (kind, x, y, energy, age, variant, flags = 0) => board((put) => {
    for (let i = 0; i < W; i++) put(i, H - 1, MATERIAL.Wall);
    put(x, y, kind, energy, age, flags, variant);
    if (kind === MATERIAL.Stardust) put(x + 2, y - 2, kind, energy, age, 0, variant);
  });

  // Sample the rock across POSITION and VARIANT, so the hash-gated branches actually fire.
  const CELLS = [[12, 4], [5, 7], [2, 11], [19, 3], [8, 9]];
  const SHAPES = [
    [MATERIAL.Empty, false, "air"],
    [MATERIAL.Smoke, false, "smoke"],
    [MATERIAL.Steam, false, "steam"],
    [MATERIAL.Meteor, true, "the interior of its own mass"],
    [MATERIAL.Spark, false, "a spark it hangs over"],
    [MATERIAL.Empty, true, "the leading face of a mass"],
  ];
  const rocks = [];
  for (const [x, y] of CELLS) for (const v of [0, 1, 2, 3, 4, 5, 6, 7])
    for (const age of [0, 4, 8, 12]) for (const [u, cap, un] of SHAPES) for (const t of TIMES)
      rocks.push({ c: colourAt(rock(x, y, v, age, u, cap), x, y, t), tag: `rock (${x},${y}) v${v} a${age} at ${un} t${t}` });

  const rivals = [];
  for (const e of [180, 210, 230, 255]) for (const a of [0, 6, 20, 45]) for (const t of TIMES)
    rivals.push({ name: "fire", c: colourAt(fireOnFuel(e, a), 12, 6, t) });
  // Spark energies include the 90 a meteor TRAIL spawns at and the decay below it, not only
  // the bright burst range -- the trail is the spark a meteor is always next to.
  for (const [x, y] of CELLS) for (const e of [40, 60, 90, 120, 190, 255]) for (const a of [0, 4, 8, 15, 20])
    for (const v of [0, 1, 2, 3]) for (const t of TIMES)
      rivals.push({ name: `spark v${v} e${e}`, c: colourAt(lone(MATERIAL.Spark, x, y, e, a, v), x, y, t) });
  // A star shell's sparks are thrown over the meteor that lit them, so they are rivals too.
  for (const [x, y] of CELLS) for (const e of [40, 60, 120, 190, 255]) for (const a of [0, 4, 8, 15, 20])
    for (const v of [0, 1, 2, 3]) for (const t of TIMES)
      rivals.push({ name: `star spark v${v} e${e}`, c: colourAt(lone(MATERIAL.Spark, x, y, e, a, v, CELL_FLAG.Cosmic), x, y, t) });
  for (const [x, y] of CELLS) for (const e of [0, 60, 120]) for (const a of [0, 40, 200])
    for (const v of [0, 1, 2, 3]) for (const t of TIMES)
      rivals.push({ name: "stardust", c: colourAt(lone(MATERIAL.Stardust, x, y, e, a, v), x, y, t) });
  for (const night of NIGHTS) rivals.push({ name: `the night sky (${night})`, c: night });

  let worst = Infinity, at = null;
  for (const r of rocks) for (const v of rivals) {
    const d = redmean(r.c, v.c);
    if (d < worst) { worst = d; at = `${r.tag} vs ${v.name}`; }
  }
  assertFloor("meteor in flight vs fire, its own sparks and stardust", 70, worst,
    `worst at ${at}. A meteor is the only dark-and-cold thing in a roster where every other ` +
    `hot or cosmic material is a light source, and that luminance gap is what carries it. ` +
    `It therefore cannot afford a bright glint of ANY hue: a spark can be gold, rose, mint, ` +
    `sky or white-hot at birth, so a gold twinkle scored 55 here and recolouring it cold ` +
    `scored 10 by walking into the sky spark. If this fails, something re-warmed, ` +
    `re-brightened, or re-decorated the rock.`);
}

// 9. SOIL AND WOOD MUST NOT WEAR THE SAME FABRIC. This gate is about texture rather than colour,
//    which is the point: the two are the closest pair in the group by colour (p10 29 redmean,
//    under the 45 floor), so only the pattern can separate them. Why the sim's variants stripe
//    both along one diagonal is told at `SOIL_BEDS` in shapeLanguage.ts.
//
//    **This check has its own board, and the size is the whole point.** Soil's bedding repeats
//    every eight rows, so a small board sees under two cycles and overstates the anisotropy.
//    Measured across sizes:
//
//        26x14 -> 134     56x32 -> 116     96x56  -> 113
//        40x24 -> 118     72x40 -> 114     220x140 -> 114
//
//    The real grid is 220x140 (`WORLD_WIDTH`/`WORLD_HEIGHT` in App.tsx). The score converges by
//    72x40, which reproduces it exactly for a twelfth of the cost, so that is the board. The
//    floor is 105, set from the converged 114, not from the 134 the shared 26x14 board reports.
//
//    The gate asks two things: that each material still HAS structure, so neither collapses into
//    the per-cell noise Stone is, and that their smoothest axes DIFFER. The measure must consider
//    DIAGONALS: an h-versus-v test is blind to diagonal banding, because a diagonal steps equally
//    both ways.
{
  const FW = 72, FH = 40;
  const { board: fabricBoard, colourAt: fabricColourAt } = grid(FW, FH);
  const AXES = { horizontal: [1, 0], vertical: [0, 1], "diagonal NW-SE": [1, 1], "diagonal NE-SW": [1, -1] };
  const fabric = (kind, energy, age) => {
    const cells = fabricBoard((put) => {
      for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
        // Mirror the sim's own variant assignment: a fixture that invents its own variant
        // pattern invents texture the game never draws. The first version of this
        // measurement did exactly that and flipped Sand's reading when it was corrected.
        const variant = (Math.imul(x, VARIANT_COEFFS[0]) + Math.imul(y, VARIANT_COEFFS[1])
          + Math.imul(kind, VARIANT_COEFFS[2])) >>> 0;
        put(x, y, kind, energy, age, 0, variant % VARIANT_MODULUS);
      }
    });
    const sample = (x, y, time) => fabricColourAt(cells, x, y, time);
    const step = {};
    for (const [name, [dx, dy]] of Object.entries(AXES)) {
      let total = 0, n = 0;
      for (const t of TIMES) for (let y = 2; y < FH - 2; y++) for (let x = 2; x < FW - 2; x++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= FW || ny >= FH) continue;
        total += redmean(sample(x, y, t), sample(nx, ny, t)); n++;
      }
      step[name] = total / n;
    }
    const ranked = Object.entries(step).sort((a, b) => a[1] - b[1]);
    return { along: ranked[0][0], ratio: ranked[ranked.length - 1][1] / ranked[0][1] };
  };
  const soil = fabric(MATERIAL.Soil, 0, 40);
  const wood = fabric(MATERIAL.Wood, 0, 40);
  const differ = soil.along !== wood.along;
  // Scored as the weaker of the two structures, and zero outright if they share an axis --
  // two materials can each be beautifully textured and still be one material on screen.
  const worst = differ ? Math.round(Math.min(soil.ratio, wood.ratio) * 100) : 0;
  assertFloor("soil and wood wear different fabrics", 105, worst,
    `soil runs along ${soil.along} (${soil.ratio.toFixed(2)}x), wood along ${wood.along} ` +
    `(${wood.ratio.toFixed(2)}x)${differ ? "" : " -- SAME AXIS, scored 0"}. Score is the weaker ` +
    `of the two anisotropies x100, or 0 when they share an axis. Colour cannot save this pair: ` +
    `they sit at p10 29 redmean, under the palette floor. Measured on a ${FW}x${FH} board, ` +
    `which is where this number converges to what the 220x140 play grid reports.`);
}

// 10. SANDSTONE. Stone laid down as sediment, which the slow world makes when a flooded sand bed
//     compacts. Three claims, gated separately because they fail in different ways.
//
//     COLOUR is measured on cells that TOUCH, in the geometry each neighbour has in play, and
//     scored as the p10 of those pairs, never on the mean colour of two separate fields: a mean
//     hides exactly what a bedded rock is made of, its darkest and palest strata, and cells that
//     never touch say nothing about a boundary.
//
//     Against the SAND it forms from, colour is all that separates it: sand is stratified too
//     (1.59x) and the lake's loose floor sits directly on the rock. That floor always touches the
//     water, so it is WET: tune against wet sand, not dry. Through the engine on the audit's lake
//     over 100 seeds that boundary is p10 76; this fixture reproduces it at 73.
//
//     Against LAVA ROCK and WALL colour alone does not carry it: touching pairs sit at p10 44 and
//     47, because lava rock's pale block lines and wall's lit courses land on sandstone's buff.
//     TEXTURE separates those pairs, which the check after this one gates, so this floor only
//     holds the line where it stands today.
//
//     TEXTURE. The rock's whole identity is being LAYERED, which is the one thing that tells it
//     from the granular stone lava cools into (1.08x, isotropic). Its seam drifts by 8-column
//     runs: jittered per cell, the rock comes out less stratified than the loose sand it formed
//     from.
{
  const { board: ssBoard, colourAt: ssColourAt, width: SW, height: SH } = grid(72, 40);
  const variantAt = (x, y, kind) => ((Math.imul(x, VARIANT_COEFFS[0]) + Math.imul(y, VARIANT_COEFFS[1])
    + Math.imul(kind, VARIANT_COEFFS[2])) >>> 0) % VARIANT_MODULUS;
  // `put` with the sim's own variant, so the fixture draws the palette pattern the game does.
  const scene = (paint) => ssBoard((put) => paint((x, y, kind, energy, age, flags) =>
    put(x, y, kind, energy, age, flags, variantAt(x, y, kind))));
  const ROCK = [MATERIAL.Stone, 0, 90, CELL_FLAG.Bedded];
  const isRock = (cells, i) => cells[i * STRIDE] === MATERIAL.Stone && cells[i * STRIDE + 6] & CELL_FLAG.Bedded;
  // p10 over every sandstone/neighbour pair that shares an edge, across the whole time sweep.
  const touchingP10 = (cells, isOther) => {
    const d = [];
    for (const t of TIMES) for (let y = 1; y < SH - 1; y++) for (let x = 1; x < SW - 1; x++) {
      if (!isRock(cells, y * SW + x)) continue;
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        if (!isOther(cells, (y + dy) * SW + x + dx)) continue;
        d.push(redmean(ssColourAt(cells, x, y, t), ssColourAt(cells, x + dx, y + dy, t)));
      }
    }
    d.sort((a, b) => a - b);
    return d[Math.floor(d.length * 0.1)];
  };
  const kindIs = (kind) => (cells, i) => cells[i * STRIDE] === kind && !isRock(cells, i);
  // Beside it: the neighbour fills the left third and a band across the top, so the rock
  // meets it on both a vertical and a horizontal face.
  const beside = (kind, energy, age) => scene((put) => {
    for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
      if (x < 24 || y < 12) put(x, y, kind, energy, age, 0);
      else put(x, y, ...ROCK);
    }
  });
  const worstOf = (pairs) => pairs
    .map(([name, cells, isOther]) => [name, touchingP10(cells, isOther)])
    .reduce((a, b) => (b[1] < a[1] ? b : a));

  const [sandAt, sandWorst] = worstOf([
    // The lake: water over a wet sand floor one to three cells deep (ragged by column run),
    // sandstone under it. On the real lake the rock at that boundary is dry, so it is here.
    ["the wet sand floor of a lake", scene((put) => {
      for (let x = 0; x < SW; x++) {
        const floor = 12 + (((x >> 3) * 5) % 3);
        for (let y = 0; y < SH; y++) {
          if (y < 10) put(x, y, MATERIAL.Water, 0, 0, 0);
          else if (y <= floor) put(x, y, MATERIAL.Sand, 0, 40, CELL_FLAG.Wet);
          else put(x, y, ...ROCK);
        }
      }
    }), kindIs(MATERIAL.Sand)],
    // At 1-in-8 odds a day leaves about one grain in eight loose inside the rock.
    ["dry grains left loose inside the bed", scene((put) => {
      for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
        if (((Math.imul(x, 2654435761) ^ Math.imul(y, 40503)) >>> 0) % 8 === 0) put(x, y, MATERIAL.Sand, 0, 40, 0);
        else put(x, y, ...ROCK);
      }
    }), kindIs(MATERIAL.Sand)],
    ["a dry dune beside it", beside(MATERIAL.Sand, 0, 40), kindIs(MATERIAL.Sand)],
  ]);
  assertFloor("sandstone vs the sand it forms from (touching p10)", 65, sandWorst,
    `worst against ${sandAt}. Sand is stratified too, so COLOUR is all that separates the two, ` +
    `and the lake's loose floor sits directly on the rock. Measure the floor WET: it always ` +
    `touches the water, and a dry-sand reading once hid a real p10 of 33.`);

  const [groundAt, groundWorst] = worstOf([
    ["soil", beside(MATERIAL.Soil, 0, 40), kindIs(MATERIAL.Soil)],
    ["the stone lava cools into", beside(MATERIAL.Stone, 0, 90), kindIs(MATERIAL.Stone)],
    ["the wall a basin is built from", beside(MATERIAL.Wall, 0, 20000), kindIs(MATERIAL.Wall)],
  ]);
  assertFloor("sandstone vs the ground around it (touching p10)", 40, groundWorst,
    `worst against ${groundAt}. Lava rock and wall share sandstone's pale tones at their lit ` +
    `edges, so strata — gated next — carry those two pairs. This floor holds today's p10; ` +
    `do not lower it to make a palette change pass.`);

  const sandstone = scene((put) => {
    for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) put(x, y, ...ROCK);
  });
  const AX = { horizontal: [1, 0], vertical: [0, 1], "diagonal NW-SE": [1, 1], "diagonal NE-SW": [1, -1] };
  const step = {};
  for (const [name, [dx, dy]] of Object.entries(AX)) {
    let total = 0, n = 0;
    for (const t of TIMES) for (let y = 2; y < 38; y++) for (let x = 2; x < 70; x++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= 72 || ny >= 40) continue;
      total += redmean(ssColourAt(sandstone, x, y, t), ssColourAt(sandstone, nx, ny, t)); n++;
    }
    step[name] = total / n;
  }
  const ranked = Object.entries(step).sort((a, b) => a[1] - b[1]);
  const along = ranked[0][0], ratio = ranked[ranked.length - 1][1] / ranked[0][1];
  assertFloor("sandstone is laid in beds", 300, along === "horizontal" ? Math.round(ratio * 100) : 0,
    `sandstone runs along ${along} at ${ratio.toFixed(2)}x. Its identity is being LAYERED — the ` +
    `stone lava cools into is isotropic at about 1.08x — so strata must run horizontally and ` +
    `strongly. Scored x100, and 0 if they stop being horizontal. If this fails, check the seam ` +
    `still drifts by column runs: per-cell jitter made the rock less layered than sand.`);
}

// A SHEENED slick (stardust's cosmic flag on oil) must read apart from plain oil in every contact
// a slick can make, and its flame apart from plain fire. Swept over contacts, not measured on an
// open pond: the heat, life and frost tints wash the sheen out if they are applied after it,
// which is why the sheen goes last. Floors set from the swept worst cases: 95 and 188.
{
  const NEAR = [MATERIAL.Empty, MATERIAL.Oil, MATERIAL.Water, MATERIAL.Moss, MATERIAL.Seed, MATERIAL.Wall, MATERIAL.Fire];
  const SLOW = [...TIMES, 6300, 9100];
  let worst = Infinity, at = null;
  for (const above of NEAR) for (const below of NEAR) for (const side of NEAR) for (const v of [0, 3, 7])
    for (const e of [36, 120]) for (const frozen of [0, CELL_FLAG.Frozen]) {
      const slick = (sheen) => board((put) => {
        for (let x = 8; x <= 16; x++) put(x, 6, MATERIAL.Oil, e, 20, sheen | frozen, v);
        put(12, 5, above, 60, 20, 0, v);
        put(12, 7, below, 60, 20, 0, v);
        put(13, 6, side, 60, 20, side === MATERIAL.Oil ? sheen | frozen : 0, v);
      });
      const plain = slick(0), sheened = slick(CELL_FLAG.Cosmic);
      for (const t of SLOW) {
        const d = redmean(colourAt(plain, 12, 6, t), colourAt(sheened, 12, 6, t));
        if (d < worst) { worst = d; at = `above ${above}, below ${below}, side ${side}, variant ${v}, energy ${e}, frozen ${!!frozen}, time ${t}`; }
      }
    }
  assertFloor("a sheened slick vs plain oil, in every contact", 85, Math.round(worst),
    `worst at ${at}. Stardust's sheen is a discovery a player bumps into; a sheen the slick's ` +
    `own contact tints wash out is not there to find. Keep it the last treatment oil gets.`);

  // A burning sheen flickers through the four firework hues, and one of them is gold, close to
  // fire's own colour, so a cell is near plain fire a quarter of the time by design. What must
  // hold is that every cell shows a colour somewhere in its flicker: the worst cell's best phase.
  let worstFlame = Infinity, flameAt = null;
  for (const e of [60, 150, 240]) for (const age of [0, 20, 60]) for (const v of [0, 1, 2, 3, 4, 5, 6, 7])
    for (const [x, y] of [[12, 6], [5, 9], [19, 3]]) {
      const flame = (sheen) => board((put) => {
        for (let i = 0; i < W; i++) put(i, 12, MATERIAL.Wall);
        put(x, y, MATERIAL.Fire, e, age, sheen, v);
        put(x, y + 1, MATERIAL.Oil, 36, 0, sheen);
      });
      const plain = flame(0), cosmic = flame(CELL_FLAG.Cosmic);
      let best = 0;
      for (let t = 0; t < 4000; t += 100) best = Math.max(best, redmean(colourAt(plain, x, y, t), colourAt(cosmic, x, y, t)));
      if (best < worstFlame) { worstFlame = best; flameAt = `energy ${e}, age ${age}, variant ${v}, at (${x},${y})`; }
    }
  assertFloor("a burning sheen's flame vs plain fire, best phase of the worst cell", 170, Math.round(worstFlame),
    `worst at ${flameAt}. A sheened slick burns "like a firework"; a flame cell that never leaves ` +
    `fire's own colour is a promise the picture does not keep. Tint it after the white-hot fleck.`);
}

// 11. A STAR SPARK MUST READ APART FROM A PLAIN ONE. A rocket a meteor lit throws a star shell
//     (FLAG_COSMIC on its sparks) in a colour of its own, so a meteor-lit volley reads apart from
//     a flame-lit one before it lands. Judged past the birth flash (age 3 and over), where both
//     are white-hot by design, and at the WORST moment of each pair, swept every 10 ms: both
//     twinkle, and a gate at the best moment passes a palette that comes within 17 of a blinking
//     plain spark.
{
  let worst = Infinity, at = null;
  for (const e of [40, 90, 155, 235]) for (const a of [3, 6, 10, 15]) for (const sv of [0, 1, 2, 3]) {
    const star = board((put) => put(12, 4, MATERIAL.Spark, e, a, CELL_FLAG.Cosmic, sv));
    for (const pe of [40, 155, 235]) for (const pa of [3, 10]) for (const pv of [0, 1, 2, 3]) {
      const plain = board((put) => put(12, 4, MATERIAL.Spark, pe, pa, 0, pv));
      for (let t = 0; t < 1000; t += 10) {
        const d = redmean(colourAt(star, 12, 4, t), colourAt(plain, 12, 4, t));
        if (d < worst) { worst = d; at = `star e${e} a${a} v${sv} vs plain e${pe} a${pa} v${pv}, t${t}`; }
      }
    }
  }
  assertFloor("a star shell's spark vs every plain spark, past the birth flash, worst moment", 70, Math.round(worst),
    `worst at ${at}. A meteor-lit shell must not read as a flame-lit one in the air at any moment: ` +
    `keep the star palette off white and off gold, rose, mint and sky, which a plain spark blinks between.`);
}

// 12. A THIN OIL SLICK MUST SHOW ON THE SOIL IT LIES ON. Poured oil rests as a sheet one cell
//     deep, and the slick that smothers a garden must not be the one slick you cannot find. Each
//     slick cell is judged against the NEAREST colour anywhere in the bed, not only the cell
//     under it, because soil's beds vary and matching any of them is enough to vanish. Swept over
//     ground energy and flags, oil variant, energy, frost and time. The film is not applied on
//     stone, where it would land on the grey. Three tiers, because the ground's own state cues
//     fight the film: ordinary soil, soil in every state (frozen and cosmic soil are tinted
//     toward ice and starlight too), and char's ash. A frozen slick on frozen wet soil is the
//     worst case: oil's frost tint comes after the film, and both cells are drawn as frost, which
//     is true.
{
  const ORDINARY = [0, CELL_FLAG.Wet];
  const EVERY = [...ORDINARY, CELL_FLAG.Frozen, CELL_FLAG.Wet | CELL_FLAG.Frozen, CELL_FLAG.Cosmic, CELL_FLAG.Wet | CELL_FLAG.Cosmic];
  const GROUNDS = [
    ["ordinary soil, dry to wet", MATERIAL.Soil, [0, 40, 120], ORDINARY, 75],
    ["soil in every state the sim gives it (frozen, cosmic)", MATERIAL.Soil, [0, 40, 120], EVERY, 25],
    ["char's ash, in every state", MATERIAL.Ember, [0, 12, shape.COLD_CHAR_ENERGY], EVERY, 55],
  ];
  for (const [name, ground, energies, flagSets, floor] of GROUNDS) {
    let worst = Infinity, at = null;
    for (const ge of energies) for (const gf of flagSets) for (let ov = 0; ov < 8; ov++) for (const oe of [0, 36]) for (const frozen of [0, CELL_FLAG.Frozen]) {
      const cells = board((put) => {
        for (let y = 7; y <= 12; y++) for (let x = 0; x < W; x++) put(x, y, ground, ge, 200, gf, x * 3 + y);
        for (let x = 3; x <= 22; x++) put(x, 6, MATERIAL.Oil, oe, 20, frozen, ov + x);
      });
      for (const t of TIMES) {
        const bed = [];
        for (let y = 7; y <= 11; y++) for (let x = 2; x <= 23; x++) bed.push(colourAt(cells, x, y, t));
        for (let x = 5; x <= 20; x++) {
          const slick = colourAt(cells, x, 6, t);
          const d = Math.min(...bed.map((b) => redmean(slick, b)));
          if (d < worst) { worst = d; at = `ground energy ${ge} flags ${gf}, oil variant ${ov}, energy ${oe}, frozen ${!!frozen}, x ${x}, time ${t}`; }
        }
      }
    }
    assertFloor(`a one-deep oil slick lying on ${name}`, floor, worst,
      `worst at ${at}. Oil's smothering is an absence, seeds that never come up, and when the slick ` +
      `that causes it cannot be seen the garden just looks broken. Keep the film on a sheet lying on it.`);
  }
}

// 13. A HEAD'S OUTLINE. Open air touching a petal is drawn in a deep shade of the plant's own
//     colour, so a head reads as a drawn shape with an edge: a petal is one cell, so the tones a
//     reference sheet ramps through inside each petal cannot exist here, and the edge is the part
//     of that depth that can. It is drawn on EMPTY cells, which no flower check above looks at,
//     so it gets its own three questions, each swept over species, placement, petal energy, state
//     and time:
//
//       - does the ring show against the night it is drawn on? Charred is left out on
//         purpose: a burnt head has no lit edge, and its ring goes into the dark;
//       - does it stay an EDGE, darker than the head it outlines, rather than reading as one
//         more petal that changes the head's shape? Against the head's mean, not the petal it
//         touches: a poppy's blotch and a sunflower's disc reach the rim, and a ring is the
//         plant's colour deepened, not darker than its darkest mark;
//       - is it absent round a bud and a seed head? Each is one cell on a stalk, and they read
//         apart from each other only at that cell (check 3), so a ring must not dress either.
{
  // A flower board of its own, as in check 6: big heads outgrow the shared one.
  const { board, colourAt, width: W, height: H } = grid(30, 26);
  const POSITIONS = [[15, 16], [11, 16], [18, 17], [13, 17]];
  const head = (variant, flags, [cx, cy], energy, petals, crown) => board((put) => {
    for (let x = 0; x < W; x++) put(x, H - 2, MATERIAL.Wall, 0, 40, 0, x);
    put(cx, H - 3, MATERIAL.Soil, 120, 40, CELL_FLAG.Wet);
    for (let y = cy + 1; y <= H - 4; y++) put(cx, y, MATERIAL.Stem, 20, 50, y === H - 4 ? CELL_FLAG.Rooted : 0, variant);
    put(cx, cy, MATERIAL.Flower, crown[0], crown[1], CELL_FLAG.Rooted | flags, variant);
    if (petals) for (const [dx, dy] of ENGINE_BLOOM_SHAPES[variant]) put(cx + dx, cy + dy, MATERIAL.Flower, energy, 180, flags, variant);
  });
  const kindAt = (cells, x, y) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : cells[(y * W + x) * STRIDE]);
  const rooted = (cells, x, y) => (cells[(y * W + x) * STRIDE + 6] & CELL_FLAG.Rooted) !== 0;
  const CARDINAL = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  // Each empty cell beside a flower cell, with the flower cell it touches.
  const besideFlowers = (cells, petalsOnly) => {
    const out = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (kindAt(cells, x, y) !== MATERIAL.Empty) continue;
      const by = CARDINAL.map(([dx, dy]) => [x + dx, y + dy])
        .find(([nx, ny]) => kindAt(cells, nx, ny) === MATERIAL.Flower && !(petalsOnly && rooted(cells, nx, ny)));
      if (by) out.push([x, y, by]);
    }
    return out;
  };
  const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Every mix of the four flags a head can carry at once, except charred without frost (its ring
  // goes dark on purpose). Single flags are not enough: states stack, and frost on a charred
  // petal must frost its ring too.
  const STATES = [];
  for (let m = 0; m < 16; m++) {
    const flags = [CELL_FLAG.Wet, CELL_FLAG.Frozen, CELL_FLAG.Cosmic, CELL_FLAG.Scorched].filter((_, i) => m & (1 << i));
    if (m & 8 && !(m & 2)) continue;
    STATES.push([["wet", "frozen", "moonlit", "charred"].filter((_, i) => m & (1 << i)).join("+") || "plain", flags.reduce((a, f) => a | f, 0)]);
  }
  let night = Infinity, nightAt = null, edge = Infinity, edgeAt = null;
  // A ring's colour depends only on its species, its petal's state and the sky behind it, so its
  // distance from the sky is swept over every distinct tone of the wash, at one placement: a few
  // picked tones miss the true minimum.
  for (let v = 0; v < 8; v++) for (const [state, flags] of STATES) {
    const cells = head(v, flags, POSITIONS[0], 90, true, [95, 200]);
    const [x, y] = besideFlowers(cells, true)[0];
    for (const behind of WASH_TONES) {
      const d = redmean(colourAt(cells, x, y, 0, behind), behind);
      if (d < night) { night = d; nightAt = `species ${v}, ${state}, night ${behind}`; }
    }
  }
  for (let v = 0; v < 8; v++) for (const [state, flags] of STATES) for (const p of POSITIONS) for (const e of [90, 60, 40]) {
    const cells = head(v, flags, p, e, true, [95, 200]);
    for (const t of TIMES) {
      const petals = ENGINE_BLOOM_SHAPES[v].map(([dx, dy]) => luma(colourAt(cells, p[0] + dx, p[1] + dy, t)));
      const headLuma = petals.reduce((a, b) => a + b, 0) / petals.length;
      for (const [x, y] of besideFlowers(cells, true)) for (const behind of NIGHTS) {
        const ring = colourAt(cells, x, y, t, behind);
        const step = Math.round(headLuma - luma(ring));
        if (step < edge) { edge = step; edgeAt = `species ${v}, ${state}, crown at ${p}, petal energy ${e}, ring (${x},${y}), night ${behind}`; }
      }
    }
  }
  assertFloor("a head's outline against the night it is drawn on", 110, night,
    `worst at ${nightAt}. An outline the night swallows draws no edge at all.`);
  // 28: a head draws its own dark rim inside it, and its ring cannot go darker without sinking
  // into the night (the check above). Swept worst 30, a wet, frozen, moonlit sunflower.
  assertFloor("a head's outline is darker than the head it edges (luminance)", 28, edge,
    `worst at ${edgeAt}. A ring as bright as its petal reads as one more petal, and the head changes shape.`);
  let bare = 0, bareAt = null;
  for (let v = 0; v < 8; v++) for (const p of POSITIONS) for (const [stage, crown] of [["bud", [90, 20]], ["seed head", [0, shape.PETAL_SHED_AGE + 200]]]) {
    const cells = head(v, 0, p, 0, false, crown);
    for (const t of TIMES) for (const [x, y] of besideFlowers(cells, false)) for (const behind of NIGHTS) {
      const d = redmean(colourAt(cells, x, y, t, behind), behind);
      if (d > bare) { bare = d; bareAt = `species ${v}, ${stage}, crown at ${p}, cell (${x},${y})`; }
    }
  }
  if (bare > 0) {
    failures.push(`the air round a bud or a seed head is drawn ${bare} off the night, at ${bareAt}. ` +
      `Only petals are outlined: a ring would dress the two ends of a plant's life alike.`);
  } else {
    checks.push({ label: "no outline round a bud or a seed head (cells off the night: none)", floor: 0, worst: 0, detail: "" });
  }
}

// --------------------------------------------------------------------- water that moves
//
// Currents are drawn from the clock and from neighbours, so a pure-function sweep would prove
// only that the formula runs, and a test of the renderer's own reading can pass while nothing
// draws. This plays a painted pour on the real engine and judges by the pixels, by where a cell
// IS, never by the renderer's own reading of it: take any one of the four away and this fails.
{
  const { createFallbackEngine } = compileApp("probe-engine", ["engine.ts", "materials.ts"]).load("engine");
  const W = 96, H = 56, POUR_ENDS = 480, SETTLED = 1600;
  const FALL_FLOOR = 80, SURFACE_FLOOR = 100, BODY_FLOOR = 70, BODY_STEP_CAP = 55;
  // Depth is absorption, so a tone falls fast and then flattens; a stream whitens as it falls and
  // its strands stretch as gravity spreads them.
  const DEEP_GAP_FLOOR = 40, DEEP_45 = 120, WHITENS_FLOOR = 12, STRETCH_FLOOR = 1.3, FLASH_CAP = 0.75, STRIPE_CAP = 8, STREAM_DARK_FLOOR = 85, MASS_DARK = 70, MASS_DARK_CAP = 0.02;
  // Foam is the one bright water that holds still: a glint or a dash passes, and the plain body
  // never gets this bright. A brightness bar alone sat above the foam it was hunting (185-207).
  const FOAM_LUM = 150, FOAM_SWING = 30;
  const lum = ([r, g, b]) => r * 0.3 + g * 0.59 + b * 0.11;
  const CLOCK = Array.from({ length: 64 }, (_, i) => 1000 + i * 60);
  const worst = { fall: Infinity, surface: Infinity, body: Infinity, step: 0, foamPour: Infinity, foamSettled: 0, foamBottle: 0 };
  const clockOf = (cells, x, y) => CLOCK.map((time) => { const o = (y * W + x) * 8; return colorForCell({ kind: cells[o], variant: cells[o + 1], age: cells[o + 2] | (cells[o + 3] << 8),
    energy: cells[o + 4] | (cells[o + 5] << 8), flags: cells[o + 6] | (cells[o + 7] << 8), time, cells, width: W, height: H, x, y }); });
  const isFoam = (tones, swing) => swing < FOAM_SWING && Math.min(...tones.map(lum)) > FOAM_LUM;
  for (const seed of [11, 12, 13]) {
    const e = createFallbackEngine(W, H, seed);
    const paint = (x, y, r, m) => e.paint(x, y, r, m, 100);
    for (let x = 4; x <= 40; x++) paint(x, 20, 0, MATERIAL.Wall);
    for (let y = 15; y <= 20; y++) paint(4, y, 0, MATERIAL.Wall);
    for (let x = 30; x <= 90; x++) paint(x, 52, 0, MATERIAL.Wall);
    for (let y = 36; y <= 52; y++) { paint(30, y, 0, MATERIAL.Wall); paint(90, y, 0, MATERIAL.Wall); }
    let foamPour = 0, fall = Infinity;
    for (let t = 1; t <= SETTLED; t++) {
      if (t <= POUR_ENDS && t % 3 === 0) paint(12, 8, 1, MATERIAL.Water);
      e.tick();
      const sample = t === SETTLED || (t >= 400 && t <= POUR_ENDS && t % 8 === 0);
      if (!sample) continue;
      const cells = e.getCellBytes();
      const kind = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : cells[(y * W + x) * 8]);
      const water = (x, y) => kind(x, y) === MATERIAL.Water;
      const seen = { fall: [], surface: [], body: [] };
      let foam = 0, steps = 0, stepCount = 0;
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        if (!water(x, y)) continue;
        const tones = clockOf(cells, x, y);
        const swing = Math.max(...tones.map((c) => redmean(tones[0], c)));
        const foamy = isFoam(tones, swing);
        if (foamy) foam++;
        const sideways = water(x - 1, y) || water(x + 1, y);
        if (kind(x, y + 1) === MATERIAL.Empty || (!sideways && water(x, y - 1) && water(x, y + 1))) seen.fall.push(swing);
        else if (foamy) continue;
        else if (!water(x, y - 1)) seen.surface.push(swing);
        else if (sideways) {
          seen.body.push(swing);
          if (water(x + 1, y) && water(x, y - 1) && water(x + 1, y - 1)) { steps += redmean(tones[0], clockOf(cells, x + 1, y)[0]); stepCount++; }
        }
      }
      if (t === SETTLED) {
        worst.foamSettled = Math.max(worst.foamSettled, foam);
        const mean = (a) => a.reduce((n, v) => n + v, 0) / (a.length || 1);
        worst.surface = Math.min(worst.surface, seen.surface.length < 20 ? 0 : mean(seen.surface));
        worst.body = Math.min(worst.body, seen.body.length < 100 ? 0 : mean(seen.body));
        worst.step = Math.max(worst.step, stepCount < 100 ? Infinity : steps / stepCount);
      } else {
        foamPour = Math.max(foamPour, foam);
        const mean = seen.fall.reduce((n, v) => n + v, 0) / (seen.fall.length || 1);
        if (seen.fall.length >= 10) fall = Math.min(fall, mean);
      }
    }
    worst.foamPour = Math.min(worst.foamPour, foamPour);
    // A seed that never showed ten falling cells is a failure, not a pass by omission: left at
    // Infinity, this gate could not see the bug it exists for.
    worst.fall = Math.min(worst.fall, Number.isFinite(fall) ? fall : 0);
    e.dispose();

    // A sealed bottle: still water with walls for neighbours, a one-cell neck on a reservoir.
    const b = createFallbackEngine(W, H, seed);
    const put = (x, y, m) => b.paint(x, y, 0, m, 100);
    for (let x = 18; x <= 42; x++) for (let y = 31; y <= 46; y++) put(x, y, MATERIAL.Water);
    for (let y = 20; y <= 28; y++) put(30, y, MATERIAL.Water);
    for (let y = 19; y <= 29; y++) { put(28, y, MATERIAL.Wall); put(32, y, MATERIAL.Wall); }
    put(30, 18, MATERIAL.Wall);
    for (let x = 16; x <= 28; x++) put(x, 29, MATERIAL.Wall);
    for (let x = 32; x <= 44; x++) put(x, 29, MATERIAL.Wall);
    for (let x = 16; x <= 44; x++) put(x, 48, MATERIAL.Wall);
    for (let y = 29; y <= 48; y++) { put(16, y, MATERIAL.Wall); put(44, y, MATERIAL.Wall); }
    for (let t = 0; t < 300; t++) b.tick();
    const sealed = b.getCellBytes();
    let inBottle = 0;
    for (let y = 19; y < 48; y++) for (let x = 17; x < 44; x++) {
      if (sealed[(y * W + x) * 8] !== MATERIAL.Water) continue;
      inBottle++;
      const tones = clockOf(sealed, x, y);
      if (isFoam(tones, Math.max(...tones.map((c) => redmean(tones[0], c))))) worst.foamBottle++;
    }
    if (inBottle < 200) failures.push(`the sealed bottle holds ${inBottle} cells of water: the scene has leaked, so it proves nothing.`);
    b.dispose();
  }
  // Depth, from a painted pond: the tone per row, averaged over the clock and the width.
  const d = createFallbackEngine(W, H, 21);
  for (let x = 30; x <= 90; x++) d.paint(x, 52, 0, MATERIAL.Wall, 100);
  for (let y = 16; y <= 52; y++) { d.paint(30, y, 0, MATERIAL.Wall, 100); d.paint(90, y, 0, MATERIAL.Wall, 100); }
  for (let x = 33; x <= 87; x++) for (let y = 22; y <= 50; y++) d.paint(x, y, 0, MATERIAL.Water, 100);
  for (let t = 0; t < 400; t++) d.tick();
  const pond = d.getCellBytes();
  let surface = 0;
  for (let y = 1; y < H && !surface; y++) if (pond[(y * W + 60) * 8] === MATERIAL.Water) surface = y;
  const toneAt = (depth) => { let sum = 0, n = 0; for (let x = 40; x <= 80; x += 3) { const tones = clockOf(pond, x, surface + depth); sum += tones.reduce((a, c) => a + lum(c), 0); n += tones.length; } return sum / n; };
  const [near, middle, far] = [toneAt(3), toneAt(11), toneAt(23)];
  let deepNight = Infinity;
  for (const tone of clockOf(pond, 60, surface + 23)) for (const behind of [nightWash.WASH_DEEP, nightWash.WASH_INDIGO, nightWash.WASH_VIOLET]) deepNight = Math.min(deepNight, redmean(tone, behind));
  d.dispose();
  // A tall fall: the stream, row by row, by what the cells are and where they are.
  const f = createFallbackEngine(W, H, 22);
  for (let x = 4; x <= 30; x++) f.paint(x, 6, 0, MATERIAL.Wall, 100);
  for (let y = 2; y <= 6; y++) f.paint(4, y, 0, MATERIAL.Wall, 100);
  for (let x = 20; x <= 70; x++) f.paint(x, 52, 0, MATERIAL.Wall, 100);
  for (let y = 34; y <= 52; y++) { f.paint(20, y, 0, MATERIAL.Wall, 100); f.paint(70, y, 0, MATERIAL.Wall, 100); }
  for (let x = 23; x <= 67; x++) for (let y = 38; y <= 50; y++) f.paint(x, y, 0, MATERIAL.Water, 100);
  let whitens = -Infinity, stretch = 0, frames = 0, flash = 0, stripe = Infinity, stripeSeen = 0, streamDark = Infinity, streamCells = 0;
  const part = { upper: { sum: 0, cells: 0 }, lower: { sum: 0, cells: 0 } };
  const avg = (r) => r.reduce((a, v) => a + v, 0) / r.length;
  // A thread has gaps, so one frame is not enough of a stream to judge: this reads several.
  for (let t = 1; t <= 400; t++) {
    if (t % 3 === 0) f.paint(12, 1, 1, MATERIAL.Water, 100);
    f.tick();
    if (t < 240 || t % 2) continue;
    const stream = f.getCellBytes();
    // Every water cell in the open air, clumps included: nothing up here is deep.
    for (let y = 10; y < 33; y++) for (let x = 26; x < 44; x++) {
      if (stream[(y * W + x) * 8] !== MATERIAL.Water) continue;
      streamCells++;
      streamDark = Math.min(streamDark, avg(clockOf(stream, x, y).slice(0, 8).map(lum)));
    }
    if (t < 300 || t % 10) continue;
    const rows = { upper: [], lower: [] };
    // Down to three rows off the pond: the mound where it lands is pond, and as dark.
    for (let y = 10; y < 30; y++) for (let x = 26; x < 40; x++) {
      if (stream[(y * W + x) * 8] !== MATERIAL.Water) continue;
      rows[y < 21 ? "upper" : "lower"].push(clockOf(stream, x, y).map(lum));
      break;
    }
    if (rows.upper.length < 5 || rows.lower.length < 5) continue;
    frames++;
    for (const name of ["upper", "lower"]) {
      part[name].sum += rows[name].reduce((a, r) => a + avg(r), 0);
      part[name].cells += rows[name].length;
    }
    // The pond under the stream against the pond beside it, on the same rows.
    const fellAt = (() => { for (let x = 26; x < 40; x++) if (stream[(30 * W + x) * 8] === MATERIAL.Water) return x; return -1; })();
    if (fellAt >= 0) {
      const mean = (x, y) => avg(clockOf(stream, x, y).map(lum));
      let under = 0, beside = 0;
      // Close neighbours: a heap under a fall is real depth, and it is broad. A stripe is narrow.
      for (let y = 42; y <= 48; y++) { under += mean(fellAt, y); beside += (mean(fellAt - 3, y) + mean(fellAt + 3, y)) / 2; }
      stripe = Math.min(stripe, (under - beside) / 7);
      stripeSeen++;
    }
  }
  if (frames >= 5) whitens = part.lower.sum / part.lower.cells - part.upper.sum / part.upper.cells;
  // Gravity, on a thread with no gaps: the painted stream above proves a stream gets its fall, and
  // its gaps would make this count noise. Strands spread out as they drop, and they run.
  const TW = 21, TH = 52, thread = new Uint8Array(TW * TH * 8);
  const lay = (x, y) => { thread[(y * TW + x) * 8] = MATERIAL.Water; };
  for (let x = 6; x <= 14; x++) lay(x, 0);
  for (let y = 1; y < TH - 1; y++) lay(10, y);
  const lineOf = (from, to, c) => { const line = []; for (let y = from; y < to; y++) line.push(lum(colorForCell({ kind: MATERIAL.Water, variant: 0, age: 0, energy: 0, flags: 0, time: CLOCK[c], cells: thread, width: TW, height: TH, x: 10, y }))); return line; };
  // Peaks, not a brightness bar: the stream whitens along this stretch, so one bar misses its top.
  const strands = (from, to) => { let peaks = 0; CLOCK.forEach((_, c) => { const line = lineOf(from, to, c); for (let i = 1; i < line.length - 1; i++) if (line[i] > line[i - 1] && line[i] >= line[i + 1] && line[i] - Math.min(...line.slice(Math.max(0, i - 3), i + 4)) > 8) peaks++; }); return peaks; };
  const [above, below] = [strands(5, 20), strands(25, 40)];
  stretch = above / Math.max(1, below);
  CLOCK.forEach((_, c) => { const line = lineOf(25, 40, c); const bar = Math.min(...line) + 25; flash = Math.max(flash, line.filter((v) => v > bar).length / line.length); });
  // Clumps in a stream, near enough the lip for a column to reach the pool above. Sizes up to what
  // a held brush drops: the sim makes these, and nothing about one is the bottom of a lake.
  for (const tall of [2, 4, 8, 12]) {
    for (let x = 9; x <= 11; x++) for (let y = 12; y < 40; y++) { if (x !== 10) thread[(y * TW + x) * 8] = 0; }
    for (let x = 9; x <= 11; x++) for (let y = 12; y < 12 + tall; y++) lay(x, y);
    for (let y = 12; y < 12 + tall; y++) for (let c = 0; c < CLOCK.length; c += 4) streamDark = Math.min(streamDark, lum(colorForCell({ kind: MATERIAL.Water, variant: 0, age: 0, energy: 0, flags: 0, time: CLOCK[c], cells: thread, width: TW, height: TH, x: 10, y })));
  }
  // A held big brush, painted as the app paints water. Its body stays a mass in the air, so this
  // measures the share of that drawn as dark as the deep end of a pond.
  const mass = createFallbackEngine(W, H, 23);
  for (let x = 2; x < W - 2; x++) mass.paint(x, H - 3, 0, MATERIAL.Wall, 100);
  let aloft = 0, aloftDark = 0;
  for (let t = 1; t <= 120; t++) {
    if (t % 3 === 0) mass.paint(48, 8, 12, MATERIAL.Water, 55);
    mass.tick();
    if (t < 30 || t % 10) continue;
    const cells = mass.getCellBytes();
    for (let y = 2; y < 40; y++) for (let x = 2; x < W - 2; x++) {
      if (cells[(y * W + x) * 8] !== MATERIAL.Water) continue;
      let down = y + 1;
      while (down < H && cells[(down * W + x) * 8] === MATERIAL.Water) down++;
      if (down >= H || cells[(down * W + x) * 8] !== MATERIAL.Empty) continue;
      aloft++;
      if (lum(clockOf(cells, x, y)[0]) < MASS_DARK) aloftDark++;
    }
  }
  mass.dispose();
  const aloftShare = aloft ? aloftDark / aloft : 1;
  f.dispose();
  note(`Water's depth and fall: luminance ${near.toFixed(0)} near, ${middle.toFixed(0)} middle, ${far.toFixed(0)} deep; deepest ${deepNight} off the night; stream ${whitens.toFixed(0)} brighter in its lower half, ${stretch.toFixed(2)}x more strands high on a thread than low on it, at most ${(flash * 100).toFixed(0)}% of its low stretch lit at once, darkest of ${streamCells} airborne cells ${streamDark.toFixed(0)}, ${(aloftShare * 100).toFixed(2)}% of ${aloft} cells of a held brush's mass drawn deep; the pond under it ${stripe.toFixed(0)} off the pond beside it.`);
  if (!(near - far >= DEEP_GAP_FLOOR)) failures.push(`deep water: luminance ${near.toFixed(0)} near the surface and ${far.toFixed(0)} deep, gap under ${DEEP_GAP_FLOOR}. Depth has stopped showing.`);
  if (!(near - middle > middle - far)) failures.push(`deep water falls ${(near - middle).toFixed(0)} then ${(middle - far).toFixed(0)}: absorption is fast near the surface and flattens. This is a straight fade.`);
  if (!(deepNight >= DEEP_45)) failures.push(`deep water is ${deepNight} off the night sky, floor ${DEEP_45}. The bottom of a pond has sunk into the sky.`);
  if (!(whitens >= WHITENS_FLOOR)) failures.push(`a falling stream is only ${whitens.toFixed(0)} brighter in its lower half, floor ${WHITENS_FLOOR}. It has stopped taking on air.`);
  if (!(flash > 0 && flash <= FLASH_CAP)) failures.push(`${(flash * 100).toFixed(0)}% of a stream's lower half lit at once, cap ${FLASH_CAP * 100}%. It is flashing as one, not running.`);
  if (!(stripeSeen >= 3 && Number.isFinite(stripe))) failures.push(`the pond under a stream was compared on ${stripeSeen} frames: this check has seen nothing.`);
  if (!(stripe >= -STRIPE_CAP)) failures.push(`the pond under a stream is ${stripe.toFixed(0)} darker than the pond beside it, cap ${STRIPE_CAP}: the stream is counting as depth.`);
  if (!(aloft >= 500 && aloftShare <= MASS_DARK_CAP)) failures.push(`${(aloftShare * 100).toFixed(1)}% of ${aloft} cells of a falling mass draw as deep as a pond's floor, cap ${MASS_DARK_CAP * 100}%.`);
  if (!(streamCells >= 200 && streamDark >= STREAM_DARK_FLOOR)) failures.push(`the darkest of ${streamCells} airborne water cells is ${streamDark.toFixed(0)}, floor ${STREAM_DARK_FLOOR}: water in the air is drawing as deep water.`);
  if (!(stretch >= STRETCH_FLOOR)) failures.push(`a falling stream has ${stretch.toFixed(2)}x more strands a row near the lip than below, floor ${STRETCH_FLOOR}. Gravity has stopped stretching them.`);
  note(`\nWater on a painted pour, worst of 3 seeds: falling swing ${worst.fall.toFixed(0)} (floor ${FALL_FLOOR}), surface ${worst.surface.toFixed(0)} (floor ${SURFACE_FLOOR}), body ${worst.body.toFixed(0)} (floor ${BODY_FLOOR}), body step ${worst.step.toFixed(0)} (cap ${BODY_STEP_CAP}), foam ${worst.foamPour} cells under a pour, ${worst.foamSettled} on the settled pond, ${worst.foamBottle} in a sealed bottle.`);
  if (!(worst.fall >= FALL_FLOOR)) failures.push(`falling water: mean swing over the clock ${worst.fall.toFixed(0)}, floor ${FALL_FLOOR}. A stream has stopped showing its streaks.`);
  if (!(worst.surface >= SURFACE_FLOOR)) failures.push(`a pond's surface: mean swing ${worst.surface.toFixed(0)}, floor ${SURFACE_FLOOR}. Glints have stopped travelling.`);
  if (!(worst.body >= BODY_FLOOR)) failures.push(`a pond's body: mean swing ${worst.body.toFixed(0)}, floor ${BODY_FLOOR}. The current has stopped drifting.`);
  if (!(worst.step <= BODY_STEP_CAP)) failures.push(`a pond's body: neighbouring cells step ${worst.step.toFixed(0)}, cap ${BODY_STEP_CAP}. The speckle is back, and bands do not read through it.`);
  if (worst.foamPour < 1) failures.push("no foam under a pour: nothing marks where falling water lands.");
  if (worst.foamSettled > 0) failures.push(`${worst.foamSettled} cells of foam on a settled pond: foam has to mean water is landing there.`);
  if (worst.foamBottle > 0) failures.push(`${worst.foamBottle} cells of foam in a sealed bottle: still water between walls is not falling.`);
}

// ------------------------------------------------------------------- heat, as heat behaves
//
// Colour is temperature, on one scale shared by fire, lava and embers. Each must also keep what
// makes it itself: flicker, crust, grain.
{
  const { createFallbackEngine } = compileApp("probe-heat", ["engine.ts", "materials.ts"]).load("engine");
  const lum = ([r, g, b]) => r * 0.3 + g * 0.59 + b * 0.11;
  const avg = (r) => r.reduce((a, v) => a + v, 0) / (r.length || 1);
  const W = 96, H = 72;
  const colourOf = (cells, x, y, time) => { const o = (y * W + x) * 8; return colorForCell({ kind: cells[o], variant: cells[o + 1], age: cells[o + 2] | (cells[o + 3] << 8),
    energy: cells[o + 4] | (cells[o + 5] << 8), flags: cells[o + 6] | (cells[o + 7] << 8), time, cells, width: W, height: H, x, y }); };
  const e = createFallbackEngine(W, H, 31);
  const p = (x, y, r, m, d = 100) => e.paint(x, y, r, m, d);
  for (let x = 2; x <= 94; x++) p(x, 68, 0, MATERIAL.Stone);
  for (let x = 10; x <= 30; x++) for (let y = 60; y <= 66; y++) p(x, y, 0, MATERIAL.Wood);
  for (let y = 52; y <= 68; y++) { p(50, y, 0, MATERIAL.Stone); p(90, y, 0, MATERIAL.Stone); }
  for (let x = 53; x <= 87; x++) for (let y = 56; y <= 66; y++) p(x, y, 0, MATERIAL.Lava);
  const tips = [], inner = [], fireSwing = [];
  let crust = [], body = [], bodySwing = [], steps = [], cracks = 0;
  for (let t = 1; t <= 260; t++) {
    if (t >= 90 && t % 3 === 0) p(20, 56, 4, MATERIAL.Fire, 55);
    e.tick();
    if (t < 120 || t % 20) continue;
    const c = e.getCellBytes();
    const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : c[(y * W + x) * 8]);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const k = at(x, y);
      if (k === MATERIAL.Fire) {
        const l = [0, 45, 90, 135, 180, 225, 270, 315].map((ms) => colourOf(c, x, y, 1000 + ms));
        (at(x, y - 1) !== MATERIAL.Fire ? tips : at(x, y - 2) === MATERIAL.Fire ? inner : []).push(avg(l.map(lum)));
        fireSwing.push(Math.max(...l.map((q) => redmean(l[0], q))));
      } else if (k === MATERIAL.Lava && t === 260) {
        const a = colourOf(c, x, y, 2000);
        const shallow = at(x, y - 1) !== MATERIAL.Lava || at(x, y - 2) !== MATERIAL.Lava;
        if (shallow) { crust.push(lum(a)); if (lum(a) > 130) cracks++; continue; }
        if (at(x - 1, y) !== MATERIAL.Lava || at(x + 1, y) !== MATERIAL.Lava || at(x, y + 1) !== MATERIAL.Lava) continue;
        body.push(lum(a));
        if (at(x + 1, y + 1) === MATERIAL.Lava && at(x + 2, y) === MATERIAL.Lava) steps.push(redmean(a, colourOf(c, x + 1, y, 2000)));
        bodySwing.push(Math.max(...[3000, 6000, 9000, 12000].map((ms) => redmean(a, colourOf(c, x, y, 2000 + ms)))));
      }
    }
  }
  e.dispose();
  // Licks run up: a flame now looks like the row below it a moment ago, not the row above.
  const FW = 9, FH = 40, flame = new Uint8Array(FW * FH * 8);
  for (let y = 1; y < FH; y++) flame[(y * FW + 4) * 8] = MATERIAL.Fire;
  const lickAt = (y, time) => lum(colorForCell({ kind: MATERIAL.Fire, variant: 0, age: 100, energy: 0, flags: 0, time, cells: flame, width: FW, height: FH, x: 4, y }));
  let up = 0, down = 0;
  for (let y = 10; y < 34; y++) for (let t = 0; t < 40; t++) { up += Math.abs(lickAt(y, t * 70) - lickAt(y + 1, t * 70 - 45)); down += Math.abs(lickAt(y, t * 70) - lickAt(y - 1, t * 70 - 45)); }
  // Smoke pales as it rises, and thin vapour lets the sky through.
  const sky = [];
  for (let y = 0; y < 60; y += 3) for (let x = 0; x < 90; x += 3) sky.push([x, y, lum(nightWash.washAt(x, y))]);
  sky.sort((a, b) => a[2] - b[2]);
  const [dimX, dimY] = sky[0], [litX, litY] = sky[sky.length - 1];
  const puff = (age, kind, x, y, backdrop) => { const c = new Uint8Array(W * H * 8); const o = (y * W + x) * 8; c[o] = kind; c[o + 2] = age; return colorForCell({ kind, variant: 0, age, energy: 0, flags: 0, time: 0, cells: c, width: W, height: H, x, y, backdrop }); };
  // Over black and over white, to tell what colour it is from how much of the sky it hides.
  const puffBody = (age) => { const [dark, light] = [0, 255].map((v) => lum(puff(age, MATERIAL.Smoke, 0, 0, [v, v, v]))); return dark / Math.max(0.05, 1 - (light - dark) / 255); };
  const smokeRise = puffBody(90) - puffBody(10);
  const seeThrough = (lum(puff(90, MATERIAL.Smoke, litX, litY)) - lum(puff(90, MATERIAL.Smoke, dimX, dimY))) / Math.max(1, sky[sky.length - 1][2] - sky[0][2]);
  // A log keeps its grain at full heat, and a hot coal outshines a warm one.
  const coals = (energy, time) => { const out = []; for (let x = 2; x < 40; x++) { const c = new Uint8Array(W * H * 8); for (let y = 8; y < 13; y++) for (let i = 0; i < W; i++) { const o = (y * W + i) * 8; c[o] = MATERIAL.Ember; c[o + 4] = energy; } out.push(lum(colorForCell({ kind: MATERIAL.Ember, variant: 0, age: 0, energy, flags: 0, time, cells: c, width: W, height: H, x, y: 10 }))); } return out; };
  const hot = coals(220, 1000), warm = coals(90, 1000);
  // A log's held cracks (energy 66-90 in the sim, on the grain) have to show against the char.
  const crackOverChar = avg(coals(80, 1000)) - avg(coals(30, 1000));
  // Grain is what stays put: the bed's heat wave averages out over its own period (2094 ms), so
  // this cannot be satisfied by the wave. Worst of three heats, or it says nothing about a dying log.
  const grain = Math.min(...[90, 160, 220].map((energy) => {
    const phases = Array.from({ length: 12 }, (_, i) => coals(energy, 1000 + (i * 2094) / 12));
    const held = phases[0].map((_, x) => avg(phases.map((line) => line[x])));
    return Math.max(...held) - Math.min(...held);
  }));
  // All of lava dims as it cools, crust and cracks with it. And nothing in it may jump: watched
  // 16 ms apart over several seconds, a plate or a vein has to move, not flash.
  const LW = 40, LH = 14, pool = new Uint8Array(LW * LH * 8);
  const setPool = (energy) => { for (let y = 4; y < 12; y++) for (let x = 2; x < 38; x++) { const o = (y * LW + x) * 8; pool[o] = MATERIAL.Lava; pool[o + 4] = energy; } };
  const lavaAt = (x, y, energy, time) => colorForCell({ kind: MATERIAL.Lava, variant: 0, age: 0, energy, flags: 0, time, cells: pool, width: LW, height: LH, x, y });
  const poolMean = (energy, rows) => { setPool(energy); const out = []; for (let t = 0; t < 8; t++) for (let x = 3; x < 37; x++) for (const y of rows) out.push(lum(lavaAt(x, y, energy, 1000 + t * 900))); return avg(out); };
  const crustCools = poolMean(230, [4, 5]) - poolMean(70, [4, 5]);
  const bodyCools = poolMean(230, [8, 9]) - poolMean(70, [8, 9]);
  setPool(230);
  let lavaJump = 0;
  for (let t = 0; t < 400; t++) for (let x = 3; x < 37; x += 2) for (const y of [4, 5, 8, 10]) lavaJump = Math.max(lavaJump, redmean(lavaAt(x, y, 230, 1000 + t * 16), lavaAt(x, y, 230, 1016 + t * 16)));
  const measured = {
    insideOverTip: avg(inner) - avg(tips), fireSwing: avg(fireSwing), licksUp: down / Math.max(1, up),
    crustUnderBody: avg(body) - avg(crust), crackShare: cracks / Math.max(1, crust.length), lavaStep: avg(steps), lavaChurn: avg(bodySwing),
    smokeRise, seeThrough, grain, hotOverWarm: avg(hot) - avg(warm), crustCools, bodyCools, lavaJump, crackOverChar,
  };
  note(`\nHeat on painted scenes: ${inner.length} inner and ${tips.length} tip flame cells, ${body.length} lava body and ${crust.length} crust cells. ${Object.entries(measured).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(", ")}.`);
  // Each floor sits between the build's value and the same check sabotaged.
  const LAVA_STEP_CAP = 60, CRACK_CAP = 0.35, LAVA_JUMP_CAP = 90;
  const FLOORS = [
    ["insideOverTip", 55, "A flame's inside has to outshine its tips (81 built, 30 at one heat)."],
    ["fireSwing", 165, "Fire has stopped flickering (235 built, 101 without licks)."],
    ["licksUp", 4, "Licks have stopped running up the flame (13 built, 1.3 sideways)."],
    ["crustUnderBody", 46, "Lava has lost its crust (59 built, 34 without)."],
    ["lavaChurn", 80, "Lava has stopped churning (166 built, 0 frozen)."],
    ["smokeRise", 20, "Smoke has stopped paling as it rises (37 built, 0 in one grey)."],
    ["seeThrough", 0.5, "Thin vapour has stopped showing the sky (0.70 built, 0.29 fading to flat dark)."],
    ["grain", 19, "A bed has gone flat: nothing in it stays put once the heat wave averages out (26 built, 13 flat orange, 3 without flecks)."],
    ["crackOverChar", 8, "A log's held cracks no longer show against the char (15 built)."],
    ["crustCools", 8, "Lava's crust has stopped dimming as it cools (19 built, 0)."],
    ["bodyCools", 25, "Lava's body has stopped dimming as it cools (45 built, 0)."],
    ["crackShare", 0.05, "Lava's crust has no glowing cracks (0.24 built, 0)."],
    ["hotOverWarm", 55, "A hot coal has to outshine a warm one (82 built, 28)."],
  ];
  if (inner.length < 100 || tips.length < 100 || body.length < 200 || crust.length < 40) failures.push("the heat scene saw too little fire or lava to judge.");
  for (const [name, floor, why] of FLOORS) if (!(measured[name] >= floor)) failures.push(`heat: ${name} ${measured[name].toFixed(2)}, floor ${floor}. ${why}`);
  if (!(measured.lavaStep <= LAVA_STEP_CAP)) failures.push(`heat: lava's neighbouring cells step ${measured.lavaStep.toFixed(0)}, cap ${LAVA_STEP_CAP}. The confetti is back.`);
  if (!(measured.lavaJump <= LAVA_JUMP_CAP)) failures.push(`heat: lava jumps ${measured.lavaJump.toFixed(0)} between frames 16 ms apart, cap ${LAVA_JUMP_CAP}. Something is flashing instead of moving.`);
  if (!(measured.crackShare <= CRACK_CAP)) failures.push(`heat: ${(measured.crackShare * 100).toFixed(0)}% of lava's crust is lit, cap ${CRACK_CAP * 100}%. It has stopped being a crust.`);
}

// ---------------------------------------------------------------- moonwater's depth, oil's film
//
// Moonwater takes water's absorption in its own hue and oil's colour follows its thickness.
// Painted, played, judged by pixels and by where a cell IS: deep or shallow is counted here from
// the board, never read back from the renderer.
{
  const { createFallbackEngine } = compileApp("probe-liquids", ["engine.ts", "materials.ts"]).load("engine");
  const lum = ([r, g, b]) => r * 0.3 + g * 0.59 + b * 0.11;
  const avg = (r) => r.reduce((a, v) => a + v, 0) / (r.length || 1);
  const meanColour = (r) => [0, 1, 2].map((i) => avg(r.map((c) => c[i])));
  const W = 160, H = 72;
  const e = createFallbackEngine(W, H, 41);
  const p = (x, y, r, m, d = 100) => e.paint(x, y, r, m, d);
  for (let x = 2; x <= 157; x++) p(x, 68, 0, MATERIAL.Wall);
  for (const wall of [2, 34, 66, 96, 125, 157]) for (let y = 30; y <= 68; y++) p(wall, y, 0, MATERIAL.Wall);
  // Moonwater, moonwater under water, an oil pool, a pond for a slick, and deep water to compare.
  for (let y = 36; y <= 66; y += 2) for (let x = 5; x <= 31; x += 2) p(x, y, 1, MATERIAL.Moonwater);
  for (let y = 36; y <= 66; y += 2) for (let x = 37; x <= 63; x += 2) p(x, y, 1, y < 54 ? MATERIAL.Water : MATERIAL.Moonwater);
  for (let y = 44; y <= 66; y += 2) for (let x = 69; x <= 93; x += 2) p(x, y, 1, MATERIAL.Oil);
  for (let y = 58; y <= 66; y += 2) for (let x = 99; x <= 123; x += 2) p(x, y, 1, MATERIAL.Water);
  for (let y = 36; y <= 66; y += 2) for (let x = 128; x <= 154; x += 2) p(x, y, 1, MATERIAL.Water);
  for (let t = 1; t <= 300; t++) {
    if (t >= 100 && t < 124 && t % 6 === 0) p(104 + (t % 18), 40, 2, MATERIAL.Oil, 55);
    e.tick();
  }
  const c = e.getCellBytes();
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : c[(y * W + x) * 8]);
  const colourOf = (x, y, time) => { const o = (y * W + x) * 8; return colorForCell({ kind: c[o], variant: c[o + 1], age: c[o + 2] | (c[o + 3] << 8), energy: c[o + 4] | (c[o + 5] << 8),
    flags: c[o + 6] | (c[o + 7] << 8), time, cells: c, width: W, height: H, x, y }); };
  // Liquid above a cell, moonwater and water as one body: the board's depth, not the renderer's.
  const liquidAbove = (x, y) => { let n = 0; while (at(x, y - n - 1) === MATERIAL.Moonwater || at(x, y - n - 1) === MATERIAL.Water) n++; return n; };
  const oilAbove = (x, y) => { let n = 0; while (at(x, y - n - 1) === MATERIAL.Oil) n++; return n; };
  const inside = (x, y) => at(x - 1, y) !== MATERIAL.Empty && at(x + 1, y) !== MATERIAL.Empty && at(x - 1, y) !== MATERIAL.Wall && at(x + 1, y) !== MATERIAL.Wall;
  const CLOCK = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => 2000 + i * 900);
  const seen = { moonShallow: [], moonDeep: [], moonUnderWater: [], waterDeep: [], moonSwing: [], moonTop: [], moonBody: [], poolSkin: [], poolDeep: [], poolTop: [], slick: [], oilBusy: [], oilSlides: [], moonLeft: [], moonRight: [], poolWarm: [] };
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const k = at(x, y);
    if (k === MATERIAL.Moonwater) {
      const depth = liquidAbove(x, y), mixed = x > 34;
      if (depth === 0) { if (!mixed) seen.moonTop.push(avg(CLOCK.map((t) => lum(colourOf(x, y, t))))); continue; }
      if (!inside(x, y)) continue;
      const tones = CLOCK.map((t) => colourOf(x, y, t));
      if (mixed) { if (depth >= 14) seen.moonUnderWater.push(avg(tones.map(lum))); continue; }
      seen.moonBody.push(avg(tones.map(lum)));
      seen.moonSwing.push(Math.max(...tones.map((q) => redmean(tones[0], q))));
      if (depth >= 2 && depth <= 4) seen.moonShallow.push(avg(tones.map(lum)));
      if (depth >= 15) seen.moonDeep.push(meanColour(tones));
      // Bands travel: 760 ms is two cells of drift, so the later frame matches this one shifted
      // the way they run. Moonwater's run right, against water's. Swing alone cannot see which.
      if (inside(x - 2, y) && inside(x + 2, y) && at(x - 2, y) === MATERIAL.Moonwater && at(x + 2, y) === MATERIAL.Moonwater) for (const t of CLOCK) {
        const now = colourOf(x, y, t);
        seen.moonRight.push(redmean(now, colourOf(x + 2, y, t + 760)));
        seen.moonLeft.push(redmean(now, colourOf(x - 2, y, t + 760)));
      }
    } else if (k === MATERIAL.Water && x > 125 && liquidAbove(x, y) >= 15 && inside(x, y)) {
      seen.waterDeep.push(meanColour(CLOCK.map((t) => colourOf(x, y, t))));
    } else if (k === MATERIAL.Oil && x > 66 && x < 96) {
      const under = oilAbove(x, y);
      if (under === 0) seen.poolTop.push(x);
      else if (under === 1) { const skin = colourOf(x, y, 2000); seen.poolSkin.push(lum(skin)); seen.poolWarm.push(skin[0] - skin[2]); }
      else if (under >= 3) seen.poolDeep.push(lum(colourOf(x, y, 2000)));
    } else if (k === MATERIAL.Oil && x > 96 && x < 125 && oilAbove(x, y) === 0 && at(x, y + 1) === MATERIAL.Water) {
      seen.slick.push(x);
    }
  }
  // Across a surface at one moment, cells a band apart: a film has colours in it, a skin does not.
  const across = (xs, row) => { const out = []; for (const x of xs) { const y = row(x); if (y < 0) continue; for (const d of [8, 14, 20]) if (xs.includes(x + d) && row(x + d) >= 0) out.push(...CLOCK.map((t) => redmean(colourOf(x, y, t), colourOf(x + d, row(x + d), t)))); } return out; };
  const surfaceRow = (x) => { for (let y = 1; y < H - 1; y++) if (at(x, y) === MATERIAL.Oil) return y; return -1; };
  const slickSpread = avg(across(seen.slick, surfaceRow)), poolSpread = avg(across(seen.poolTop, surfaceRow));
  // A film slides. Frames 50 ms apart over ten seconds: a cell changes colour as a band passes it,
  // and a slick that changes on many frames has turned to noise or lost its slow drift.
  for (const x of seen.slick) { let last = colourOf(x, surfaceRow(x), 3000), moved = 0; for (let i = 1; i <= 200; i++) { const now = colourOf(x, surfaceRow(x), 3000 + i * 50); if (redmean(last, now) > 30) moved++; last = now; } seen.oilBusy.push(moved / 200); }
  // And it does slide: half a minute on, the same cell is a different colour.
  for (const x of seen.slick) for (const t of CLOCK) seen.oilSlides.push(redmean(colourOf(x, surfaceRow(x), t), colourOf(x, surfaceRow(x), t + 30000)));
  e.dispose();
  const moonDeep = meanColour(seen.moonDeep), waterDeep = meanColour(seen.waterDeep);
  const measured = {
    moonFalls: avg(seen.moonShallow) - lum(moonDeep),
    moonFromWater: redmean(moonDeep, waterDeep),
    moonFromNight: WASH_TONES.reduce((n, w) => Math.min(n, redmean(moonDeep, w)), Infinity),
    moonOneBody: avg(seen.moonShallow) - avg(seen.moonUnderWater),
    moonCurrent: avg(seen.moonSwing),
    moonTop: avg(seen.moonTop) - avg(seen.moonBody),
    moonRuns: avg(seen.moonLeft) - avg(seen.moonRight),
    slickSpread, slickOverPool: slickSpread - poolSpread, poolFilm: poolSpread, oilSlides: avg(seen.oilSlides),
    poolAmber: avg(seen.poolSkin) - avg(seen.poolDeep), poolWarm: avg(seen.poolWarm),
  };
  const oilBusy = avg(seen.oilBusy);
  note(`\nLiquids on painted scenes: ${seen.moonDeep.length} deep and ${seen.moonShallow.length} shallow moonwater, ${seen.moonUnderWater.length} under water, ${seen.waterDeep.length} deep water, ${seen.slick.length} slick and ${seen.poolTop.length} pool surface cells, ${seen.poolSkin.length} skin and ${seen.poolDeep.length} deep oil. ${Object.entries(measured).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(", ")}, oilBusy ${oilBusy.toFixed(3)}.`);
  // Each floor sits between the build's value and the same check sabotaged.
  const FLOORS = [
    ["moonFalls", 30, "Moonwater has lost its depth (58 built, 1 flat)."],
    ["moonFromWater", 90, "Deep moonwater has gone to water's navy (108 built, 72 on water's tones)."],
    ["moonFromNight", 150, "Deep moonwater is sinking into the night (244 built, 139 toward black)."],
    ["moonOneBody", 30, "Moonwater under water no longer counts the water above it (59 built, 3)."],
    ["moonCurrent", 50, "Moonwater's body has stopped drifting (70 built, 32 with still bands)."],
    ["moonTop", 96, "Moonwater's surface has lost its crescents (100 built, 93 without)."],
    ["moonRuns", 6, "Moonwater's bands no longer run against water's (15 built, 0 still, -12 reversed)."],
    ["slickSpread", 35, "A thin slick has lost its colours (69 built, 8 without the film, 4 in one colour)."],
    ["slickOverPool", 8, "A pool shows the same film as a slick: colour has stopped following thickness (26 built, -6)."],
    ["poolFilm", 34, "A pool's skin has lost its faint film (44 built, 27 without). A slick wins slickOverPool by more when this is gone, so that floor cannot say so."],
    ["oilSlides", 40, "A slick's film has stopped sliding (83 built, 0 frozen)."],
    ["poolAmber", 12, "A pool no longer falls from its skin to black (26 built, 0)."],
    ["poolWarm", 12, "The band under a pool's skin has lost its amber (24 built, 2 in grey, which poolAmber cannot see)."],
  ];
  for (const [name, floor, why] of FLOORS) if (!(measured[name] >= floor)) failures.push(`liquids: ${name} ${measured[name].toFixed(1)}, floor ${floor}. ${why}`);
  if (!(oilBusy <= 0.05)) failures.push(`liquids: a slick changes colour on ${(oilBusy * 100).toFixed(1)}% of frames, cap 5%. A film slides, it does not flicker (1.4% built, 14.6% at ten times the speed).`);
  if (seen.moonDeep.length < 100 || seen.moonShallow.length < 30 || seen.moonUnderWater.length < 30 || seen.waterDeep.length < 100 || seen.slick.length < 12 || seen.poolTop.length < 12 || seen.poolSkin.length < 12 || seen.poolDeep.length < 40) failures.push("the liquid scene saw too little moonwater or oil to judge.");
}

// Ink sinking through a pond. A cell with ink still to give is a stronger violet than one that has
// given it, and the blue water under a wisp is as dark as the water beside it.
{
  const W = 60, H = 50, TOP = 6, c = new Uint8Array(W * H * 8);
  const put = (x, y, kind, energy) => { const o = (y * W + x) * 8; c[o] = kind; c[o + 1] = (x * 5 + y * 3) % 8; c[o + 2] = 90; c[o + 4] = energy; c[o + 6] = CELL_FLAG.Cosmic | CELL_FLAG.Rooted; };
  for (let y = TOP; y < H; y++) for (let x = 0; x < W; x++) put(x, y, MATERIAL.Water, 0);
  for (let y = TOP; y < 28; y++) for (let x = 28; x < 32; x++) put(x, y, MATERIAL.Moonwater, 130);
  const colourOf = (x, y, time, energy) => { const o = (y * W + x) * 8; return colorForCell({ kind: c[o], variant: c[o + 1], age: 90, energy: energy ?? c[o + 4], flags: c[o + 6], time, cells: c, width: W, height: H, x, y }); };
  const lum = ([r, g, b]) => r * 0.3 + g * 0.59 + b * 0.11, clock = [...Array(24).keys()].map((i) => i * 430);
  const over = (xs, ys, f) => { let sum = 0, n = 0; for (const t of clock) for (const x of xs) for (const y of ys) { sum += f(x, y, t); n++; } return sum / n; };
  const wisp = [28, 29, 30, 31], beside = [10, 14, 18, 42, 46, 50], under = [29, 30, 31, 32, 33, 34];
  const spent = (ink) => over(wisp, [16, 20, 24], (x, y, t) => redmeanDistance(colourOf(x, y, t, 130 + ink), colourOf(x, y, t)));
  const below = over(wisp, under, (x, y, t) => lum(colourOf(x, y, t))) - over(beside, under, (x, y, t) => lum(colourOf(x, y, t)));
  note(`\nInk in a pond: a sinking wisp ${spent(80).toFixed(0)} off spent moonwater, a pooling one ${spent(20).toFixed(0)}; the water under it ${below.toFixed(1)} lighter than the water beside it.`);
  if (!(spent(80) >= 60 && spent(20) >= 45)) failures.push(`ink: a sinking wisp is ${spent(80).toFixed(0)} off moonwater that has spent its ink, floor 60, and a pooling one ${spent(20).toFixed(0)}, floor 45. Ink no longer leads its own trail.`);
  if (!(Math.abs(below) <= 6)) failures.push(`ink: the water under a wisp is ${below.toFixed(1)} lighter than the water beside it, cap 6. Depth is starting again beneath the violet.`);
}

// ------------------------------------------------------------------------ solids, as solids break
//
// Every solid here is measured from the brush, by where a cell IS on the board. Stone, wood and
// ice draw from tiles, so two more questions are asked of a whole clean board: whether a tile
// shows twice, and whether a small piece lands on a blank patch. The two pull against each other:
// spreading a tile's shapes out to stop repeats can leave a small mound with no crack on it.
{
  const { createFallbackEngine } = compileApp("probe-solids", ["engine.ts", "materials.ts"]).load("engine");
  const lum = ([r, g, b]) => r * 0.3 + g * 0.59 + b * 0.11;
  const avg = (r) => r.reduce((a, v) => a + v, 0) / (r.length || 1);
  const meanColour = (r) => [0, 1, 2].map((i) => avg(r.map((c) => c[i])));
  const W = 300, H = 90, T = 5000;
  const e = createFallbackEngine(W, H, 51);
  const p = (x, y, r, m, d = 100) => e.paint(x, y, r, m, d);
  for (let x = 0; x < W; x++) p(x, 88, 0, MATERIAL.Wall);
  for (let y = 30; y <= 88; y++) { p(200, y, 0, MATERIAL.Wall); p(248, y, 0, MATERIAL.Wall); }
  const fill = (x0, x1, y0, y1, m) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) p(x, y, 0, m); };
  fill(4, 60, 48, 85, MATERIAL.Stone); fill(66, 112, 44, 74, MATERIAL.Wood); fill(118, 150, 50, 85, MATERIAL.Ice);
  fill(205, 243, 62, 85, MATERIAL.Soil); fill(254, 296, 50, 85, MATERIAL.Wall);
  for (let t = 1; t <= 140; t++) { if (t <= 34) p(176, 30, 4, MATERIAL.Sand, 55); e.tick(); }
  const c = e.getCellBytes();
  e.dispose();
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : c[(y * W + x) * 8]);
  const colourOf = (x, y, time = T, flagsOr = 0) => { const o = (y * W + x) * 8; return colorForCell({ kind: c[o], variant: c[o + 1], age: c[o + 2] | (c[o + 3] << 8),
    energy: c[o + 4] | (c[o + 5] << 8), flags: (c[o + 6] | (c[o + 7] << 8)) | flagsOr, time, cells: c, width: W, height: H, x, y }); };
  const inside = (x, y, kind, m) => { for (let dy = -m; dy <= m; dy++) for (let dx = -m; dx <= m; dx++) if (at(x + dx, y + dy) !== kind) return false; return true; };
  const region = (x0, x1, y0, y1, kind, m) => { const out = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (inside(x, y, kind, m)) out.push([x, y]); return out; };
  // Cells darker (sign -1) or lighter than the cells around them, which is what a line is.
  const standouts = (cells, read, by, sign) => {
    const near = (x, y) => { let t = 0, n = 0; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const v = read(x + dx, y + dy); if (v !== undefined) { t += v; n++; } } return t / n; };
    return cells.filter(([x, y]) => (read(x, y) - near(x, y)) * sign > by);
  };
  const joinedShare = (found) => { const key = new Set(found.map(([x, y]) => x * 1000 + y));
    return found.filter(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([a, b]) => key.has((x + a) * 1000 + y + b))).length / Math.max(1, found.length); };
  const reader = (cells) => { const L = new Map(cells.map(([x, y]) => [x * 1000 + y, lum(colourOf(x, y))])); return (x, y) => L.get(x * 1000 + y); };

  // Stone: faces you could put a hand on, and cracks that run.
  const stone = region(4, 60, 48, 85, MATERIAL.Stone, 2), stoneL = reader(stone);
  const blocks = new Map();
  for (const [x, y] of stone) { const k = (x >> 3) * 1000 + (y >> 3); (blocks.get(k) ?? blocks.set(k, []).get(k)).push(stoneL(x, y)); }
  const faceSteps = [];
  for (const [k, v] of blocks) { const right = blocks.get(k + 1000); if (right && v.length === 64 && right.length === 64) faceSteps.push(Math.abs(avg(v) - avg(right))); }
  const cracks = standouts(stone, stoneL, 22, -1);
  // Weather lies on the rock: the same cracks, read under a wet and a cosmic skin.
  const crackKeys = new Set(cracks.map(([x, y]) => x * 1000 + y));
  const uncracked = stone.filter(([x, y]) => !crackKeys.has(x * 1000 + y));
  const underWeather = (flag) => avg(uncracked.map(([x, y]) => lum(colourOf(x, y, T, flag)))) - avg(cracks.map(([x, y]) => lum(colourOf(x, y, T, flag))));

  // Wood: lines that run up the board and bend round something.
  const wood = region(66, 112, 44, 74, MATERIAL.Wood, 2), woodL = reader(wood);
  const step = (dx, dy) => avg(wood.filter(([x, y]) => woodL(x + dx, y + dy) !== undefined).map(([x, y]) => Math.abs(woodL(x, y) - woodL(x + dx, y + dy))));

  // Ice: light goes further into a thick block, so it deepens to blue, with long white planes in it.
  const iceRim = region(112, 156, 44, 87, MATERIAL.Ice, 0).filter(([x, y]) => !inside(x, y, MATERIAL.Ice, 1));
  const iceDeep = region(118, 150, 50, 85, MATERIAL.Ice, 8), iceBody = region(118, 150, 50, 85, MATERIAL.Ice, 2), iceL = reader(iceBody);
  const planes = standouts(iceBody, iceL, 24, 1);

  // Sand: the slope facing the light against the one facing away, a few grains in.
  const skin = new Map();
  for (let x = 150; x < 200; x++) for (let y = 0; y < 86; y++) if (at(x, y) === MATERIAL.Sand) { skin.set(x, y); break; }
  const peak = [...skin].reduce((a, b) => (b[1] < a[1] ? b : a));
  const slope = (side) => { const out = []; for (const [x, y] of skin) if ((x - peak[0]) * side > 3) for (let d = 1; d <= 3; d++) if (at(x, y + d) === MATERIAL.Sand) out.push(lum(colourOf(x, y + d))); return out; };
  const sunny = slope(-1), shady = slope(1);
  const surfaceGrains = [...skin].filter(([x]) => Math.abs(x - peak[0]) > 3);
  const CLOCK = Array.from({ length: 40 }, (_, i) => 1000 + i * 100);
  const lit = surfaceGrains.filter(([x, y]) => { const l = CLOCK.map((t) => lum(colourOf(x, y, t))); return Math.max(...l) - Math.min(...l) > 30; });
  const glints = lit.length / Math.max(1, surfaceGrains.length);
  let glintJump = 0;
  for (let t = 0; t < 150; t++) for (const [x, y] of lit) glintJump = Math.max(glintJump, redmean(colourOf(x, y, 1000 + t * 16), colourOf(x, y, 1016 + t * 16)));

  // Soil: dark with rot on top, paler and stonier under it, counted from the surface of each column.
  const soilTop = [], soilDeep = [];
  for (let x = 208; x <= 240; x++) { let top = -1; for (let y = 40; y < 88; y++) if (at(x, y) === MATERIAL.Soil) { top = y; break; }
    if (top < 0) continue; for (let y = top + 1; y <= 85; y++) if (at(x, y) === MATERIAL.Soil && inside(x, y, MATERIAL.Soil, 0)) (y <= top + 2 ? soilTop : y >= top + 6 && at(x - 1, y) === MATERIAL.Soil && at(x + 1, y) === MATERIAL.Soil ? soilDeep : []).push([x, y]); }

  // Wall: a block is one piece, so tone changes between blocks more than inside them.
  const toneByBlock = new Map(), wall = region(254, 296, 50, 85, MATERIAL.Wall, 2);
  for (const [x, y] of wall) { const off = ((y >> 2) & 1) * 2, bx = (x + off) & 7, by = y & 3; if (bx < 2 || by < 2) continue;
    const k = ((x + off) >> 3) * 1000 + (y >> 2); (toneByBlock.get(k) ?? toneByBlock.set(k, []).get(k)).push(lum(colourOf(x, y))); }
  const blockMeans = [...toneByBlock.values()].filter((v) => v.length >= 8).map(avg);
  const blockSpread = Math.sqrt(avg(blockMeans.map((m) => (m - avg(blockMeans)) ** 2)));
  const inBlock = avg([...toneByBlock.values()].filter((v) => v.length >= 8).map((v) => Math.sqrt(avg(v.map((l) => (l - avg(v)) ** 2)))));
  // Weather lies on a wall too: of every face and joint pair, the share where the joint is darker by a
  // step you can see, under a wet, frozen or starry skin. A plain wall is 1; a wall gone to static is near half.
  const wallFaces = [], wallJoints = [];
  for (const [x, y] of wall) { const off = ((y >> 2) & 1) * 2, bx = (x + off) & 7, by = y & 3; (bx === 0 || by === 0 ? wallJoints : bx >= 2 && by >= 2 ? wallFaces : []).push([x, y]); }
  const jointsUnder = (flag) => {
    const f = wallFaces.map(([x, y]) => lum(colourOf(x, y, T, flag))).sort((a, b) => a - b), j = wallJoints.map(([x, y]) => lum(colourOf(x, y, T, flag)) + 12).sort((a, b) => a - b);
    let darker = 0, k = 0;
    for (const v of j) { while (k < f.length && f[k] <= v) k++; darker += f.length - k; }
    return darker / Math.max(1, f.length * j.length);
  };
  // Water gathers at a block's lower edge, so a wet wall's dark drips sit there: in mid-face they
  // read as broken joints. Asked both ways: drips on the bottom row and none in mid-face, and
  // beads standing bright, or a wall that lost its whole wet look would pass the joints and the
  // cap.
  const wetL = (x, y) => lum(colourOf(x, y, T, CELL_FLAG.Wet)), wetFace = wallFaces.map(([x, y]) => wetL(x, y)).sort((a, b) => a - b), wetMiddle = wetFace[wetFace.length >> 1];
  const dripShare = (row) => { const cells = wallFaces.filter(([x, y]) => (y & 3) === row); return [cells.filter(([x, y]) => wetL(x, y) < wetMiddle - 20).length / Math.max(1, cells.length), cells.length]; };
  const [midDrips, midFaceCount] = dripShare(2), [bottomDrips, bottomFaceCount] = dripShare(3);
  const wetBeads = wallFaces.filter(([x, y]) => wetL(x, y) > wetMiddle + 25).length / Math.max(1, wallFaces.length);

  // Clean boards, the size of the play grid: neighbours, and small pieces of them, never edges.
  const FW = 220, FH = 140;
  const flat = (kind) => { const cells = new Uint8Array(FW * FH * 8); for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) { const o = (y * FW + x) * 8; cells[o] = kind; cells[o + 1] = (x * 7 + y * 3) & 7; cells[o + 2] = 90; } return cells; };
  const flatL = (kind) => { const cells = flat(kind), out = new Float32Array(FW * FH); for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) { const o = (y * FW + x) * 8; out[y * FW + x] = lum(colorForCell({ kind, variant: cells[o + 1], age: 90, energy: 0, flags: 0, time: T, cells, width: FW, height: FH, x, y })); } return out; };
  // Of the cells that stand out, the share with one standing out a tile's width away, at the
  // worst of several widths both ways: a check of one width passes a tile halved in size. Only
  // those cells, because a plain body matches itself anywhere and ice is mostly plain body.
  const flatMean = (L) => L.reduce((a, v) => a + v, 0) / L.length;
  const SHIFTS = [[32, 0], [64, 0], [96, 0], [128, 0], [160, 0], [0, 32], [0, 64], [0, 96]];
  const repeats = (L, by, sign) => { const mean = flatMean(L); return Math.max(...SHIFTS.map(([sx, sy]) => { let same = 0, n = 0; for (let y = 8; y < FH - 8 - sy; y++) for (let x = 8; x < FW - 8 - sx; x++) { if ((L[y * FW + x] - mean) * sign <= by) continue; n++; if ((L[(y + sy) * FW + x + sx] - mean) * sign > by) same++; } return same / Math.max(1, n); })); };
  // Share of 16x12 pieces, about what a dab leaves, that show `need` cells standing out from the piece.
  const showing = (L, by, sign, need) => { let hit = 0, n = 0; for (let y = 8; y + 12 < FH - 8; y += 9) for (let x = 8; x + 16 < FW - 8; x += 11) { n++; const v = []; for (let j = 0; j < 12; j++) for (let i = 0; i < 16; i++) v.push(L[(y + j) * FW + x + i]); const middle = [...v].sort((a, b) => a - b)[v.length >> 1]; if (v.filter((l) => (l - middle) * sign > by).length >= need) hit++; } return hit / n; };
  const flatStone = flatL(MATERIAL.Stone), flatWood = flatL(MATERIAL.Wood), flatIce = flatL(MATERIAL.Ice);
  const woodFlatMean = flatMean(flatWood);
  let knotBlocks = 0;
  for (let y = 8; y < FH - 8; y++) for (let x = 8; x < FW - 8; x++) if ([0, 1, FW, FW + 1].every((o) => flatWood[y * FW + x + o] < woodFlatMean - 42)) knotBlocks++;
  // Glass's sheen is a diagonal that jogs: which diagonal is brightest, four rows at a time.
  const flatGlass = flatL(MATERIAL.Glass), sheens = [];
  for (let group = 3; group < 30; group++) { let best = 0, top = -1; for (let k = 0; k < 11; k++) { let t = 0; for (let y = group * 4; y < group * 4 + 4; y++) for (let x = 8; x < 200; x++) if ((x + y + k) % 11 === 0) t += flatGlass[y * FW + x]; if (t > top) { top = t; best = k; } } sheens.push(best); }
  const sheenJog = sheens.slice(1).filter((k, i) => k !== sheens[i]).length / (sheens.length - 1);
  // A pebble is a stone in the earth, so it is told by being grey, not by being bright: soil's beds
  // are bright enough to pass for one, and a count by brightness did not notice the pebbles go.
  const flatSoil = flat(MATERIAL.Soil);
  let pebbles = 0;
  for (let y = 8; y < FH - 8; y++) for (let x = 8; x < FW - 8; x++) { const [r, g, b] = colorForCell({ kind: MATERIAL.Soil, variant: flatSoil[(y * FW + x) * 8 + 1], age: 90, energy: 0, flags: 0, time: T, cells: flatSoil, width: FW, height: FH, x, y }); if (r - b < 42 && g > 88) pebbles++; }
  const waterDeep = (() => { const cells = flat(MATERIAL.Water), out = []; for (let x = 40; x < 120; x += 3) out.push(colorForCell({ kind: MATERIAL.Water, variant: 1, age: 90, energy: 0, flags: 0, time: T, cells, width: FW, height: FH, x, y: 90 })); return out; })();

  const measured = {
    faceStep: avg(faceSteps), crackShare: cracks.length / Math.max(1, stone.length), crackJoined: joinedShare(cracks), crackWet: underWeather(CELL_FLAG.Wet), crackCosmic: underWeather(CELL_FLAG.Cosmic),
    grainUpright: step(1, 0) / Math.max(0.01, step(0, 1)), knotBlocks,
    iceRimOverDeep: avg(iceRim.map(([x, y]) => lum(colourOf(x, y)))) - avg(iceDeep.map(([x, y]) => lum(colourOf(x, y)))),
    iceBlue: avg(iceDeep.map(([x, y]) => { const q = colourOf(x, y); return q[2] - q[0]; })), planeShare: planes.length / Math.max(1, iceBody.length), planeJoined: joinedShare(planes),
    iceFromWater: redmean(meanColour(iceDeep.map(([x, y]) => colourOf(x, y))), meanColour(waterDeep)),
    sunOverShade: avg(sunny) - avg(shady), glints, deepOverTopsoil: avg(soilDeep.map(([x, y]) => lum(colourOf(x, y)))) - avg(soilTop.map(([x, y]) => lum(colourOf(x, y)))),
    pebbles, blockRatio: blockSpread / Math.max(0.01, inBlock), sheenJog,
    jointsWet: jointsUnder(CELL_FLAG.Wet), bottomDrips, wetBeads, jointsFrozen: jointsUnder(CELL_FLAG.Frozen), jointsCosmic: jointsUnder(CELL_FLAG.Cosmic),
    stonePieces: showing(flatStone, 22, -1, 4), icePieces: showing(flatIce, 24, 1, 2), woodPieces: showing(flatWood, 18, -1, 8),
  };
  const caps = { midDrips, stoneRepeat: repeats(flatStone, 22, -1), woodRepeat: repeats(flatWood, 42, -1), iceRepeat: repeats(flatIce, 24, 1), glintJump, crackShare: measured.crackShare, planeShare: measured.planeShare };
  note(`\nSolids on painted scenes: ${stone.length} stone, ${wood.length} wood, ${iceBody.length} ice with ${iceRim.length} rim and ${iceDeep.length} deep, ${sunny.length}/${shady.length} sand, ${soilTop.length}/${soilDeep.length} soil, ${blockMeans.length} wall blocks with ${wallFaces.length} face and ${wallJoints.length} joint cells. ${Object.entries({ ...measured, ...caps }).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(", ")}.`);
  if (stone.length < 800 || wood.length < 800 || iceBody.length < 500 || iceRim.length < 20 || iceDeep.length < 100 || sunny.length < 30 || shady.length < 30 || surfaceGrains.length < 20 || soilTop.length < 40 || soilDeep.length < 100 || blockMeans.length < 12 || wallFaces.length < 300 || wallJoints.length < 200 || midFaceCount < 100 || bottomFaceCount < 100) failures.push("the solids scene saw too little of something to judge.");
  // Each floor sits between the build's value and the same check sabotaged.
  const FLOORS = [
    ["faceStep", 4.8, "Stone has lost its faces (6.3 built, 3.6 flat)."],
    ["crackShare", 0.06, "Stone has too few cracks (0.10 built, 0.03 sparse)."],
    ["crackJoined", 0.85, "Stone's dark cells are specks, not cracks that run (1.00 built, 0.73 speckled)."],
    ["crackWet", 20, "Water hides stone's cracks and it reads as static again (39 built, 13)."],
    ["crackCosmic", 40, "A starry skin hides stone's cracks (54 built, 29)."],
    ["grainUpright", 3, "Wood's grain has stopped running upright (4.3 built, 1.7 sparse, 1.1 diagonal)."],
    ["knotBlocks", 35, "A board of wood has lost its knots (59 built, 18 diagonal, 0 without)."],
    ["iceRimOverDeep", 8, "Ice has stopped deepening from a pale rim (21 built, -19 flat)."],
    ["iceBlue", 60, "Thick ice has stopped going blue (89 built, 40 flat)."],
    ["iceFromWater", 280, "Thick ice has gone the blue of water and reads as water (366 built, 190)."],
    ["planeShare", 0.02, "Ice has lost its fracture planes (0.04 built, 0.01 without)."],
    ["planeJoined", 0.78, "Ice's bright cells are specks, not planes (0.86 built, 0.68 sparse)."],
    ["sunOverShade", 15, "A pile of sand has lost its sunny slope (29 built, -9 without)."],
    ["glints", 0.04, "Sand's quartz has stopped catching the light (0.09 built, 0)."],
    ["deepOverTopsoil", 14, "Soil has lost its dark topsoil (23 built, 4 without)."],
    ["pebbles", 130, "The earth has lost its pebbles (228 grey cells on a board built, 55 without)."],
    ["blockRatio", 2, "A wall's blocks have stopped holding one tone (7.1 built, 0.3 cell by cell)."],
    // Each between the build and the joints left under the weather or redrawn faint.
    ["jointsWet", 0.84, "A wet wall has lost its joints under the beads and reads as static (0.89 built, 0.79 faint, 0.68 without)."],
    ["bottomDrips", 0.05, "A wet wall's drips have gone from the bottom of its blocks (0.10 built, 0.00 without, 0.01 with no wet look)."],
    ["wetBeads", 0.12, "A wet wall has lost its beads of condensation (0.24 built, 0.00 without)."],
    ["jointsFrozen", 0.9, "Frost has filled a wall's joints and it reads as static (1.00 built, 0.75 faint, 0.46 without)."],
    ["jointsCosmic", 0.93, "A starry skin hides a wall's joints (1.00 built, 0.85 faint, 0.84 without)."],
    ["sheenJog", 0.25, "Glass's sheen has gone ruler straight (0.54 built, 0)."],
    ["stonePieces", 0.8, "A small piece of stone can land with no crack on it (0.96 built, 0.65 sparse)."],
    ["icePieces", 0.65, "A small piece of ice can land with no fracture in it (0.82 built, 0.46 sparse)."],
    ["woodPieces", 0.6, "A small piece of wood can land with no grain on it (1.00 built, 0.10 sparse)."],
  ];
  const CAPS = [
    ["stoneRepeat", 0.5, "Stone's tile shows twice on a board (0.17 built, 0.93 at 64 cells, 0.90 at 96 down)."],
    ["woodRepeat", 0.5, "Wood's tile shows twice on a board (0.05 built, 1.00 at 64 and at 128 cells)."],
    ["iceRepeat", 0.5, "Ice's tile shows twice on a board (0.10 built, 1.00 at 64 cells)."],
    ["crackShare", 0.18, "Stone has cracked on every face: crazy paving, not a rock (0.10 built, 0.27)."],
    ["planeShare", 0.12, "Ice has so many planes it is marble again (0.04 built, 0.22)."],
    ["glintJump", 90, "A glint flashes instead of swelling (39 built, 273 switched)."],
    ["midDrips", 0.03, "A wet wall's dark drips have spread over its faces and read as broken joints (0.00 built, 0.06 scattered)."],
  ];
  for (const [name, floor, why] of FLOORS) if (!(measured[name] >= floor)) failures.push(`solids: ${name} ${measured[name].toFixed(2)}, floor ${floor}. ${why}`);
  for (const [name, cap, why] of CAPS) if (!(caps[name] <= cap)) failures.push(`solids: ${name} ${caps[name].toFixed(2)}, cap ${cap}. ${why}`);
}

// LEAVES READ APART FROM THEIR STALK, AND BY AGE: a real stalk is a cooler green than its leaves,
// and a leaf near the head is a fresher green than one low on the plant, so a plant does not read
// as one green zipper. Every plant the sim grows is swept, laid out as `unfurl_leaf` in
// sim/src/lib.rs lays it: a stalk of 7 to 11 cells (the variant's budget, one more when cosmic),
// a leaf at every third segment from the base on the side its column picks, two cells long up to
// segment 4. Every length matters: a nine-cell stalk's youngest and oldest leaves face the same
// way, a seven-cell plant's face opposite ways, and there the light fights the age between them.
{
  const LW = 26, LH = 18, SOIL = 16;
  const { board: leafBoard, colourAt: leafAt } = grid(LW, LH);
  let worstStalk = Infinity, stalkAt = null, worstAge = Infinity, ageAt = null;
  for (let tall = 7; tall <= 11; tall++) for (let v = 0; v < 8; v++) for (const cx of [12, 13]) {
    const leaves = [];
    for (let seg = 1; seg < tall - 1; seg += 3) {
      const side = (Math.floor(seg / 3) + cx) % 2 === 0 ? -1 : 1;
      for (let reach = 1; reach <= (seg <= 4 ? 2 : 1); reach++) leaves.push([side * reach, seg]);
    }
    const cells = leafBoard((put) => {
      for (let x = 0; x < LW; x++) put(x, SOIL + 1, MATERIAL.Wall);
      put(cx, SOIL, MATERIAL.Soil, 120, 40, CELL_FLAG.Wet);
      for (let seg = 0; seg < tall; seg++) put(cx, SOIL - 1 - seg, MATERIAL.Stem, 20, 50, seg === 0 ? CELL_FLAG.Rooted : 0, v);
      put(cx, SOIL - 1 - tall, MATERIAL.Flower, 95, 200, CELL_FLAG.Rooted, v);
      for (const [dx, seg] of leaves) put(cx + dx, SOIL - 1 - seg, MATERIAL.Stem, 12, 40, 0, v);
    });
    const inner = leaves.filter(([dx]) => Math.abs(dx) === 1);
    const [oldest, youngest] = [inner[0], inner[inner.length - 1]];
    for (const t of TIMES) {
      for (const [dx, seg] of leaves) {
        const d = redmean(leafAt(cells, cx + dx, SOIL - 1 - seg, t), leafAt(cells, cx, SOIL - 1 - seg, t));
        if (d < worstStalk) { worstStalk = d; stalkAt = `${tall}-cell stalk, species ${v}, column ${cx}, leaf (${dx}, segment ${seg}), time ${t}`; }
      }
      const d = redmean(leafAt(cells, cx + oldest[0], SOIL - 1 - oldest[1], t), leafAt(cells, cx + youngest[0], SOIL - 1 - youngest[1], t));
      if (d < worstAge) { worstAge = d; ageAt = `${tall}-cell stalk, species ${v}, column ${cx}, time ${t}`; }
    }
  }
  assertFloor("a leaf vs the stalk cell beside it", 24, worstStalk,
    `worst at ${stalkAt}. A leaf the stalk's colour turns the plant back into one green pole.`);
  assertFloor("a plant's youngest leaf vs its oldest", 80, worstAge,
    `worst at ${ageAt}. Leaves age down a plant; one green top to bottom reads as a zipper.`);
}

// SCULPTED HEADS, SPECIES-TRUE SEEDS, POLLEN THE COLOUR OF ITS FLOWER'S.
{
  const NAMES = ["cornflower", "poppy", "daisy", "sunflower", "tulip", "lavender", "bluebell", "cosmos"];
  const mean = (cols) => cols.reduce((a, c) => [a[0] + c[0], a[1] + c[1], a[2] + c[2]], [0, 0, 0]).map((v) => v / cols.length);
  // 1. A head is lit as a dome from the top left. Its petal cells (P and L in HEAD_ART) on the
  //    upper left, against those on the lower right, by the mean of each. Flat, the designed
  //    light petals alone put the two halves this far apart: see the floor's note.
  {
    const { board: headBoard, colourAt: headAt, width: HW, height: HH } = grid(30, 26);
    let worst = Infinity, at = null;
    for (let v = 0; v < 8; v++) {
      const rows = shape.HEAD_ART[v], cy = rows.length - 1, cx = rows[cy].indexOf("X");
      const petals = [];
      rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === "P" || ch === "L") petals.push([x - cx, y - cy]); }));
      const xs = petals.map(([dx]) => dx), ys = petals.map(([, dy]) => dy);
      const midX = (Math.min(...xs) + Math.max(...xs)) / 2, midY = (Math.min(...ys) + Math.max(...ys)) / 2;
      const lit = petals.filter(([dx, dy]) => dx < midX && dy < midY), shaded = petals.filter(([dx, dy]) => dx > midX && dy > midY);
      for (const [px, py] of [[15, 16], [11, 16], [18, 17]]) {
        const cells = headBoard((put) => {
          for (let x = 0; x < HW; x++) put(x, HH - 2, MATERIAL.Wall, 0, 40, 0, x);
          put(px, HH - 3, MATERIAL.Soil, 120, 40, CELL_FLAG.Wet);
          for (let y = py + 1; y <= HH - 4; y++) put(px, y, MATERIAL.Stem, 20, 50, y === HH - 4 ? CELL_FLAG.Rooted : 0, v);
          put(px, py, MATERIAL.Flower, 95, 200, CELL_FLAG.Rooted, v);
          for (const [dx, dy] of ENGINE_BLOOM_SHAPES[v]) put(px + dx, py + dy, MATERIAL.Flower, 90, 180, 0, v);
        });
        for (const t of TIMES) {
          const d = redmean(mean(lit.map(([dx, dy]) => headAt(cells, px + dx, py + dy, t))), mean(shaded.map(([dx, dy]) => headAt(cells, px + dx, py + dy, t))));
          if (d < worst) { worst = d; at = `${NAMES[v]}, crown at ${px},${py}, time ${t}`; }
        }
      }
    }
    // Swept worst 162; flat tones score 0.
    assertFloor("a sculpted head's lit side vs its shaded side", 120, Math.round(worst),
      `worst at ${at}. Flat, a head reads as a sticker; lit from the top left it has a front and a back.`);
  }
  // 2. Seeds. A painted patch is a mix of species (variant_for), and each species' seed has its
  //    own look, so two species' dry seeds must read apart; and a painted, settled mound of the
  //    mix must not pass for another loose material by its mean, which is what the eye sums at
  //    play zoom. The old green-flecked seed sat 48 from moss.
  {
    const { board: seedBoard, colourAt: seedAt } = grid(12, 8);
    const looks = [];
    for (let v = 0; v < 8; v++) {
      const cells = seedBoard((put) => { for (let y = 2; y < 6; y++) for (let x = 2; x < 10; x++) put(x, y, MATERIAL.Seed, 50, 30, 0, v); });
      const cols = [];
      for (let y = 3; y < 5; y++) for (let x = 3; x < 9; x++) cols.push(seedAt(cells, x, y, 0));
      looks.push(mean(cols));
    }
    let pair = Infinity, pairAt = null;
    for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) {
      const d = redmean(looks[a], looks[b]);
      if (d < pair) { pair = d; pairAt = `${NAMES[a]} vs ${NAMES[b]}`; }
    }
    // Worst pair 76, sunflower vs cosmos; one seed look for every species scores 13.
    assertFloor("a patch of dry seed of one species vs another's", 60, Math.round(pair),
      `worst at ${pairAt}. A seed is drawn as what it will grow into; two that match tell a player nothing.`);
    // A patch's mean hides single grains: a grain is lit on one side and shaded where it sits on
    // another, and those swings can land one species' lit grain on another's plain one. So grain
    // against grain at the same cell, the way a mixed patch puts them side by side: alone on a
    // wall, alone on dry soil, in a pile.
    const { board: grainBoard, colourAt: grainAt, width: GW, height: GH } = grid(24, 14);
    let grain = Infinity, grainWhere = null, dryGreen = Infinity, dryGreenAt = null;
    for (const setting of ["wall", "soil", "pile"]) for (let x = 6; x < 18; x++) for (const y of setting === "pile" ? [8, 9, 10, 11] : [GH - 2]) {
      const place = (v, energy, flags) => grainBoard((put) => {
        for (let px = 0; px < GW; px++) put(px, GH - 1, setting === "soil" ? MATERIAL.Soil : MATERIAL.Wall, setting === "soil" ? 20 : 0, 0, 0, px);
        if (setting === "pile") for (let py = y - 2; py <= GH - 2; py++) for (let px = x - 3; px <= x + 3; px++) put(px, py, MATERIAL.Seed, energy, 30, flags, v);
        else put(x, y, MATERIAL.Seed, energy, 30, flags, v);
      });
      const cols = NAMES.map((_, v) => grainAt(place(v, 50, 0), x, y, 0));
      for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) {
        const d = redmean(cols[a], cols[b]);
        if (d < grain) { grain = d; grainWhere = `${NAMES[a]} vs ${NAMES[b]}, ${setting}, cell ${x},${y}`; }
      }
      // A dry seed lying on dry soil is not rooted (the sim roots a seed only once it is wet), so
      // it keeps its colour: against the same seed watered there, which roots and greens.
      if (setting === "soil") NAMES.forEach((_, v) => {
        const d = redmean(cols[v], grainAt(place(v, 120, CELL_FLAG.Wet), x, y, 0));
        if (d < dryGreen) { dryGreen = d; dryGreenAt = `${NAMES[v]}, cell ${x},${y}`; }
      });
    }
    // Worst 27, just over the 24 this repo counts as visible.
    assertFloor("a single dry seed grain of one species vs another's, same cell", 24, Math.round(grain),
      `worst at ${grainWhere}. One grain of a mixed patch has to say what it will grow into.`);
    // 85; a seed that goes green on touching soil scores 15.
    assertFloor("a dry seed on dry soil vs the same seed watered there", 60, Math.round(dryGreen),
      `worst at ${dryGreenAt}. Touching soil used to draw a dry seed rooted and green, so seeds sown on a bed hid their species.`);
    const { createFallbackEngine } = compileApp("probe-engine", ["engine.ts", "materials.ts"]).load("engine");
    const mound = (kind) => {
      const MW = 40, MH = 30, e = createFallbackEngine(MW, MH, 5);
      for (let x = 0; x < MW; x++) e.paint(x, 28, 1, MATERIAL.Wall, 100);
      for (let t = 0; t < 260; t++) { if (t < 30 && t % 3 === 0) e.paint(20, 6, 3, kind, 80); e.tick(); }
      const cells = e.getCellBytes(), cols = [];
      const { colourAt: moundAt } = grid(MW, MH);
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (cells[(y * MW + x) * STRIDE] === kind) cols.push(moundAt(cells, x, y, 0));
      return mean(cols);
    };
    const seeds = mound(MATERIAL.Seed);
    let loose = Infinity, looseAt = null;
    for (const [name, kind] of [["sand", MATERIAL.Sand], ["soil", MATERIAL.Soil], ["stone", MATERIAL.Stone], ["moss", MATERIAL.Moss], ["fungus", MATERIAL.Fungus], ["ember", MATERIAL.Ember]]) {
      const d = redmean(seeds, mound(kind));
      if (d < loose) { loose = d; looseAt = name; }
    }
    // 50, against stone.
    assertFloor("a painted seed mound vs the nearest other loose material, by mean", 45, Math.round(loose),
      `nearest is ${looseAt}. A seed pile that sums to the colour of another material is that material at a glance.`);
  }
  // 3. Pollen takes its flower's colour, and every tint stays bright against the night through
  //    a puff's life (it fades over 150 ticks).
  {
    const { board: airBoard, colourAt: airAt } = grid(5, 5);
    const tints = [];
    let night = Infinity, nightAt = null;
    for (let v = 0; v < 8; v++) {
      const at0 = [];
      for (const age of [0, 70, 140]) {
        const cells = airBoard((put) => put(2, 2, MATERIAL.Pollen, 0, age, 0, v));
        for (const t of TIMES) {
          const c = airAt(cells, 2, 2, t);
          if (age === 0) at0.push(c);
          for (const behind of NIGHTS) {
            const d = redmean(c, behind);
            if (d < night) { night = d; nightAt = `${NAMES[v]}, age ${age}, time ${t}, night ${behind}`; }
          }
        }
      }
      tints.push(mean(at0));
    }
    let apart = 0;
    for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) if (redmean(tints[a], tints[b]) >= 45) apart++;
    // 23 of 28 pairs; one shared gold scores 9.
    assertFloor("pollen tinted by its flower: species pairs whose puffs read apart (of 28)", 18, apart,
      "Pollen tells a player which flower it came from only if the tints differ.");
    // Worst 232.
    assertFloor("pollen vs the night, every flower's, young to old", 190, Math.round(night),
      `worst at ${nightAt}. A puff the night swallows is pollen nobody sees.`);

    // 4. A petal a meteor shook off a live head is its flower's own bright petal, not a spent one: apart from
    //    the spent petal in every species, and never the duller of the two. Worst 65.
    let fresh = Infinity, freshAt = null;
    for (let v = 0; v < 8; v++) {
      const petal = (shaken) => mean(TIMES.map((t) => airAt(airBoard((put) => put(2, 2, MATERIAL.Pollen, shaken ? 200 : 150, 4,
        CELL_FLAG.Rooted | (shaken ? CELL_FLAG.Windborne : 0), v)), 2, 2, t)));
      const [loose, spent] = [petal(true), petal(false)], strength = (c) => 2 * Math.max(...c) - Math.min(...c);
      const d = strength(loose) > strength(spent) ? redmean(loose, spent) : 0;
      if (d < fresh) { fresh = d; freshAt = NAMES[v]; }
    }
    assertFloor("a petal shaken off a live head vs a spent one", 45, Math.round(fresh),
      `worst at ${freshAt}. A landing would seem to blow dead petals about.`);

    // 5. What a landing flings out of a dry seed head: seeds, lit so the dark ones show, and scraps of husk.
    let seed = Infinity, seedAt = null, husk = Infinity, huskAt = null;
    for (let v = 0; v < 8; v++) for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) for (const behind of NIGHTS) {
      const s = redmean(airAt(airBoard((put) => put(x, y, MATERIAL.Seed, 60, 6, SEED_FLYING | CELL_FLAG.DriftEast, v)), x, y, 0), behind);
      if (s < seed) { seed = s; seedAt = `${NAMES[v]}, cell (${x},${y}), night ${behind}`; }
      const h = redmean(airAt(airBoard((put) => put(x, y, MATERIAL.Pollen, 150, 30, POLLEN_HUSK | CELL_FLAG.Windborne, v)), x, y, 0), behind);
      if (h < husk) { husk = h; huskAt = `${NAMES[v]}, cell (${x},${y}), night ${behind}`; }
    }
    assertFloor("a flung seed vs the night, every flower's", 45, seed, `worst at ${seedAt}. A seed the night swallows is a burst nobody sees.`);
    assertFloor("a scrap of husk in flight vs the night, thirty ticks out", 45, husk, `worst at ${huskAt}.`);
  }
}

// ------------------------------------------------------------------ ice where a meteor lands
//
// Played on the real engine: a crack has to show against the ice it runs through, whose own markings are pale
// lines too, and close again; a splinter has to look broken off only once it has set off.
{
  const { createFallbackEngine } = compileApp("probe-ice", ["engine.ts", "materials.ts"]).load("engine");
  const W = 110, H = 60, TOP = 40;
  const at = (c, x, y) => { const o = (y * W + x) * 8; return { kind: c[o], variant: c[o + 1], age: c[o + 2] | (c[o + 3] << 8), energy: c[o + 4] | (c[o + 5] << 8), flags: c[o + 6] | (c[o + 7] << 8) }; };
  const crack = [], healed = [], waiting = [], shade = [], trail = [];
  let most = 0, wrong = 0;
  for (const seed of [1, 2, 3, 4]) {
    const e = createFallbackEngine(W, H, seed);
    for (let x = 0; x < W; x++) for (let y = TOP; y < H; y++) e.paint(x, y, 0, y < H - 4 ? MATERIAL.Ice : MATERIAL.Wall);
    e.paint(55, 10, 1, MATERIAL.Meteor);
    for (let t = 0; t < 200; t++) {
      e.tick();
      const c = e.getCellBytes(), time = t * 50, look = (x, y, extra) => colorForCell({ ...at(c, x, y), time, cells: c, width: W, height: H, x, y, ...extra });
      const plain = c.slice();
      for (let o = 0; o < plain.length; o += 8) if (plain[o] === MATERIAL.Ice) plain[o + 6] &= ~ICE_CRACKED;
      const isCrack = (x, y) => { const q = x < 0 || y < 0 ? {} : at(c, x, y); return q.kind === MATERIAL.Ice && (q.flags & ICE_CRACKED) !== 0 && q.age >= shape.CRACK_SHOWS && q.age < shape.CRACK_HEALS; };
      for (let y = 0; y < H - 4; y++) for (let x = 0; x < W; x++) {
        const cell = at(c, x, y);
        if (cell.kind !== MATERIAL.Ice) continue;
        if (isCrack(x, y)) {
          const apart = redmean(look(x, y), look(x, y, { flags: 0 }));
          if (cell.age < shape.CRACK_SHOWS + 40) crack.push(apart);
          if (cell.age === shape.CRACK_HEALS - 1) healed.push(apart);
          if (cell.age < shape.CRACK_SHOWS + 40 && x + 1 < W && !isCrack(x + 1, y + 1) && at(c, x + 1, y + 1).kind === MATERIAL.Ice && !(at(c, x + 1, y + 1).flags & ICE_SPLINTER)) shade.push(look(x + 1, y + 1, { cells: plain })[0] - look(x + 1, y + 1)[0]);
        }
        if (!(cell.flags & ICE_SPLINTER)) continue;
        if (cell.age <= shape.SPLINTER_GOES) { waiting.push(redmean(look(x, y), look(x, y, { flags: 0 }))); continue; }
        const back = cell.flags & CELL_FLAG.DriftEast ? -1 : 1, streak = [];
        wakes.drawWake(c, W, H, x, y, time, (nx, ny, color, opacity) => { streak.push(opacity); const gone = (nx - x) * back; if (ny !== y || gone < 1 || gone > 4 || at(c, nx, ny).kind !== MATERIAL.Empty) wrong++; });
        if (streak.length) trail.push(streak.length);
        most = Math.max(most, streak.length);
      }
    }
  }
  const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;
  note(`\nIce where a meteor lands: a crack is ${middle(crack).toFixed(0)} from the ice it runs through (${crack.length} cells), and ${Math.max(0, ...healed).toFixed(0)} at the most as it closes (${healed.length}); the ice down one side of it is ${middle(shade).toFixed(0)} of red darker for it; ${trail.length} streaks, the longest ${most}`);
  if (crack.length < 2000 || healed.length < 100 || waiting.length < 200 || trail.length < 200) failures.push(`ice: too little seen to judge (${crack.length} cells of crack, ${healed.length} closing, ${waiting.length} waiting, ${trail.length} streaks)`);
  if (wrong) failures.push(`ice: ${wrong} cells of a splinter's streak are not in open air straight behind it`);
  if (Math.max(...waiting) > 0) failures.push("ice: a piece that has not set off yet is drawn as if it had");
  assertFloor("a crack shows in the ice it runs through", 90, Math.round(middle(crack)), "The star a landing makes would be lost among the ice's own markings.");
  assertFloor("and has closed by the time it is healed (30 less what is left)", 0, Math.round(30 - Math.max(0, ...healed)), "A crack that vanishes at a stroke looks like a fault.");
  assertFloor("a crack has a shaded side (red it loses)", 25, Math.round(middle(shade)), "Without it a crack is a line drawn on the ice.");
  assertFloor("a quick splinter draws a streak (cells)", 4, most, "A splinter two cells a tick is only a dot that jumps.");
}

// ------------------------------------------------------------------ water where a meteor lands
//
// Played on the real engine. Thrown water has to be white at the edge of its sheet and still water in its body, show
// against the night and against the pond, and keep its violet if it was violet.
{
  const { createFallbackEngine } = compileApp("probe-pond", ["engine.ts", "materials.ts"]).load("engine");
  const talls = (src) => [...(src.match(/const SPLASH_SHEETS[^=]*=\s*[[(\s]*([\s\S]*?);/)?.[1] ?? "").matchAll(/(\d+), (\d+), (\d+), (\d+), (\d+)/g)].map((m) => Number(m[2]));
  const drawn = shape.SPRAY_SHEETS.map(([tall]) => tall);
  if (String(talls(rust)) !== String(drawn) || String(talls(engine)) !== String(drawn)) failures.push(`the sheets of a splash are ${talls(rust)} cells tall in the sim, ${talls(engine)} in engine.ts and ${drawn} in the renderer: the white edge would sit in the wrong place.`);
  const W = 130, H = 90, TOP = 60;
  const at = (c, x, y) => { const o = (y * W + x) * 8; return { kind: c[o], variant: c[o + 1], age: c[o + 2] | (c[o + 3] << 8), energy: c[o + 4] | (c[o + 5] << 8), flags: c[o + 6] | (c[o + 7] << 8) }; };
  const sum = (c) => c[0] + c[1] + c[2], middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;
  const night = [], tips = [], body = [], lead = [], ring = [], violet = [], big = [];
  for (const kind of [MATERIAL.Water, MATERIAL.Moonwater]) for (const seed of [1, 2, 3]) for (const shower of [false, true]) {
    const e = createFallbackEngine(W, H, seed);
    for (let x = 0; x < W; x++) for (let y = x < 2 || x >= W - 2 ? 40 : TOP; y < H; y++) e.paint(x, y, 0, x < 2 || x >= W - 2 || y >= H - 4 ? MATERIAL.Wall : kind);
    e.paint(65, 14, shower ? 4 : 0, MATERIAL.Meteor, shower ? 55 : 100);
    for (let t = 0; t < 130; t++) {
      e.tick();
      const c = e.getCellBytes(), time = t * 50;
      for (let y = 0; y < H - 4; y++) for (let x = 2; x < W - 2; x++) {
        const cell = at(c, x, y);
        if (cell.kind !== kind || !(cell.flags & AIRBORNE)) continue;
        const look = colorForCell({ ...cell, time, cells: c, width: W, height: H, x, y });
        const place = Math.floor(cell.age / shape.SPRAY_TICKS), sheet = Math.floor(place / shape.SPRAY_ROWS), row = place % shape.SPRAY_ROWS;
        if (kind === MATERIAL.Moonwater) { if (sheet < 7) violet.push(look[0] - look[1]); continue; }
        if (sheet < 7) night.push(redmean(look, colorForCell({ kind: 0, variant: 0, age: 0, energy: 0, flags: 0, time, cells: c, width: W, height: H, x, y: 2 })));
        // One cell in four glints wherever it is, so the body of a sheet is judged by the rest.
        if (sheet === 0 && row < 3) tips.push(sum(look)); else if (sheet === 0 && row > 24 && cell.variant & 3) body.push(sum(look));
        if (sheet === 0 && row > 40) big.push(cell.flags & BIG_SPLASH ? 1 : 0);
        if (sheet === 7 && at(c, x, y - 1).kind === MATERIAL.Empty) {
          const pond = colorForCell({ ...at(c, 65, TOP + 3), time, cells: c, width: W, height: H, x: 65, y: TOP + 3 });
          (at(c, x + (cell.flags & CELL_FLAG.DriftEast ? 1 : -1), y).kind === MATERIAL.Empty ? lead : ring).push(redmean(look, pond));
        }
      }
    }
  }
  note(`\nWater where a meteor lands: thrown water is ${middle(night).toFixed(0)} from the night (${night.length} cells) and ${Math.min(...night).toFixed(0)} at the least; the edge of the outer sheet is ${(middle(tips) - middle(body)).toFixed(0)} brighter than its body (${tips.length} and ${body.length}); the ring's front is ${middle(lead).toFixed(0)} from the pond and the rest of it ${middle(ring).toFixed(0)} (${lead.length} and ${ring.length}); violet water is thrown ${middle(violet).toFixed(0)} redder than green`);
  if (night.length < 5000 || tips.length < 100 || body.length < 100 || lead.length < 200 || ring.length < 200 || violet.length < 5000) failures.push(`pond: too little seen to judge (${[night, tips, body, lead, ring, violet].map((l) => l.length)})`);
  if (!big.length || big.some((b) => !b)) failures.push("pond: only the big splash has rows past the fortieth, and none was seen, or one without its mark");
  assertFloor("thrown water shows against the night", 300, Math.round(Math.min(...night)), "The crown would sink into the sky behind it.");
  assertFloor("the edge of a sheet is whiter than its body (channels summed)", 120, Math.round(middle(tips) - middle(body)), "Water all of one blue is a shape cut out, not a splash.");
  assertFloor("the ring's front shows on the pond", 200, Math.round(middle(lead)), "The ring runs out unseen.");
  assertFloor("violet water keeps its violet in the air (red less green)", 5, Math.round(middle(violet)), "A violet pond would throw blue water.");
}

// ------------------------------------------------------------------ lava where a meteor lands
//
// Played on the real engine. A blob has to set off white-hot and be a dull red by the time it is down, the big one has
// to outshine the crown it climbs out of, and a blob back in the pool has to show against it until it melts in.
{
  const { createFallbackEngine } = compileApp("probe-molten", ["engine.ts", "materials.ts"]).load("engine");
  const parts = (src) => { const n = (name) => (src.match(new RegExp(`const ${name}[^=]*=\\s*\\[([\\s\\S]*?)\\];`))?.[1] ?? ""); return shape.LAVA_CROWN + [...n("LAVA_BLOBS").matchAll(/[([]\s*-?\d+(?:, -?\d+){4}\s*[)\]]/g)].length + 1 + n("LAVA_NECK").split(",").length; };
  if (parts(rust) !== shape.MOLTEN_PARTS.length || parts(engine) !== shape.MOLTEN_PARTS.length) failures.push(`a splash of lava has ${parts(rust)} parts in the sim, ${parts(engine)} in engine.ts and ${shape.MOLTEN_PARTS.length} in the renderer: the wrong parts would glow.`);
  const W = 150, H = 90, TOP = 60;
  const at = (c, x, y) => { const o = (y * W + x) * 8; return { kind: c[o], variant: c[o + 1], age: c[o + 2] | (c[o + 3] << 8), energy: c[o + 4] | (c[o + 5] << 8), flags: c[o + 6] | (c[o + 7] << 8) }; };
  const sum = (c) => c[0] + c[1] + c[2], middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;
  const night = [], fresh = [], spent = [], crown = [], big = [], lump = [], melting = [];
  for (const seed of [1, 2, 3]) for (const shower of [false, true]) {
    const e = createFallbackEngine(W, H, seed);
    for (let x = 0; x < W; x++) for (let y = x < 2 || x >= W - 2 ? 40 : TOP; y < H; y++) e.paint(x, y, 0, x < 2 || x >= W - 2 || y >= H - 4 ? MATERIAL.Wall : MATERIAL.Lava);
    e.paint(75, 14, shower ? 4 : 0, MATERIAL.Meteor, shower ? 55 : 100);
    for (let t = 0; t < 260; t++) {
      e.tick();
      const c = e.getCellBytes(), time = t * 50, pool = [], now = { crown: [], big: [] };
      for (let y = 0; y < H - 4; y++) for (let x = 2; x < W - 2; x++) {
        const cell = at(c, x, y);
        if (cell.kind !== MATERIAL.Lava) continue;
        const look = colorForCell({ ...cell, time, cells: c, width: W, height: H, x, y });
        if (cell.flags & AIRBORNE) {
          const part = Math.floor(cell.age / (shape.SPRAY_TICKS * shape.SPRAY_ROWS)), up = cell.age % shape.SPRAY_TICKS;
          night.push(redmean(look, colorForCell({ kind: 0, variant: 0, age: 0, energy: 0, flags: 0, time, cells: c, width: W, height: H, x, y: 2 })));
          if (part < shape.LAVA_CROWN) now.crown.push(sum(look));
          else if (part < 10) (up < 8 ? fresh : up > 40 ? spent : []).push(sum(look));
          else if (part === 10) now.big.push(sum(look));
        } else if (cell.flags & LAVA_LUMP) (cell.age < 30 ? lump : cell.age > 50 ? melting : []).push(look);
        else if (y > TOP + 2 && y < TOP + 8) pool.push(look);
      }
      // Side by side in one tick, which is how a player sees them.
      if (now.crown.length > 10 && now.big.length > 10) { crown.push(middle(now.crown)); big.push(middle(now.big)); }
    }
  }
  // Then every part, shade and age of it on its own: it only ever darkens, and never at a jump.
  let brighter = 0, jump = 0;
  const alone = (flags, age, variant) => { const c = new Uint8Array(9 * 8); c.set([MATERIAL.Lava, variant, age & 255, age >> 8, 255, 0, flags, 0], 32); return colorForCell({ kind: MATERIAL.Lava, variant, age, energy: 255, flags, time: 0, cells: c, width: 3, height: 3, x: 1, y: 1 }); };
  const runs = [...shape.MOLTEN_PARTS.flatMap((_, part) => [0, 35, 71].map((row) => [AIRBORNE, (part * shape.SPRAY_ROWS + row) * shape.SPRAY_TICKS, shape.SPRAY_TICKS])), [LAVA_LUMP, 0, 130]];
  for (const [flags, from, ages] of runs) for (let variant = 0; variant < 8; variant++) for (let t = 1; t < ages; t++) {
    const [was, is] = [alone(flags, from + t - 1, variant), alone(flags, from + t, variant)];
    if (sum(is) > sum(was) + 1) brighter++;
    jump = Math.max(jump, redmean(was, is));
  }
  if (brighter) failures.push(`lava: ${brighter} times a cell of a splash is brighter than a tick before`);
  const lumpSum = middle(lump.map(sum)), meltSum = middle(melting.map(sum));
  note(`\nLava where a meteor lands: thrown lava is ${middle(night).toFixed(0)} from the night (${night.length} cells) and ${Math.min(...night).toFixed(0)} at the least; a blob sets off at ${middle(fresh).toFixed(0)} and comes down at ${middle(spent).toFixed(0)}, channels summed (${fresh.length} and ${spent.length}); the big one is ${(middle(big) - middle(crown)).toFixed(0)} brighter than the crown beside it (${big.length} ticks); a blob down in the pool goes from ${lumpSum.toFixed(0)} to ${meltSum.toFixed(0)} as it skins over (${lump.length} and ${melting.length})`);
  if (night.length < 5000 || fresh.length < 300 || spent.length < 300 || big.length < 10 || lump.length < 1000 || melting.length < 500) failures.push(`lava: too little seen to judge (${[night, fresh, spent, big, lump, melting].map((l) => l.length)})`);
  assertFloor("thrown lava shows against the night", 120, Math.round(Math.min(...night)), "The crown would sink into the sky behind it.");
  assertFloor("a blob cools as it flies (channels summed)", 120, Math.round(middle(fresh) - middle(spent)), "A blob of one orange all the way is a ball, not lava.");
  assertFloor("the big blob outshines the crown it climbs out of (channels summed)", 60, Math.round(middle(big) - middle(crown)), "It would not be seen until the crown was down.");
  assertFloor("thrown lava cools without a jump (60 less the largest step in a tick)", 20, 60 - jump, "A step in its colour is a flicker.");
  assertFloor("a blob back in the pool skins over (channels summed)", 60, Math.round(lumpSum - meltSum), "It would sit there as bright as it landed, then vanish.");
}

// ------------------------------------------------------- stardust, and the streaks fast lights leave
//
// Played from the brush on the real engine, at the app's density, because the two faults this batch
// fixed only show in play: a drift that flickers like static, and a star keyed on the grain, which a
// painted column repeats from top to bottom.
{
  const { createFallbackEngine } = compileApp("probe-lights", ["engine.ts", "materials.ts"]).load("engine");
  const W = 110, H = 90, BRUSH = 55;
  const cellAt = (c, x, y) => { const o = (y * W + x) * 8; return { kind: c[o], variant: c[o + 1], age: c[o + 2] | (c[o + 3] << 8), energy: c[o + 4] | (c[o + 5] << 8), flags: c[o + 6] | (c[o + 7] << 8) }; };
  const colour = (c, x, y, time) => colorForCell({ ...cellAt(c, x, y), time, cells: c, width: W, height: H, x, y });
  const kindOf = (c, x, y) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : c[(y * W + x) * 8]);
  const lum = ([r, g, b]) => r * 0.3 + g * 0.59 + b * 0.11;
  const wakeOf = (c, x, y, time) => { const out = []; wakes.drawWake(c, W, H, x, y, time, (nx, ny, color, opacity) => out.push({ x: nx, y: ny, color, opacity })); return out; };
  const shown = (p) => { const w = nightWash.washAt(p.x, p.y); return p.color.map((v, i) => w[i] + (v - w[i]) * p.opacity); };

  let grains = 0, body = 0, flips = 0, stars = 0, run = 0, near = [];
  for (const seed of [1, 2, 3, 4]) {
    const e = createFallbackEngine(W, H, seed);
    for (let t = 0; t < 90; t++) {
      if (t < 50 && t % 2 === 0) e.paint(55, 12, 4, MATERIAL.Stardust, BRUSH);
      e.tick();
      if (t < 30 || t % 10) continue;
      const c = e.getCellBytes(), time = 1000 + t * 50;
      const inside = (x, y) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => kindOf(c, x + dx, y + dy) === MATERIAL.Stardust);
      for (let x = 1; x < W - 1; x++) {
        let streak = 0;
        for (let y = 1; y < H - 1; y++) {
          if (kindOf(c, x, y) !== MATERIAL.Stardust) { streak = 0; continue; }
          const now = colour(c, x, y, time);
          // Edges and stragglers count too: a grain on its own is the one that sparkles most.
          grains++;
          if (redmean(now, colour(c, x, y, time + 50)) > 45) flips++;
          if (!inside(x, y)) { streak = 0; continue; }
          body++;
          if (inside(x + 1, y)) near.push(redmean(now, colour(c, x + 1, y, time)));
          // The body tops out near 172 of luma, and a star at half strength is past 185.
          if (lum(now) > 185) { stars++; streak++; run = Math.max(run, streak); } else streak = 0;
        }
      }
    }
  }
  if (body < 3000) failures.push(`stardust drift: only ${body} body cells seen, so its checks prove nothing`);
  near.sort((a, b) => a - b);
  note(`\nStardust in a painted drift: ${body} body cells, ${(100 * flips / grains).toFixed(1)}% of all ${grains} grains change visibly between frames, ${(100 * stars / body).toFixed(1)}% are stars, longest run of stars ${run}, neighbours ${near[near.length >> 1]} apart`);
  assertFloor("stardust: grains that hold their colour from one frame to the next (%)", 97, Math.floor(100 * (1 - flips / grains)),
    "A drift where a third of the grains change colour every frame reads as static, not as dust.");
  assertFloor("stardust: body cells that are stars, as a share (per 1000)", 40, Math.round(1000 * stars / body),
    "Without its pinpoints of light a drift is a plain purple column.");
  {
    // Side by side in one frame, as a player meets them: dust falling toward a moonwater pool.
    const e = createFallbackEngine(W, H, 5), pool = [], drift = [];
    for (let x = 0; x < W; x += 2) e.paint(x, 86, 2, MATERIAL.Wall, 100);
    for (let y = 72; y < 86; y++) { e.paint(20, y, 0, MATERIAL.Wall, 100); e.paint(90, y, 0, MATERIAL.Wall, 100); }
    for (let x = 24; x < 88; x += 2) e.paint(x, 80, 3, MATERIAL.Moonwater, 100);
    for (let t = 0; t < 60; t++) { if (t < 40 && t % 2 === 0) e.paint(55, 12, 4, MATERIAL.Stardust, BRUSH); e.tick(); }
    const c = e.getCellBytes();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (kindOf(c, x, y) === MATERIAL.Moonwater) pool.push(colour(c, x, y, 4000));
      if (kindOf(c, x, y) === MATERIAL.Stardust) drift.push(colour(c, x, y, 4000));
    }
    if (pool.length < 200 || drift.length < 100) failures.push(`stardust beside moonwater: only ${drift.length} dust and ${pool.length} moonwater cells seen`);
    const clear = drift.filter((d) => pool.every((m) => redmean(d, m) >= 45)).length;
    assertFloor("stardust beside moonwater: drift cells no moonwater cell comes near (%)", 85, Math.floor(100 * clear / Math.max(1, drift.length)),
      "Dust is poured into water to charge it, so the two are always on screen together. In violet, 7% stood clear.");
  }
  assertFloor("stardust: 8 less the longest run of stars down a column", 3, 8 - run,
    "The brush repeats a grain down a whole column, so a star told by the grain alone draws a stripe.");

  // A shower, a volley and its shell. Every streak lies on open air, and a light's streak covers the
  // cells it came through: judged against where the light WAS, never by the renderer's own table.
  let tails = 0, faintest = Infinity, rays = 0, starRays = 0, onPath = 0, blocked = 0, exhaust = 0, metal = 0, warm = 0, shell = 0, shellWarm = 0;
  const strew = (set, act, ticks, seeds) => {
    for (const seed of seeds) {
      const e = createFallbackEngine(W, H, seed);
      for (let x = 0; x < W; x += 2) e.paint(x, 86, 2, MATERIAL.Wall, 100);
      set(e);
      let was = e.getCellBytes().slice();
      for (let t = 0; t < ticks; t++) {
        act(e, t); e.tick();
        const c = e.getCellBytes().slice(), time = 1000 + t * 50;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const me = cellAt(c, x, y);
          if (!wakes.leavesWake(me.kind, me.energy, me.age, me.flags)) continue;
          const wake = wakeOf(c, x, y, time);
          for (const p of wake) if (kindOf(c, p.x, p.y) !== MATERIAL.Empty && !plume.isVapor(kindOf(c, p.x, p.y))) blocked++;
          if (me.kind === MATERIAL.Meteor && me.age >= 6 && kindOf(c, x, y - 1) === MATERIAL.Empty) {
            const first = wake.find((p) => p.x === x && p.y === y - 1);
            tails++;
            faintest = Math.min(faintest, first ? redmean(shown(first), nightWash.washAt(x, y - 1)) : 0);
          }
          if (me.kind === MATERIAL.Rocket && wake.some((p) => p.y > y)) exhaust++;
          if (me.kind !== MATERIAL.Spark) continue;
          const born = me.energy + me.age * 10, col = colour(c, x, y, time);
          const heat = col[0] > col[1] && col[1] >= col[2] && col[0] - col[2] > 90;
          if (born === 90 || born === 110) { metal++; if (heat) warm++; }
          if (born >= 200 && !(me.flags & CELL_FLAG.Cosmic) && me.age >= 3 && (me.variant & 3) !== 0) { shell++; if (heat) shellWarm++; }
          // A spark in flight last tick, now one step on: the cell it left is the ray's first.
          const star = (me.flags & CELL_FLAG.Cosmic) !== 0;
          if (me.age < 3 || me.age > (star ? 10 : 6) || born < 200) continue;
          const from = [];
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            if ((dx || dy) && kindOf(was, x + dx, y + dy) === MATERIAL.Spark && kindOf(c, x + dx, y + dy) === MATERIAL.Empty) {
              const b = cellAt(was, x + dx, y + dy);
              if (b.variant === me.variant && b.age === me.age - 1) from.push([x + dx, y + dy]);
            }
          }
          if (from.length !== 1) continue;
          rays++;
          if (star) starRays++;
          if (wake.some((p) => p.x === from[0][0] && p.y === from[0][1])) onPath++;
        }
        was = c;
      }
    }
  };
  strew(() => {}, (e, t) => { if (t === 0) e.paint(55, 8, 3, MATERIAL.Meteor, BRUSH); }, 70, [1, 2, 3, 4, 5, 6]);
  strew((e) => { e.paint(55, 80, 3, MATERIAL.Rocket, BRUSH); for (let i = 0; i < 20; i++) e.tick(); }, (e, t) => { if (t === 0) e.paint(55, 83, 1, MATERIAL.Fire, 100); }, 70, [1, 2, 3, 4]);
  // And a star shell, whose sparks fly longer: a meteor on the powder.
  strew((e) => { for (const x of [25, 55, 85]) e.paint(x, 82, 0, MATERIAL.Rocket, 100); for (let i = 0; i < 10; i++) e.tick(); }, (e, t) => { if (t === 0) for (const x of [25, 55, 85]) e.paint(x, 66, 0, MATERIAL.Meteor, 100); }, 70, [1, 2, 3, 4]);
  note(`Streaks in play: ${tails} meteor tails, ${rays} rays (${starRays} of a star shell), ${exhaust} exhausts, ${metal} shed sparks, ${shell} shell sparks`);
  if (tails < 200 || rays < 300 || starRays < 100 || exhaust < 200 || metal < 200 || shell < 200) failures.push(`streaks: too few seen to prove anything (${tails} tails, ${rays} rays, ${starRays} of a star shell, ${exhaust} exhausts, ${metal} shed, ${shell} shell)`);
  if (blocked) failures.push(`streaks: ${blocked} streak cells were drawn over something that is not open air. A streak may never hide a cell.`);
  assertFloor("a falling meteor's tail vs the night behind it, faintest", 200, faintest === Infinity ? 0 : faintest,
    "A rock is dark on purpose, so its tail is what says it is burning.");
  // 97: where two shells cross, a spark is now and then matched to its neighbour's old cell.
  assertFloor("a shell's ray lies on the cell its spark just left (%)", 90, Math.floor(100 * onPath / Math.max(1, rays)),
    "A ray drawn off its spark's path points nowhere.");
  assertFloor("sparks shed by a rock or a rocket are the colour of hot metal (%)", 98, Math.floor(100 * warm / Math.max(1, metal)),
    "In a shell's pastels a falling rock trails confetti.");
  assertFloor("a shell's rose, mint and sky sparks keep their own colour (%)", 90, Math.floor(100 * (1 - shellWarm / Math.max(1, shell))),
    "The heat scale is for sparks that were shed; a shell keeps the festival's four hues.");
}

// ------------------------------------------------------------------ light that lands on things
//
// Judged on whole frames from `renderSandbox`, against the same cells through `colorForCell`, which
// knows nothing of the light. Calling the light module alone would pass with the renderer no longer
// calling it.
{
  const lit = compileApp("probe-cast-light", ["renderer.ts", "engine.ts", "materials.ts"]);
  const { createFallbackEngine } = lit.load("engine");
  const { renderSandbox } = lit.load("renderer");
  const { airColor } = lit.load("rendering/shapeLanguage");
  const vapour = lit.load("rendering/plume"), { drawPlumes, isVapor } = vapour;
  const W = 150, H = 80, BRUSH = 55, FLOOR = 76;
  // The board as it was before the vapour went over it, which is drawn last.
  let clearAir = null;
  vapour.drawPlumes = (...args) => { clearAir = args[6].slice(); drawPlumes(...args); };
  globalThis.window ??= { devicePixelRatio: 1 };
  const canvas = () => {
    const held = { width: 0, height: 0, clientWidth: 1, clientHeight: 1, frame: null };
    const still = () => {};
    const ctx = { createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: (image) => { held.frame = image.data; }, clearRect: still, save: still, restore: still, scale: still, fillRect: still };
    held.getContext = () => ctx;
    return held;
  };
  const targets = { base: canvas(), glow: canvas(), motes: canvas() };
  /** What the app draws, and what each cell looks like with no light on it. */
  const look = (e, time) => {
    const c = e.getCellBytes().slice();
    renderSandbox(e, targets, time);
    const px = targets.base.frame, kind = (i) => c[i * 8];
    const plain = (i) => { const o = i * 8; return colorForCell({ kind: c[o], variant: c[o + 1], age: c[o + 2] | (c[o + 3] << 8), energy: c[o + 4] | (c[o + 5] << 8), flags: c[o + 6] | (c[o + 7] << 8), time, cells: c, width: W, height: H, x: i % W, y: Math.floor(i / W) }); };
    const shown = (i) => [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]];
    const air = (i) => airColor(c, W, H, i % W, Math.floor(i / W), time).every((v, a) => Math.abs(v - clearAir[i * 4 + a]) <= 1);
    return { kind, plain, shown, air, by: (i) => redmean(shown(i), plain(i)) };
  };
  const median = (list) => (list.length ? [...list].sort((a, b) => a - b)[list.length >> 1] : 0);
  const block = (e, kind, x0, x1, y0, y1) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) e.paint(x, y, 0, kind, 100); };
  const floorOf = (e) => { for (let x = 0; x < W; x++) e.paint(x, FLOOR + 1, 1, MATERIAL.Wall, 100); };

  // A campfire on a wide floor, with a tall wall to one side of it: the same floor at the same distance
  // in the open and in the wall's shadow.
  const FIRE = 75, at = { near: [10, 14], middle: [24, 30], far: [60, 70] }, open = { near: [], middle: [], far: [] }, shade = [];
  let steadyCells = 0, moved = 0;
  for (const seed of [1, 2, 3]) {
    const e = createFallbackEngine(W, H, seed);
    floorOf(e);
    block(e, MATERIAL.Wall, FIRE + 17, FIRE + 19, 34, FLOOR - 1);
    block(e, MATERIAL.Wood, FIRE - 6, FIRE + 6, FLOOR - 5, FLOOR - 1);
    let was = null;
    for (let t = 0; t < 64; t++) {
      if (t % 4 === 0) e.paint(FIRE - 5 + (t * 5) % 11, FLOOR - 8, 2, MATERIAL.Fire, BRUSH);
      e.tick();
      if (t < 20) continue;
      const seen = look(e, 1000 + t * 50), row = new Map();
      for (const [name, [from, to]] of Object.entries(at)) {
        for (let d = from; d <= to; d++) {
          const left = FLOOR * W + FIRE - d, right = FLOOR * W + FIRE + d;
          if (seen.kind(left) === MATERIAL.Wall) { open[name].push(seen.by(left)); row.set(left, seen.shown(left)); }
          if (name === "middle" && seen.kind(right) === MATERIAL.Wall) shade.push(seen.by(right));
        }
      }
      if (was) for (const [i, now] of row) { if (!was.has(i)) continue; steadyCells++; moved += redmeanDistance(now, was.get(i)); }
      was = row;
    }
  }
  const [near, middle, far, dark] = [open.near, open.middle, open.far, shade].map(median);
  note(`\nLight on a floor beside a campfire: ${near.toFixed(0)} at 10-14 cells, ${middle.toFixed(0)} at 24-30, ${far.toFixed(0)} at 60-70, ${dark.toFixed(0)} at 24-30 behind a wall (${open.near.length + open.middle.length + open.far.length + shade.length} cells seen)`);
  const shimmer = moved / Math.max(1, steadyCells);
  note(`Lit floor moves ${shimmer.toFixed(2)} from one tick to the next, over ${steadyCells} cells`);
  if (Math.min(open.near.length, open.middle.length, open.far.length, shade.length, steadyCells) < 600) failures.push("light: too few floor cells seen beside the campfire to prove anything");
  assertFloor("firelight on a floor 10 to 14 cells away", 90, Math.round(near), "Below about 45 nobody sees that the fire lights anything.");
  assertFloor("firelight fades: the floor near the fire, less the floor at 24 to 30 cells", 40, Math.round(near - middle), "A light that does not fade is a tint on the whole board.");
  assertFloor("firelight is spent: 10 less what is left at 60 to 70 cells", 0, Math.round(10 - far), "One campfire must not light the far side of the board.");
  assertFloor("a wall's shadow: floor in the open, less floor at the same distance behind it", 40, Math.round(middle - dark), "Light that comes through walls is the haze again.");
  assertFloor("firelight holds steady: 40 less ten times what a lit floor moves in a tick", 0, Math.round(40 - 10 * shimmer), "Flames flicker. A yard that pulses with them is tiring to look at.");

  // Lava beside a pond, and a moonwater pool on its own.
  {
    const e = createFallbackEngine(W, H, 4), warm = [], untouched = { air: 0, burning: 0 };
    let water = 0, glints = 0, blue = 0;
    floorOf(e);
    for (const x of [30, 58, 60, 100]) block(e, MATERIAL.Wall, x, x + 1, 60, FLOOR - 1);
    for (let x = 34; x < 57; x += 3) for (const y of [58, 62, 66, 70, 74]) e.paint(x, y, 2, MATERIAL.Lava, 100);
    for (let x = 64; x < 98; x += 3) for (const y of [62, 66, 70, 74]) e.paint(x, y, 2, MATERIAL.Water, 100);
    for (let t = 0; t < 120; t++) {
      e.tick();
      if (t < 60 || t % 10) continue;
      const time = 1000 + t * 50, seen = look(e, time);
      for (let i = 0; i < W * H; i++) {
        const k = seen.kind(i), x = i % W;
        if (k === MATERIAL.Lava && seen.by(i) > 3) untouched.burning++;
        if (k === MATERIAL.Empty && !seen.air(i)) untouched.air++;
        if (k === MATERIAL.Water && x < 85) {
          water++;
          const [r, , b] = seen.shown(i);
          if (seen.by(i) >= 45 && r > seen.plain(i)[0] + 40) glints++;
          if (b > r) blue++;
        }
      }
    }
    if (water < 1500) failures.push(`light on water: only ${water} water cells seen near the lava`);
    note(`Light on a pond beside lava: ${water} cells, ${(100 * glints / water).toFixed(0)}% glint, ${(100 * blue / water).toFixed(0)}% still blue`);
    assertFloor("lava's light glints on a pond beside it (% of its cells)", 5, Math.floor(100 * glints / Math.max(1, water)), "Water is what firelight shows on best.");
    assertFloor("and the pond stays blue (%)", 88, Math.floor(100 * blue / Math.max(1, water)), "A pond lit all over reads as mud.");
    if (untouched.air) failures.push(`light: ${untouched.air} cells of open air were painted. Air is the night showing through, and light lands on things.`);
    if (untouched.burning) failures.push(`light: ${untouched.burning} lava cells were lit by their own light. What burns keeps its own colour.`);
  }
  {
    const e = createFallbackEngine(W, H, 5), rim = [];
    let own = 0, pool = 0;
    floorOf(e);
    for (const x of [30, 100]) block(e, MATERIAL.Wall, x, x + 2, 50, FLOOR - 1);
    for (let x = 35; x < 98; x += 3) for (const y of [56, 62, 68, 73]) e.paint(x, y, 2, MATERIAL.Moonwater, 100);
    for (let t = 0; t < 60; t++) e.tick();
    const seen = look(e, 4000);
    for (let i = 0; i < W * H; i++) {
      if (seen.kind(i) === MATERIAL.Moonwater) { pool++; if (seen.by(i) > 3) own++; }
      if (seen.kind(i) === MATERIAL.Wall && i % W >= 30 && i % W <= 32 && Math.floor(i / W) >= 60 && Math.floor(i / W) < FLOOR) rim.push(seen.by(i));
    }
    if (pool < 800 || rim.length < 40) failures.push(`light from moonwater: only ${pool} pool and ${rim.length} wall cells seen`);
    if (own) failures.push(`light: ${own} moonwater cells were lit by their own light, which washes a pool white`);
    note(`Moonwater lights the wall that holds it by ${median(rim).toFixed(0)}`);
    assertFloor("moonwater is a glow and not a lamp: 45 less what it does to its own wall", 0, Math.round(45 - median(rim)), "Pools are large and always lit, so a bright one whitewashes the walls round it.");
  }

  // Paused, a frame is drawn with no tick between: the light must follow the brush, both ways.
  {
    const e = createFallbackEngine(W, H, 6), i = FLOOR * W + 60;
    floorOf(e);
    for (let t = 0; t < 5; t++) e.tick();
    block(e, MATERIAL.Water, 100, 120, 60, 70);
    const same = (seen, j) => (seen.kind(j) === MATERIAL.Empty ? seen.air(j) : seen.plain(j).every((v, a) => v === seen.shown(j)[a]));
    const cells = () => { const seen = look(e, 2000); let n = 0; for (let j = 0; j < W * H; j++) if (!same(seen, j)) n++; return { n, there: seen.by(i) }; };
    const before = cells();
    e.paint(60, 66, 3, MATERIAL.Lava, 100);
    const during = cells();
    e.paint(60, 66, 5, MATERIAL.Empty, 100);
    const after = cells();
    if (before.n || after.n) failures.push(`light: ${before.n} cells were lit before anything burned and ${after.n} after it was erased. A board with no light must draw exactly as it does without this.`);
    if (during.there < 45) failures.push(`light: lava painted while paused changed the floor under it by ${during.there.toFixed(0)}. The light must follow the brush, not the clock.`);
  }

  // One burning cell is a glimmer and a fire is a light, at the same height over the same floor.
  {
    const under = (radius, keep) => {
      const e = createFallbackEngine(W, H, 8);
      floorOf(e);
      e.paint(60, FLOOR - 10, radius, MATERIAL.Fire, 100);
      const c = e.getCellBytes().slice();
      let burning = 0;
      // The smallest brush lays a cross of five, so the lone flame is that with the other four put out.
      for (let i = 0; i < W * H; i++) if (c[i * 8] === MATERIAL.Fire && ++burning > keep) c.fill(0, i * 8, i * 8 + 8);
      if (burning < 5) failures.push(`light: ${burning} flames painted, so the lone flame proves nothing`);
      return look({ width: () => W, height: () => H, tickCount: () => 0, getCellBytes: () => c }, 2000).by(FLOOR * W + 60);
    };
    const [one, many] = [under(0, 1), under(4, Infinity)];
    note(`Ten cells under one burning cell the floor moves ${one.toFixed(0)}, under a fire ${many.toFixed(0)}`);
    assertFloor("a lone flame is a glimmer: 45 less what it does to the floor under it", 0, Math.round(45 - one), "If every spark lit the yard, a shell would light it like day.");
    assertFloor("a fire lights the floor under it", 90, Math.round(many), "Many flames together have to add up to more than one.");
  }

  // Everything below is about a look and not about play, so its boards are laid by hand, with the
  // variants `paint` would give them.
  const laid = (put) => {
    const c = new Uint8Array(W * H * 8);
    put((x, y, kind, energy = 0, age = 200, flags = 0) => { const o = (y * W + x) * 8; c.set([kind, ((x * 73856093) ^ (y * 19349663)) & 7, age & 255, age >> 8, energy & 255, energy >> 8, flags & 255, flags >> 8], o); });
    return { width: () => W, height: () => H, tickCount: () => 0, getCellBytes: () => c };
  };
  const meanOf = (seen, x0, x1, y0, y1, how = "shown") => { const t = [0, 0, 0], n = (x1 - x0 + 1) * (y1 - y0 + 1); for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) seen[how](y * W + x).forEach((v, a) => { t[a] += v / n; }); return t; };

  // Every light there is, as a 9x5 block five cells over a floor, and each of them gone out.
  {
    const { WELLSPRING_TINTS } = lit.load("rendering/shapeLanguage");
    const floorUnder = (kind, energy, age) => { const seen = look(laid((put) => { for (let x = 0; x < W; x++) put(x, FLOOR, MATERIAL.Wall); for (let x = 71; x < 80; x++) for (let y = FLOOR - 10; y < FLOOR - 5; y++) put(x, y, kind, energy, age); }), 2000); return median([72, 73, 74, 75, 76, 77, 78].map((x) => seen.by(FLOOR * W + x))); };
    const LIGHTS = [["fire", MATERIAL.Fire, 200, 5, 90], ["lava", MATERIAL.Lava, 200, 40, 90], ["a meteor", MATERIAL.Meteor, 200, 5, 90], ["a lit rocket", MATERIAL.Rocket, 200, 5, 90], ["sparks", MATERIAL.Spark, 200, 2, 60], ["a hot ember", MATERIAL.Ember, 220, 40, 90], ["fresh glass", MATERIAL.Glass, 0, 5, 60], ["stardust", MATERIAL.Stardust, 100, 40, 45], ["an attuned spring", MATERIAL.Wellspring, MATERIAL.Lava, 200, 45], ["moonwater", MATERIAL.Moonwater, 100, 40, 8]];
    const got = LIGHTS.map(([name, kind, energy, age, floor]) => { const by = floorUnder(kind, energy, age); assertFloor(`${name} lights the floor five cells under it`, floor, Math.round(by), "A glowing material that lights nothing is back to being a haze."); return `${name} ${by.toFixed(0)}`; });
    note(`A floor five cells under each light: ${got.join(", ")}`);
    if (!WELLSPRING_TINTS[MATERIAL.Lava]) failures.push("light: lava no longer attunes a spring, so the spring's own check proves nothing");
    for (const [name, kind, energy, age] of [["a rocket nobody lit", MATERIAL.Rocket, 0, 200], ["cold char", MATERIAL.Ember, 0, 200], ["cooled glass", MATERIAL.Glass, 0, 200], ["a dormant spring", MATERIAL.Wellspring, 0, 200], ["a flower", MATERIAL.Flower, 200, 200]]) {
      const by = floorUnder(kind, energy, age);
      if (by > 0) failures.push(`light: ${name} lights the floor under it by ${by.toFixed(0)}`);
    }
  }

  // Water's glints drift on a board that holds still, and nothing else on it moves with the clock.
  {
    const still = laid((put) => { for (let x = 0; x < W; x++) put(x, FLOOR, MATERIAL.Wall); for (let x = 40; x < 60; x++) for (let y = 60; y < FLOOR; y++) { put(x, y, MATERIAL.Lava, 200, 40); put(x + 24, y, MATERIAL.Water, 100); } });
    const one = look(still, 2000), two = look(still, 2700), hot = (seen, i) => seen.shown(i)[0] > seen.plain(i)[0] + 40;
    let came = 0, wall = 0;
    for (let y = 60; y < FLOOR; y++) for (let x = 64; x < 84; x++) if (hot(one, y * W + x) !== hot(two, y * W + x)) came++;
    for (let x = 0; x < W; x++) wall = Math.max(wall, redmean(one.shown(FLOOR * W + x), two.shown(FLOOR * W + x)));
    assertFloor("the glints on a lit pond drift (cells changed in 0.7 s)", 8, came, "Glints that hold still are orange bricks.");
    if (wall > 0) failures.push(`light: a lit wall changed by ${wall} with nothing on the board moving`);
  }

  // Ten cells over a floor of lava, every pair a player tells apart is still two things.
  {
    const lit10 = (kind, energy, flags, age = 200) => { const seen = look(laid((put) => { for (let x = 0; x < W; x++) for (let y = 60; y < 65; y++) put(x, y, MATERIAL.Lava, 200, 40); for (let x = 65; x < 85; x++) for (let y = 40; y < 50; y++) put(x, y, kind, energy, age, flags); }), 700); return { now: meanOf(seen, 65, 84, 40, 49), was: meanOf(seen, 65, 84, 40, 49, "plain") }; };
    const M = MATERIAL, F = CELL_FLAG, PAIRS = [
      ["dry and wet soil", [M.Soil, 0, 0], [M.Soil, 200, F.Wet]], ["dry and wet sand", [M.Sand, 0, 0], [M.Sand, 200, F.Wet]], ["dry and wet moss", [M.Moss, 0, 0], [M.Moss, 220, F.Wet]], ["dry and wet seed", [M.Seed, 0, 0], [M.Seed, 200, F.Wet]],
      ["sand and sandstone", [M.Sand, 0, 0], [M.Stone, 0, F.Bedded]], ["stone and frozen stone", [M.Stone, 0, 0], [M.Stone, 0, F.Frozen]], ["soil and frozen soil", [M.Soil, 0, 0], [M.Soil, 0, F.Frozen]], ["stone and etched stone", [M.Stone, 0, 0], [M.Stone, 0, F.Cosmic]], ["moss and starlit moss", [M.Moss, 60, 0], [M.Moss, 60, F.Cosmic]],
      ["soil and scorched soil", [M.Soil, 0, 0], [M.Soil, 0, F.Scorched]], ["wood and scorched wood", [M.Wood, 0, 0], [M.Wood, 0, F.Scorched]], ["wood and cold char", [M.Wood, 0, 0], [M.Ember, 0, 0]], ["wood and lava", [M.Wood, 0, 0], [M.Lava, 200, 0]], ["a rocket and lava", [M.Rocket, 0, 0], [M.Lava, 200, 0]],
      ["a dormant spring and one holding lava", [M.Wellspring, 0, 0], [M.Wellspring, M.Lava, 0]], ["a dormant spring and one holding fire", [M.Wellspring, 0, 0], [M.Wellspring, M.Fire, 0]], ["a dormant spring and one holding water", [M.Wellspring, 0, 0], [M.Wellspring, M.Water, 0]],
      ["water and moonwater", [M.Water, 100, 0], [M.Moonwater, 100, 0]], ["ice and water", [M.Ice, 0, 0], [M.Water, 100, 0]], ["smoke and soil", [M.Smoke, 60, 0, 20], [M.Soil, 0, 0]], ["moss and wood", [M.Moss, 60, 0], [M.Wood, 0, 0]]];
    const read = PAIRS.map(([name, a, b]) => { const [p, q] = [lit10(...a), lit10(...b)]; return { name, now: redmean(p.now, q.now), was: redmean(p.was, q.was) }; }).sort((p, q) => p.now - q.now);
    note(`Lit from ten cells, closest first (unlit in brackets): ${read.slice(0, 7).map((p) => `${p.name} ${p.now} (${p.was})`).join(", ")}`);
    assertFloor("two states of one thing, both lit: closest pair", 42, read[0].now, `${read[0].name}. Light may not hide what a player reads a cell by.`);
    // A coal starts at 230. On its way down it passes through wood's own brown, lit or not.
    const coal = redmean(lit10(M.Wood, 0, 0).now, lit10(M.Ember, 230, 0).now);
    note(`  a lit log is ${coal} from a fresh coal`);
    assertFloor("a lit log against a fresh coal", 82, coal, "Which of the logs is burning has to show.");
    assertFloor("lit steam against the flame that lights it", 130, redmean(lit10(M.Steam, 60, 0, 20).now, [255, 150, 70]), "Orange steam over a fire reads as more fire.");
    const [ice, moss] = [lit10(M.Ice, 0, 0).now, lit10(M.Moss, 60, 0).now];
    note(`  lit ice is ${(ice[2] - ice[0]).toFixed(0)} bluer than red, lit moss ${(moss[1] - moss[0]).toFixed(0)} greener than red`);
    assertFloor("lit ice is still cold: its blue over its red", 0, Math.round(ice[2] - ice[0]), "In full firelight ice went beige.");
    assertFloor("lit moss is still green: its green over its red", 8, Math.round(moss[1] - moss[0]), "In full firelight a lawn went mustard.");
  }

  // NEW ROCK, STILL HOT. Lava poured into a pond from the brush. Each cell is judged against itself drawn
  // as old stone, and by where it IS in the mass: nothing here asks the renderer how hot it thinks it is.
  {
    const ROCK = 45, age = (c, i) => c[i * 8 + 2] | (c[i * 8 + 3] << 8), flags = (c, i) => c[i * 8 + 6] | (c[i * 8 + 7] << 8);
    const cooled = (c, i, time) => colorForCell({ kind: c[i * 8], variant: c[i * 8 + 1], age: 5000, energy: c[i * 8 + 4] | (c[i * 8 + 5] << 8), flags: flags(c, i), time, cells: c, width: W, height: H, x: i % W, y: Math.floor(i / W) });
    const scorched = (c, i) => c[i * 8] === MATERIAL.Stone && (flags(c, i) & CELL_FLAG.Scorched) !== 0;
    const born = [], skin = [], heart = [], old = [], steps = [], heap = [], onWater = [], washed = [], hazed = { hot: 0, bare: 0, old: 0 };
    let settled = 0, split = 0, upright = 0, sideways = 0;
    for (const seed of [1, 2, 3]) {
      const e = createFallbackEngine(W, H, seed);
      floorOf(e);
      for (const x of [20, 128]) block(e, MATERIAL.Wall, x, x + 1, 30, FLOOR - 1);
      block(e, MATERIAL.Water, 22, 127, 48, FLOOR - 1);
      let was = null;
      for (let t = 0; t < 330; t++) {
        if (t >= 40 && t < 80) e.paint(75, 18, 4, MATERIAL.Lava, BRUSH);
        e.tick();
        if (t < 90 || t % 3 === 2) continue;
        const time = 1000 + t * 50, seen = look(e, time), c = e.getCellBytes(), haze = targets.glow.frame, hot = new Map();
        let lava = 0, left = W, right = 0, top = H, bottom = 0;
        for (let i = 0; i < W * H; i++) {
          if (c[i * 8] === MATERIAL.Lava) lava++;
          if (!scorched(c, i)) continue;
          hot.set(i, redmean(seen.plain(i), cooled(c, i, time)));
          left = Math.min(left, i % W); right = Math.max(right, i % W); top = Math.min(top, Math.floor(i / W)); bottom = Math.max(bottom, Math.floor(i / W));
        }
        for (const [i, by] of hot) {
          const x = i % W, y = Math.floor(i / W), a = age(c, i), lit = by > ROCK;
          if (a <= 10) { born.push(by); washed.push(seen.by(i)); }
          const inside = Math.min(x - left, right - x, y - top, bottom - y);
          if (a >= 40 && a <= 55) (inside >= 7 ? heart : inside <= 3 ? skin : []).push(by);
          if (a >= 200) old.push(by);
          if (by > ROCK) haze[i * 4 + 3] > 0 ? hazed.hot++ : hazed.bare++;
          else if (a >= 200 && haze[i * 4 + 3] > 0) hazed.old++;
          const resting = c[(i + W) * 8] === MATERIAL.Wall || (scorched(c, i + W) && y > FLOOR - 9);
          if (!resting || a < 90 || a > 130) continue;
          settled++;
          heap.push(seen.shown(i));
          if (was?.hot.has(i) && was.variant[i] === c[i * 8 + 1] && was.age[i] < a) steps.push(Math.abs(by - was.hot.get(i)));
          if (!lit) continue;
          split++;
          if ([i - W, i + W, i - W - 1, i - W + 1, i + W - 1, i + W + 1].some((n) => hot.get(n) > ROCK)) upright++;
          if (hot.get(i - 1) > ROCK || hot.get(i + 1) > ROCK) sideways++;
        }
        // With the last of the lava gone, only the rock can be lighting the water.
        if (!lava && [...hot].some(([i, by]) => by > ROCK && age(c, i) < 60)) { let glints = 0; for (let i = 0; i < W * H; i++) if (c[i * 8] === MATERIAL.Water && seen.by(i) > ROCK) glints++; onWater.push(glints); }
        was = { hot, variant: Uint8Array.from({ length: W * H }, (_, i) => c[i * 8 + 1]), age: Uint16Array.from({ length: W * H }, (_, i) => age(c, i)) };
      }
    }
    const step = steps.reduce((a, b) => a + b, 0) / Math.max(1, steps.length), share = split / Math.max(1, settled);
    const mid = [0, 1, 2].map((v) => median(heap.map((q) => q[v]))), soil = meanOf(look(laid((put) => { for (let x = 60; x < 80; x++) for (let y = 50; y < 70; y++) put(x, y, MATERIAL.Soil); }), 2000), 62, 77, 52, 67);
    note(`New rock against itself cold: ${median(born)} at birth, two seconds on ${median(skin)} at the skin and ${median(heart)} at the heart, ${Math.max(0, ...old)} when old (${born.length}, ${skin.length}, ${heart.length}, ${old.length} cells seen)`);
    note(`  settled, ${(share * 100).toFixed(0)}% of it still glows (${settled} cells), ${(upright / Math.max(1, split) * 100).toFixed(0)}% of that in upright runs and ${(sideways / Math.max(1, split) * 100).toFixed(0)}% beside another; a cell moves ${step.toFixed(1)} between looks; the heap is ${redmean(mid, soil)} from soil; rock alone puts ${median(onWater)} glints on the pond (${onWater.length} looks)`);
    if (Math.min(born.length, skin.length, heart.length, old.length, settled, steps.length) < 150 || onWater.length < 10) failures.push(`new rock: too few cells seen to prove anything (${[born, skin, heart, old, steps, onWater].map((l) => l.length)}, ${settled})`);
    if (hazed.bare || hazed.old || !hazed.hot) failures.push(`new rock: haze on ${hazed.hot} hot cells, missing on ${hazed.bare}, and on ${hazed.old} old ones`);
    assertFloor("new rock glows as it is made, against the same rock cold", 150, median(born), "Lava that turns straight to grey stone shows nothing of its heat.");
    assertFloor("two seconds on, the heart of the mass still glows", 80, median(heart), "Rock that is cold before it has sunk is only a flash.");
    assertFloor("it cools from the outside in: heart over skin", 45, median(heart) - median(skin), "An even fade is a dimmer, not rock cooling.");
    assertFloor("rock ten seconds old is stone (nought less what is left)", 0, 0 - Math.max(0, ...old), "Rock that never cools is lava again.");
    assertFloor("splits still glow in the settled heap (tenths of a percent of it)", 30, Math.round(share * 1000), "The splits are what is left to see once the heap is down.");
    assertFloor("and only the splits (200 less tenths of a percent of the heap)", 0, 200 - Math.round(share * 1000), "A heap that glows all over is a bed of coals.");
    assertFloor("splits run up and down (per cent in an upright run)", 70, Math.round(upright / Math.max(1, split) * 100), "Glowing cells dotted about read as sparks.");
    assertFloor("splits are thin (20 less per cent with another beside it)", 0, 20 - Math.round(sideways / Math.max(1, split) * 100), "A split two wide is a stripe.");
    assertFloor("the settled heap fades and does not flash (30 less ten times a cell's mean move)", 0, 30 - Math.round(step * 10), "Splits that blink read as a fault.");
    assertFloor("the settled heap against soil", 53, redmean(mid, soil), "Lit by its own glow the heap went the brown of soil.");
    assertFloor("new rock lights the water once the lava is gone (glints)", 12, median(onWater), "Hot rock that lights nothing is paint.");
    assertFloor("and does not drown it in light (70 less the glints)", 0, 70 - median(onWater), "A pond covered in orange is mud.");
    assertFloor("rock as hot as that is not lit by its own light (20 less what is laid on it)", 0, 20 - median(washed), "Light laid on what glows washes its colour out.");

    // Soot marks a stone just as water does, and a stone painted over a fire is as young as new rock.
    // Stone painted into a pond is young and wet with no scorch on it.
    const dropped = createFallbackEngine(W, H, 6);
    floorOf(dropped);
    for (const x of [40, 110]) block(dropped, MATERIAL.Wall, x, x + 1, 40, FLOOR - 1);
    block(dropped, MATERIAL.Water, 42, 109, 46, FLOOR - 1);
    block(dropped, MATERIAL.Stone, 60, 90, 30, 40);
    let wet = 0, wetHot = 0;
    for (let t = 0; t < 60; t++) {
      dropped.tick();
      if (t % 6) continue;
      const c = dropped.getCellBytes(), seen = look(dropped, t * 50);
      for (let i = 0; i < W * H; i++) if (c[i * 8] === MATERIAL.Stone) { wet++; if (redmean(seen.plain(i), cooled(c, i, t * 50)) > 0) wetHot++; }
    }
    if (wet < 1000 || wetHot) failures.push(`new rock: ${wetHot} of ${wet} cells of a stone painted into a pond are drawn hot`);
    const sooted = (by) => {
      const e = createFallbackEngine(W, H, 5);
      floorOf(e);
      if (by === "pond") { block(e, MATERIAL.Wall, 88, 89, 40, FLOOR - 1); block(e, MATERIAL.Water, 90, 130, 44, FLOOR - 1); }
      if (by === "lava") block(e, MATERIAL.Lava, 40, 97, FLOOR - 9, FLOOR - 1);
      const up = by === "lava" ? 9 : 0;
      block(e, MATERIAL.Wood, 50, 87, FLOOR - 9 - up, FLOOR - 1 - up);
      block(e, MATERIAL.Fire, 50, 87, FLOOR - 17 - up, FLOOR - 10 - up);
      for (let t = 0; t < 40; t++) e.tick();
      block(e, MATERIAL.Stone, 58, 86, 36, 42);
      let soot = 0, wrong = 0;
      for (let t = 0; t < 120; t++) {
        e.tick();
        if (t % 4) continue;
        const c = e.getCellBytes(), seen = look(e, t * 50);
        let now = 0;
        for (let i = 0; i < W * H; i++) if (scorched(c, i)) { soot++; if (redmean(seen.plain(i), cooled(c, i, t * 50)) > 0 || targets.glow.frame[i * 4 + 3] > 0) now++; }
        wrong = Math.max(wrong, now);
      }
      return { soot, wrong };
    };
    const [camp, shore, pool] = [sooted(), sooted("pond"), sooted("lava")];
    note(`  stone painted into a campfire's smoke: ${camp.wrong} of its cells drawn hot, ${shore.wrong} with a pond beside the fire, ${pool.wrong} with the fire on lava (${camp.soot}, ${shore.soot} and ${pool.soot} sooted cells seen)`);
    if (Math.min(camp.soot, shore.soot, pool.soot) < 500) failures.push(`new rock: only ${camp.soot}, ${shore.soot} and ${pool.soot} sooted cells seen over the fires`);
    if (camp.wrong) failures.push(`new rock: ${camp.wrong} cells of a stone painted over a campfire are drawn hot, and no lava was ever there`);
    assertFloor("a stone painted over a fire beside a pond (40 less its cells drawn hot)", 0, 40 - shore.wrong, "Soot is not heat. A few cells by the water slip through; the stone may not.");
    assertFloor("a stone painted over a fire on lava (40 less its cells drawn hot)", 0, 40 - pool.wrong, "Soot is not heat, beside lava either.");

    // Water shocks a falling meteor to the same scorched stone.
    const struck = createFallbackEngine(W, H, 5);
    floorOf(struck);
    block(struck, MATERIAL.Water, 0, W - 1, 44, FLOOR - 1);
    struck.paint(75, 14, 4, MATERIAL.Meteor, BRUSH);
    let shocked = 0, shockedHot = 0;
    for (let t = 0; t < 90; t++) {
      struck.tick();
      const c = struck.getCellBytes(), seen = look(struck, t * 50);
      for (let i = 0; i < W * H; i++) if (scorched(c, i) && age(c, i) <= 1) { shocked++; if (redmean(seen.plain(i), cooled(c, i, t * 50)) > ROCK) shockedHot++; }
    }
    note(`  a meteor shower over a pond leaves ${shocked} new stones, ${shockedHot} of them hot`);
    if (shocked < 20) failures.push(`new rock: only ${shocked} meteors shocked to stone, too few to judge`);
    assertFloor("the stone water makes of a meteor is hot too (per cent)", 90, Math.round(shockedHot / Math.max(1, shocked) * 100), "It was a meteor a moment ago.");
  }

  // DUST WHERE A METEOR LANDS. Each frame is drawn twice: by the renderer that has watched the board all
  // along, and by one shown it for the first time, which cannot know of a landing. What differs is dust.
  {
    const fresh = compileApp("probe-no-dust", ["renderer.ts", "engine.ts", "materials.ts"]).load("renderer").renderSandbox;
    const unseen = { base: canvas(), glow: canvas(), motes: canvas() };
    const { washAt } = lit.load("rendering/nightWash");
    const M = MATERIAL, wash = Array.from({ length: W * H }, (_, i) => washAt(i % W, Math.floor(i / W)));
    const stand = (c, tick = 0) => ({ width: () => W, height: () => H, tickCount: () => tick, getCellBytes: () => c });
    let painted = 0;
    /** The dust on the board: cell to the colour seen there, over the night behind it. */
    const dust = (e, time) => {
      const c = e.getCellBytes().slice(), found = new Map();
      renderSandbox(e, targets, time);
      fresh(stand(c, e.tickCount()), unseen, time);
      const a = targets.base.frame, b = unseen.base.frame;
      for (let i = 0; i < W * H; i++) {
        const o = i * 4;
        if (a[o] === b[o] && a[o + 1] === b[o + 1] && a[o + 2] === b[o + 2] && a[o + 3] === b[o + 3]) continue;
        if (c[i * 8] !== M.Empty && !isVapor(c[i * 8])) painted++;
        const k = a[o + 3] / 255;
        found.set(i, [0, 1, 2].map((v) => a[o + v] * k + wash[i][v] * (1 - k)));
      }
      return found;
    };
    const TOP = FLOOR - 10, high = (i) => TOP - Math.floor(i / W), mean = (list) => [0, 1, 2].map((v) => list.reduce((a, q) => a + q[v], 0) / Math.max(1, list.length));
    const ground = (kinds, more) => (e) => { floorOf(e); kinds.forEach((kind, k) => block(e, kind, k * W / kinds.length, (k + 1) * W / kinds.length - 1, TOP, FLOOR - 1)); more?.(e); };
    /**
     * The smallest dab of meteors let fall in the middle of each third of a board; the dust in each third, tick
     * by tick from the first of it. That dab is a plus of five rocks, and a wall painted with it is a cell wider all round.
     */
    const rocks = (build, seed, from = [TOP - 14, TOP - 14, TOP - 14], ticks = 44) => {
      const e = createFallbackEngine(W, H, seed), thirds = [[], [], []];
      build(e);
      for (let t = 0; t < 4; t++) e.tick();
      from.forEach((y, k) => e.paint(25 + k * 50, y, 0, M.Meteor, 100));
      for (let t = 0; t < 26 + ticks; t++) {
        e.tick();
        if (t < 8) { renderSandbox(e, targets, t * 50); continue; }
        const now = dust(e, t * 50);
        thirds.forEach((frames, k) => { const mine = new Map([...now].filter(([i]) => Math.floor((i % W) / 50) === k)); if (mine.size || frames.length) frames.push(mine); });
      }
      return thirds;
    };

    // A shower as the brush makes it.
    let most = 0, over = 0, tallest = 0, shower = 0;
    for (const seed of [1, 2]) {
      const e = createFallbackEngine(W, H, seed);
      ground([M.Soil])(e);
      e.paint(75, TOP - 24, 4, M.Meteor, BRUSH);
      let at = 0;
      for (let t = 0; t < 130; t++) { e.tick(); const now = dust(e, t * 50); if (now.size) shower++; if (now.size > at) at = now.size; for (const i of now.keys()) tallest = Math.max(tallest, high(i)); if (t > 120) over += now.size; }
      most += at / 2;
    }

    // A small dab on each kind of ground.
    const early = [], late = [], lasts = [], shows = [], hues = new Map();
    let raised = 0;
    for (const names of [["Wall", "Soil", "Stone"], ["Moss", "Fungus", "Wood"]]) for (const seed of [1, 2, 3]) rocks(ground(names.map((n) => M[n])), seed).forEach((frames, k) => {
      if (frames.length < 30) return;
      const wide = (frame) => Math.max(0, ...[...frame.keys()].map((i) => Math.abs((i % W) - 25 - k * 50))), here = hues.get(names[k]) ?? [];
      raised++;
      hues.set(names[k], here);
      early.push(wide(frames[1])); late.push(wide(frames[20])); lasts.push(frames.filter((f) => f.size).length);
      for (let t = 6; t < 16; t++) for (const [i, q] of frames[t]) { here.push(q); shows.push(redmean(q, wash[i])); }
    });
    const kinds = [...hues].map(([n, list]) => [n, mean(list), list.length]), pairs = kinds.flatMap(([a, p], i) => kinds.slice(i + 1).map(([b, q]) => [`${a} and ${b}`, redmean(p, q)])).sort((p, q) => p[1] - q[1]);
    // Frozen sand holds, so it is ground like any other.
    let icy = 0;
    rocks((e) => { ground([M.Sand])(e); const c = e.getCellBytes().slice(); for (let i = 0; i < W * H; i++) if (c[i * 8] === M.Sand) { c[i * 8 + 4] = 250; c[i * 8 + 6] |= CELL_FLAG.Frozen; } e.loadCellBytes(c); }, 1)
      .forEach((frames) => { icy = Math.max(icy, ...frames.map((f) => f.size)); });
    if (icy < 40) failures.push(`dust: only ${icy} cells of it off frozen sand (floor 40)`);
    const [reachEarly, reachLate, life, visible] = [early, late, lasts, shows].map(median);
    note(`\nMeteor dust: a shower on soil raises ${most.toFixed(0)} cells at most, ${tallest} high; a small dab's reaches ${reachEarly} cells out at first and ${reachLate} a second on, and lasts ${life} ticks; ${visible} from the night; closest grounds ${pairs.slice(0, 3).map(([n, d]) => `${n} ${d}`).join(", ")}`);
    if (raised < 12 || kinds.length < 6 || shower < 80 || kinds.some(([, , n]) => n < 100)) failures.push(`dust: too little seen to judge (${raised} dabs of 18 raised any, ${shower} frames of the shower, ${kinds.map(([a, , n]) => `${a} ${n}`).join(", ")})`);
    assertFloor("a shower on soil raises dust (cells at once)", 60, Math.round(most), "A landing that throws nothing up lands on nothing.");
    assertFloor("dust keeps low (12 less its height in cells)", 0, 12 - tallest, "A cloud as tall as the shower hides it.");
    assertFloor("dust shows against the night", 90, visible, "Dust the colour of the sky is not there.");
    assertFloor("dust rolls outward (cells further a second on)", 6, reachLate - reachEarly, "A puff that stays put is not a landing.");
    assertFloor("dust takes its time (ticks)", 26, life, "Under a second it is a flicker.");
    assertFloor("and then it is gone (43 less its ticks)", 0, 43 - life, "Dust that hangs about is smoke.");
    assertFloor("a shower's dust is gone when the shower is", 0, 0 - over, "Rolls that never end pile up.");
    assertFloor("dust is the colour of what was hit: closest two grounds", 30, pairs[0]?.[1] ?? 0, `${pairs[0]?.[0]}. Dust from ice must not be dust from soil.`);

    // It follows a slope, and stops at a wall and at a drop: one of each on a board.
    let steps = 0, beyond = 0, before = 0, ledge = 0, edge = 0;
    const land = ground([M.Wall], (e) => {
      block(e, M.Wall, 29, 32, TOP - 2, TOP - 1);
      block(e, M.Wall, 33, 49, TOP - 4, TOP - 1);
      block(e, M.Wall, 80, 81, TOP - 9, TOP - 1);
      block(e, M.Wall, 112, 129, TOP - 26, TOP - 25);
    });
    for (const seed of [1, 2, 3]) rocks(land, seed, [TOP - 14, TOP - 14, TOP - 40]).forEach((frames, k) => frames.forEach((f) => { for (const i of f.keys()) {
      const x = i % W;
      if (k === 0 && x >= 33 && high(i) > 4) steps++;
      if (k === 1) x > 81 ? beyond++ : x > 75 && x < 80 && before++;
      if (k === 2) x > 130 ? ledge++ : x > 125 && edge++;
    } }));
    note(`  up two steps of two it leaves ${steps} cells; past a wall ${beyond} (${before} in front of it); off a ledge ${ledge} (${edge} at its edge)`);
    assertFloor("dust climbs a slope (cells above the second step)", 20, steps, "Dust that stops at a pebble only works on a flat floor.");
    if (Math.min(before, edge) < 40) failures.push(`dust: only ${before} cells in front of the wall and ${edge} at the ledge, too few to judge`);
    if (beyond || ledge) failures.push(`dust: ${beyond} cells came through a wall and ${ledge} hung in the air past a ledge`);

    // Lit by what burns beside it.
    const lava = rocks(ground([M.Wall], (e) => { block(e, M.Wall, 95, 96, TOP - 2, TOP - 1); block(e, M.Lava, 97, 120, TOP - 3, TOP - 1); }), 1, [TOP - 14, TOP - 14]);
    const [cool, warm] = [lava[0], lava[1]].map((frames) => mean(frames.slice(6, 16).flatMap((f) => [...f.values()])));
    note(`  beside lava it is ${redmean(cool, warm)} from dust on the same ground in the dark`);
    assertFloor("dust beside lava is lit by it", 20, redmean(cool, warm), "Dust in firelight that stays grey floats in front of the picture.");

    // The bottom of an empty board is ground too: it is where a new player's first meteors land.
    const bare = median([1, 2, 3].map((seed) => { const e = createFallbackEngine(W, H, seed); e.paint(75, H - 16, 0, M.Meteor, 100); let at = 0; for (let t = 0; t < 40; t++) { e.tick(); at = Math.max(at, dust(e, t * 50).size); } return at; }));
    note(`  on the bottom of an empty board a small dab raises ${bare} cells at most`);
    assertFloor("dust on the bottom of an empty board (cells at once)", 40, bare, "The first meteors anyone paints would land on nothing.");

    // Everything that is not a landing: no dust at all.
    const quiet = (build, act, ticks = 90) => { const e = createFallbackEngine(W, H, 4); build(e); let n = 0; for (let t = 0; t < ticks; t++) { act?.(e, t); e.tick(); n += dust(e, t * 50).size; } return n; };
    const pool = (e) => { floorOf(e); for (const x of [0, W - 2]) block(e, M.Wall, x, x + 1, 40, FLOOR - 1); block(e, M.Water, 2, W - 3, 46, FLOOR - 1); };
    const none = [
      ["stone and stardust painted on the ground", quiet(ground([M.Sand]), (e, t) => { if (t % 12 === 0) e.paint(20 + t, TOP - 6, 3, t % 24 ? M.Stone : M.Stardust, 100); })],
      ["poured sand", quiet(ground([M.Sand]), (e, t) => { if (t < 40) e.paint(75, 20, 4, M.Sand, BRUSH); })],
      // The sand itself goes up (`throw_sand` in the sim), and dust would hide it.
      ["a meteor shower on sand", quiet(ground([M.Sand]), (e, t) => { if (t === 2) e.paint(75, 26, 4, M.Meteor, BRUSH); })],
      ["a meteor shower on ice", quiet(ground([M.Ice]), (e, t) => { if (t === 2) e.paint(75, 26, 4, M.Meteor, BRUSH); })],
      ["lava in a pond", quiet(pool, (e, t) => { if (t < 40) e.paint(75, 20, 4, M.Lava, BRUSH); })],
      ["a meteor shower over a pond", quiet(pool, (e, t) => { if (t === 2) e.paint(75, 26, 4, M.Meteor, BRUSH); })],
      ["meteors into oil and into lava, beside a rocket going off", quiet((e) => {
        floorOf(e);
        for (const x of [0, 49, 99]) block(e, M.Wall, x, x + 1, 40, FLOOR - 1);
        block(e, M.Oil, 2, 48, 46, FLOOR - 1); block(e, M.Lava, 51, 98, 46, FLOOR - 1);
        block(e, M.Rocket, 124, 125, FLOOR - 4, FLOOR - 1); e.paint(127, FLOOR - 1, 0, M.Fire, 100);
      }, (e, t) => { if (t === 2) for (const x of [25, 75]) e.paint(x, 26, 3, M.Meteor, BRUSH); })]
    ];
    for (const [name, n] of none) if (n) failures.push(`dust: ${name} raised ${n} cells of it`);
    if (painted) failures.push(`dust: ${painted} cells of it were drawn over something`);

    // A sky painted full of meteors lands them by the hundred, and near ones share a roll: what that saves is
    // counted in cells drawn, because a busy machine moves a stopwatch more than a bad change would.
    const { drawDust } = lit.load("rendering/landingDust"), storm = createFallbackEngine(W, H, 3);
    ground([M.Soil])(storm);
    let strokes = 0, stormy = 0;
    for (let t = 0; t < 60; t++) {
      if (t % 6 === 0) for (let x = 6; x < W; x += 12) storm.paint(x, TOP - 24, 5, M.Meteor, 100);
      storm.tick();
      renderSandbox(storm, targets, t * 50);
      let now = 0;
      drawDust(storm.getCellBytes(), W, H, () => now++);
      strokes = Math.max(strokes, now);
      if (now) stormy++;
    }
    note(`  a sky full of meteors draws ${strokes} cells of dust at most in a frame`);
    if (stormy < 20) failures.push(`dust: only ${stormy} frames of the storm had any`);
    assertFloor("a sky full of meteors stays cheap (9000 less the cells drawn)", 0, 9000 - strokes, "Every rock with a roll of its own is several times the work for the same picture.");

    // It is kept for one board and one run of ticks: held while the game is paused, gone when time is skipped.
    const e = createFallbackEngine(W, H, 2);
    ground([M.Soil])(e);
    e.paint(75, 40, 0, M.Meteor, 100);
    let now = new Map();
    for (let t = 0; t < 80 && now.size < 40; t++) { e.tick(); now = dust(e, 1000); }
    const paused = dust(e, 1000), other = dust(stand(e.getCellBytes().slice(), e.tickCount()), 1000), back = dust(e, 1000);
    if (now.size < 40 || paused.size !== now.size) failures.push(`dust: ${now.size} cells before a pause and ${paused.size} in it`);
    if (other.size || back.size) failures.push(`dust: ${other.size} cells followed the drawing to another board, ${back.size} came back`);
    e.paint(75, 40, 0, M.Meteor, 100);
    now = new Map();
    for (let t = 0; t < 80 && now.size < 40; t++) { e.tick(); now = dust(e, 1000); }
    for (let t = 0; t < 8; t++) e.tick();
    const skipped = dust(e, 1000);
    if (now.size < 40 || skipped.size) failures.push(`dust: ${skipped.size} of ${now.size} cells left after time was skipped`);

    // A scene loaded over this one keeps the engine and its tick, so the app has to say so, wherever it loads one.
    e.paint(75, 40, 0, M.Meteor, 100);
    now = new Map();
    for (let t = 0; t < 80 && now.size < 40; t++) { e.tick(); now = dust(e, 1000); }
    lit.load("rendering/landingDust").forgetLandings();
    const loaded = dust(e, 1000), app = await readFile(resolve(root, "app/src/App.tsx"), "utf8");
    if (now.size < 40 || loaded.size) failures.push(`dust: ${loaded.size} of ${now.size} cells left on a scene loaded over them`);
    const loads = app.match(/const result = [^\n]*(loadLocal|applySnapshot)\(engine[^]*?\n  }\n/g) ?? [];
    if (loads.length < 2 || loads.some((body) => !body.includes("forgetLandings()"))) failures.push(`dust: ${loads.filter((body) => !body.includes("forgetLandings()")).length} of the ${loads.length} places the app loads a scene keep the old one's dust`);
  }

  // SMOKE AND STEAM ARE AIR. The sim lets vapour out a cell at a time and every cell climbs in step, so drawn cell
  // by cell it is columns of dots. Judged on the frame with the vapour against the same frame just before it.
  {
    const M = MATERIAL, vapor = (c, i) => isVapor(c[i * 8]), lum = ([r, g, b]) => r * 0.3 + g * 0.59 + b * 0.11;
    let touched = 0;
    /** Draw a board, and say how much each cell's opacity owes to vapour. */
    const veil = (e, time) => {
      const c = e.getCellBytes().slice();
      renderSandbox(e, targets, time);
      const px = targets.base.frame, thick = new Float32Array(W * H), after = e.getCellBytes();
      let hides = 0;
      if (c.some((byte, o) => byte !== after[o])) touched++;
      for (let i = 0; i < W * H; i++) {
        if ([0, 1, 2, 3].every((v) => px[i * 4 + v] === clearAir[i * 4 + v])) continue;
        if (c[i * 8] !== M.Empty && !vapor(c, i)) hides++;
        else thick[i] = px[i * 4 + 3] / 255;
      }
      return { c, thick, hides, px: px.slice() };
    };
    const alone = (i, is) => ![i - 1, i + 1, i - W, i + W].some((n) => n >= 0 && n < W * H && Math.abs((n % W) - (i % W)) <= 1 && is(n));
    let hidden = 0, dots = 0, vapors = 0, specks = 0, drawn = 0, heldStill = 0;
    for (const seed of [1, 2, 3]) {
      const e = createFallbackEngine(W, H, seed);
      floorOf(e);
      block(e, M.Wood, 70, 80, FLOOR - 4, FLOOR - 1);
      for (let t = 0; t < 130; t++) {
        if (t % 4 === 0) e.paint(75, FLOOR - 7, 1, M.Fire, BRUSH);
        e.tick();
        if (t < 70) continue;
        const now = veil(e, t * 50);
        hidden += now.hides;
        for (let i = 0; i < W * H; i++) {
          if (vapor(now.c, i)) { vapors++; if (alone(i, (n) => vapor(now.c, n))) dots++; }
          if (now.thick[i]) { drawn++; if (alone(i, (n) => now.thick[n] > 0)) specks++; }
        }
        // Held on one tick, as when the game is paused, it holds still.
        if (t === 100) { const later = veil(e, t * 50 + 700); for (let i = 0; i < W * H; i++) if (later.thick[i] !== now.thick[i]) heldStill++; }
      }
    }
    const average = (list) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
    const share = (part, whole) => Math.round((100 * part) / Math.max(1, whole));
    // One steady column, a cell a row and a tick older each row up: what its drawing leans is the plume's own doing,
    // where over a log it would be lost in which side the smoke happened to leave from.
    const risen = (kind, tick, build) => {
      const column = new Uint8Array(W * H * 8);
      for (let y = 2; y < H; y++) { column[(y * W + 75) * 8] = kind; column[(y * W + 75) * 8 + 2] = H - 1 - y; }
      build?.(column);
      return veil({ width: () => W, height: () => H, tickCount: () => tick, getCellBytes: () => column }, 1000);
    };
    const leans = (tick, kind = M.Smoke) => {
      const { thick } = risen(kind, tick);
      return Array.from({ length: 35 }, (_, up) => { let weight = 0, to = 0; for (let x = 0; x < W; x++) { const here = thick[(up + 5) * W + x]; weight += here; to += here * (x - 75); } return to / Math.max(0.01, weight); });
    };
    const bends = [], rises = [], stays = [];
    for (let tick = 500; tick < 560; tick++) {
      const now = leans(tick), next = leans(tick + 1);
      bends.push(Math.max(...now) - Math.min(...now));
      for (let up = 1; up < now.length; up++) { rises.push(Math.abs(now[up] - next[up - 1])); stays.push(Math.abs(now[up] - next[up])); }
    }
    const bend = median(bends), carried = average(stays) > 0.05 ? Math.round(100 * (1 - average(rises) / average(stays))) : 0;
    const steamy = leans(500, M.Steam), steamBend = Math.max(...steamy) - Math.min(...steamy);
    const [white, grey] = [M.Steam, M.Smoke].map((kind) => { const { px } = risen(kind, 500), at = ((H - 6) * W + 75) * 4; return lum([px[at], px[at + 1], px[at + 2]]); });
    note(`\nSmoke off a campfire: ${share(dots, vapors)}% of its cells touch no other, ${(100 * specks / Math.max(1, drawn)).toFixed(1)}% of what is drawn does not; a steady column of it bends across ${bend.toFixed(1)} cells, and a bend is ${average(rises).toFixed(2)} from itself a row up a tick later, ${average(stays).toFixed(2)} from the same row`);
    if (vapors < 5000 || drawn < 20000) failures.push(`smoke: too little seen to judge (${vapors} cells, ${drawn} drawn)`);
    if (hidden) failures.push(`smoke: ${hidden} cells of something else were drawn over. Vapour is air, and hides nothing on the board.`);
    if (heldStill) failures.push(`smoke: ${heldStill} cells of it moved while the game was held on one tick`);
    assertFloor("smoke is no dotted column (10 less the % drawn that touches no other)", 8, Math.round(10 - (100 * specks) / Math.max(1, drawn)), "A third of its cells touch no other, so drawn as cells it is dots.");
    assertFloor("a steady column of smoke bends as it climbs (tenths of a cell across)", 40, Math.round(bend * 10), "A straight column is what the owner did not pick.");
    assertFloor("steam bends too (tenths of a cell across)", 40, Math.round(steamBend * 10), "Both are the same air.");
    assertFloor("steam is whiter than smoke (brightness)", 60, Math.round(white - grey), "A kettle and a bonfire have to be told apart by what comes off them.");
    assertFloor("a bend climbs with the smoke (% of its change that is climbing)", 40, carried, "A bend that stays put while the smoke runs through it is a bent pipe.");

    // A shut room with walls one cell thick, and a flue beside it.
    const shut = createFallbackEngine(W, H, 5);
    floorOf(shut);
    const wall = (x0, x1, y0, y1) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) shut.paint(x, y, 0, M.Wall, 100); };
    for (const [x0, x1, y0, y1] of [[20, 60, 30, 32], [20, 22, 30, FLOOR], [58, 60, 30, FLOOR], [90, 92, 30, FLOOR], [100, 102, 30, FLOOR]]) wall(x0, x1, y0, y1);
    // A dab is a cell wider all round than it was asked for, so the walls are pared to one cell by hand.
    const pared = shut.getCellBytes().slice(), keep = (x, y) => y >= FLOOR || (y === 31 && x >= 21 && x <= 59) || (y >= 31 && [21, 59, 91, 101].includes(x));
    for (let i = 0; i < W * H; i++) if (pared[i * 8] === M.Wall && !keep(i % W, Math.floor(i / W))) pared.fill(0, i * 8, i * 8 + 8);
    shut.loadCellBytes(pared);
    let kept = 0, leaked = 0, cellsOut = 0;
    for (let t = 0; t < 160; t++) {
      if (t % 5 === 0) for (const x of [25, 40, 55, 96]) shut.paint(x, FLOOR - 4, 1, M.Fire, BRUSH);
      shut.tick();
      const now = veil(shut, t * 50);
      for (let i = 0; i < W * H; i++) {
        const x = i % W, y = Math.floor(i / W), within = (x > 21 && x < 59 && y > 31) || (x > 91 && x < 101) || (y < 31 && x > 76);
        if (!within && vapor(now.c, i)) cellsOut++;
        if (now.thick[i]) within ? kept++ : leaked++;
      }
    }
    note(`  in a shut room and a flue ${kept} cells of it are drawn, and ${leaked} outside them`);
    if (kept < 20000 || cellsOut) failures.push(`smoke: ${kept} cells drawn in the room and ${cellsOut} vapour cells out of it, so its walls prove nothing`);
    if (leaked) failures.push(`smoke: ${leaked} cells of it came through a wall`);
    // The steady column again, up a flue as tall as the board, where its lean would take it through the wall.
    let faintestRow = 1;
    for (let tick = 500; tick < 560; tick += 6) {
      const { thick } = risen(M.Smoke, tick, (cells) => { for (let y = 0; y < H; y++) for (const x of [72, 78]) cells[(y * W + x) * 8] = M.Wall; });
      for (let y = 15; y < 40; y++) faintestRow = Math.min(faintestRow, Math.max(...thick.slice(y * W + 73, y * W + 78)));
    }
    assertFloor("smoke is seen all the way up a flue (opacity of its faintest row, %)", 45, share(faintestRow, 1), "Leaning into the wall, a puff is hidden by it, and the chimney has gaps.");

    // The whole board alight: the smoke has to leave the night in the picture.
    const blaze = createFallbackEngine(W, H, 6), sky = [];
    floorOf(blaze);
    for (let x = 1; x < W; x += 2) for (let y = FLOOR - 22; y < FLOOR; y += 2) blaze.paint(x, y, 1, M.Wood, 100);
    for (let x = 4; x < W; x += 6) blaze.paint(x, FLOOR - 26, 3, M.Fire, BRUSH);
    let crowd = 0;
    for (let t = 0; t < 110; t++) {
      blaze.tick();
      if (t < 60 || t % 5) continue;
      const now = veil(blaze, t * 50);
      crowd = Math.max(crowd, now.c.filter((_, o) => o % 8 === 0 && isVapor(now.c[o])).length / (W * H));
      for (let i = 0; i < W * 40; i++) if (now.c[i * 8] === M.Empty || vapor(now.c, i)) sky.push(now.thick[i]);
    }
    const hides = share(average(sky), 1);
    note(`  with the board alight, vapour in ${share(crowd, 1)}% of its cells hides ${hides}% of the sky above`);
    if (crowd < 0.12) failures.push(`smoke: only ${share(crowd, 1)}% of the board was vapour with everything alight, too little to judge`);
    assertFloor("a great fire leaves the night in the picture (50 less the % of sky hidden)", 0, 50 - hides, "Drawn in full it turns the top half of the board grey.");

    // Steam under water is a bubble: a lone one, and one inside a cluster that no water touches.
    const pond = new Uint8Array(W * H * 8), bubbles = [[40, 60], [80, 60], [81, 60], [82, 60], [81, 59], [81, 61]];
    for (let y = 50; y < H; y++) for (let x = 0; x < W; x++) pond[(y * W + x) * 8] = M.Water;
    for (const [x, y] of bubbles) { pond[(y * W + x) * 8] = M.Steam; pond[(y * W + x) * 8 + 2] = 20; }
    const boiled = veil({ width: () => W, height: () => H, tickCount: () => 900, getCellBytes: () => pond }, 1000);
    const at4 = (x, y) => [0, 1, 2, 3].map((v) => boiled.px[(y * W + x) * 4 + v]), beside = lum(at4(60, 60));
    assertFloor("steam under water is a bright, solid bubble (brightness over the water, 0 if see-through)", 60,
      Math.round(Math.min(...bubbles.map(([x, y]) => (at4(x, y)[3] === 255 ? lum(at4(x, y)) - beside : 0)))), "Drawn as air it is a hole in the pond with the night in it.");

    if (touched) failures.push(`smoke: drawing changed the board's own cells on ${touched} frames`);

    // A meteor's tail crosses the smoke it falls through: smoke is see-through, and a gap in the tail would show.
    const fall = new Uint8Array(W * H * 8), tail = new Set();
    for (const [y, kind] of [[40, M.Meteor], [39, M.Smoke], [37, M.Steam]]) { fall[(y * W + 75) * 8] = kind; fall[(y * W + 75) * 8 + 2] = 30; }
    wakes.drawWake(fall, W, H, 75, 40, 0, (x, y) => tail.add(y));
    if (![39, 38, 37, 36].every((y) => tail.has(y))) failures.push(`streaks: a meteor's tail through smoke covers rows ${[...tail].join(", ")} above a rock on 40, with a gap at the smoke`);
  }
}

if (!quiet) {
  console.log("\nRendered state pairs, worst case over a full energy/age/species/time sweep:");
  for (const c of checks) {
    const verdict = c.floor === null ? `(cap 24)` : `(floor ${c.floor})`;
    console.log(`  ${String(c.worst).padStart(4)}  ${verdict.padEnd(12)} ${c.label}`);
  }
  console.log("\nDistances are redmean through the real renderer; air is seen against the night wash's darkest, brightest, most violet and most indigo cells (a head's outline: against every tone the wash takes).");
}

if (failures.length) {
  console.error(`\nRenderer probe FAILED (${failures.length}):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`\nRenderer probe passed: ${MIRRORED.length + 1} simulation rules are mirrored faithfully (${MIRRORED.length} constants plus variant_for), and ${checks.length} rendered state pairs clear their floors.`);
