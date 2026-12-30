// Cross-engine parity harness: the Rust->WASM sim and the JS fallback must be
// byte-for-byte identical for the same seed and inputs. Each scenario drives an
// identical scene through both engines and compares every cell byte after each
// tick, failing at the first divergence. Rule parity is the project's #1
// invariant; this is its strictest gate. Scenarios target the interactions most
// prone to drift (heat, freezing, growth, gases, and the newest elements).
//
// Coverage note: these scenarios span realistic play. One pathological case is a
// known deep residual — two wellsprings attuned to lava and water fountaining into
// each other can drift by a single flag bit after ~200 ticks. It affects only the
// JS fallback (WASM is the default engine) and is not reproducible without that
// continuous dual-fountain setup, so it is documented rather than gated on here.
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { compileApp } from "./compile-app.mjs";
// Read from engine.ts by the audit's scene module, so the parity witness and the audit's
// thermal-steam filter can never disagree about what mist is.
import { MIST_ENERGY } from "./interaction-scenes.mjs";

const root = resolve(import.meta.dirname, "..");

// The TS engine as CommonJS, through the one compile every harness shares.
const app = compileApp("parity-cjs", ["engine.ts", "materials.ts"]);
const { createFallbackEngine, BLOOM_SHAPES, MUSHROOM_SHAPES, SEED_HEADS } = app.load("engine");
// Material ids and flags come from the compiled source rather than hand-typed copies: a
// mirrored constant with nothing checking it is a promise.
const { MATERIAL: M, CELL_FLAG, MUSHROOM_FRUIT, MUSHROOM_BASE, ICE_CRACKED, ICE_SPLINTER, POLLEN_HUSK, SAND_THROWN, AIRBORNE, LAVA_LUMP } = app.load("materials");

const wasmBytes = await readFile(resolve(root, "app/public/sim/cozy_sandbox_sim.wasm"));
const { instance } = await WebAssembly.instantiate(wasmBytes, {});
const wasm = instance.exports;

// The odds both engines roll are named constants on each side: `const NAME: u32 = N;` in
// lib.rs and `const NAME = N;` in engine.ts. Every name either side passes to `chance()` must
// exist on both sides with the same value and be rolled at as many sites, so a value typed
// differently, or a roll on one side only, fails here by name. Literal odds (the fair coin
// flips) must match as a set too.
{
  const code = (src) => src.split("\n").filter((line) => !/^\s*(\/\/|\*)/.test(line)).join("\n");
  const rs = code(await readFile(resolve(root, "sim/src/lib.rs"), "utf8"));
  const ts = code(await readFile(resolve(root, "app/src/engine.ts"), "utf8"));
  const consts = (src, pattern) => new Map([...src.matchAll(pattern)].map((m) => [m[1], Number(m[2])]));
  const rsConsts = consts(rs, /^const ([A-Z][A-Z0-9_]*): u32 = (\d+);/gm);
  const tsConsts = consts(ts, /^const ([A-Z][A-Z0-9_]*) = (\d+);/gm);
  const rollArgs = (src) => [...src.matchAll(/\bchance\(/g)].map((m) => {
    let depth = 1, i = m.index + m[0].length;
    const start = i;
    while (depth && i < src.length) depth += src[i] === "(" ? 1 : src[i] === ")" ? -1 : 0, i++;
    return src.slice(start, i - 1);
  });
  const tally = (args) => {
    const names = new Map(), literals = [];
    for (const arg of args) {
      if (/^\s*\d+\s*$/.test(arg)) literals.push(Number(arg));
      for (const [name] of arg.matchAll(/\b[A-Z][A-Z0-9_]+\b/g)) {
        if (rsConsts.has(name) || tsConsts.has(name)) names.set(name, (names.get(name) ?? 0) + 1);
      }
    }
    return { names, literals: literals.sort((a, b) => a - b).join(",") };
  };
  const r = tally(rollArgs(rs)), t = tally(rollArgs(ts));
  const problems = [];
  for (const name of new Set([...r.names.keys(), ...t.names.keys()])) {
    const [rv, tv] = [rsConsts.get(name), tsConsts.get(name)];
    if (rv !== tv) problems.push(`${name} is ${rv ?? "missing"} in lib.rs and ${tv ?? "missing"} in engine.ts`);
    const [rn, tn] = [r.names.get(name) ?? 0, t.names.get(name) ?? 0];
    if (rn !== tn) problems.push(`${name} is rolled ${rn} time(s) in lib.rs and ${tn} in engine.ts`);
  }
  if (r.literals !== t.literals) problems.push(`literal odds differ: lib.rs [${r.literals}], engine.ts [${t.literals}]`);
  if (problems.length) throw new Error(`The engines' odds disagree:\n  ${problems.join("\n  ")}`);
  console.log(`mirrored odds: ${r.names.size} named odds agree in both engines`);
}

const STRIDE = 8;
const BYTE_NAME = ["kind", "variant", "age.lo", "age.hi", "energy.lo", "energy.hi", "flags.lo", "flags.hi"];

function wasmCells(uni) {
  const ptr = wasm.universe_cells_ptr(uni);
  const len = wasm.universe_cells_byte_len(uni);
  return new Uint8Array(wasm.memory.buffer, ptr, len).slice();
}

function runScenario({ name, w, h, seed, ticks, cells, paint, act, observe, expect, slowSteps = [] }) {
  const js = createFallbackEngine(w, h, seed);
  const uni = wasm.universe_new(w, h, seed);
  // `cells` starts both engines from exact bytes, through the same load path a player's
  // imported scene takes. For a state the brush cannot place in one stroke — a wet log with
  // water held a precise distance above it — so a scenario can reach a rule deterministically.
  // Reachability from painted materials is the interaction audit's question, not this one.
  if (cells) {
    const bytes = cells(w, h);
    if (!js.loadCellBytes(bytes)) throw new Error(`[${name}] the JS engine refused the starting cells`);
    const at = wasm.alloc(bytes.length);
    new Uint8Array(wasm.memory.buffer, at, bytes.length).set(bytes);
    const ok = wasm.universe_load_cells(uni, at, bytes.length);
    wasm.dealloc(at, bytes.length);
    if (!ok) throw new Error(`[${name}] the wasm engine refused the starting cells`);
  }
  const brushes = [
    (x, y, r, mat, d = 100) => js.paint(x, y, r, mat, d),
    (x, y, r, mat, d = 100) => wasm.universe_paint(uni, x, y, r, mat, d),
  ];
  for (const brush of brushes) paint(brush);

  // Byte-equality alone cannot tell a scenario that exercises a rule from one that never
  // reaches it — delete a feature from BOTH engines and parity still passes. `observe`
  // and `expect` make a scenario assert that it actually saw what it claims to cover.
  const seen = {};

  const compare = (tick, label = `tick ${tick}`) => {
    const a = js.getCellBytes();
    const b = wasmCells(uni);
    if (observe) observe(seen, a, w, h, tick);
    for (let i = 0; i < a.length; i++) {
      if (a[i] === b[i]) continue;
      const cell = Math.floor(i / STRIDE);
      const cx = cell % w;
      const cy = Math.floor(cell / w);
      const jsCell = [...a.slice(cell * STRIDE, cell * STRIDE + STRIDE)];
      const wasmCell = [...b.slice(cell * STRIDE, cell * STRIDE + STRIDE)];
      throw new Error(
        `[${name}] divergence at ${label}, cell (${cx},${cy}), byte ${i % STRIDE} (${BYTE_NAME[i % STRIDE]}): js=${a[i]} wasm=${b[i]}\n` +
          `  js  cell: [${jsCell}]\n  wasm cell: [${wasmCell}]`,
      );
    }
  };

  // The slow world runs on its own clock and consumes the same RNG stream, so an
  // unmirrored roll in it desynchronises the engines exactly as one in tick() would.
  // `slowSteps: [{ at, count }]` takes `count` slow steps at the end of tick `at`.
  const slowAt = new Map(slowSteps.map(({ at, count }) => [at, count]));
  const takeSlowSteps = (tick) => {
    const count = slowAt.get(tick);
    if (!count) return;
    for (let s = 1; s <= count; s++) {
      js.slowStep();
      wasm.universe_slow_step(uni);
      compare(tick, `slow step ${s} after tick ${tick}`);
    }
  };

  compare(0);
  takeSlowSteps(0);
  for (let t = 1; t <= ticks; t++) {
    // `act` is a gesture mid-run, painted into both engines before tick t, as in the audit.
    if (act) for (const brush of brushes) act(brush, t);
    js.tick();
    wasm.universe_tick(uni);
    compare(t);
    takeSlowSteps(t);
  }
  wasm.universe_free(uni);
  js.dispose();
  if (expect) {
    const problem = expect(seen);
    if (problem) {
      throw new Error(
        `[${name}] scenario is VACUOUS: ${problem}\n` +
          `  observed: ${JSON.stringify(seen)}\n` +
          `  Both engines still agreed byte-for-byte, but they agreed about nothing. Fix the\n` +
          `  scene (or the rule) until the milestones below are reached again.`,
      );
    }
  }
  console.log(`  ok  ${name} (${ticks} ticks)${expect ? ` ${JSON.stringify(seen)}` : ""}`);
}

// What the density scenario drops through its pond, by the name it reports.
// The mist scenario's floor: 103 cell-ticks of mist with the rule, 0 with it switched off in
// both engines, measured on its seed. The floor sits well between them.
const MIST_FLOOR = 40;
// The rocket-shove scenario's floor: 13 flame shoves witnessed with the rule, 0 with
// `try_thrust` switched off in both engines, measured on its seed.
const SHOVE_FLOOR = 6;
// The fuse scenario's floor: the light reaches x=62 with `light_touching_powder`, and x=8
// with it switched off in both engines — the grains at the lit end and nothing more.
const FUSE_REACH = 40;
// The wet/dry frost scenario: 4 cells of the wet rock frost, and none of the dry masonry; with
// dry masonry let back into the generic freeze in both engines, the dry rock and wall frost.
const WET_FROST_FLOOR = 3;
// The re-taught spring scenario: pool cells (water, ice and mist) that may go missing before it
// counts as the spring drinking its own pool. One does, measured: a grain of the sand the freed
// spring pours falls into a mist cell, and a grain sinking into mist deletes it (only gas
// hotter than mist bubbles up; see docs/HARNESS.md).
const POOL_SLACK = 2;
// The bubble scenario's shafts: [x, steam energy] — hot steam in three, mist in three.
const BUBBLE_UNITS = [[4, 180], [12, 180], [20, 180], [28, MIST_ENERGY], [36, MIST_ENERGY], [44, MIST_ENERGY]];
// The vent scenario's units, one per shaft; far enough apart that no two share a wall.
const VENT_UNITS = [4, 12, 20, 28, 36, 44];
// The cut-bloom scenario's floor: bloom cells seen dropping once the stalk is cut. 62 with the
// rule and 0 with it switched off in both engines, measured on its seed.
const BLOOM_DROP_FLOOR = 30;
// The burning-log scenario's floor: wet wood an ember dried, with no flame beside it. 75 with
// the rule and 0 with it switched off in both engines, measured on its seed.
const EMBER_DRY_FLOOR = 30;
const DROPPED = { sand: M.Sand, soil: M.Soil, stone: M.Stone, seed: M.Seed, rocket: M.Rocket, pollen: M.Pollen };

const scenarios = [
  {
    name: "busy mixed scene",
    w: 60, h: 48, seed: 1234, ticks: 300,
    paint(p) {
      p(30, 46, 30, M.Stone); p(8, 40, 4, M.Sand); p(8, 30, 3, M.Water);
      p(20, 20, 3, M.Fire); p(20, 40, 3, M.Soil); p(20, 37, 1, M.Seed);
      p(30, 15, 3, M.Lava); p(30, 40, 3, M.Oil); p(40, 25, 2, M.Moss);
      p(40, 40, 3, M.Wood); p(48, 20, 2, M.Stardust); p(48, 30, 2, M.Moonwater);
      p(15, 10, 1, M.Meteor); p(52, 10, 2, M.Ice); p(52, 38, 2, M.Fungus);
      p(10, 20, 2, M.Rocket); p(44, 44, 1, M.Wellspring); p(12, 44, 1, M.Water);
    },
  },
  {
    name: "ice between heat and liquids",
    w: 40, h: 32, seed: 99, ticks: 120,
    paint(p) {
      for (let x = 10; x <= 30; x++) p(x, 20, 1, M.Ice);
      p(9, 20, 1, M.Fire); p(31, 20, 1, M.Lava);
      p(20, 19, 1, M.Water); p(15, 19, 1, M.Moonwater); p(25, 19, 1, M.Water);
      p(12, 21, 2, M.Wall); p(28, 21, 2, M.Stone);
    },
  },
  (() => {
    // Heat that shows. A flame held over a puddle between two ice banks: heat spreads through
    // the water (HEAT_SHARE) and the water holds it (WATER_CHILL); water warmer than the ice
    // gives the ice its heat (ICE_TEMP) instead of freezing, and ice that has taken enough
    // melts (ICE_MELT). The witnesses: warm water beside ice, and ice that melts with no flame,
    // lava or meteor touching it, which only the warmth rule can do.
    let prev = null;
    const HOT = [M.Fire, M.Lava, M.Meteor];
    return {
      name: "a flame warms a puddle and the puddle eats its ice",
      w: 40, h: 30, seed: 700, ticks: 260,
      paint(p) {
        for (let x = 8; x <= 31; x++) { p(x, 25, 0, M.Wall); p(x, 26, 0, M.Wall); }
        for (let y = 18; y <= 26; y++) for (const x of [8, 9, 30, 31]) p(x, y, 0, M.Wall);
        for (let y = 22; y <= 24; y++) for (let x = 10; x <= 29; x++) p(x, y, 0, M.Water);
        for (let y = 21; y <= 24; y++) for (let x = 10; x <= 12; x++) { p(x, y, 0, M.Ice); p(x + 17, y, 0, M.Ice); }
      },
      act(p, t) { if (t < 200 && t % 4 === 0) p(20, 19, 2, M.Fire); },
      observe(seen, cells, w, h) {
        seen.warmBesideIce ??= 0;
        seen.warmthMelts ??= 0;
        const kind = (c, x, y) => (x < 0 || y < 0 || x >= w || y >= h ? M.Empty : c[(y * w + x) * STRIDE]);
        const energy = (c, x, y) => c[(y * w + x) * STRIDE + 4] | (c[(y * w + x) * STRIDE + 5] << 8);
        const touches = (c, x, y, kinds) => {
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && kinds.includes(kind(c, x + dx, y + dy))) return true;
          return false;
        };
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (kind(cells, x, y) === M.Water && energy(cells, x, y) > 40 && touches(cells, x, y, [M.Ice])) seen.warmBesideIce++;
            if (prev && kind(prev, x, y) === M.Ice && kind(cells, x, y) === M.Water && !touches(prev, x, y, HOT)) seen.warmthMelts++;
          }
        }
        prev = cells.slice();
      },
      expect: (seen) => (seen.warmBesideIce >= 1100 && seen.warmthMelts >= 29
        ? null : `warm water beside ice ${seen.warmBesideIce} (floor 1100), ice melted by warmth ${seen.warmthMelts} (floor 29)`),
    };
  })(),
  (() => {
    // Lava never deletes lava, and deep lava cools too. Lava poured into a basin for 4.5 s,
    // then left to set. The witnesses: once the pour ends, lava plus the stone it becomes never
    // loses a cell, and cells with three or more hot neighbours set into stone.
    let prev = null;
    const HOT = [M.Fire, M.Lava, M.Meteor];
    return {
      name: "poured lava stays a pool and sets into stone from within",
      w: 40, h: 30, seed: 167, ticks: 1600,
      paint(p) {
        for (let x = 0; x < 40; x++) p(x, 28, 1, M.Wall);
        for (let y = 10; y <= 28; y++) { p(1, y, 1, M.Wall); p(38, y, 1, M.Wall); }
      },
      act(p, t) { if (t <= 90 && t % 3 === 1) p(20, 4, 4, M.Lava); },
      observe(seen, cells, w, h, tick) {
        seen.lost ??= 0;
        seen.setFromWithin ??= 0;
        const kind = (c, x, y) => (x < 0 || y < 0 || x >= w || y >= h ? M.Empty : c[(y * w + x) * STRIDE]);
        let total = 0;
        for (let i = 0; i < w * h; i++) if (cells[i * STRIDE] === M.Lava || cells[i * STRIDE] === M.Stone) total++;
        if (tick === 91) seen.poured = total;
        if (tick > 91 && total < seen.poured) seen.lost = Math.max(seen.lost, seen.poured - total);
        if (prev) {
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              if (kind(prev, x, y) !== M.Lava || kind(cells, x, y) !== M.Stone) continue;
              let hot = 0;
              for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && HOT.includes(kind(prev, x + dx, y + dy))) hot++;
              if (hot >= 3) seen.setFromWithin++;
            }
          }
        }
        prev = cells.slice();
      },
      expect: (seen) => (seen.lost === 0 && seen.setFromWithin >= 120
        ? null : `lava lost after the pour ${seen.lost} (must be 0), set from within ${seen.setFromWithin} (floor 120)`),
    };
  })(),
  (() => {
    // Lava is thick (`docs/decisions/0018-lava-is-thick.md`): lava under lava is pushed aside,
    // surface lava creeps one roll in LAVA_CREEPS, and it moves one tick of each pass
    // direction. Lava poured mid-floor on an open board: the witnesses are where it sets
    // (centred on the pour, not off to one side), that it heaps (rather than levelling into a
    // sheet one grain deep), and that the heap slumps wider.
    const W = 120, FLOOR = 37;
    const heap = (cells) => {
      const height = new Array(W).fill(0);
      let n = 0, sum = 0;
      for (let i = 0; i < W * 40; i++) {
        const k = cells[i * STRIDE];
        if (k !== M.Lava && k !== M.Stone) continue;
        const x = i % W, y = Math.floor(i / W);
        n++; sum += x; height[x] = Math.max(height[x], FLOOR - 1 - y);
      }
      return { offset: sum / n - W / 2, width: height.filter((v) => v > 0).length, tallest: Math.max(...height) };
    };
    return {
      name: "poured lava heaps where it lands and slumps",
      w: W, h: 40, seed: 171, ticks: 1000,
      paint(p) { for (let x = 0; x < W; x++) p(x, FLOOR, 1, M.Wall); },
      act(p, t) { if (t <= 60 && t % 3 === 1) p(W / 2, 20, 3, M.Lava); },
      observe(seen, cells, w, h, tick) {
        if (tick === 300) seen.early = heap(cells);
        if (tick === 1000) seen.late = heap(cells);
      },
      expect: ({ early, late }) => (Math.abs(early.offset) <= 3 && Math.abs(late.offset) <= 3 && early.tallest >= 4
        && late.width > early.width
        ? null : `at 15 s ${JSON.stringify(early)}, at 50 s ${JSON.stringify(late)}: want centred within 3, 4+ tall, then wider`),
    };
  })(),
  (() => {
    // Nothing that moves deletes lava (`docs/decisions/0014-lava-is-never-overwritten.md`).
    // Lava and water on a walled floor, spreading into each other: water flowing into a cell
    // lava entered that tick must not overwrite it. Here lava becomes nothing but stone, and
    // only where it stands, so the witnesses are lava gone without stone in its place (deleted)
    // and lava that set while touching water (quenched).
    //
    // The water is a short pour, not one splash: a splash beside the lava is a coin flip,
    // boiling away at first touch on about a third of seeds. Poured, it quenches 11 or more on
    // 16 seeds of 16, and without the guard lava is deleted on all 16.
    let prev = null;
    return {
      name: "water quenches lava without deleting it",
      w: 70, h: 44, seed: 169, ticks: 600,
      paint(p) {
        for (let x = 1; x < 70; x += 3) p(x, 40, 1, M.Wall);
        for (const x of [1, 67]) for (let y = 20; y <= 39; y++) { p(x, y, 0, M.Wall); p(x + 1, y, 0, M.Wall); }
        p(22, 26, 4, M.Lava);
      },
      act(p, t) { if (t <= 40 && t % 4 === 1) p(47, 26, 3, M.Water); },
      observe(seen, cells, w, h) {
        seen.deleted ??= 0;
        seen.quenched ??= 0;
        const kind = (c, x, y) => (x < 0 || y < 0 || x >= w || y >= h ? M.Empty : c[(y * w + x) * STRIDE]);
        if (prev) {
          let was = 0, now = 0, set = 0;
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              if (kind(cells, x, y) === M.Lava) now++;
              if (kind(prev, x, y) !== M.Lava) continue;
              was++;
              if (kind(cells, x, y) !== M.Stone) continue;
              set++;
              if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => kind(prev, x + dx, y + dy) === M.Water)) seen.quenched++;
            }
          }
          seen.deleted += Math.max(0, was - now - set);
        }
        prev = cells.slice();
      },
      expect: (seen) => (seen.deleted === 0 && seen.quenched >= 10
        ? null : `lava deleted ${seen.deleted} (must be 0), quenched ${seen.quenched} (floor 10)`),
    };
  })(),
  (() => {
    // Oil never deletes oil, flows the way it is going, and rests on a floor. A dab on an open
    // floor, and a second one dropped onto the sheet it made ten seconds later. The witnesses:
    // no cell is ever lost, the sheet runs out both ways from the dab, it ends one cell deep,
    // and nothing in it moves over its last four ticks.
    let late = null;
    return {
      name: "poured oil keeps every cell and rests as a sheet",
      w: 64, h: 24, seed: 179, ticks: 600,
      paint(p) { for (let x = 0; x < 64; x++) p(x, 21, 1, M.Wall); },
      act(p, t) { if (t === 1) p(32, 8, 3, M.Oil); if (t === 200) p(32, 14, 1, M.Oil); },
      observe(seen, cells, w, h, tick) {
        const oil = [];
        for (let i = 0; i < w * h; i++) if (cells[i * STRIDE] === M.Oil) oil.push(i);
        if (tick === 1 || tick === 200) seen.poured = oil.length;
        if (tick >= 1) seen.lost = Math.max(seen.lost ?? 0, seen.poured - oil.length);
        if (tick === 596) late = oil.join();
        if (tick === 600) {
          seen.minX = Math.min(...oil.map((i) => i % w));
          seen.maxX = Math.max(...oil.map((i) => i % w));
          seen.deep = new Set(oil.map((i) => Math.floor(i / w))).size;
          seen.still = oil.join() === late;
        }
      },
      expect: (seen) => (seen.lost === 0 && seen.minX < 26 && seen.maxX > 38 && seen.deep === 1 && seen.still
        ? null : `oil lost ${seen.lost} (must be 0), sheet x ${seen.minX}..${seen.maxX} (beyond 26..38), rows ${seen.deep} (must be 1), at rest ${seen.still}`),
    };
  })(),
  {
    // Water finds its level (`docs/decisions/0048-water-finds-its-level.md`): a heap of water and moonwater slumps
    // off a pillar, half of each row either way, round a wall that stops it on one side. The witnesses are the
    // slope between the open side's columns, soon after and at the end, and how much is left.
    name: "a heap of water runs both ways and lies level",
    w: 90, h: 44, seed: 481, ticks: 400,
    paint(p) {
      for (let x = 0; x < 90; x++) p(x, 41, 1, M.Wall);
      for (let y = 8; y <= 41; y++) { p(1, y, 1, M.Wall); p(88, y, 1, M.Wall); p(24, y, 1, M.Wall); }
      for (let y = 34; y <= 39; y++) p(50, y, 1, M.Stone);
      for (let y = 12; y <= 38; y += 2) for (let x = 40; x <= 60; x += 2) p(x, y, 1, y < 20 ? M.Moonwater : M.Water);
    },
    observe(seen, cells, w, h, tick) {
      const deep = [];
      let water = 0;
      for (let x = 27; x <= 85; x++) {
        let n = 0;
        for (let y = 0; y < h; y++) { const k = cells[(y * w + x) * STRIDE]; if (k === M.Water || k === M.Moonwater) n++; }
        water += n;
        if (Math.abs(x - 50) > 3) deep.push(n);
      }
      deep.sort((a, b) => a - b);
      const slope = deep.at(-3) - deep[2];
      if (tick === 5) { seen.early = slope; seen.water = water; }
      if (tick === 140) seen.soon = slope;
      seen.left = water;
      seen.end = slope;
    },
    expect: (seen) => (seen.early >= 15 && seen.soon <= 2 && seen.end <= 2 && seen.left * 10 >= seen.water * 8
      ? null : `slope ${seen.early} rows (floor 15), ${seen.soon} after 7 s and ${seen.end} at the end (at most 2), ${seen.left} of ${seen.water} left (floor 80%)`),
  },
  (() => {
    // The springs hold so much and no more (`SPRINGS_HOLD`). A lake they poured, over that size and lying
    // level, has to mist back down to it at rest, on its surface and under it, while a pond nobody's spring
    // poured keeps every cell. Stardust on the lake and a rock into it try to wash the mark off.
    const HOLDS = 2150, SPRING = CELL_FLAG.Scorched;
    return {
      name: "a spring's lake over its size mists down and a poured pond keeps",
      w: 120, h: 60, seed: 482, ticks: 700,
      paint() {},
      cells(w, h) {
        const bytes = new Uint8Array(w * h * STRIDE);
        for (let y = 24; y < h; y++) for (let x = 0; x < w; x++) {
          const o = (y * w + x) * STRIDE, wall = y >= h - 2 || x < 2 || x >= w - 2 || (x >= 88 && x < 90);
          if (!wall && y < 27) continue;
          bytes[o] = wall ? M.Wall : M.Water;
          bytes[o + 1] = x % 4;
          if (!wall && x < 88) bytes[o + 6] = SPRING;
        }
        return bytes;
      },
      act(p, t) { if (t === 40) p(30, 6, 1, M.Stardust); if (t === 200) p(60, 4, 0, M.Meteor); },
      observe(seen, cells, w, h, tick) {
        let marked = 0, pond = 0, bare = 0;
        for (let i = 0; i < w * h; i++) {
          const o = i * STRIDE;
          if (cells[o] !== M.Water && cells[o] !== M.Moonwater) continue;
          if (i % w >= 90) pond++;
          else if (cells[o + 6] & SPRING) marked++;
          else bare++;
        }
        if (tick === 1) { seen.lake = marked; seen.pond = pond; }
        seen.pondLost = seen.pond - pond;
        seen.bare = Math.max(seen.bare ?? 0, bare);
        seen.end = marked;
      },
      expect: (seen) => (seen.lake >= 2600 && Math.abs(seen.end - HOLDS) < 60 && seen.pondLost === 0 && seen.bare <= 60
        ? null : `lake ${seen.lake} cells (floor 2600) down to ${seen.end} (2150, give or take 60), pond lost ${seen.pondLost} (must be 0), ${seen.bare} cells lost their mark (at most 60)`),
    };
  })(),
  (() => {
    // Ice keeps a spring's mark (`FLAG_SPRING_WATER`), or a lake that froze and thawed would count as nobody's. A lake
    // of water and moonwater freezes from a slab of its own ice, a rock breaks it, then lava thaws it in places. The
    // witnesses are the cells that froze and thawed one tick to the next, the splinters, and any that lost the mark.
    const SPRING = CELL_FLAG.Scorched, SPLINTER = 1 << 6;
    return {
      name: "a spring's lake keeps its mark through ice and thaw",
      w: 80, h: 50, seed: 483, ticks: 600,
      paint() {},
      cells(w, h) {
        const bytes = new Uint8Array(w * h * STRIDE);
        for (let y = 24; y < h; y++) for (let x = 0; x < w; x++) {
          const o = (y * w + x) * STRIDE, wall = y >= h - 2 || x < 2 || x >= w - 2;
          if (!wall && y < 34) continue;
          bytes[o] = wall ? M.Wall : x >= 30 && x < 50 && y < 37 ? M.Ice : x < 20 ? M.Moonwater : M.Water;
          bytes[o + 1] = x % 4;
          if (bytes[o] === M.Ice) bytes[o + 4] = 90;
          if (!wall) bytes[o + 6] = SPRING;
        }
        return bytes;
      },
      act(p, t) { if (t === 60) p(40, 6, 0, M.Meteor); if (t >= 200 && t < 400 && t % 5 === 0) p(6 + (t * 7) % 68, 20, 1, M.Lava); },
      observe(seen, cells, w, h, tick) {
        const wet = (k) => k === M.Water || k === M.Moonwater, was = seen.was;
        let splinters = 0;
        for (let o = 0; o < w * h * STRIDE; o += STRIDE) {
          if (cells[o] === M.Ice && cells[o + 6] & SPLINTER) splinters++;
          if (!was || !(was[o + 6] & SPRING)) continue;
          const froze = wet(was[o]) && cells[o] === M.Ice, thawed = was[o] === M.Ice && wet(cells[o]);
          if (froze) seen.froze++;
          if (thawed) seen.thawed++;
          if ((froze || thawed) && !(cells[o + 6] & SPRING)) seen.lost++;
        }
        if (!was) Object.assign(seen, { froze: 0, thawed: 0, lost: 0, splinters: 0 });
        seen.splinters = Math.max(seen.splinters, splinters);
        // Not listed: a failing scene prints what it saw, and this is the whole board.
        Object.defineProperty(seen, "was", { value: cells.slice(), enumerable: false, configurable: true });
      },
      expect: (seen) => (seen.froze >= 800 && seen.thawed >= 60 && seen.splinters >= 5 && seen.lost === 0
        ? null : `${seen.froze} cells froze (floor 800), ${seen.thawed} thawed (floor 60), ${seen.splinters} splinters (floor 5), ${seen.lost} lost the mark (must be 0)`),
    };
  })(),
  (() => {
    // Only oil a spring poured fades. A spring taught oil pours for 15 s and is erased; a slick
    // poured into a walled tray beside it is left alone. The witnesses: the spring's marked oil
    // peaks, then fades to a tenth of that, and the tray never loses a cell.
    const SPRING_OIL = CELL_FLAG.Rooted;
    return {
      name: "an erased oil spring's oil fades and a poured slick keeps",
      w: 64, h: 40, seed: 180, ticks: 2400,
      paint(p) {
        for (let x = 0; x < 64; x++) p(x, 37, 1, M.Wall);
        for (let y = 12; y <= 35; y++) { p(40, y, 0, M.Wall); p(41, y, 0, M.Wall); }
        p(20, 20, 1, M.Wellspring); p(20, 18, 1, M.Oil);
      },
      act(p, t) { if (t === 2) p(52, 28, 3, M.Oil); if (t === 300) p(20, 20, 2, M.Empty); },
      observe(seen, cells, w, h, tick) {
        let marked = 0, tray = 0;
        for (let i = 0; i < w * h; i++) {
          if (cells[i * STRIDE] !== M.Oil) continue;
          if ((cells[i * STRIDE + 6] | (cells[i * STRIDE + 7] << 8)) & SPRING_OIL) marked++;
          else if (i % w >= 43) tray++;
        }
        seen.peak = Math.max(seen.peak ?? 0, marked);
        seen.end = marked;
        if (tick === 2) seen.poured = tray;
        if (tick >= 2) seen.trayLost = Math.max(seen.trayLost ?? 0, seen.poured - tray);
      },
      expect: (seen) => (seen.peak >= 150 && seen.end * 10 <= seen.peak && seen.poured >= 25 && seen.trayLost === 0
        ? null : `spring oil peak ${seen.peak} (floor 150), at the end ${seen.end} (at most a tenth), tray ${seen.poured} poured, ${seen.trayLost} lost (must be 0)`),
    };
  })(),
  (() => {
    // Frost from steam brings the steam's heat into the ice. Lava poured by an ice block
    // quenches into steam beside it; the witnesses are ice that warms while hot steam touches
    // it and no warm water does, and ice that melts with no flame, lava or meteor touching it.
    let prev = null;
    const HOT = [M.Fire, M.Lava, M.Meteor];
    return {
      name: "lava's steam beside ice gives the ice its heat",
      w: 50, h: 30, seed: 500, ticks: 420,
      paint(p) {
        for (let x = 4; x <= 46; x++) { p(x, 25, 0, M.Wall); p(x, 26, 0, M.Wall); }
        for (let x = 6; x <= 44; x++) { p(x, 23, 0, M.Soil); p(x, 24, 0, M.Soil); }
        for (let y = 18; y <= 22; y++) for (let x = 27; x <= 32; x++) p(x, y, 0, M.Ice);
      },
      act(p, t) { if (t >= 300 && t < 340 && t % 4 === 0) p(20, 17, 1, M.Lava, 60); },
      observe(seen, cells, w, h) {
        seen.steamWarmed ??= 0;
        seen.meltedUntouched ??= 0;
        const kind = (c, x, y) => (x < 0 || y < 0 || x >= w || y >= h ? M.Empty : c[(y * w + x) * STRIDE]);
        const energy = (c, x, y) => c[(y * w + x) * STRIDE + 4] | (c[(y * w + x) * STRIDE + 5] << 8);
        const touches = (c, x, y, test) => {
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && test(x + dx, y + dy)) return true;
          return false;
        };
        if (prev) {
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              if (kind(prev, x, y) !== M.Ice) continue;
              if (kind(cells, x, y) === M.Ice && energy(cells, x, y) > energy(prev, x, y)
                && touches(prev, x, y, (a, b) => kind(prev, a, b) === M.Steam && energy(prev, a, b) > 120)
                && !touches(prev, x, y, (a, b) => kind(prev, a, b) === M.Water && energy(prev, a, b) > 40)) seen.steamWarmed++;
              if (kind(cells, x, y) === M.Water && !touches(prev, x, y, (a, b) => HOT.includes(kind(prev, a, b)))
                && !touches(cells, x, y, (a, b) => HOT.includes(kind(cells, a, b)))) seen.meltedUntouched++;
            }
          }
        }
        prev = cells.slice();
      },
      expect: (seen) => (seen.steamWarmed >= 8 && seen.meltedUntouched >= 8
        ? null : `ice warmed by hot steam ${seen.steamWarmed} (floor 8), ice melted untouched by heat ${seen.meltedUntouched} (floor 8)`),
    };
  })(),
  {
    name: "oil sheet meeting fire and life",
    w: 40, h: 32, seed: 7, ticks: 150,
    paint(p) {
      for (let x = 6; x <= 34; x++) p(x, 26, 1, M.Stone);
      p(20, 24, 5, M.Oil); p(8, 24, 1, M.Fire);
    },
  },
  {
    name: "germinating garden (cosmic + plain)",
    w: 32, h: 40, seed: 4242, ticks: 500,
    paint(p) {
      for (let x = 0; x < 32; x++) p(x, 38, 1, M.Soil);
      p(8, 37, 1, M.Seed); p(8, 34, 2, M.Water);
      p(22, 37, 1, M.Seed); p(22, 34, 2, M.Moonwater); p(24, 34, 2, M.Stardust);
    },
  },
  (() => {
    // Two-cell leaves (`docs/decisions/0025-garden-pacing.md`): a leaf grows at every third
    // segment and the lower ones reach two cells out, the tip holding to the leaf cell beside
    // the stalk. A watered bed grows them; at tick 300 every stalk is cut across row 26 and the
    // long leaves above the cut must fall with their stalks. The witness counts tip-ticks: a
    // tip two cells out from a stalk with open air under it, since a tip resting on the bed or
    // a neighbour stands with or without the hold. Measured on this seed: 816 tip-ticks and 5
    // tips above the cut, all gone three ticks later; with the tip's hold taken out of the JS
    // engine, 114 and 1.
    const CUT = 300, ROW = 26;
    let atCut = [];
    const tips = (c, w, h) => {
      const kind = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : c[(y * w + x) * STRIDE]);
      const out = [];
      for (let y = 1; y < h - 1; y++) for (let x = 0; x < w; x++) {
        if (kind(x, y) !== M.Stem || kind(x, y - 1) !== M.Stem || kind(x, y + 1) !== M.Stem) continue;
        for (const s of [-1, 1]) if (kind(x + s, y) === M.Stem && kind(x + 2 * s, y) === M.Stem && kind(x + 2 * s, y + 1) === M.Empty) out.push([x + 2 * s, y]);
      }
      return out;
    };
    return {
      name: "two-cell leaves stand on their stalks and fall when the stalks are cut",
      w: 48, h: 40, seed: 740, ticks: CUT + 3,
      paint(p) {
        for (let x = 0; x < 48; x += 2) p(x, 38, 1, M.Wall);
        for (let x = 6; x <= 42; x++) p(x, 34, 3, M.Soil, 55);
        for (let x = 6; x <= 42; x++) p(x, 30, 3, M.Seed, 55);
        for (let x = 6; x <= 42; x += 2) p(x, 24, 3, M.Water, 55);
      },
      act(p, t) { if (t === CUT) for (let x = 0; x < 48; x++) p(x, ROW, 0, M.Empty); },
      observe(seen, cells, w, h, tick) {
        const found = tips(cells, w, h);
        seen.tipTicks = (seen.tipTicks ?? 0) + found.length;
        if (tick === CUT - 1) { atCut = found.filter(([, y]) => y < ROW); seen.tipsAtCut = atCut.length; }
        if (tick === CUT + 3) seen.tipsLeft = atCut.filter(([x, y]) => cells[(y * w + x) * STRIDE] === M.Stem).length;
      },
      expect: (seen) =>
        seen.tipTicks < 400 ? `two-cell leaves stood for only ${seen.tipTicks} tip-ticks` :
        !(seen.tipsAtCut >= 3) ? `only ${seen.tipsAtCut} long leaves above the cut` :
        seen.tipsLeft !== 0 ? `${seen.tipsLeft} long leaves stayed on cut stalks` : null,
    };
  })(),
  {
    name: "fungus overtaking moss",
    w: 32, h: 24, seed: 55, ticks: 200,
    paint(p) {
      for (let x = 0; x < 32; x++) p(x, 20, 1, M.Wood);
      p(14, 19, 4, M.Moss); p(4, 19, 1, M.Fungus); p(10, 18, 2, M.Water);
    },
  },
  {
    name: "boiling pond over lava",
    w: 40, h: 28, seed: 321, ticks: 200,
    paint(p) {
      for (let x = 0; x < 40; x++) p(x, 24, 1, M.Wall);
      for (let x = 8; x <= 32; x++) p(x, 23, 1, M.Lava);
      for (let x = 10; x <= 30; x++) { p(x, 22, 1, M.Water); p(x, 21, 1, M.Water); p(x, 20, 1, M.Water); }
    },
  },
  {
    name: "rocket volley into a ceiling",
    w: 28, h: 60, seed: 888, ticks: 220,
    paint(p) {
      for (let x = 0; x < 28; x++) p(x, 4, 1, M.Wall);
      p(14, 54, 5, M.Rocket); p(9, 54, 1, M.Fire);
      p(20, 40, 2, M.Wood);
    },
  },
  (() => {
    // A lit grain shoves straight up through its own charge (`try_thrust`) instead of
    // bursting under it. The witness is the FLAME moving down: fire never moves on its own, and
    // nothing in this scene can make new fire, so a flame cell turning up one row lower, under a
    // lit grain that was just beneath it, can only be a shove. The powder half is not used: a
    // lit grain lights the powder it touches, so several grains are lit at once and one can
    // slide diagonally into the cell another vacated — which looks like a powder swap without
    // any shove at all (measured: 6 "swaps" with the rule off in both engines).
    let prev = null;
    return {
      name: "a lit charge shoves up through its own powder and flame",
      w: 40, h: 70, seed: 4242, ticks: 120,
      // The flame goes INSIDE the charge, so the grains it lights have it over them.
      paint(p) {
        p(20, 62, 4, M.Rocket);
        p(20, 62, 2, M.Fire);
        for (let x = 0; x < 40; x++) p(x, 67, 1, M.Wall);
      },
      observe(seen, cells, w, h) {
        seen.flameShoved ??= 0;
        if (prev) {
          const kind = (c, x, y) => c[(y * w + x) * STRIDE];
          const lit = (c, x, y) => kind(c, x, y) === M.Rocket && (c[(y * w + x) * STRIDE + 4] | (c[(y * w + x) * STRIDE + 5] << 8)) > 0;
          // The grain may take its second, open-air step in the same tick, so it can be one
          // cell higher than the flame it traded with.
          for (let y = 1; y < h - 1; y++) {
            for (let x = 0; x < w; x++) {
              if (kind(prev, x, y) !== M.Fire || kind(prev, x, y + 1) === M.Fire || !lit(prev, x, y + 1)) continue;
              if (kind(cells, x, y + 1) === M.Fire && (lit(cells, x, y) || lit(cells, x, y - 1))) seen.flameShoved++;
            }
          }
        }
        prev = cells.slice();
      },
      expect: (seen) => (seen.flameShoved >= SHOVE_FLOOR ? null : `only ${seen.flameShoved} lit grains shoved past the flame (floor ${SHOVE_FLOOR})`),
    };
  })(),
  {
    // A lit grain lights the powder it touches (`light_touching_powder`), so a line of powder
    // lit at one end burns its length as a wave of launches. The witness is how far along the
    // line the light gets: without the rule the grains at the lit end fly off and the rest of
    // the line never catches.
    name: "a lit line of powder burns its length",
    w: 70, h: 30, seed: 5151, ticks: 140,
    paint(p) {
      for (let x = 6; x <= 60; x++) p(x, 24, 1, M.Rocket);
      for (let x = 0; x < 70; x++) p(x, 26, 1, M.Wall);
      p(6, 22, 1, M.Fire);
    },
    observe(seen, cells, w, h) {
      seen.furthestLit ??= 0;
      for (let y = 20; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * STRIDE;
          if (cells[i] === M.Rocket && (cells[i + 4] | (cells[i + 5] << 8)) > 0) seen.furthestLit = Math.max(seen.furthestLit, x);
        }
      }
    },
    expect: (seen) => (seen.furthestLit >= FUSE_REACH ? null : `the light reached only x=${seen.furthestLit} of a line running to x=60 (floor ${FUSE_REACH})`),
  },
  {
    // Re-teaching a spring that sits in its own pool. A water spring, a pool around it, ice at
    // one corner and sand resting on top. A chilled spring ignores what it already pours and
    // latches what it learns, so the lesson spreads through the block; otherwise the chilled
    // cells drink the sand and then their own pool on the next tick, and the lesson fades. The
    // witness asks for every spring cell to end remembering sand, including the one touching
    // neither the ice nor the sand, and for the pool to be left alone while it does.
    name: "a chilled spring in its own pool learns sand and keeps it",
    w: 24, h: 16, seed: 7373, ticks: 80,
    cells(w, h) {
      const bytes = new Uint8Array(w * h * STRIDE);
      const put = (x, y, kind, energy = 0) => { const o = (y * w + x) * STRIDE; bytes[o] = kind; bytes[o + 4] = energy & 255; bytes[o + 5] = energy >> 8; };
      for (let x = 0; x < w; x++) { put(x, 14, M.Wall); put(x, 15, M.Wall); }
      for (let y = 9; y <= 13; y++) { put(5, y, M.Wall); put(17, y, M.Wall); }
      for (let y = 11; y <= 13; y++) for (let x = 6; x <= 16; x++) put(x, y, M.Water, 30);
      for (let y = 11; y <= 12; y++) for (let x = 10; x <= 12; x++) put(x, y, M.Wellspring, M.Water);
      put(9, 10, M.Ice);
      put(11, 10, M.Sand);
      return bytes;
    },
    paint() {},
    observe(seen, cells, w, h, tick) {
      const springs = [];
      for (let y = 11; y <= 12; y++) for (let x = 10; x <= 12; x++) springs.push(cells[(y * w + x) * STRIDE + 4]);
      seen.sandAtEnd = springs.filter((e) => e === M.Sand).length;
      seen.farCell = cells[(12 * w + 12) * STRIDE + 4] === M.Sand;
      // Water, ice and mist together. The pool freezes as the scene runs, and the sand the
      // freed spring pours stirs it into a little mist; both move cells from one to another,
      // while a spring drinking its pool removes them outright.
      let pool = 0;
      for (let i = 0; i < w * h; i++) if ([M.Water, M.Ice, M.Steam].includes(cells[i * STRIDE])) pool++;
      if (tick === 0) seen.poolBefore = pool;
      seen.poolLow = Math.min(seen.poolLow ?? pool, pool);
    },
    expect(seen) {
      if (seen.sandAtEnd !== 6) return `only ${seen.sandAtEnd} of 6 spring cells remember sand at the end — the lesson faded or did not spread`;
      if (!seen.farCell) return "the cell touching neither the ice nor the sand never learned — the lesson did not spread";
      if (seen.poolLow < seen.poolBefore - POOL_SLACK) return `water, ice and mist fell from ${seen.poolBefore} to ${seen.poolLow} cells — the chilled spring drank its own pool`;
      return null;
    },
  },
  {
    // A lesson relays through a cell that already remembers that material. It must not stop
    // there: a one-cell-wide spring, water except one cell that remembers sand, with ice and
    // sand at the left end, would keep everything past that cell on water. The witness asks for
    // all seven cells on sand, and for the last one to have held the latch.
    name: "a lesson relays through a spring cell that already knows it",
    w: 16, h: 16, seed: 8484, ticks: 40,
    cells(w, h) {
      const bytes = new Uint8Array(w * h * STRIDE);
      const put = (x, y, kind, energy = 0) => { const o = (y * w + x) * STRIDE; bytes[o] = kind; bytes[o + 4] = energy & 255; bytes[o + 5] = energy >> 8; };
      for (let x = 2; x <= 13; x++) { put(x, 7, M.Wall); put(x, 9, M.Wall); }
      for (let x = 4; x <= 10; x++) put(x, 8, M.Wellspring, x === 6 ? M.Sand : M.Water);
      put(3, 8, M.Wall); put(11, 8, M.Wall);
      put(4, 7, M.Ice); put(5, 7, M.Sand);
      return bytes;
    },
    paint() {},
    observe(seen, cells, w) {
      let sand = 0;
      for (let x = 4; x <= 10; x++) if (cells[(8 * w + x) * STRIDE + 4] === M.Sand) sand++;
      seen.sandAtEnd = sand;
      if (cells[(8 * w + 10) * STRIDE + 6] & CELL_FLAG.Rooted) seen.lastCellTaught = true;
    },
    expect: (seen) =>
      seen.sandAtEnd !== 7
        ? `only ${seen.sandAtEnd} of 7 spring cells remember sand — the lesson stopped at the cell that already knew it`
        : seen.lastCellTaught ? null : "the far cell never held the latch",
  },
  {
    // Frost gets into masonry only through the water it holds. Two rocks, each with ice
    // against its flank, kept apart by a wall: the left one has water poured over it, the
    // right one stays dry, and so does the dividing wall the right-hand ice also touches. The
    // witness asks for both halves, because a rule that frosted nothing would pass the dry one.
    name: "ice frosts a wet rock and leaves a dry one bare",
    w: 40, h: 24, seed: 6565, ticks: 200,
    paint(p) {
      for (let x = 0; x < 40; x++) { p(x, 20, 1, M.Wall); p(x, 21, 1, M.Wall); }
      for (let y = 4; y <= 19; y++) { p(19, y, 1, M.Wall); p(20, y, 1, M.Wall); }
      p(9, 17, 2, M.Stone); p(6, 17, 1, M.Ice); p(9, 10, 2, M.Water);
      p(25, 17, 2, M.Stone); p(22, 17, 1, M.Ice);
    },
    observe(seen, cells, w, h) {
      let wet = 0;
      seen.dryFrosted ??= 0;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * STRIDE;
          if (!((cells[i + 6] | (cells[i + 7] << 8)) & CELL_FLAG.Frozen)) continue;
          if (x < 19 && cells[i] === M.Stone) wet++;
          if (x >= 19 && (cells[i] === M.Stone || cells[i] === M.Wall)) seen.dryFrosted++;
        }
      }
      seen.wetFrosted = Math.max(seen.wetFrosted ?? 0, wet);
    },
    expect: (seen) =>
      seen.dryFrosted > 0
        ? `dry masonry frosted against ice (${seen.dryFrosted} cell-ticks); only wet masonry may`
        : seen.wetFrosted >= WET_FROST_FLOOR
          ? null
          : `only ${seen.wetFrosted} cells of the wet rock frosted (floor ${WET_FROST_FLOOR})`,
  },
  {
    // Hearth conduction, with the heat reachable ONLY through masonry. Without it both engines
    // could lose the reach together and stay byte-identical: the terrarium scenario below
    // mentions a hearth but asserts nothing about one.
    //
    // The geometry is the argument. Lava sits against the right end of a masonry slab; the
    // soil rides on TOP of the slab around x=12-14, three or more cells from any lava, so no
    // brick it touches is itself in contact with heat. Anything that dries up there was
    // dried by warmth conducted one brick along the stonework.
    //
    // Lava rather than fire because a painted flame burns out in ~20 ticks and this needs a
    // heat source that is still there when the water has finished soaking in.
    //
    // Scope: this scenario covers the DRYING reach only. The thaw half — that a
    // conduction-warmed brick must not thaw what it touches — is covered by the cargo test
    // `hearth_warmth_carries_along_masonry_but_thawing_needs_contact`. Staging a frozen cell
    // here needs ice, ice never falls, and placing it where it would both freeze the soil and
    // sit beside a conduction-warm brick puts it close enough to the lava to melt. What parity
    // is for is exercising the branch in both engines, and the drying half does that.
    name: "warmth conducting along a chimney breast",
    w: 24, h: 20, seed: 811, ticks: 260,
    paint(p) {
      for (let x = 0; x < 24; x++) p(x, 18, 1, M.Wall);
      // Painted before the masonry so the walls overwrite where they overlap: the brush is a
      // DISC of the radius you ask for, and every fixture in this file passes radius 1, which
      // is a five-cell plus - so nothing here can be placed one cell at a time and the order
      // is what gives the layout its shape.
      p(14, 10, 1, M.Stone);
      for (let x = 6; x <= 14; x++) p(x, 12, 1, M.Wall);
      for (let y = 8; y <= 11; y++) p(16, y, 1, M.Wall);
      for (let x = 16; x <= 20; x++) p(x, 14, 1, M.Wall);
      for (let y = 8; y <= 13; y++) p(20, y, 1, M.Wall);
      // The firebox needs a floor or the lava simply drains out of it within 30 ticks, and
      // the breast has to separate it from the water or the pour quenches it just as fast.
      // Both were found by printing the board rather than by reasoning about it.
      for (let y = 9; y <= 12; y++) p(18, y, 1, M.Lava);
      p(14, 8, 1, M.Water);
    },
    observe(seen, cells, w, h, tick) {
      const S = STRIDE;
      const kind = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : cells[(y * w + x) * S]);
      // Distance to the nearest heat, in cells. A brick TOUCHING lava is 1 away from it, so
      // soil touching that brick is 2 away. Requiring a dried cell to be MORE than 2 from
      // any lava is therefore a positional proof that the brick which dried it was not
      // itself in contact with heat — the conduction branch, and nothing else, can reach it.
      //
      // The first version of this guard asserted only "dried while still holding moisture",
      // and it passed with conduction deleted from both engines. Drying is not evidence of
      // conduction; drying OUT OF CONTACT RANGE is.
      const heatWithin = (x, y, r) => {
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            const k = kind(x + dx, y + dy);
            if (k === 8 || k === 6 || k === 17) return true; // Lava, Fire, Meteor
          }
        }
        return false;
      };
      let wetSoil = 0;
      seen.wetAt ??= new Set();
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * S;
          if (cells[i] !== 9) continue; // Stone — it holds damp without greening into moss
          const flags = cells[i + 6] | (cells[i + 7] << 8);
          const energy = cells[i + 4] | (cells[i + 5] << 8);
          const at = y * w + x;
          if (flags & 1) {
            wetSoil++;
            seen.wetAt.add(at);
          } else if (seen.wetAt.has(at) && energy > 0 && !heatWithin(x, y, 2)) {
            seen.driedBeyondContact = true;
          }
        }
      }
      seen.maxWet = Math.max(seen.maxWet ?? 0, wetSoil);
      seen.lastTick = tick;
    },
    expect(seen) {
      if (!seen.maxWet) return "no stone ever got damp, so nothing was there for a hearth to dry";
      if (!seen.driedBeyondContact) {
        return "no damp stone dried more than two cells from any heat, so nothing proves warmth conducted along the masonry rather than radiating from the lava itself";
      }
      return null;
    },
  },
  {
    name: "glass terrarium over a hearth",
    w: 28, h: 26, seed: 313, ticks: 160,
    paint(p) {
      // A glass dome ceiling over a boiling pool: steam should dew the glass and
      // bead back to water. A hearth wall beside the flame dries/thaws its nook.
      for (let x = 6; x <= 20; x++) p(x, 6, 1, M.Glass);
      for (let y = 7; y <= 21; y++) { p(6, y, 1, M.Wall); p(20, y, 1, M.Wall); }
      for (let x = 6; x <= 20; x++) p(x, 22, 1, M.Wall);
      for (let x = 9; x <= 17; x++) { p(x, 19, 1, M.Water); p(x, 18, 1, M.Water); }
      for (let x = 9; x <= 17; x++) p(x, 20, 1, M.Fire);
      p(8, 18, 1, M.Soil); p(8, 19, 1, M.Ice);
    },
  },
  {
    name: "fireworks over a pond",
    w: 30, h: 40, seed: 606, ticks: 200,
    paint(p) {
      for (let x = 0; x < 30; x++) p(x, 30, 1, M.Wall);
      for (let x = 2; x <= 27; x++) { p(x, 29, 1, M.Water); p(x, 28, 1, M.Water); }
      p(15, 22, 5, M.Rocket); p(10, 22, 1, M.Fire);
    },
  },
  {
    name: "steam rising through an ice chamber",
    w: 20, h: 20, seed: 71, ticks: 120,
    paint(p) {
      // Ice ceiling and walls form a pocket; lava under a water pool boils steam up
      // into it, so steam cells touch two or more ice neighbors (the freeze path).
      for (let x = 6; x <= 13; x++) p(x, 7, 1, M.Ice);
      for (let y = 8; y <= 11; y++) { p(6, y, 1, M.Ice); p(13, y, 1, M.Ice); }
      for (let y = 8; y <= 10; y++) for (let x = 7; x <= 12; x++) p(x, y, 1, M.Water);
      for (let x = 6; x <= 13; x++) p(x, 11, 1, M.Lava);
      for (let x = 4; x <= 15; x++) p(x, 13, 1, M.Wall);
    },
  },
  {
    name: "isolated lava crusting to stone",
    w: 36, h: 40, seed: 616, ticks: 260,
    paint(p) {
      for (let x = 0; x < 36; x++) p(x, 38, 1, M.Wall);
      for (let x = 6; x <= 30; x += 3) p(x, 6, 1, M.Lava);
      p(18, 30, 6, M.Lava);
    },
  },
  {
    name: "ice islands in flowing water",
    w: 44, h: 30, seed: 4040, ticks: 200,
    paint(p) {
      for (let x = 0; x < 44; x++) p(x, 26, 1, M.Wall);
      for (let x = 8; x <= 36; x += 6) { p(x, 22, 1, M.Ice); p(x, 24, 1, M.Ice); }
      p(4, 10, 3, M.Water); p(22, 8, 3, M.Moonwater); p(40, 10, 3, M.Water);
    },
  },
  {
    name: "wellspring fountains",
    w: 40, h: 40, seed: 2024, ticks: 260,
    paint(p) {
      for (let x = 0; x < 40; x++) p(x, 38, 1, M.Wall);
      p(10, 30, 1, M.Wellspring); p(10, 29, 1, M.Sand);
      p(30, 30, 1, M.Wellspring); p(30, 29, 1, M.Water);
    },
  },
  {
    // Erosion. A wellspring pours over a stone lip — flowing water, which wears the rock
    // and CARRIES the grain off, so the water advances into the cell the stone gave up and
    // a wet grain drops where the water was. The gated-off half runs in the same scene
    // without needing a fixture of its own: once the pour has pooled, its interior cells
    // have no empty neighbour, so those are exactly the rolls neither engine may make.
    //
    // No sealed still-water pocket here, and that is deliberate rather than lazy. The brush
    // stamps a DISC, and this file paints at radius 1, which is a five-cell plus, so two
    // adjacent cells of different materials cannot both survive the painting — a pocket built
    // that way quietly becomes something else, which is how the first version of this
    // scenario failed. Still water is covered
    // by `still_water_with_nowhere_to_go_does_not_erode_stone` in the sim instead.
    name: "a spring wearing down a stone lip",
    w: 44, h: 32, seed: 8123, ticks: 1400,
    paint(p) {
      for (let x = 0; x < 44; x++) p(x, 30, 1, M.Wall);
      for (let y = 18; y <= 29; y++) for (let x = 6; x <= 20; x++) p(x, y, 1, M.Stone);
      p(13, 12, 1, M.Wellspring); p(13, 11, 1, M.Water);
      // A moonwater lip too. Moonwater shares the whole water arm, so it erodes on the same
      // branch with a different `vigor` and carries FLAG_COSMIC into the liquid that advances
      // into the rock — and none of that was demonstrated anywhere until this arm existed.
      for (let y = 18; y <= 29; y++) for (let x = 26; x <= 40; x++) p(x, y, 1, M.Stone);
      p(33, 12, 1, M.Wellspring); p(33, 11, 1, M.Moonwater);
    },
    observe(seen, cells, w, h) {
      let wetSand = 0, stone = 0, cosmicWater = 0;
      for (let i = 0; i < w * h; i++) {
        const k = cells[i * STRIDE];
        if (k === 9) stone++;
        if (k !== 2) continue;
        const flags = cells[i * STRIDE + 6];
        if (flags & 1) wetSand++;
        // A COSMIC WET GRAIN: sand that moonwater wore off a rock and marked on the way.
        // Two earlier versions of this counter were vacuous, both worth remembering. It first
        // counted cosmic MOONWATER, which the scenario paints before tick zero, so it was true
        // without erosion running at all. Then it sat in an `else if` after the wet-sand
        // branch — and a cosmic grain is wet too, so that branch always won and this one was
        // unreachable. Counted independently now.
        if ((flags & 5) === 5) cosmicWater++;
      }
      seen.maxWetSand = Math.max(seen.maxWetSand ?? 0, wetSand);
      seen.minStone = Math.min(seen.minStone ?? Infinity, stone);
      seen.firstStone = seen.firstStone ?? stone;
      seen.maxCosmicWater = Math.max(seen.maxCosmicWater ?? 0, cosmicWater);
    },
    expect(seen) {
      if ((seen.maxWetSand ?? 0) < 1) return "the spring never wore a single grain off the lip";
      if ((seen.minStone ?? 0) >= (seen.firstStone ?? 0)) return "the stone lip never lost a cell";
      if ((seen.maxCosmicWater ?? 0) < 1) return "moonwater never wore off a cosmic grain";
      return null;
    },
  },
  {
    // Stone gravity: a cliff block resting on bedrock holds, its overhanging ledge
    // slumps straight down, and a sky boulder drops through air, steam, and into a
    // pool. Wall bedrock never moves. Both engines must agree on every settling cell.
    name: "cliff slump and a dropping boulder",
    w: 32, h: 30, seed: 5150, ticks: 150,
    paint(p) {
      for (let x = 0; x < 32; x++) p(x, 28, 1, M.Wall);
      for (let y = 18; y <= 27; y++) for (let x = 4; x <= 8; x++) p(x, y, 1, M.Stone);
      for (let x = 9; x <= 22; x++) p(x, 18, 1, M.Stone);
      p(26, 4, 3, M.Stone);
      for (let x = 24; x <= 30; x++) { p(x, 27, 1, M.Water); p(x, 26, 1, M.Water); }
      p(27, 20, 2, M.Steam);
    },
  },
  {
    // Meteor spark trail: falling meteors shed downward sparks that light a rocket
    // field and hiss to steam over a pond. Exercises the trail plus its compositions.
    name: "meteor shower over rockets and a pond",
    w: 26, h: 40, seed: 909, ticks: 130,
    paint(p) {
      for (let x = 0; x < 26; x++) p(x, 38, 1, M.Wall);
      for (let x = 3; x <= 11; x++) { p(x, 37, 1, M.Water); p(x, 36, 1, M.Water); }
      for (let x = 15; x <= 23; x += 2) p(x, 37, 1, M.Rocket);
      p(6, 2, 1, M.Meteor); p(18, 4, 1, M.Meteor); p(21, 1, 1, M.Meteor);
    },
  },
  {
    // Fairy ring + starvation: a wood grove sown with stardust-charged fungi, so the
    // cosmic-digest and starve-to-soil branches both run each tick in both engines.
    name: "cosmic fungus grove",
    w: 20, h: 20, seed: 4321, ticks: 220,
    paint(p) {
      for (let y = 3; y <= 15; y++) for (let x = 3; x <= 16; x++) p(x, y, 1, M.Wood);
      for (let y = 4; y <= 14; y += 3) for (let x = 4; x <= 15; x += 3) p(x, y, 1, M.Stardust);
      p(6, 6, 1, M.Fungus); p(12, 9, 1, M.Fungus); p(9, 13, 1, M.Fungus);
    },
  },
  {
    // Wellspring re-attunement: a water-attuned spring stilled by ice re-drinks a sand
    // source. Paints (radius-1 plusses) are spaced so the spring cell survives intact,
    // with water above, ice on one flank, and sand on the other.
    name: "wellspring re-attuned under ice",
    w: 22, h: 20, seed: 2025, ticks: 120,
    paint(p) {
      for (let x = 0; x < 22; x++) p(x, 16, 1, M.Wall);
      p(11, 7, 1, M.Water);
      p(8, 10, 1, M.Ice);
      p(14, 10, 1, M.Sand);
      p(11, 10, 1, M.Wellspring);
    },
  },
  {
    // A whole plant lifecycle in two walled planters — one plain, one cosmic: seeds root
    // on soil, stalks climb and unfurl leaves, crowns open into petal heads, the heads
    // dust pollen from their open faces, and spent petals finally shed as motes.
    //
    // The `expect` below is the guard, not the comment. The older "germinating garden"
    // scenario passed for months while reaching none of this — its soil bed greens into
    // moss inside 100 ticks, so no seed there ever germinated. Byte-equality cannot tell
    // the difference; only asserting the milestones can.
    name: "a plant's whole life, bud to shed petals",
    // A head holds its petals for PETAL_SHED_AGE (3600) ticks, so the first falls near 3800.
    // Heads are up to 13 across and 11 tall: the board is tall enough for one on an eleven-cell
    // stalk, and the planters far enough apart that one head's shed petals do not drift under
    // the other's.
    w: 64, h: 32, seed: 777, ticks: 4400,
    paint(p) {
      for (let x = 0; x < 64; x++) p(x, 29, 1, M.Wall);
      for (const wall of [4, 20, 43, 59]) for (let y = 22; y < 29; y++) p(wall, y, 1, M.Wall);
      p(12, 27, 1, M.Soil); p(12, 24, 1, M.Seed); p(12, 21, 2, M.Water);
      // The cosmic arm covers BLOOM_ENERGY_COSMIC and the cosmic bloom timings, which no
      // other parity scenario reaches.
      p(51, 27, 1, M.Soil); p(51, 24, 1, M.Seed); p(51, 21, 2, M.Moonwater);
    },
    observe(seen, cells, w, h) {
      const kindAt = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : cells[(y * w + x) * STRIDE]);
      let head = 0, pollen = 0, cosmicHead = 0, leaf = false;
      seen.species ??= {};
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const k = kindAt(x, y);
          const at = (y * w + x) * STRIDE;
          // Each planter is one plant, so its species is whatever its head is.
          const planter = x < 32 ? "plain" : "cosmic";
          if (k === 19) {
            head++;
            if (cells[at + 6] & 4) cosmicHead++;
            seen.species[planter] = cells[at + 1] & 7;
          } else if (k === 22) {
            pollen++;
            // A shed petal is pollen marked with the rooted bit (FLAG_PETAL); a puff is not.
            // A petal is witnessed only while its own head still stands, so its species
            // has something to be checked against.
            if (cells[at + 6] & 2) {
              seen.petalMotes = (seen.petalMotes ?? 0) + 1;
              if (seen.species[planter] !== undefined && (cells[at + 1] & 7) !== seen.species[planter]) {
                seen.strayPetal = `a ${planter} petal mote of species ${cells[at + 1] & 7} under a head of ${seen.species[planter]}`;
              }
            } else if (!seen.petalFell) seen.puffs = (seen.puffs ?? 0) + 1;
          } else if (k === 23 && kindAt(x + 1, y) === 23) leaf = true;
        }
      }
      if (seen.petalMotes) seen.petalFell = true;
      seen.maxHead = Math.max(seen.maxHead ?? 0, head);
      seen.maxCosmicHead = Math.max(seen.maxCosmicHead ?? 0, cosmicHead);
      seen.pollenTicks = (seen.pollenTicks ?? 0) + (pollen > 0 ? 1 : 0);
      seen.leaf = Boolean(seen.leaf) || leaf;
      // A shed is the head shrinking after it has finished opening.
      if (head < (seen.prevHead ?? 0) && (seen.prevHead ?? 0) >= 6) seen.shed = true;
      seen.prevHead = head;
    },
    expect(seen) {
      if (!seen.leaf) return "no stalk ever unfurled a leaf";
      // 4 = crown plus the smallest silhouette (the three-petal poppy). Thresholds above
      // that would be asserting which BLOOM_SHAPES entry these two variants happen to
      // pick, not that blooms open — and would fail the moment a shape is retuned.
      if ((seen.maxHead ?? 0) < 4) return `head never opened into a multi-cell bloom (peaked at ${seen.maxHead ?? 0})`;
      if ((seen.maxCosmicHead ?? 0) < 4) return `cosmic head never opened into a multi-cell bloom (peaked at ${seen.maxCosmicHead ?? 0})`;
      if ((seen.pollenTicks ?? 0) < 20) return `pollen was airborne on only ${seen.pollenTicks ?? 0} ticks`;
      if (!seen.shed) return "no bloom ever shed a petal";
      // Plain motes before the first petal falls are puffs: no petal is old enough to
      // shed before then, so a mark on any of them would be a puff drawn as a petal.
      if (!seen.puffs) return "no plain pollen puff was seen before the petals fell";
      if (!seen.petalMotes) return "no shed petal was ever marked a petal";
      if (seen.strayPetal) return seen.strayPetal;
      return null;
    },
  },
  {
    // The slow world's scatter arm. It needs a crown that has actually lived out its
    // bloom, so this scene grows one from a painted seed and then leaves for a night
    // at tick 4000 — by which point the crown is past PETAL_SHED_AGE with an empty
    // budget. The remaining ticks play forward what it sowed, exactly as the app
    // does at wake.
    //
    // The bed carpets into moss well before the plant is spent, which is why moss
    // counts as sowable ground: requiring bare soil would have made this rule
    // unreachable in the one scene that most obviously wants it.
    name: "a garden bed left overnight",
    w: 48, h: 28, seed: 777, ticks: 4200,
    slowSteps: [{ at: 4000, count: 10 }],
    paint(p) {
      for (let x = 0; x < 48; x++) p(x, 25, 1, M.Wall);
      for (let x = 4; x <= 43; x++) p(x, 24, 1, M.Soil);
      p(24, 23, 1, M.Seed);
      for (let x = 20; x <= 28; x++) p(x, 20, 1, M.Water);
    },
    observe(seen, cells, w, h, tick) {
      let seeds = 0, spentCrown = 0;
      for (let i = 0; i < w * h; i++) {
        const o = i * STRIDE;
        if (cells[o] === M.Seed) seeds++;
        else if (cells[o] === M.Flower && cells[o + 6] & 2) {
          const age = cells[o + 2] + cells[o + 3] * 256;
          const energy = cells[o + 4] + cells[o + 5] * 256;
          if (age > 3600 && energy < 40) spentCrown++;
        }
      }
      // `compare` runs once before the slow steps and again after each of them, all
      // labelled with the same tick, so the first reading at 4000 is the "before".
      if (tick === 4000 && seen.seedsBeforeNight === undefined) {
        seen.seedsBeforeNight = seeds;
        seen.spentCrowns = spentCrown;
      }
      if (tick >= 4000) seen.maxSeedsAfterNight = Math.max(seen.maxSeedsAfterNight ?? 0, seeds);
    },
    expect(seen) {
      if (!seen.spentCrowns) return "no plant ever reached a spent seed head, so nothing could sow";
      if ((seen.maxSeedsAfterNight ?? 0) <= (seen.seedsBeforeNight ?? 0)) {
        return `the night away sowed nothing (${seen.seedsBeforeNight ?? 0} seeds before, ${seen.maxSeedsAfterNight ?? 0} after)`;
      }
      return null;
    },
  },
  {
    // A stalk saved while it grows keeps its whole budget through the load path a saved or
    // imported scene takes. Both loaders clamped every energy to 255, so a stalk saved in the
    // seconds it climbs came back five cells tall whatever its seed was; byte parity could not
    // see that, because both engines cut it the same way. The cosmic variant-3 sprout here
    // starts at the most any stalk carries (585) and must climb to its full eleven cells.
    name: "a stalk saved while it grows reloads its whole budget",
    w: 16, h: 24, seed: 4242, ticks: 200,
    cells(w, h) {
      const bytes = new Uint8Array(w * h * STRIDE);
      const put = (x, y, kind, energy = 0, flags = 0, variant = 0) => {
        const o = (y * w + x) * STRIDE;
        bytes[o] = kind; bytes[o + 1] = variant; bytes[o + 4] = energy & 255; bytes[o + 5] = energy >> 8; bytes[o + 6] = flags;
      };
      for (let x = 0; x < w; x++) { put(x, 22, M.Wall); put(x, 23, M.Wall); }
      put(8, 21, M.Soil);
      put(8, 20, M.Stem, 585, CELL_FLAG.Rooted | CELL_FLAG.Cosmic, 3);
      return bytes;
    },
    paint() {},
    observe(seen, cells, w) {
      let run = 0;
      for (let y = 20; y >= 0 && cells[(y * w + 8) * STRIDE] === M.Stem; y--) run++;
      seen.tallest = Math.max(seen.tallest ?? 0, run);
    },
    expect: (seen) => (seen.tallest === 11 ? null : `the reloaded stalk climbed ${seen.tallest} cells, not its budget's 11`),
  },
  {
    // Steam venting out from UNDER a lid. The heat buffer's byproduct is emitted straight up,
    // and falls back to the two diagonals when that one cell is occupied -- which is the common
    // case, since the flame doing the drying is often the thing sitting on it. Byte-equality
    // cannot tell the fallback from the emission simply not happening: both engines would agree
    // about nothing perfectly well. `expect` is a floor on how MUCH this lidded bed vents,
    // because that is the only thing here that actually discriminates. Counting steam outside
    // the lidded span is VACUOUS: the unlidded logs at either end vent straight up into those
    // same columns, so it passes with the fallback deleted from both engines.
    name: "steam venting from under a sealed lid",
    w: 32, h: 24, seed: 4103, ticks: 240,
    paint(p) {
      for (let x = 0; x < 32; x++) p(x, 21, 1, M.Wall);
      // A wood bed under a wall lid, fired at both ends, with water poured on the lid. Only the
      // bed's EDGES can vent diagonally — if every log had a wall directly above it, each
      // log's diagonal would be its neighbour's sealed cell — and the brush's discs cut the
      // lid and the bed into a rougher shape than this reads. What the scene reliably does is
      // make embers and drying logs vent past blocked cells, which is what `observe` counts.
      for (let x = 10; x <= 20; x++) p(x, 20, 1, M.Wood);
      for (let x = 12; x <= 18; x++) p(x, 19, 1, M.Wall);
      p(15, 18, 2, M.Water);
      p(11, 20, 1, M.Fire); p(19, 20, 1, M.Fire);
    },
    // The witness is a wisp VENTED diagonally: fresh vapour with no vapour under it last tick
    // (so it did not just rise there), beside a source one row down whose own cell overhead was
    // blocked. Total steam is no witness: it measures water hitting the fire, not the vent, and
    // the pour pools in the notch it cuts in the lid and never douses the fire. The scene DOES
    // exercise the fallback — a straight-up-only engine diverges from this one by tick 4 on
    // every seed tried, first on an ember venting smoke past the lid. Gas also drifts
    // diagonally on its own, so the witness has false positives: measured on this seed, 57 with
    // the fallback and 35 with the vent restricted to straight up. The floor sits between them.
    observe(seen, cells, w, h) {
      const VAPOUR = new Set([M.Steam, M.Smoke]);
      // The previous board rides along out of sight: `seen` is printed, and a board is noise.
      const prev = seen.previousBoard;
      Object.defineProperty(seen, "previousBoard", { value: cells.slice(), writable: true, enumerable: false, configurable: true });
      if (!prev) return;
      const k = (c, x, y) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : c[(y * w + x) * STRIDE]);
      let vents = 0;
      for (let vy = 0; vy < h - 1; vy++) for (let vx = 0; vx < w; vx++) {
        if (!VAPOUR.has(k(cells, vx, vy)) || VAPOUR.has(k(prev, vx, vy))) continue;
        if ([-1, 0, 1].some((d) => VAPOUR.has(k(prev, vx + d, vy + 1)))) continue;
        for (const dx of [-1, 1]) {
          const source = k(prev, vx - dx, vy + 1), cap = k(prev, vx - dx, vy);
          if (source > 0 && !VAPOUR.has(source) && cap > 0 && !VAPOUR.has(cap)) { vents++; break; }
        }
      }
      seen.diagonalVents = (seen.diagonalVents ?? 0) + vents;
    },
    expect(seen) {
      if ((seen.diagonalVents ?? 0) < 46) {
        return `only ${seen.diagonalVents ?? 0} wisps vented diagonally past a blocked cell (57 with the fallback, 35 without it)`;
      }
      return null;
    }
  },
  {
    // The slow world's other arm, on a scene cheap enough to run on its own: burn a
    // log down to cold char, leave for a night, come back to ground you can plant in.
    // The `expect` is the guard against the whole thing quietly becoming a no-op —
    // both engines would still agree byte-for-byte about nothing happening.
    name: "a hearth burned out and left overnight",
    w: 32, h: 24, seed: 4001, ticks: 700,
    slowSteps: [{ at: 600, count: 12 }],
    paint(p) {
      for (let x = 0; x < 32; x++) p(x, 21, 1, M.Wall);
      for (let x = 8; x <= 24; x++) p(x, 20, 1, M.Wood);
      p(10, 19, 1, M.Fire); p(20, 19, 1, M.Fire);
    },
    observe(seen, cells, w, h, tick) {
      let char = 0, soil = 0;
      for (let i = 0; i < w * h; i++) {
        const kind = cells[i * STRIDE];
        // Ember below COLD_CHAR_ENERGY is char that has gone out.
        if (kind === M.Ember && cells[i * STRIDE + 4] + cells[i * STRIDE + 5] * 256 < 30) char++;
        else if (kind === M.Soil) soil++;
      }
      if (tick === 600 && seen.charBeforeNight === undefined) {
        seen.charBeforeNight = char;
        seen.soilBeforeNight = soil;
      }
      seen.soilAfterNight = soil;
    },
    expect(seen) {
      if ((seen.charBeforeNight ?? 0) < 4) {
        return `the fire left only ${seen.charBeforeNight ?? 0} cold char cells, so the slow rule had nothing to act on`;
      }
      if ((seen.soilBeforeNight ?? 0) !== 0) return "this scene is supposed to start with no soil at all";
      if ((seen.soilAfterNight ?? 0) < 3) {
        return `a night away turned only ${seen.soilAfterNight ?? 0} char cells into soil`;
      }
      return null;
    },
  },
  {
    // Sediment turns to rock between sessions, and this is the only scenario that reaches
    // that code — before it, parity passed with the rule present in one engine and absent
    // from the other, because no scene had a flooded sand bed. Every slow step below is
    // compared byte for byte, which is what catches an RNG roll taken on one side only.
    name: "a lake left long enough to turn its bed to stone",
    w: 32, h: 24, seed: 4102, ticks: 260,
    slowSteps: [{ at: 200, count: 24 }],
    paint(p) {
      // Target first, masonry last: the brush spills a cell and the walls must win. The sand
      // is dropped ONTO the pond from above and settles through it, which is how a player
      // makes a lake bed — so this scenario carries sinking through both engines as well.
      for (let y = 14; y <= 21; y++) for (let x = 3; x <= 28; x++) p(x, y, 1, M.Water);
      for (let y = 5; y <= 9; y++) for (let x = 4; x <= 27; x++) p(x, y, 1, M.Sand);
      for (let x = 0; x < 32; x++) p(x, 22, 1, M.Wall);
      for (let y = 3; y < 22; y++) { p(1, y, 1, M.Wall); p(30, y, 1, M.Wall); }
    },
    observe(seen, cells, w, h, tick) {
      let sand = 0, bedded = 0, water = 0, looseFloor = 0;
      for (let i = 0; i < w * h; i++) {
        const kind = cells[i * STRIDE];
        const flags = cells[i * STRIDE + 6] | (cells[i * STRIDE + 7] << 8);
        if (kind === M.Sand) {
          sand++;
          const above = i >= w ? cells[(i - w) * STRIDE] : 0;
          if (above === M.Water) looseFloor++;
        } else if (kind === M.Stone && flags & CELL_FLAG.Bedded) bedded++;
        else if (kind === M.Water) water++;
      }
      // observe runs BEFORE the slow steps taken at the end of the same tick.
      if (tick === 200 && seen.beddedBefore === undefined) {
        seen.beddedBefore = bedded;
        seen.sandBefore = sand;
        seen.waterBefore = water;
      }
      seen.beddedAfter = bedded;
      seen.looseFloorAfter = looseFloor;
    },
    expect(seen) {
      if ((seen.sandBefore ?? 0) < 60) return `only ${seen.sandBefore ?? 0} sand cells settled — there is no bed to compact`;
      if ((seen.waterBefore ?? 0) < 60) return `only ${seen.waterBefore ?? 0} water cells — the bed is not under a lake`;
      if ((seen.beddedBefore ?? 0) !== 0) return "bedded stone existed before any slow step ran";
      if ((seen.beddedAfter ?? 0) < 40) return `a long absence compacted only ${seen.beddedAfter ?? 0} cells into sandstone`;
      if ((seen.looseFloorAfter ?? 0) < 10) return `the lake floor should stay loose sand, found ${seen.looseFloorAfter ?? 0}`;
      return null;
    },
  },
  {
    // The water budget (`docs/decisions/0007-water-rebalance.md`): moving water throws mist,
    // still water keeps every drop. Left of the divider a pour with no heat anywhere, so any
    // steam is spray; right of it a sealed pond, walled two thick, whose water can go nowhere.
    // Every mist roll is compared byte for byte, and the scenario fails if either half stops
    // being witnessed, because byte parity alone cannot see mist removed from BOTH engines.
    name: "a pour throws mist while a sealed pond keeps every drop",
    w: 48, h: 30, seed: 4133, ticks: 400,
    paint(p) {
      for (let y = 8; y <= 25; y++) for (let x = 3; x <= 18; x += 4) p(x, 4 + (y % 3), 1, M.Water);
      for (let y = 17; y <= 24; y++) for (let x = 30; x <= 42; x++) p(x, y, 1, M.Water);
      for (let x = 0; x < 48; x++) { p(x, 27, 1, M.Wall); p(x, 26, 1, M.Wall); }
      for (let y = 14; y <= 27; y++) { p(26, y, 1, M.Wall); p(27, y, 1, M.Wall); p(45, y, 1, M.Wall); p(46, y, 1, M.Wall); }
      for (let x = 26; x <= 46; x++) { p(x, 14, 1, M.Wall); p(x, 15, 1, M.Wall); }
    },
    observe(seen, cells, w, h) {
      let mist = 0, pond = 0;
      for (let i = 0; i < w * h; i++) {
        const x = i % w, kind = cells[i * STRIDE];
        if (x < 24 && kind === M.Steam) mist++;
        if (x > 27 && x < 45 && kind === M.Water) pond++;
      }
      // Cumulative, not a peak: mist is sparse at any instant (a few wisps) and plentiful over
      // a pour, so a peak count is at the mercy of timing.
      seen.mistCellTicks = (seen.mistCellTicks ?? 0) + mist;
      seen.pondFirst ??= pond;
      seen.pondLast = pond;
    },
    expect(seen) {
      if ((seen.mistCellTicks ?? 0) < MIST_FLOOR) return `the heat-free pour made only ${seen.mistCellTicks ?? 0} cell-ticks of mist (floor ${MIST_FLOOR})`;
      if (seen.pondLast !== seen.pondFirst) return `the sealed pond went from ${seen.pondFirst} water cells to ${seen.pondLast}`;
      return null;
    },
  },
  {
    // Gases never delete gases. Left of the divider a live fire in a lidded firebox, so smoke
    // is made, crowds under the lid and is compared byte for byte through every roll. Right of
    // it a sealed chamber of painted smoke, narrower than the chamber so it fans out under the
    // ceiling — the only geometry where one gas reaches for a cell another has just filled.
    // Smoke is never consumed by a reaction, so its count must hold until it ages out past 180;
    // with the guard removed from both engines it falls well before that.
    name: "smoke crowding under a lid keeps every cell until it ages out",
    w: 56, h: 30, seed: 4201, ticks: 260,
    paint(p) {
      for (let x = 0; x < 56; x++) { p(x, 27, 1, M.Wall); p(x, 26, 1, M.Wall); }
      for (let x = 2; x <= 24; x++) p(x, 8, 1, M.Wall);
      for (let y = 8; y <= 26; y++) { p(2, y, 1, M.Wall); p(24, y, 1, M.Wall); }
      p(13, 22, 3, M.Wood); p(13, 18, 1, M.Fire);
      for (let x = 30; x <= 52; x++) { p(x, 4, 1, M.Wall); }
      for (let y = 4; y <= 26; y++) { p(30, y, 1, M.Wall); p(52, y, 1, M.Wall); }
      for (let y = 17; y <= 23; y++) for (let x = 38; x <= 44; x++) p(x, y, 1, M.Smoke);
    },
    observe(seen, cells, w, h, tick) {
      let fire = 0, chamber = 0;
      for (let i = 0; i < w * h; i++) {
        if (cells[i * STRIDE] !== M.Smoke) continue;
        if (i % w < 26) fire++; else chamber++;
      }
      seen.fireSmokeCellTicks = (seen.fireSmokeCellTicks ?? 0) + fire;
      seen.chamberFirst ??= chamber;
      if (tick <= 170) seen.chamberLowestBeforeExpiry = Math.min(seen.chamberLowestBeforeExpiry ?? chamber, chamber);
      seen.chamberLast = chamber;
    },
    expect(seen) {
      if (!seen.chamberFirst) return "the sealed chamber started with no smoke in it";
      if (seen.chamberLowestBeforeExpiry !== seen.chamberFirst) return `sealed smoke fell from ${seen.chamberFirst} to ${seen.chamberLowestBeforeExpiry} cells before it could age out`;
      if (seen.chamberLast !== 0) return `sealed smoke never aged out (${seen.chamberLast} cells left)`;
      if ((seen.fireSmokeCellTicks ?? 0) < 500) return `the lidded fire made only ${seen.fireSmokeCellTicks ?? 0} cell-ticks of smoke`;
      return null;
    },
  },
  {
    // A mote never deletes water. Pollen and stardust float rather than sink, so they move with
    // try_move, and one landing on water that had just flowed into its path could overwrite it.
    // A sealed Wall chamber with water and motes scattered high up, all falling together.
    // Nothing is hot, cold or soil, and stardust charging water into moonwater swaps one
    // water-like cell for another, so water should leave only as mist born this tick (age 0,
    // MIST_ENERGY) — a BOUND, not an identity: a mote may still land on mist thrown earlier the
    // same tick (the open "pollen over steam" class) and erase the evidence. That costs 0-2
    // cells a run; removing the guard costs 96 here.
    name: "drifting pollen and stardust never delete water",
    w: 40, h: 40, seed: 4271, ticks: 300,
    paint(p) {
      for (let x = 1; x <= 38; x++) { p(x, 1, 1, M.Wall); p(x, 38, 1, M.Wall); }
      for (let y = 1; y <= 38; y++) { p(1, y, 1, M.Wall); p(38, y, 1, M.Wall); }
      for (let y = 5; y <= 20; y += 3) for (let x = 6; x <= 33; x += 4) p(x + (y % 2), y, 1, M.Water);
      for (let y = 4; y <= 22; y += 3) for (let x = 5; x <= 34; x += 3) p(x + (y % 3), y, 1, (x + y) % 2 ? M.Pollen : M.Stardust);
    },
    observe(seen, cells, w, h) {
      let waterLike = 0, fresh = 0, met = 0;
      for (let i = 0; i < w * h; i++) {
        const o = i * STRIDE, kind = cells[o];
        if (kind === M.Water || kind === M.Moonwater) waterLike++;
        else if (kind === M.Steam && (cells[o + 2] | (cells[o + 3] << 8)) === 0 && (cells[o + 4] | (cells[o + 5] << 8)) === MIST_ENERGY) fresh++;
        if ((kind === M.Pollen || kind === M.Stardust) && i + w < w * h) {
          const below = cells[(i + w) * STRIDE];
          if (below === M.Water || below === M.Moonwater) met++;
        }
      }
      if (seen.waterLike !== undefined && seen.waterLike - waterLike !== fresh) {
        seen.unexplainedLoss = (seen.unexplainedLoss ?? 0) + (seen.waterLike - waterLike - fresh);
      }
      seen.waterLike = waterLike;
      seen.moteOnWater = (seen.moteOnWater ?? 0) + met;
    },
    expect(seen) {
      if ((seen.moteOnWater ?? 0) < 50) return `motes rested on water for only ${seen.moteOnWater ?? 0} cell-ticks`;
      if ((seen.unexplainedLoss ?? 0) > 5) return `${seen.unexplainedLoss} water cells vanished without throwing mist — a mote landed on them`;
      return null;
    },
  },
  {
    // Steam bubbles up through water; mist does not. Six one-wide shafts walled two thick, each
    // with gas that sat in its bottom cell all tick and water directly above: hot steam in the
    // left three, mist in the right three. Straight down is the water's only move, so on tick 1
    // the hot shafts must show water under steam — the gas bubbled up — and the mist shafts
    // water with no gas left anywhere in the column. Mist is excluded on purpose: letting it
    // bubble flooded a spring from 7.2% of the board to 29.5% (see Universe::try_move).
    name: "hot steam bubbles up through water, and mist does not",
    w: 48, h: 16, seed: 4281, ticks: 60,
    cells(w, h) {
      const bytes = new Uint8Array(w * h * STRIDE);
      const put = (x, y, kind, energy = 0) => { const o = (y * w + x) * STRIDE; bytes[o] = kind; bytes[o + 4] = energy & 255; bytes[o + 5] = energy >> 8; };
      for (const [cx, energy] of BUBBLE_UNITS) {
        for (let y = 2; y <= 13; y++) for (const dx of [-2, -1, 1, 2]) put(cx + dx, y, M.Wall);
        put(cx, 13, M.Wall);
        put(cx, 12, M.Steam, energy);
        put(cx, 11, M.Water);
      }
      return bytes;
    },
    paint() {},
    observe(seen, cells, w, h, tick) {
      if (tick !== 1) return;
      const at = (x, y) => cells[(y * w + x) * STRIDE];
      const gasIn = (cx) => { let n = 0; for (let y = 2; y <= 12; y++) if (at(cx, y) === M.Steam) n++; return n; };
      seen.hotBubbled = BUBBLE_UNITS.filter(([cx, e]) => e > MIST_ENERGY && at(cx, 12) === M.Water && at(cx, 11) === M.Steam).length;
      seen.mistGone = BUBBLE_UNITS.filter(([cx, e]) => e <= MIST_ENERGY && at(cx, 12) === M.Water && gasIn(cx) === 0).length;
    },
    expect(seen) {
      if (seen.hotBubbled !== 3) return `only ${seen.hotBubbled ?? 0} of 3 hot-steam shafts bubbled the steam up past the water`;
      if (seen.mistGone !== 3) return `only ${seen.mistGone ?? 0} of 3 mist shafts lost their mist to the water — mist is bubbling, which floods a spring`;
      return null;
    },
  },
  {
    // Water never deletes a gas that ARRIVED this tick. Six copies of one unit: lava beside a
    // wet log, a one-wide shaft walled two thick above the log, and water in it one cell above
    // the empty vent cell. On tick 1 the lava vents steam into that cell in the reaction pass
    // and the water falls toward it in the movement pass — the water must not land on the steam
    // and delete it, but wait above it, and on tick 2 sink through it, because steam that sat
    // there all tick is gas water may still displace. Painting cannot place a wet log with
    // water held a precise distance above it, so this starts from exact cells.
    name: "water never deletes steam vented this tick, and still sinks through it",
    w: 48, h: 20, seed: 4261, ticks: 120,
    cells(w, h) {
      const bytes = new Uint8Array(w * h * STRIDE);
      const put = (x, y, kind, energy = 0, flags = 0) => {
        const o = (y * w + x) * STRIDE;
        bytes[o] = kind; bytes[o + 4] = energy & 255; bytes[o + 5] = energy >> 8; bytes[o + 6] = flags & 255; bytes[o + 7] = flags >> 8;
      };
      for (let x = 0; x < w; x++) put(x, 16, M.Wall);
      for (const cx of VENT_UNITS) {
        put(cx - 2, 15, M.Wall); put(cx - 1, 15, M.Lava, 255); put(cx, 15, M.Wood, 120, CELL_FLAG.Wet); put(cx + 1, 15, M.Wall);
        for (let y = 12; y <= 14; y++) for (const dx of [-3, -2, -1, 1, 2, 3]) put(cx + dx, y, M.Wall);
        put(cx, 13, M.Water);
      }
      return bytes;
    },
    paint() {},
    observe(seen, cells, w, h, tick) {
      const at = (x, y) => cells[(y * w + x) * STRIDE];
      const hotSteam = (x, y) => at(x, y) === M.Steam && (cells[(y * w + x) * STRIDE + 4] | (cells[(y * w + x) * STRIDE + 5] << 8)) > MIST_ENERGY;
      if (tick === 1) seen.heldAboveFreshSteam = VENT_UNITS.filter((cx) => hotSteam(cx, 14) && at(cx, 13) === M.Water).length;
      // Sank = the water went down into the vent cell and the vented steam BUBBLED up into the
      // shaft cell it left, rather than being deleted. The water may have thrown mist as it
      // landed (MIST_ODDS), so the vent cell now holds water or fresh mist, never hot steam.
      if (tick === 2) seen.sankThroughIt = VENT_UNITS.filter((cx) => hotSteam(cx, 13) && !hotSteam(cx, 14) && at(cx, 14) !== M.Empty).length;
    },
    expect(seen) {
      if (seen.heldAboveFreshSteam !== VENT_UNITS.length) return `only ${seen.heldAboveFreshSteam ?? 0} of ${VENT_UNITS.length} vents kept their fresh steam under the falling water`;
      if (seen.sankThroughIt !== VENT_UNITS.length) return `only ${seen.sankThroughIt ?? 0} of ${VENT_UNITS.length} waters sank through the steam a tick later with the steam bubbling up past them — a vent became a lid, or the steam was deleted`;
      return null;
    },
  },
  {
    // A gas never deletes water. Water falls from the top of a sealed Wall chamber while steam
    // rises from the bottom, through each other. Liquids move before gases, so steam meets
    // water that has just flowed by rising into it, which could delete the water. Nothing here
    // is hot or cold and Wall takes dew as a stain, so the only way water may leave is as mist
    // born this tick (age 0, MIST_ENERGY). Steam is NOT conserved: hot steam bubbles up through
    // water, but water sinking into MIST still deletes it.
    //
    // The steam starts already billowed. Billowing, it fills the chamber with puffs, and then
    // water sometimes sinks into mist another water cell threw that same tick, which the rules
    // allow and which a board count cannot tell from a gas deleting water: it happened twice in
    // 140 ticks, and counting every throw inside the engine found no water unaccounted for.
    // Puffs meeting water are the next scenario's question.
    name: "rising steam never deletes falling water",
    w: 40, h: 34, seed: 4211, ticks: 140,
    cells(w, h) {
      const bytes = new Uint8Array(w * h * STRIDE);
      for (let y = 22; y <= 28; y++) for (let x = 8; x <= 31; x += 2) {
        const cx = x + ((y + 1) % 2);
        for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const o = ((y + dy) * w + cx + dx) * STRIDE;
          bytes[o] = M.Steam; bytes[o + 1] = 1; bytes[o + 4] = 160; bytes[o + 6] = CELL_FLAG.DriftEast;
        }
      }
      return bytes;
    },
    paint(p) {
      for (let x = 1; x <= 38; x++) { p(x, 1, 1, M.Wall); p(x, 32, 1, M.Wall); }
      for (let y = 1; y <= 32; y++) { p(1, y, 1, M.Wall); p(38, y, 1, M.Wall); }
      for (let y = 5; y <= 10; y++) for (let x = 8; x <= 31; x += 2) p(x + (y % 2), y, 1, M.Water);
    },
    observe(seen, cells, w, h, tick) {
      let water = 0, fresh = 0, met = 0;
      for (let i = 0; i < w * h; i++) {
        const o = i * STRIDE, kind = cells[o];
        if (kind === M.Water) {
          water++;
          if (i >= w && cells[o - w * STRIDE] === M.Steam) met++;
        } else if (kind === M.Steam && (cells[o + 2] | (cells[o + 3] << 8)) === 0 && (cells[o + 4] | (cells[o + 5] << 8)) === MIST_ENERGY) fresh++;
      }
      if (seen.water !== undefined && seen.water - water !== fresh) {
        seen.unexplainedLoss = (seen.unexplainedLoss ?? 0) + (seen.water - water - fresh);
      }
      seen.water = water;
      seen.steamMeetsWater = (seen.steamMeetsWater ?? 0) + met;
    },
    expect(seen) {
      if ((seen.steamMeetsWater ?? 0) < 20) return `steam met the falling water on only ${seen.steamMeetsWater ?? 0} cell-ticks`;
      if (seen.unexplainedLoss) return `${seen.unexplainedLoss} water cells vanished without throwing mist — rising steam deleted them`;
      return null;
    },
  },
  (() => {
    // Hot steam billows (`docs/decisions/0017-steam-billows.md`). A flame held to a stone pot
    // of water, with an ice block hanging over it: the kettle's wisps puff into PUFF_SHAPE, and
    // the puffs pass the stone and vanish at the ice without ever turning back into water or
    // ice, while ordinary steam still dews the stone and frosts the ice. The witness of a
    // turned puff is a cell that was a puff and is water or ice born this tick.
    let prev = null;
    return {
      name: "a kettle's steam billows into puffs that never become water or ice",
      w: 60, h: 44, seed: 4938, ticks: 400,
      paint(p) {
        for (let x = 18; x <= 42; x++) p(x, 41, 0, M.Wall);
        for (let y = 31; y <= 39; y++) for (const x of [19, 41]) p(x, y, 0, M.Stone);
        for (let y = 35; y <= 39; y++) for (let x = 21; x <= 39; x++) p(x, y, 0, M.Water);
        for (let y = 18; y <= 21; y++) for (let x = 26; x <= 34; x++) p(x, y, 0, M.Ice);
      },
      act(p, t) { if (t < 300 && t % 4 === 0) p(30, 33, 2, M.Fire, 55); },
      observe(seen, cells, w, h) {
        for (const key of ["puffs", "puffsAtStone", "puffsAtIce", "puffTurned", "dew", "frost"]) seen[key] ??= 0;
        const kind = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? M.Empty : cells[(y * w + x) * STRIDE]);
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const o = (y * w + x) * STRIDE, k = cells[o];
            if (k === M.Steam && cells[o + 6] & CELL_FLAG.Rooted) {
              seen.puffs++;
              const near = [kind(x + 1, y), kind(x - 1, y), kind(x, y + 1), kind(x, y - 1)];
              if (near.includes(M.Stone)) seen.puffsAtStone++;
              if (near.includes(M.Ice)) seen.puffsAtIce++;
            }
            if (!prev || prev[o] !== M.Steam || (k !== M.Water && k !== M.Ice) || (cells[o + 2] | (cells[o + 3] << 8)) !== 0) continue;
            if (prev[o + 6] & CELL_FLAG.Rooted) seen.puffTurned++;
            else if (k === M.Water) seen.dew++;
            else seen.frost++;
          }
        }
        prev = cells.slice();
      },
      // Floors about half of what the scene witnessed when they were set (puffs 4,869 cell-ticks, 44 at the
      // stone, 111 at the ice, each there for the one tick before it vanishes; dew 36, frost 55).
      expect: (seen) => (seen.puffTurned === 0 && seen.puffs >= 2400 && seen.puffsAtStone >= 22 && seen.puffsAtIce >= 55 && seen.dew >= 18 && seen.frost >= 27
        ? null : `${seen.puffTurned} puffs turned into water or ice (must be 0); puffs ${seen.puffs} (floor 2400), at stone ${seen.puffsAtStone} (22), at ice ${seen.puffsAtIce} (55), dew ${seen.dew} (18), frost ${seen.frost} (27)`),
    };
  })(),
  {
    // Sinking is a density ORDER, so this drops one of everything onto a pond under an oil
    // film: sand, soil, stone, seed and unlit rocket powder should all reach the bed, and
    // pollen — light on purpose — should not. Every swap is compared byte for byte, and the
    // expectations below fail the scenario if the grains stop reaching the bottom.
    name: "a handful of everything dropped through an oil-slicked pond",
    w: 40, h: 28, seed: 4121, ticks: 500,
    paint(p) {
      for (let y = 15; y <= 24; y++) for (let x = 4; x <= 35; x++) p(x, y, 1, M.Water);
      for (let x = 4; x <= 35; x++) p(x, 13, 1, M.Oil);
      Object.values(DROPPED).forEach((kind, i) => p(7 + i * 5, 6, 1, kind));
      for (let x = 0; x < 40; x++) p(x, 25, 1, M.Wall);
      for (let y = 4; y < 25; y++) { p(1, y, 1, M.Wall); p(38, y, 1, M.Wall); }
    },
    observe(seen, cells, w, h) {
      // A grain has SUNK once any liquid sits above it in its own column.
      const sunk = {};
      for (let i = 0; i < w * h; i++) {
        const kind = cells[i * STRIDE];
        const x = i % w;
        for (let y = Math.floor(i / w) - 1; y >= 0; y--) {
          const above = cells[(y * w + x) * STRIDE];
          if (above === M.Water || above === M.Oil) { sunk[kind] = (sunk[kind] ?? 0) + 1; break; }
          if (above === M.Wall) break;
        }
      }
      for (const [name, kind] of Object.entries(DROPPED)) {
        if (kind === M.Pollen) continue;
        seen[name] = Math.max(seen[name] ?? 0, sunk[kind] ?? 0);
      }
      // Pollen is judged by how DEEP it gets, not by what lies above it: grains sinking push
      // water up, and that water can slop over a mote floating on the surface without the
      // mote moving at all. Sinking would carry it past the pond's first rows to the bed.
      for (let i = 0; i < w * h; i++) {
        if (cells[i * STRIDE] === M.Pollen) seen.pollenDeepestRow = Math.max(seen.pollenDeepestRow ?? 0, Math.floor(i / w));
      }
    },
    expect(seen) {
      for (const name of ["sand", "soil", "stone", "seed", "rocket"]) {
        if ((seen[name] ?? 0) < 3) return `${name} never sank below the pond's surface (${seen[name] ?? 0} cells)`;
      }
      // The oil film sits on rows 12-14 and the water starts at row 15.
      if ((seen.pollenDeepestRow ?? 0) > 15) return `pollen reached row ${seen.pollenDeepestRow} of the pond — it is meant to float, not sink`;
      return null;
    },
  },
  {
    // The construction guard, as a matched pair. Left of the divider, an open lake; right
    // of it, the same sand bed sealed under a painted stone LID with water on the lid. Review
    // found the lidded bed compacting (88-124 cells) because the scan counted any stone as
    // deposit. The lake half is what keeps this non-vacuous: if it stops compacting, the
    // rule is not running at all and a clean lid proves nothing.
    name: "a stone lid keeps the lake off the sand sealed under it",
    w: 40, h: 26, seed: 4117, ticks: 260,
    slowSteps: [{ at: 200, count: 24 }],
    paint(p) {
      // Target first, masonry last. The lid is painted after the sand and the water after
      // the lid, so each spill lands on the layer below and the walls win at the end.
      for (let y = 18; y <= 23; y++) for (let x = 3; x <= 36; x++) p(x, y, 1, M.Sand);
      for (let y = 15; y <= 17; y++) for (let x = 21; x <= 36; x++) p(x, y, 1, M.Stone);
      for (let y = 13; y <= 17; y++) for (let x = 3; x <= 18; x++) p(x, y, 1, M.Water);
      for (let y = 11; y <= 13; y++) for (let x = 21; x <= 36; x++) p(x, y, 1, M.Water);
      for (let x = 0; x < 40; x++) p(x, 24, 1, M.Wall);
      for (let y = 8; y < 24; y++) { p(1, y, 1, M.Wall); p(38, y, 1, M.Wall); p(20, y, 1, M.Wall); }
    },
    observe(seen, cells, w, h, tick) {
      let lakeBedded = 0, lidBedded = 0, lidSand = 0, lidStone = 0, lidWater = 0;
      for (let i = 0; i < w * h; i++) {
        const x = i % w;
        const kind = cells[i * STRIDE];
        const flags = cells[i * STRIDE + 6] | (cells[i * STRIDE + 7] << 8);
        const bedded = kind === M.Stone && flags & CELL_FLAG.Bedded;
        if (x < 20) { if (bedded) lakeBedded++; continue; }
        if (bedded) lidBedded++;
        else if (kind === M.Sand) lidSand++;
        else if (kind === M.Stone) lidStone++;
        else if (kind === M.Water) lidWater++;
      }
      // observe runs BEFORE the slow steps taken at the end of the same tick.
      if (tick === 200 && seen.lidSandBefore === undefined) {
        seen.lidSandBefore = lidSand;
        seen.lidStoneBefore = lidStone;
        seen.lidWaterBefore = lidWater;
      }
      seen.lakeBedded = lakeBedded;
      seen.lidBedded = lidBedded;
      seen.lidSandAfter = lidSand;
    },
    expect(seen) {
      if ((seen.lidSandBefore ?? 0) < 40) return `only ${seen.lidSandBefore ?? 0} sand cells under the lid — nothing to protect`;
      if ((seen.lidStoneBefore ?? 0) < 20) return `only ${seen.lidStoneBefore ?? 0} lid cells — the sand is not sealed`;
      if ((seen.lidWaterBefore ?? 0) < 20) return `only ${seen.lidWaterBefore ?? 0} water cells on the lid — nothing is testing it`;
      if ((seen.lakeBedded ?? 0) < 30) return `the open lake compacted only ${seen.lakeBedded ?? 0} cells — the rule is not running, so a clean lid proves nothing`;
      if ((seen.lidBedded ?? 0) !== 0) return `${seen.lidBedded} cells of sand sealed under a stone lid turned to sandstone`;
      if (seen.lidSandAfter !== seen.lidSandBefore) return `the lidded bed changed: ${seen.lidSandBefore} sand before, ${seen.lidSandAfter} after`;
      return null;
    },
  },
  {
    // An ember dries wet fuel before lighting it, as a flame does. A log with water poured on
    // it and a flame at each end: the flames light the ends, the burn travels through the log
    // as ember, and the ember reaches the wet skin under the pool. The witness is wood that was
    // wet last tick and is scorched and dry now with no flame beside it, so an ember dried it:
    // a flame dries what it touches, and smoke soots only dry wood.
    name: "a burning log dries its wet skin before it catches",
    w: 30, h: 26, seed: 8181, ticks: 240,
    paint(p) {
      p(15, 20, 6, M.Wood);
      p(15, 13, 4, M.Water);
      for (let x = 1; x < 30; x += 3) p(x, 22, 1, M.Wall);
      p(22, 20, 1, M.Fire);
      p(8, 20, 1, M.Fire);
    },
    observe(seen, cells, w, h) {
      const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : cells[(y * w + x) * STRIDE]);
      const flags = (i) => cells[i * STRIDE + 6] | (cells[i * STRIDE + 7] << 8);
      const wetBefore = seen.wetBefore ?? new Set();
      const flameBefore = seen.flameBefore ?? new Set();
      const wetNow = new Set();
      const flameNow = new Set();
      for (let i = 0; i < w * h; i++) if (cells[i * STRIDE] === M.Fire) flameNow.add(i);
      seen.emberDried ??= 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (at(x, y) !== M.Wood) continue;
        const f = flags(i);
        if (f & CELL_FLAG.Wet) { wetNow.add(i); continue; }
        if (!(f & CELL_FLAG.Scorched) || !wetBefore.has(i)) continue;
        let flame = false;
        // A flame beside it this tick or last: the drying happened between the two.
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const j = (y + dy) * w + x + dx;
          if (at(x + dx, y + dy) === M.Fire || (at(x + dx, y + dy) !== -1 && flameBefore.has(j))) flame = true;
        }
        if (!flame) seen.emberDried++;
      }
      // Kept off the printed record: only the count is worth reading.
      Object.defineProperty(seen, "wetBefore", { value: wetNow, writable: true, enumerable: false, configurable: true });
      Object.defineProperty(seen, "flameBefore", { value: flameNow, writable: true, enumerable: false, configurable: true });
    },
    expect: (seen) => (seen.emberDried >= EMBER_DRY_FLOOR ? null : `embers dried ${seen.emberDried} wet wood cells (floor ${EMBER_DRY_FLOOR})`),
  },
  {
    // A burnt log smoulders in glowing cracks. A painted log lit with a dab of flame: 15 s in,
    // the plain ember has gone dark (it was dark at 7 s before cracks) and only cells on a crack
    // (`ember_crack`) still glow; by 35 s the cracks have gone dark too.
    name: "a burnt log glows in cracks, then goes dark",
    w: 48, h: 32, seed: 4242, ticks: 700,
    paint(p) {
      for (let x = 6; x < 42; x++) p(x, 30, 0, M.Wall);
      for (let y = 22; y < 28; y++) for (let x = 12; x < 36; x++) p(x, y, 0, M.Wood);
      p(24, 20, 2, M.Fire);
    },
    observe(seen, cells, w, h) {
      seen.t = (seen.t ?? 0) + 1;
      if (seen.t !== 300 && seen.t !== 700) return;
      const crack = (x, y) => (y + ((Math.imul(x >> 2, 374761393) >>> 0) % 3)) % 3 === 0;
      let on = 0, off = 0;
      for (let i = 0; i < w * h; i++) {
        if (cells[i * STRIDE] !== M.Ember || cells[i * STRIDE + 4] + cells[i * STRIDE + 5] * 256 < 60) continue;
        if (crack(i % w, Math.floor(i / w))) on++; else off++;
      }
      if (seen.t === 300) { seen.cracksAt15s = on; seen.offCrackAt15s = off; } else seen.glowingAt35s = on + off;
    },
    expect: (seen) =>
      seen.cracksAt15s < 20 ? `only ${seen.cracksAt15s} crack cells glow at 15 s`
        : seen.offCrackAt15s ? `${seen.offCrackAt15s} cells off the cracks still glow at 15 s`
        : seen.glowingAt35s ? `${seen.glowingAt35s} cells still glow at 35 s` : null,
  },
  {
    // A bloom stands on its stalk, and a petal hangs from its crown. Two heads built cell by
    // cell, each crown on a stalk: a full cornflower whose stalk has a gap cut in it, and a
    // lavender spike whose stalk is whole. The cut head must come down and no crown in it may
    // stay rooted; the whole one must not move a cell. Offsets are BLOOM_SHAPES 0 and 5.
    name: "a cut stalk's bloom comes down and a whole one stands",
    w: 30, h: 20, seed: 6262, ticks: 60,
    cells(w, h) {
      const bytes = new Uint8Array(w * h * STRIDE);
      const put = (x, y, kind, variant = 0, energy = 0, flags = 0) => {
        const o = (y * w + x) * STRIDE;
        bytes[o] = kind; bytes[o + 1] = variant; bytes[o + 2] = 30;
        bytes[o + 4] = energy & 255; bytes[o + 5] = energy >> 8; bytes[o + 6] = flags & 255; bytes[o + 7] = flags >> 8;
      };
      for (let x = 0; x < w; x++) { put(x, 18, M.Wall); put(x, 19, M.Wall); }
      for (const [cx, variant, cut] of [[8, 0, true], [21, 5, false]]) {
        for (let y = 13; y <= 17; y++) if (!(cut && y === 15)) put(cx, y, M.Stem, variant, 20);
        put(cx, 12, M.Flower, variant, 0, CELL_FLAG.Rooted);
        for (const [dx, dy] of CUT_BLOOM_SHAPES[variant]) put(cx + dx, 12 + dy, M.Flower, variant, 60);
      }
      return bytes;
    },
    paint() {},
    observe(seen, cells, w, h, tick) {
      const kind = (x, y) => cells[(y * w + x) * STRIDE];
      const isFlower = (i) => cells[i * STRIDE] === M.Flower;
      const before = seen.flowersBefore;
      const now = new Set();
      for (let i = 0; i < w * h; i++) if (isFlower(i)) now.add(i);
      seen.dropped ??= 0;
      if (before) {
        for (const i of now) {
          if (i < w || before.has(i) || !before.has(i - w)) continue;
          let top = i - w;
          while (top >= w && before.has(top - w)) top -= w;
          if (!now.has(top)) seen.dropped++;
        }
      }
      Object.defineProperty(seen, "flowersBefore", { value: now, writable: true, enumerable: false, configurable: true });
      const lavender = [...now].filter((i) => i % w >= 17).sort().join();
      if (tick === 0) Object.defineProperty(seen, "lavenderAtStart", { value: lavender, enumerable: false });
      seen.lavenderMoved = lavender !== seen.lavenderAtStart;
      seen.cutHeadRooted = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < 15; x++) {
        const o = (y * w + x) * STRIDE;
        if (kind(x, y) === M.Flower && (cells[o + 6] | (cells[o + 7] << 8)) & CELL_FLAG.Rooted) seen.cutHeadRooted++;
      }
    },
    expect(seen) {
      if (seen.dropped < BLOOM_DROP_FLOOR) return `only ${seen.dropped} bloom cells were seen dropping (floor ${BLOOM_DROP_FLOOR})`;
      if (seen.cutHeadRooted) return "the cut cornflower still has a rooted crown, so it never lost its footing";
      if (seen.lavenderMoved) return "the lavender on its whole stalk moved";
      return null;
    },
  },
  {
    // The tulip and bluebell reshapes (`docs/decisions/0011-flowers.md`): a rooted crown of
    // each, on its stalk, opens its whole new head. The heads are written out here on purpose,
    // so retuning either shape has to come through this scenario too; every other bloom
    // scenario stays blind to which shape a species has.
    name: "a tulip opens a cup and a bluebell nods",
    w: 34, h: 20, seed: 4646, ticks: 1200,
    cells(w, h) {
      const bytes = new Uint8Array(w * h * STRIDE);
      const put = (x, y, kind, variant = 0, energy = 0, flags = 0, age = 30) => {
        const o = (y * w + x) * STRIDE;
        bytes[o] = kind; bytes[o + 1] = variant; bytes[o + 2] = age;
        bytes[o + 4] = energy & 255; bytes[o + 5] = energy >> 8; bytes[o + 6] = flags & 255; bytes[o + 7] = flags >> 8;
      };
      for (let x = 0; x < w; x++) { put(x, 18, M.Wall); put(x, 19, M.Wall); }
      for (const [cx, variant] of RESHAPED_HEADS) {
        for (let y = 13; y <= 17; y++) put(cx, y, M.Stem, variant, 20);
        put(cx, 12, M.Flower, variant, 200, CELL_FLAG.Rooted, 20);
      }
      return bytes;
    },
    paint() {},
    observe(seen, cells, w) {
      for (const [cx, variant, shape] of RESHAPED_HEADS) {
        const at = (x, y) => (y * w + x) * STRIDE;
        const open = shape.filter(([dx, dy]) => cells[at(cx + dx, 12 + dy)] === M.Flower && cells[at(cx + dx, 12 + dy) + 1] === variant).length;
        seen[`open${variant}`] = Math.max(seen[`open${variant}`] ?? 0, open);
        // A petal of this plant anywhere its new shape has none.
        for (let y = 2; y <= 16; y++) for (let x = cx - 6; x <= cx + 6; x++) {
          if (cells[at(x, y)] !== M.Flower || cells[at(x, y) + 1] !== variant || (x === cx && y === 12)) continue;
          if (!shape.some(([dx, dy]) => cx + dx === x && 12 + dy === y)) seen.stray = `${x - cx},${y - 12} on variant ${variant}`;
        }
      }
    },
    expect(seen) {
      // One short is the pollen wedge `a_bud_opens_into_a_petal_crown` documents.
      for (const [, variant, shape] of RESHAPED_HEADS) {
        if ((seen[`open${variant}`] ?? 0) < shape.length - 1) return `variant ${variant} opened ${seen[`open${variant}`] ?? 0} of its ${shape.length} cells`;
      }
      if (seen.stray) return `a petal opened off the new shape, at ${seen.stray}`;
      return null;
    },
  },
  {
    // Neighbouring heads take turns (`docs/decisions/0024-big-heads.md`): two crowns on stalks
    // seven apart, inside each other's reach. One opens; the other waits with its whole budget
    // and no pollen, and opens once the first has shed. Byte parity alone would pass if neither
    // engine waited at all, so the scene asserts the turn: never both open, and the second does
    // open.
    name: "neighbouring heads take turns to open",
    w: 40, h: 24, seed: 5151, ticks: 6000,
    cells(w, h) {
      const bytes = new Uint8Array(w * h * STRIDE);
      const put = (x, y, kind, variant = 0, energy = 0, flags = 0, age = 30) => {
        const o = (y * w + x) * STRIDE;
        bytes[o] = kind; bytes[o + 1] = variant; bytes[o + 2] = age;
        bytes[o + 4] = energy & 255; bytes[o + 5] = energy >> 8; bytes[o + 6] = flags & 255; bytes[o + 7] = flags >> 8;
      };
      for (let x = 0; x < w; x++) { put(x, 22, M.Wall); put(x, 23, M.Wall); }
      for (const [cx, variant] of TURN_CROWNS) {
        for (let y = 14; y <= 21; y++) put(cx, y, M.Stem, variant, 20);
        put(cx, 13, M.Flower, variant, 250, CELL_FLAG.Rooted, 20);
      }
      return bytes;
    },
    paint() {},
    observe(seen, cells, w) {
      const at = (x, y) => (y * w + x) * STRIDE;
      // A dry seed head is not an open one.
      const petal = (o) => cells[o] === M.Flower && !(cells[o + 6] & CELL_FLAG.Bedded);
      const open = TURN_CROWNS.map(([cx]) => [[0, -1], [-1, 0], [1, 0]].some(([dx, dy]) => petal(at(cx + dx, 13 + dy))));
      if (open[0] && open[1]) seen.bothOpen = (seen.bothOpen ?? 0) + 1;
      if (seen.first === undefined && (open[0] || open[1])) seen.first = open[0] ? 0 : 1;
      if (seen.first !== undefined && open[1 - seen.first]) seen.secondOpened = true;
      if (seen.first !== undefined && !seen.secondOpened) {
        const [cx] = TURN_CROWNS[1 - seen.first];
        seen.waitingEnergy = Math.min(seen.waitingEnergy ?? 255, cells[at(cx, 13) + 4] | (cells[at(cx, 13) + 5] << 8));
      }
    },
    expect(seen) {
      if (seen.first === undefined) return "neither head opened";
      if (seen.bothOpen) return `both heads were open together on ${seen.bothOpen} ticks`;
      if ((seen.waitingEnergy ?? 0) < 250) return `the waiting bud spent its budget down to ${seen.waitingEnergy}`;
      if (!seen.secondOpened) return "the waiting bud never opened after its neighbour shed";
      return null;
    },
  },
  {
    // A neighbour's petal touching a bud does not open it: a poppy beside a moonlit sunflower
    // bud on a stalk three taller. Read as the bud's own, the poppy's petal would make the bud
    // look open: the poppy would stall half-open and the bud drain without opening.
    name: "a neighbour's petal touching a bud does not open it",
    w: 40, h: 24, seed: 2, ticks: 8000,
    cells(w, h) {
      const bytes = new Uint8Array(w * h * STRIDE);
      const put = (x, y, kind, variant = 0, energy = 0, flags = 0, age = 30) => {
        const o = (y * w + x) * STRIDE;
        bytes[o] = kind; bytes[o + 1] = variant; bytes[o + 2] = age;
        bytes[o + 4] = energy & 255; bytes[o + 5] = energy >> 8; bytes[o + 6] = flags & 255; bytes[o + 7] = flags >> 8;
      };
      for (let x = 0; x < w; x++) { put(x, 22, M.Wall); put(x, 23, M.Wall); }
      for (const [cx, cy, variant, flags] of TOUCHING_CROWNS) {
        for (let y = cy + 1; y <= 21; y++) put(cx, y, M.Stem, variant, 20);
        put(cx, cy, M.Flower, variant, 250, CELL_FLAG.Rooted | flags, 20);
      }
      return bytes;
    },
    paint() {},
    observe(seen, cells, w) {
      for (const [cx, cy, variant, , shape] of TOUCHING_CROWNS) {
        const open = shape.filter(([dx, dy]) => cells[((cy + dy) * w + cx + dx) * STRIDE] === M.Flower && cells[((cy + dy) * w + cx + dx) * STRIDE + 1] === variant).length;
        seen[`peak${variant}`] = Math.max(seen[`peak${variant}`] ?? 0, open);
      }
    },
    expect(seen) {
      for (const [, , variant, , shape] of TOUCHING_CROWNS) {
        if ((seen[`peak${variant}`] ?? 0) < shape.length - 1) return `variant ${variant} opened only ${seen[`peak${variant}`] ?? 0} of ${shape.length}`;
      }
      return null;
    },
  },
  {
    // A dab of meteors at the app's own density, falling the height of the board through its own
    // sparks: rocks hang over a spark or another rock and follow, and none is erased on the way.
    name: "a dab of meteors comes down as a shower",
    w: 48, h: 110, seed: 71, ticks: 220,
    paint(p) {
      for (let x = 0; x < 48; x += 2) p(x, 107, 1, M.Wall);
      p(24, 10, 4, M.Meteor, 55);
    },
    observe(seen, cells, w, h) {
      seen.painted ??= 0; seen.hung ??= 0; seen.landed ??= 0; seen.erased ??= 0;
      const rocks = (c) => { let n = 0; for (let i = 0; i < w * h; i++) if (c[i * STRIDE] === M.Meteor) n++; return n; };
      const now = rocks(cells);
      if (seen.was) {
        let ended = 0;
        for (let i = 0; i < w * h; i++) {
          const o = i * STRIDE;
          if (seen.was[o] !== M.Meteor) continue;
          const age = cells[o + 2] | (cells[o + 3] << 8);
          if (age === 0 && (cells[o] === M.Stone || cells[o] === M.Stardust)) { ended++; if (i / w >= 100) seen.landed++; }
          // It held its place: no rock above it could have moved in after it left.
          else if (cells[o] === M.Meteor && ![i - w - 1, i - w, i - w + 1].some((q) => q >= 0 && seen.was[q * STRIDE] === M.Meteor)
            && [M.Spark, M.Meteor].includes(cells[(i + w) * STRIDE])) seen.hung++;
        }
        seen.erased += seen.count - ended - now;
      } else seen.painted = now;
      Object.defineProperty(seen, "was", { value: cells.slice(), configurable: true });
      seen.count = now;
    },
    expect(seen) {
      if (seen.erased) return `${seen.erased} rocks were erased in the air`;
      if (seen.count) return `${seen.count} rocks never came down`;
      if (seen.hung < 5) return `only ${seen.hung} rocks ever hung over a spark or a rock`;
      return seen.landed * 2 > seen.painted ? null : `only ${seen.landed} of ${seen.painted} rocks reached the ground`;
    },
  },
  {
    // A meteor falls past a fuse laid on a ledge two cells from its path. Its trail fans: each
    // spark is thrown down, down-left or down-right by a roll both engines must take in step,
    // and on this seed one reaches the fuse and lights it, far above where the meteor lands.
    name: "a meteor's fanned trail lights a fuse it passes",
    w: 48, h: 96, seed: 5003, ticks: 120,
    paint(p) {
      for (let x = 23; x <= 38; x++) p(x, 60, 1, M.Rocket);
      for (let x = 22; x <= 40; x++) p(x, 62, 0, M.Wall);
      for (let x = 1; x < 48; x += 3) p(x, 92, 1, M.Wall);
      p(19, 8, 0, M.Meteor);
    },
    observe(seen, cells, w, h) {
      seen.trailDirs ??= {};
      seen.fuseLit ??= 0;
      for (let i = 0; i < w * h; i++) {
        const o = i * STRIDE;
        const age = cells[o + 2] | (cells[o + 3] << 8), energy = cells[o + 4] | (cells[o + 5] << 8);
        if (cells[o] === M.Spark && age === 0 && energy === 90) seen.trailDirs[cells[o + 1]] = (seen.trailDirs[cells[o + 1]] ?? 0) + 1;
        if (cells[o] === M.Rocket && energy > 0 && Math.floor(i / w) <= 61 && i % w >= 22) seen.fuseLit++;
      }
    },
    expect(seen) {
      const dirs = Object.keys(seen.trailDirs).map(Number).sort();
      if (dirs.join() !== "3,4,5") return `trail sparks flew in directions ${dirs.join()}, not down and to both sides`;
      return seen.fuseLit ? null : "no grain of the fuse on the ledge was lit";
    },
  },
  {
    // Fireworks burst under a ceiling beside an oil slick on a pond, their flame far from the
    // oil. Only their sparks can reach it, so any fire on the pond is a spark lighting oil.
    name: "fireworks raining sparks on a slick set it alight",
    w: 64, h: 64, seed: 5, ticks: 80,
    paint(p) {
      for (let x = 4; x <= 60; x++) p(x, 41, 0, M.Wall);
      for (let y = 51; y <= 60; y++) { p(26, y, 0, M.Wall); p(60, y, 0, M.Wall); }
      for (let x = 28; x <= 58; x++) for (let y = 55; y <= 59; y++) p(x, y, 0, M.Water);
      for (let x = 28; x <= 58; x++) p(x, 52, 0, M.Oil);
      for (let x = 1; x < 64; x += 3) p(x, 60, 1, M.Wall);
      p(17, 56, 3, M.Rocket);
      p(17, 54, 0, M.Fire);
    },
    observe(seen, cells, w) {
      seen.pondFire ??= 0;
      for (let i = 0; i < cells.length / STRIDE; i++) {
        if (cells[i * STRIDE] === M.Fire && i % w >= 27 && Math.floor(i / w) >= 49) seen.pondFire++;
      }
    },
    expect: (seen) => (seen.pondFire >= 20 ? null : `only ${seen.pondFire} fire cell-ticks on the slick (floor 20)`),
  },
  {
    // Stardust dropped on a slick on a pond leaves a sheen that spreads through it; a flame at
    // one end then burns it as a firework, cosmic fire throwing sparks, with no rocket in the
    // scene to make any.
    name: "stardust sheens a slick and it burns like a firework",
    w: 64, h: 50, seed: 7, ticks: 340,
    paint(p) {
      for (let y = 32; y <= 46; y++) { p(6, y, 0, M.Wall); p(58, y, 0, M.Wall); }
      for (let x = 8; x <= 56; x++) for (let y = 41; y <= 45; y++) p(x, y, 0, M.Water);
      for (let x = 8; x <= 56; x++) p(x, 38, 0, M.Oil);
      for (let x = 1; x < 64; x += 3) p(x, 46, 1, M.Wall);
      for (const x of [16, 28, 40, 50]) p(x, 26, 1, M.Stardust);
    },
    act(p, t) { if (t >= 300 && t <= 303) p(9, 35, 0, M.Fire); },
    observe(seen, cells) {
      let sheen = 0;
      seen.cosmicFire ??= 0;
      seen.sparks ??= 0;
      for (let o = 0; o < cells.length; o += STRIDE) {
        const cosmic = (cells[o + 6] | (cells[o + 7] << 8)) & CELL_FLAG.Cosmic;
        if (cells[o] === M.Oil && cosmic) sheen++;
        if (cells[o] === M.Fire && cosmic) seen.cosmicFire++;
        if (cells[o] === M.Spark) seen.sparks++;
      }
      seen.sheenPeak = Math.max(seen.sheenPeak ?? 0, sheen);
    },
    expect(seen) {
      if (seen.sheenPeak < 100) return `only ${seen.sheenPeak} sheened oil cells at the peak (floor 100)`;
      if (!seen.cosmicFire) return "the sheened slick never burned with a cosmic flame";
      return seen.sparks ? null : "the burning sheen threw no sparks";
    },
  },
  {
    // A garden grown from seed, a small dab of meteors on the stone path through it, then a shower on the
    // garden itself: petals and pollen shake loose, ride the gust away from the rock on both sides, and come
    // down. A wall two cells thick, footed on the floor because a shower digs, shelters the last bed, which must
    // lose nothing; and rocks fall on through the pollen.
    name: "a landing shakes petals and pollen loose and blows them away",
    w: 150, h: 84, seed: 83, ticks: 1820,
    paint(p) {
      for (let x = 0; x < 150; x += 2) { p(x, 81, 1, M.Wall); for (const y of [71, 74, 77]) p(x, y, 1, x > 64 && x < 86 ? M.Stone : M.Soil); }
      for (const x of [16, 30, 44, 57, 93, 106, 128]) p(x, 68, 0, M.Seed);
      for (let y = 30; y <= 80; y += 2) for (const x of [116, 118]) p(x, y, 1, M.Wall);
    },
    act(p, t) {
      if (t === 20 || t === 200) for (const x of [16, 30, 44, 57, 93, 106, 128]) p(x, 63, 1, M.Water, 60);
      if (t === 1500) p(75, 8, 1, M.Meteor);
      if (t === 1660) p(100, 8, 4, M.Meteor, 55);
      // Into the pollen the shower before it threw up.
      if (t === 1690) p(96, 8, 4, M.Meteor, 55);
    },
    observe(seen, cells, w) {
      seen.petals ??= [0, 0]; seen.pollen ??= [0, 0]; seen.risen ??= 0; seen.blown ??= 0; seen.burnt ??= 0;
      let riding = 0;
      // A mote gone from under a rock that held its place: the rock burnt it up.
      if (seen.was) for (let o = w * STRIDE; o < cells.length; o += STRIDE) {
        const over = o - w * STRIDE;
        if (seen.was[o] === M.Pollen && !cells[o] && seen.was[over] === M.Meteor && cells[over] === M.Meteor) seen.burnt++;
      }
      Object.defineProperty(seen, "was", { value: cells.slice(), configurable: true });
      for (let o = 0; o < cells.length; o += STRIDE) {
        if (cells[o] !== M.Pollen || !(cells[o + 6] & CELL_FLAG.Windborne)) continue;
        const age = cells[o + 2] | (cells[o + 3] << 8), east = cells[o + 6] & CELL_FLAG.DriftEast ? 1 : 0, petal = cells[o + 6] & CELL_FLAG.Rooted;
        riding++;
        // A mote made this tick reads age 0.
        if (age === 0) (petal ? seen.petals : seen.pollen)[east]++;
        if (!petal && age === 20) seen.risen++;
        if (!petal && age === 60) seen.blown++;
        if ((o / STRIDE) % w > 119) seen.past = true;
      }
      seen.most = Math.max(seen.most ?? 0, riding);
    },
    expect(seen) {
      if (Math.min(...seen.petals) < 5) return `petals shaken loose west and east: ${seen.petals.join(" and ")} (floor 5 each)`;
      if (Math.min(...seen.pollen) < 10) return `pollen shaken loose west and east: ${seen.pollen.join(" and ")} (floor 10 each)`;
      if (seen.risen < 20 || seen.blown < 20) return `only ${seen.risen} motes rose and ${seen.blown} blew on (floor 20 each)`;
      if (seen.past) return "the wall did not shelter the bed behind it";
      if (seen.burnt < 2) return `only ${seen.burnt} motes burnt up under a falling rock (floor 2)`;
      return seen.most >= 40 ? null : `only ${seen.most} rode the gust at once (floor 40)`;
    },
  },
  {
    // A beach that ends in a cliff. A small dab, then showers on the same spot, on the cliff's edge, and on an old
    // stone path, which shelters its sand; and one more into the sand the shower before it still has in the air.
    name: "a landing on sand throws it up and digs a dent",
    w: 150, h: 84, seed: 91, ticks: 900,
    paint(p) {
      for (let x = 0; x < 150; x += 2) p(x, 82, 1, M.Wall);
      for (let y = 48; y <= 80; y += 2) for (let x = 0; x <= 108; x += 2) p(x, y, 1, M.Wall);
      for (let y = 36; y <= 46; y++) for (let x = 0; x <= 106; x++) p(x, y, 0, M.Sand);
      for (let x = 2; x <= 22; x++) p(x, 35, 0, M.Stone);
    },
    act(p, t) {
      if (t === 260) p(48, 8, 1, M.Meteor);
      if (t === 380) p(48, 8, 4, M.Meteor, 55);
      if (t === 392) p(48, 8, 4, M.Meteor, 55);
      if (t === 560) p(97, 8, 4, M.Meteor, 55);
      if (t === 700) p(12, 8, 1, M.Meteor);
    },
    observe(seen, cells, w, h, tick) {
      seen.thrown ??= [0, 0]; seen.hops ??= 0; seen.over ??= 0; seen.path ??= 0; seen.glass ??= 0;
      let air = 0, sand = 0;
      for (let o = 0; o < cells.length; o += STRIDE) {
        if (cells[o] === M.Glass) { sand++; seen.glass++; }
        if (cells[o] !== M.Sand) continue;
        sand++;
        if (!(cells[o + 6] & SAND_THROWN)) continue;
        const age = cells[o + 2] | (cells[o + 3] << 8), x = (o / STRIDE) % w;
        air++;
        if (age === 8) seen.thrown[cells[o + 6] & CELL_FLAG.DriftEast ? 1 : 0]++;
        if (age === 112) seen.hops++;
        if (x > 112) seen.over++;
        if (tick > 700 && x < 24) seen.path++;
      }
      seen.most = Math.max(seen.most ?? 0, air);
      if (tick === 259) seen.had = sand;
      if (tick === 370) seen.dabKept = sand;
      if (tick === 370) for (let x = 44; x <= 52; x++) for (let y = 30; y < 48; y++) if ([M.Sand, M.Glass].includes(cells[(y * w + x) * STRIDE])) { seen.dent = Math.max(seen.dent ?? 0, y - 36); break; }
      seen.kept = sand;
    },
    expect(seen) {
      if (Math.min(...seen.thrown) < 20) return `sand thrown west and east: ${seen.thrown.join(" and ")} (floor 20 each)`;
      if (seen.hops < 20) return `only ${seen.hops} grains hopped on (floor 20)`;
      if (!seen.over) return "none went over the cliff";
      if (seen.path) return "the stone path did not shelter the sand under it";
      if (!seen.glass) return "the heat fused none of it";
      if (!(seen.dent >= 1)) return `the small dab left a dent ${seen.dent} deep (floor 1)`;
      if (seen.dabKept !== seen.had) return `the small dab left ${seen.dabKept} grains of ${seen.had}`;
      if (Math.abs(seen.kept - seen.had) > 12) return `${seen.kept} grains left of ${seen.had}`;
      return seen.most >= 40 ? null : `only ${seen.most} in the air at once (floor 40)`;
    },
  },
  {
    // A sheet of ice between a pond and a cliff. A small dab, then showers on the same spot, one of them into the
    // splinters of the other; on the cliff's edge; on an old stone path, which shelters its ice; and on a thin
    // ragged sheet below the cliff, where the long cracks have to turn back up.
    name: "a landing on ice cracks it and sends splinters skating",
    w: 150, h: 84, seed: 92, ticks: 1000,
    paint(p) {
      for (let x = 0; x < 150; x += 2) p(x, 82, 1, M.Wall);
      for (let y = 48; y <= 80; y += 2) for (let x = 0; x <= 108; x += 2) p(x, y, 1, M.Wall);
      for (let y = 34; y <= 46; y += 2) { p(1, y, 1, M.Wall); p(29, y, 1, M.Wall); }
      for (let y = 38; y <= 46; y++) for (let x = 3; x <= 27; x++) p(x, y, 0, M.Water);
      for (let y = 34; y <= 46; y++) for (let x = 31; x <= 106; x++) p(x, y, 0, M.Ice);
      for (let x = 112; x < 150; x++) for (let y = x % 2 ? 65 : 64; y <= 68; y++) p(x, y, 0, M.Ice);
    },
    act(p, t) {
      if (t === 60) p(60, 8, 1, M.Meteor);
      if (t === 260) p(50, 8, 4, M.Meteor, 55);
      if (t === 272) p(50, 8, 4, M.Meteor, 55);
      if (t === 340 || t === 400) p(t === 340 ? 124 : 138, 48, 0, M.Meteor);
      if (t === 440) p(97, 8, 4, M.Meteor, 55);
      if (t === 560) for (let x = 60; x <= 84; x++) for (let y = 30; y <= 32; y++) p(x, y, 0, M.Stone);
      if (t === 860) p(72, 8, 1, M.Meteor);
    },
    observe(seen, cells, w, h, tick) {
      seen.skated ??= [0, 0]; seen.over ??= 0; seen.melted ??= 0; seen.path ??= 0;
      const prev = seen.prev;
      let ice = 0, loose = 0, cracks = 0;
      for (let o = 0; o < cells.length; o += STRIDE) {
        const x = (o / STRIDE) % w;
        if (cells[o] === M.Water && prev?.[o] === M.Ice && prev[o + 6] & ICE_SPLINTER && x < 30) seen.melted++;
        if (cells[o] !== M.Ice) continue;
        ice++;
        const age = cells[o + 2] | (cells[o + 3] << 8);
        if (cells[o + 6] & ICE_CRACKED && age >= 1000) cracks++;
        if (tick > 860 && x >= 62 && x <= 82 && cells[o + 6] & (ICE_CRACKED | ICE_SPLINTER)) seen.path++;
        if (!(cells[o + 6] & ICE_SPLINTER)) continue;
        loose++;
        if (prev && prev[o] === 0) seen.skated[cells[o + 6] & CELL_FLAG.DriftEast ? 1 : 0]++;
        if (x > 112) seen.over++;
      }
      seen.most = Math.max(seen.most ?? 0, loose);
      seen.cracks = Math.max(seen.cracks ?? 0, cracks);
      if (tick === 59) seen.had = ice;
      if (tick === 250) { seen.dabKept = ice; seen.healed = cracks === 0; }
      seen.prev = cells.slice();
    },
    expect(seen) {
      delete seen.prev;
      if (seen.cracks < 60) return `only ${seen.cracks} cells of crack at once (floor 60)`;
      if (!seen.healed) return "the first star never healed";
      if (Math.min(...seen.skated) < 200) return `cells skated west and east: ${seen.skated.join(" and ")} (floor 200 each)`;
      if (!seen.over) return "none went over the cliff";
      if (!seen.melted) return "none reached the pond and melted";
      if (seen.path) return "the stone path did not shelter the ice under it";
      if (seen.dabKept < seen.had - 6) return `the small dab left ${seen.dabKept} cells of ice of ${seen.had}`;
      return seen.most >= 60 ? null : `only ${seen.most} splinters at once (floor 60)`;
    },
  },
  {
    // A pond between soil banks and one of moonwater under a plank, with a cup too narrow for a splash in the wall
    // between them. A small dab in the pond and in the cup, a shower, a second into the first one's jet, showers on
    // the bank, the violet pond and the board's edge, and a rocket whose sparks fall through it all. The last one
    // comes down with a wellspring on the board, whose pond is not kept from misting.
    name: "a landing in a pond throws a crown, a jet and a ring",
    w: 170, h: 90, seed: 93, ticks: 1100,
    paint(p) {
      const block = (kind, x0, x1, y0, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) p(x, y, 0, kind); };
      block(M.Wall, 0, 169, 86, 89);
      block(M.Water, 0, 14, 64, 85);
      block(M.Soil, 15, 24, 62, 85);
      block(M.Water, 25, 94, 64, 85);
      block(M.Soil, 95, 100, 62, 85);
      block(M.Wall, 101, 118, 64, 85);
      block(M.Water, 109, 109, 64, 80);
      block(M.Moonwater, 119, 167, 64, 85);
      block(M.Wall, 168, 169, 50, 85);
      block(M.Wood, 146, 169, 52, 53);
    },
    act(p, t) {
      if (t === 60) { p(60, 8, 1, M.Meteor); p(109, 8, 1, M.Meteor); }
      if (t === 300) p(50, 8, 4, M.Meteor, 55);
      if (t === 335) p(68, 8, 4, M.Meteor, 55);
      if (t === 350) p(58, 30, 1, M.Rocket);
      if (t === 380) p(58, 38, 1, M.Fire);
      if (t === 520) { p(4, 8, 4, M.Meteor, 55); p(94, 8, 4, M.Meteor, 55); }
      if (t === 700) p(140, 8, 4, M.Meteor, 55);
      if (t === 900) { p(32, 40, 1, M.Wellspring); p(32, 37, 1, M.Water); p(70, 8, 4, M.Meteor, 55); }
    },
    observe(seen, cells, w, h, tick) {
      seen.crown ??= [0, 0]; seen.ring ??= [0, 0]; seen.jet ??= 90; seen.violet ??= 0; seen.edge ??= 0; seen.wrong ??= 0;
      let up = 0, water = 0, stood = 0;
      for (let o = 0; o < cells.length; o += STRIDE) {
        if (cells[o] !== M.Water && cells[o] !== M.Moonwater) continue;
        const i = o / STRIDE, x = i % w, y = Math.floor(i / w);
        water++;
        if (!(cells[o + 6] & AIRBORNE)) continue;
        up++;
        const sheet = Math.floor((cells[o + 2] | (cells[o + 3] << 8)) / (72 * 64)), side = cells[o + 6] & CELL_FLAG.DriftEast ? 1 : 0;
        if (tick < 280 && sheet < 4) { seen.crown[side] = Math.max(seen.crown[side], Math.abs(x - 60)); stood++; }
        if (tick < 280 && sheet >= 4 && sheet < 7) seen.jet = Math.min(seen.jet, y);
        if (tick < 280 && sheet === 7) seen.ring[side] = Math.max(seen.ring[side], Math.abs(x - 60));
        if (cells[o] === M.Moonwater && x > 119) seen.violet++;
        if (tick > 520 && x < 15) seen.edge++;
        if (tick < 280 && x > 100) seen.wrong++;
      }
      if (tick < 280 && seen.jet < 40 && !seen.after) { seen.after = true; seen.stood = stood; }
      seen.most = Math.max(seen.most ?? 0, up);
      if (tick === 59) seen.had = water;
      if (tick === 290) seen.kept = water;
      seen.left = up;
    },
    expect(seen) {
      if (Math.min(...seen.crown) < 16) return `the crown reached ${seen.crown.join(" and ")} columns out (floor 16)`;
      if (seen.jet > 34) return `the jet rose only to row ${seen.jet} (the pond is at 64)`;
      if (seen.stood > 10) return `${seen.stood} cells of the crown were still up beside the jet`;
      if (Math.min(...seen.ring) < 28) return `the ring ran ${seen.ring.join(" and ")} columns (floor 28)`;
      if (seen.kept < seen.had - 12) return `the small dab left ${seen.kept} cells of water of ${seen.had}`;
      if (!seen.violet || !seen.edge) return "nothing splashed in the violet pond, or at the board's edge";
      if (seen.wrong) return "a cup three wide threw a splash";
      if (seen.left) return `${seen.left} cells of water still hang in the air`;
      return seen.most >= 120 ? null : `only ${seen.most} cells in the air at once (floor 120)`;
    },
  },
  {
    // A pond and a pool of lava, each between a wall two thick and one painted leaning, with a neighbour behind both.
    // A splash that does not see such a wall digs the neighbour out as well. The smallest brush paints three wide, so
    // the thin walls are painted that wide and the neighbour painted over their edge.
    name: "a landing takes nothing from the pond or the lava next door",
    w: 170, h: 90, seed: 41, ticks: 420,
    paint(p) {
      const block = (kind, x0, x1, y0, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) p(x, y, 0, kind); };
      block(M.Water, 2, 94, 61, 79);
      block(M.Lava, 98, 167, 61, 79);
      for (let y = 46; y < 80; y++) {
        p(34, y, 1, M.Wall);
        if (y >= 54) p(47 + Math.floor((y - 60) / 2), y, 1, M.Wall); // Any higher and it is over the rock.
        p(121 + Math.floor((y - 60) / 2), y, 1, M.Wall);
        p(140, y, 1, M.Wall);
      }
      block(M.Water, 20, 32, 61, 79);
      block(M.Lava, 142, 160, 61, 79);
      block(M.Wall, 1, 168, 81, 88);
      block(M.Wall, 1, 1, 40, 80);
      block(M.Wall, 95, 97, 30, 80);
      block(M.Wall, 168, 168, 40, 80);
    },
    act(p, t) {
      if (t === 40) { p(40, 8, 1, M.Meteor); p(132, 8, 1, M.Meteor); }
      if (t === 230) { p(40, 8, 4, M.Meteor, 55); p(132, 8, 4, M.Meteor, 55); }
    },
    observe(seen, cells, w, h, tick) {
      const has = { "the pond behind the thin wall": 0, "the pond behind the leaning wall": 0, "the lava behind the leaning wall": 0, "the lava behind the thin wall": 0 };
      let water = 0, lava = 0;
      for (let o = 0; o < cells.length; o += STRIDE) {
        const kind = cells[o], i = o / STRIDE, x = i % w, lean = Math.floor((Math.floor(i / w) - 60) / 2);
        if (kind !== M.Water && kind !== M.Moonwater && kind !== M.Lava) continue;
        if (cells[o + 6] & AIRBORNE) { if (kind === M.Lava) lava++; else water++; }
        if (kind === M.Lava) {
          if (x < 121 + lean) has["the lava behind the leaning wall"]++;
          if (x > 140) has["the lava behind the thin wall"]++;
        } else {
          if (x < 34) has["the pond behind the thin wall"]++;
          if (x > 47 + lean) has["the pond behind the leaning wall"]++;
        }
      }
      seen.water = Math.max(seen.water ?? 0, water);
      seen.lava = Math.max(seen.lava ?? 0, lava);
      if (tick === 39) {
        seen.had = has;
        const wall = (x) => cells[(65 * w + x) * STRIDE] === M.Wall;
        seen.thin = [33, 34, 35, 36].filter(wall).length === 2 && [138, 139, 140, 141].filter(wall).length === 2;
      }
      // Up to the shower, whose own rocks can come down next door.
      if (tick > 39 && tick < 200) for (const [where, n] of Object.entries(has)) if (n < seen.had[where]) seen.lost ??= `${where} went from ${seen.had[where]} to ${n} at tick ${tick}`;
    },
    expect(seen) {
      if (!seen.thin) return "the thin walls are not two thick";
      if (seen.lost) return seen.lost;
      return seen.water >= 45 && seen.lava >= 80 ? null : `only ${seen.water} cells of water and ${seen.lava} of lava in the air (floors 45 and 80)`;
    },
  },
  {
    // A scene saved in the middle of a splash. The splash itself is not saved, so the water it had in the air has to
    // come down in both engines.
    name: "water saved in the air comes down",
    w: 60, h: 40, seed: 94, ticks: 200,
    cells(w, h) {
      const bytes = new Uint8Array(w * h * STRIDE);
      const put = (x, y, kind, age = 0, flags = 0) => {
        const o = (y * w + x) * STRIDE;
        bytes[o] = kind; bytes[o + 2] = age & 255; bytes[o + 3] = age >> 8; bytes[o + 6] = flags & 255; bytes[o + 7] = flags >> 8;
      };
      for (let x = 0; x < w; x++) for (let y = 28; y < h; y++) put(x, y, x < 2 || x >= w - 2 || y >= h - 2 ? M.Wall : M.Water);
      for (let k = 0; k < 24; k++) {
        put(18 + k, 8 + (k % 5), k % 3 ? M.Water : M.Moonwater, (((k % 8) * 72 + k) * 64 + 9), AIRBORNE | (k % 2 ? CELL_FLAG.DriftEast : 0) | (k % 4 ? 0 : CELL_FLAG.Bedded));
      }
      return bytes;
    },
    paint() {},
    observe(seen, cells, w, h, tick) {
      let up = 0, high = 0;
      for (let o = 0; o < 24 * w * STRIDE; o += STRIDE) {
        if (cells[o] !== M.Water && cells[o] !== M.Moonwater) continue;
        high++;
        if (cells[o + 6] & AIRBORNE) up++;
      }
      seen.most = Math.max(seen.most ?? 0, high);
      seen.left = up + high;
    },
    expect: (seen) => (seen.most < 20 ? `only ${seen.most} cells started in the air` : seen.left ? `${seen.left} cells never came down` : null),
  },
  {
    // Three pools of lava in stone, one at the board's edge and one under a plank with moss and wood by it, and a cup
    // too narrow for a splash. A small dab in the wide pool and in the cup, a shower, another into the first one's
    // blobs, showers on the bank, by the wood and at the edge, a rocket whose sparks fall through it all, and water.
    name: "a landing in lava throws glowing blobs, and then a big one",
    w: 170, h: 90, seed: 95, ticks: 1000,
    paint(p) {
      const block = (kind, x0, x1, y0, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) p(x, y, 0, kind); };
      block(M.Wall, 0, 169, 86, 89);
      block(M.Lava, 0, 14, 64, 85);
      block(M.Stone, 15, 24, 62, 85);
      block(M.Lava, 25, 94, 64, 85);
      block(M.Stone, 95, 118, 62, 85);
      block(M.Lava, 109, 109, 64, 80);
      block(M.Lava, 119, 159, 64, 76);
      block(M.Stone, 119, 159, 77, 85);
      block(M.Soil, 160, 169, 62, 85);
      block(M.Moss, 160, 169, 60, 61);
      block(M.Wood, 146, 169, 48, 49);
    },
    act(p, t) {
      if (t === 60) { p(60, 8, 1, M.Meteor); p(109, 8, 1, M.Meteor); }
      if (t === 300) p(50, 8, 4, M.Meteor, 55);
      if (t === 330) p(68, 8, 4, M.Meteor, 55);
      if (t === 345) p(58, 30, 1, M.Rocket);
      if (t === 375) p(58, 38, 1, M.Fire);
      if (t === 500) { p(4, 8, 4, M.Meteor, 55); p(94, 8, 4, M.Meteor, 55); }
      if (t === 640) p(134, 30, 4, M.Meteor, 55);
      if (t === 800) p(70, 8, 4, M.Meteor, 55);
      if (t === 822) p(60, 20, 3, M.Water, 60);
    },
    observe(seen, cells, w, h, tick) {
      seen.sides ??= [0, 0]; seen.blobs ??= 90; seen.big ??= 90; seen.edge ??= 0; seen.garden ??= 0; seen.wrong ??= 0; seen.lumps ??= 0;
      let up = 0, lava = 0, crown = 0;
      for (let o = 0; o < cells.length; o += STRIDE) {
        if (cells[o] !== M.Lava) continue;
        const i = o / STRIDE, x = i % w, y = Math.floor(i / w);
        if (x > 24 && x < 95) lava++;
        if (!(cells[o + 6] & AIRBORNE)) { if (cells[o + 6] & LAVA_LUMP) seen.lumps++; continue; }
        up++;
        const part = Math.floor((cells[o + 2] | (cells[o + 3] << 8)) / (72 * 64));
        if (x > 119 && y < 60) seen.garden++;
        if (tick > 500 && x < 15) seen.edge++;
        if (tick >= 280) continue;
        if (x > 100) seen.wrong++;
        if (part < 4) crown++;
        if (part >= 4 && part < 10) { const side = cells[o + 6] & CELL_FLAG.DriftEast ? 1 : 0; seen.blobs = Math.min(seen.blobs, y); seen.sides[side] = Math.max(seen.sides[side], Math.abs(x - 60)); }
        if (part >= 10) seen.big = Math.min(seen.big, y);
      }
      if (tick < 280 && seen.big < 48 && !seen.after) { seen.after = true; seen.stood = crown; }
      seen.most = Math.max(seen.most ?? 0, up);
      if (tick === 59) seen.had = lava;
      if (tick === 290) seen.kept = lava;
      seen.left = up;
    },
    expect(seen) {
      if (Math.min(...seen.sides) < 28) return `the blobs flew ${seen.sides.join(" and ")} columns out (floor 28)`;
      if (seen.blobs > 45 || seen.big > 45) return `the blobs rose to row ${seen.blobs} and the big one to ${seen.big} (the pool is at 64)`;
      if (seen.stood > 12) return `${seen.stood} cells of the crown were still up beside the big blob`;
      if (!seen.lumps) return "no blob kept its shape back in the pool";
      if (seen.kept < seen.had - 10) return `the small dab left ${seen.kept} cells of lava of ${seen.had}`;
      if (!seen.garden || !seen.edge) return "nothing splashed beside the moss, or at the board's edge";
      if (seen.wrong) return "a cup one wide threw a splash";
      if (seen.left) return `${seen.left} cells of lava still hang in the air`;
      return seen.most >= 180 ? null : `only ${seen.most} cells in the air at once (floor 180)`;
    },
  },
  {
    // Two dabs strike one calm pool in the same tick, so each cell has to tell its own splash from the other. A third
    // strikes lava four deep, which throws a smaller splash.
    name: "two landings in lava at once throw a splash each",
    w: 170, h: 80, seed: 97, ticks: 220,
    paint(p) {
      // The smallest brush is a cross, so each edge reaches a cell further than it is told: the thin pool is 49 to 52.
      for (const [kind, on] of [[M.Lava, () => true], [M.Wall, (x, y) => x < 3 || (x > 126 && x < 132) || x > 166 || y > (x > 130 ? 53 : 75)]]) {
        for (let x = 0; x < 170; x++) for (let y = 50; y < 80; y++) if (on(x, y)) p(x, y, 0, kind);
      }
    },
    act(p, t) { if (t === 10) { p(35, 20, 1, M.Meteor); p(92, 20, 1, M.Meteor); p(149, 20, 1, M.Meteor); } },
    observe(seen, cells, w, h, tick) {
      seen.by ??= [0, 0]; seen.thin ??= 0; seen.deep ??= 0; seen.top ??= [90, 90];
      const by = [0, 0], beats = [new Set(), new Set()];
      for (let o = 0; o < cells.length; o += STRIDE) {
        if (cells[o] !== M.Lava || !(cells[o + 6] & AIRBORNE)) continue;
        const x = (o / STRIDE) % w, age = cells[o + 2] | (cells[o + 3] << 8);
        if (x > 131) seen.thin++;
        seen.top[x > 131 ? 1 : 0] = Math.min(seen.top[x > 131 ? 1 : 0], Math.floor(o / STRIDE / w));
        for (const [k, at] of [35, 92].entries()) if (Math.abs(x - at) <= 26) { by[k]++; if (age < 4 * 72 * 64) beats[k].add(age % 64); }
      }
      if (beats[0].size === 1 && [...beats[0]][0] === [...beats[1]][0]) seen.together = true;
      seen.by = seen.by.map((n, k) => Math.max(n, by[k]));
      if (tick < 12) for (let y = 45, deep = 0; y < h; y++) seen.deep = Math.max(seen.deep, deep += cells[(y * w + 149) * STRIDE] === M.Lava ? 1 : 0);
    },
    expect: (seen) => (!seen.together ? "the two never flew in step, so nothing had to tell them apart" : seen.thin < 200 ? `only ${seen.thin} cells of the thin pool were seen in the air (floor 200)` : seen.top[1] <= seen.top[0] ? `the thin pool threw as high as the deep ones: row ${seen.top[1]} and ${seen.top[0]}` : seen.deep !== 4 ? `the thin pool is ${seen.deep} deep, not 4` : Math.min(...seen.by) < 60 ? `${seen.by.join(" and ")} cells in the air over the two (floor 60)` : null),
  },
  {
    // Three trays, one, two and three deep, and a cup four deep with too little lava for all that depth throws, each
    // struck by one rock, and the trays later by a shower: a splash is as big as its pool has lava for.
    name: "a landing in thin lava throws a small splash",
    w: 176, h: 70, seed: 98, ticks: 420,
    paint(p) {
      const trays = [[4, 44, 1], [48, 88, 2], [92, 132, 3], [136, 144, 4]];
      // Walls last, and drawn a cell short on every side: the smallest brush is a cross, and reaches a cell further
      // than it is told. Drawn to its edge, the thinnest tray was three deep.
      for (const [west, east, deep] of trays) for (let x = west; x <= east; x++) for (let y = 53; y < 53 + deep; y++) p(x, y, 0, M.Lava);
      for (let x = 0; x < 176; x++) for (let y = 48; y < 70; y++) {
        const tray = trays.find(([west, east]) => x >= west - 1 && x <= east + 1);
        if (!tray || y > 52 + tray[2]) p(x, y, 0, M.Wall);
      }
    },
    act(p, t) {
      if (t === 20) for (const x of [24, 68, 112, 140]) p(x, 14, 0, M.Meteor);
      // The last beside the wall between its tray and the cup, whose lava is not its to throw.
      if (t === 200) for (const x of [24, 68, 126]) p(x, 10, 4, M.Meteor, 55);
    },
    observe(seen, cells, w, h, tick) {
      seen.most ??= [0, 0, 0, 0]; seen.again ??= [0, 0, 0, 0]; seen.had ??= 0; seen.left = 0;
      const now = [0, 0, 0, 0], at = (x) => (x < 46 ? 0 : x < 90 ? 1 : x < 134 ? 2 : 3);
      let lava = 0;
      for (let o = 0; o < cells.length; o += STRIDE) {
        if (cells[o] !== M.Lava) continue;
        lava++;
        if (cells[o + 6] & AIRBORNE) now[at((o / STRIDE) % w)]++;
      }
      const most = tick < 200 ? seen.most : seen.again;
      now.forEach((n, k) => { most[k] = Math.max(most[k], n); });
      if (tick === 18) seen.had = lava;
      if (tick === 190) seen.kept = lava;
      seen.left = now.reduce((a, b) => a + b);
    },
    expect(seen) {
      const [one, two, three, cup] = seen.most;
      if (Math.abs(seen.had - 282) > 6) return `${seen.had} cells of lava to start with, and not the 282 of trays one to three deep and a cup of four`;
      if (Math.min(one, two, cup) < 20 || three < 35) return `${seen.most.join(", ")} cells in the air at once (floors 20, 20, 35 and 20)`;
      if (cup > 36) return `the cup holds 36 cells of lava and threw ${cup}: some came out of the pool beside it`;
      if (three <= Math.max(one, two)) return `three deep threw ${three} cells, no more than ${Math.max(one, two)}`;
      if (seen.again.slice(0, 3).some((n) => n < 12)) return `a shower threw only ${seen.again.join(", ")}`;
      if (seen.kept < seen.had - 8) return `four rocks left ${seen.kept} cells of lava of ${seen.had}`;
      return seen.left ? `${seen.left} cells of lava still hang in the air` : null;
    },
  },
  {
    // A pit of lava in bare soil, and a shower on it. Its dust melts in the lava, or it greens the bed and the moss burns
    // the garden: 2,300 cells of soil left, or 4.
    name: "stardust melts in lava, and the garden round it stands",
    w: 120, h: 70, seed: 101, ticks: 700,
    paint(p) {
      for (let x = 0; x < 120; x++) for (let y = 44; y < 70; y++) {
        const pit = x >= 52 && x <= 68 && y < 58;
        if (y >= 68) p(x, y, 0, M.Wall);
        else if (y >= 46 && !pit) p(x, y, 0, M.Soil);
        else if (y >= 48 && pit) p(x, y, 0, M.Lava);
        else if (y < 46 && x >= 22 && x <= 46) p(x, y, 0, M.Moss);
      }
    },
    act(p, t) {
      if (t === 20) p(60, 8, 4, M.Meteor, 55);
    },
    observe(seen, cells, w, h, tick) {
      const lava = new Set(), dust = [];
      let soil = 0, up = 0;
      for (let o = 0; o < cells.length; o += STRIDE) {
        if (cells[o] === M.Soil) soil++;
        if (cells[o] === M.Stardust) dust.push(o / STRIDE);
        if (cells[o] !== M.Lava) continue;
        if (cells[o + 6] & AIRBORNE) up++;
        else lava.add(o / STRIDE);
      }
      if (tick === 19) seen.had = soil;
      seen.soil = soil; seen.up = Math.max(seen.up ?? 0, up);
      seen.met = Math.max(seen.met ?? 0, dust.filter((i) => lava.has(i + w)).length);
    },
    expect(seen) {
      if (seen.up < 30) return `only ${seen.up} cells of lava in the air`;
      if (seen.met < 3) return `only ${seen.met} grains of stardust ever lay on lava at once`;
      return seen.had - seen.soil > 600 ? `the garden burnt: ${seen.had - seen.soil} cells of soil gone` : null;
    },
  },
  {
    // The same for a scene saved in the middle of it, with a blob back in the pool that has not melted in yet.
    name: "lava saved in the air comes down, and a blob melts in",
    w: 60, h: 40, seed: 96, ticks: 400,
    cells(w, h) {
      const bytes = new Uint8Array(w * h * STRIDE);
      const put = (x, y, kind, age = 0, flags = 0) => {
        const o = (y * w + x) * STRIDE;
        bytes[o] = kind; bytes[o + 1] = x % 4; bytes[o + 2] = age & 255; bytes[o + 3] = age >> 8; bytes[o + 4] = 255; bytes[o + 6] = flags & 255; bytes[o + 7] = flags >> 8;
      };
      for (let x = 0; x < w; x++) for (let y = 28; y < h; y++) put(x, y, x < 2 || x >= w - 2 || y >= h - 2 ? M.Wall : M.Lava);
      for (let k = 0; k < 24; k++) put(18 + k, 8 + (k % 5), M.Lava, (((k % 14) * 72 + k) * 64 + 9), AIRBORNE | (k % 2 ? CELL_FLAG.DriftEast : 0) | (k % 4 ? 0 : CELL_FLAG.Bedded));
      for (let x = 10; x < 13; x++) for (let y = 25; y < 28; y++) put(x, y, M.Lava, 3, LAVA_LUMP);
      return bytes;
    },
    paint() {},
    observe(seen, cells, w, h, tick) {
      let high = 0, up = 0, lumps = 0, stands = 0;
      for (let o = 0; o < cells.length; o += STRIDE) {
        if (cells[o] !== M.Lava) continue;
        const i = o / STRIDE, x = i % w, y = Math.floor(i / w);
        if (y < 24) high++;
        if (cells[o + 6] & AIRBORNE) up++;
        if (cells[o + 6] & LAVA_LUMP) lumps++;
        if (x >= 10 && x < 13 && y >= 25 && y < 28) stands++;
      }
      seen.most = Math.max(seen.most ?? 0, high);
      if (tick === 50) seen.stands = stands;
      seen.left = up + high + lumps;
    },
    expect: (seen) => (seen.most < 20 ? `only ${seen.most} cells started in the air` : seen.stands < 9 ? `only ${seen.stands} of 9 cells of the blob stood after 50 ticks` : seen.left ? `${seen.left} cells never came down, or never melted in` : null),
  },
  {
    // One old flower of every species, two of them moonlit and one half off the board. The middles dry on
    // the stalk, two showers fling the seeds out, and a watered head drops its husk and opens again. A
    // frozen head and one behind a thick wall keep their seeds.
    name: "flowers go to seed on the stalk and a landing flings the seeds out",
    w: 150, h: 84, seed: 87, ticks: 2400,
    cells(w, h) {
      const bytes = new Uint8Array(w * h * STRIDE);
      const put = (x, y, kind, variant = 0, energy = 0, flags = 0, age = 30) => {
        if (x < 0) return;
        const o = (y * w + x) * STRIDE;
        bytes[o] = kind; bytes[o + 1] = variant; bytes[o + 2] = age & 255; bytes[o + 3] = age >> 8;
        bytes[o + 4] = energy; bytes[o + 6] = flags & 255; bytes[o + 7] = flags >> 8;
      };
      for (let x = 0; x < w; x++) for (let y = 80; y < h; y++) put(x, y, M.Wall);
      for (let y = 30; y < 80; y++) { put(94, y, M.Wall); put(95, y, M.Wall); }
      for (const [cx, variant, flags] of DRY_CROWNS) {
        for (let y = 69; y < 80; y++) put(cx, y, M.Wall);
        // Frost and moonlight go with the last of a petal's energy. A frozen petal does not dry, so that head starts dry.
        BLOOM_SHAPES[variant].forEach(([dx, dy], i) => {
          if (flags & CELL_FLAG.Frozen && i >= SEED_HEADS[variant]) return;
          put(cx + dx, 68 + dy, M.Flower, variant, flags ? 40 : 0, flags & CELL_FLAG.Frozen ? flags | CELL_FLAG.Bedded : flags, 3700);
        });
        put(cx, 68, M.Flower, variant, 0, CELL_FLAG.Rooted | flags, 3700);
      }
      return bytes;
    },
    paint() {},
    act(p, t) {
      // The first before a moonlit head has lost its charge, which goes with the last of its energy.
      if (t === 20) p(78, 8, 4, M.Meteor, 55);
      if (t === 1200) p(24, 8, 4, M.Meteor, 55);
      if (t >= 600 && t < 660 && t % 6 === 0) p(WATERED, 40, 0, M.Water);
    },
    observe(seen, cells, w, h, tick) {
      const at = (x, y) => (y * w + x) * STRIDE;
      const on = ([cx, variant], want) => BLOOM_SHAPES[variant].filter(([dx, dy]) => {
        const o = at(cx + dx, 68 + dy);
        return cx + dx >= 0 && cells[o] === M.Flower && Boolean(cells[o + 6] & CELL_FLAG.Bedded) === want;
      }).length;
      if (tick === 20) seen.dry = DRY_CROWNS.map((crown) => on(crown, true));
      seen.flung ??= [0, 0]; seen.husk ??= [0, 0]; seen.moonlit ??= 0; seen.glided ??= 0;
      for (let o = 0; o < cells.length; o += STRIDE) {
        const flags = cells[o + 6], east = flags & CELL_FLAG.DriftEast ? 1 : 0, made = !cells[o + 2] && !cells[o + 3];
        if (cells[o] === M.Pollen && made && (flags & POLLEN_HUSK) === POLLEN_HUSK) seen.husk[east]++;
        if (cells[o] !== M.Seed || !(flags & CELL_FLAG.Windborne)) continue;
        if (!(flags & CELL_FLAG.Bedded)) seen.glided++;
        else if (made) { seen.flung[east]++; if (flags & CELL_FLAG.Cosmic) seen.moonlit++; }
      }
      const watered = DRY_CROWNS.find(([cx]) => cx === WATERED);
      if (tick > 660) seen.reopened = Math.max(seen.reopened ?? 0, on(watered, false));
      if (tick === 150) {
        const head = (o) => cells[o] === M.Flower && Boolean(cells[o + 6] & CELL_FLAG.Frozen);
        seen.kept = [FROZEN_CROWN, SHELTERED_CROWN].map((i) => on(DRY_CROWNS[i], true));
        seen.frozen = BLOOM_SHAPES[6].slice(0, SEED_HEADS[6]).filter(([dx, dy]) => head(at(DRY_CROWNS[FROZEN_CROWN][0] + dx, 68 + dy))).length;
      }
    },
    expect(seen) {
      const heads = DRY_CROWNS.map(([, variant]) => SEED_HEADS[variant]);
      if (seen.dry.slice(1).some((n, i) => n !== heads[i + 1])) return `the heads dried at ${seen.dry.join(" ")} petals, not ${heads.join(" ")}`;
      if (seen.dry[0] < 1 || seen.dry[0] >= heads[0]) return `the head half off the board dried at ${seen.dry[0]} petals`;
      if (Math.min(...seen.flung) < 4) return `seeds flung west and east: ${seen.flung.join(" and ")} (floor 4 each)`;
      if (Math.min(...seen.husk) < 1) return `scraps of husk west and east: ${seen.husk.join(" and ")} (floor 1 each)`;
      if (!seen.moonlit) return "no moonlit seed was flung";
      if (!seen.glided) return "no seed rolled off a plant";
      if (seen.frozen !== heads[FROZEN_CROWN]) return `the frozen head had thawed to ${seen.frozen} petals before the check`;
      if (seen.kept[0] !== heads[FROZEN_CROWN] || seen.kept[1] !== heads[SHELTERED_CROWN]) return `the frozen and the sheltered head kept ${seen.kept.join(" and ")}`;
      return seen.reopened >= 15 ? null : `the watered head reopened ${seen.reopened} petals (floor 15)`;
    },
  },
  {
    // Two dabs of dust, a few seconds apart, on a pond: violet sinks from each in wisps. Wide enough
    // that wisps bend both ways, and long enough that the columns they start from move on.
    name: "ink sinks through a pond from where the dust landed",
    w: 110, h: 60, seed: 73, ticks: 700,
    paint(p) {
      for (let y = 20; y <= 58; y += 2) for (const x of [2, 107]) p(x, y, 1, M.Wall);
      for (let x = 1; x < 110; x += 2) p(x, 57, 1, M.Wall);
      // A band of painted moonwater under the first dab: it holds less than charged water, and ink passes through it.
      for (let y = 24; y <= 55; y++) for (let x = 4; x <= 105; x++) p(x, y, 0, y >= 30 && y <= 31 && x >= 18 && x <= 38 ? M.Moonwater : M.Water);
    },
    act(p, t) { if (t === 60) p(28, 14, 3, M.Stardust, 70); if (t === 240) p(80, 14, 3, M.Stardust, 70); },
    observe(seen, cells, w) {
      const deep = [0, 0];
      let sinking = 0;
      for (let o = 0; o < cells.length; o += STRIDE) {
        if (cells[o] !== M.Moonwater) continue;
        const i = o / STRIDE;
        if (cells[o + 4] > 160) sinking++;
        if (Math.floor(i / w) >= 38) deep[i % w < 55 ? 0 : 1]++;
      }
      seen.deep = deep;
      seen.wisps = Math.max(seen.wisps ?? 0, sinking);
      seen.sinking = sinking;
    },
    expect(seen) {
      if (Math.min(...seen.deep) < 10) return `violet 14 rows down under the two dabs: ${seen.deep.join(" and ")} cells (floor 10 each)`;
      if (seen.wisps < 4) return `only ${seen.wisps} wisps at once (floor 4)`;
      return seen.sinking ? `${seen.sinking} wisps are still sinking` : null;
    },
  },
  {
    // A rock pond full of ink, with stones dropped in and topped up, and its rim broken open by turns to keep the
    // water running, because level water lies still and wears nothing. So it goes on wearing into rock. The
    // water beside it dampens the cell it wore into as though it were still stone, and that must not
    // come out as ink on either side.
    name: "ink sinks into no more ink where it wears a rock",
    w: 60, h: 36, seed: 5, ticks: 500,
    paint() {},
    cells(w, h) {
      const bytes = new Uint8Array(w * h * STRIDE);
      for (let y = 8; y < h; y++) for (let x = 0; x < w; x++) {
        const o = (y * w + x) * STRIDE, pond = y < 26 && x >= 14 && x < 46;
        bytes[o] = y >= h - 2 ? M.Wall : pond ? M.Moonwater : M.Stone;
        bytes[o + 1] = x % 8; bytes[o + 2] = 30;
        if (pond) { bytes[o + 4] = 160; bytes[o + 6] = CELL_FLAG.Cosmic | CELL_FLAG.Rooted; } else bytes[o + 4] = 255;
      }
      return bytes;
    },
    act(p, t) { if (t % 15 === 0) p(30, 4, 2, M.Moonwater, 60); if (t < 300 && t % 20 === 0) p(16 + (t * 7) % 28, 3, 2, M.Stone, 60); if (t % 25 === 0) p(t % 50 ? 14 : 45, 9, 2, M.Empty); },
    observe(seen, cells) {
      let ink = 0, grains = 0;
      for (let o = 0; o < cells.length; o += STRIDE) {
        if (cells[o] === M.Sand) grains++; // nothing else here makes sand
        if (cells[o] === M.Moonwater && cells[o + 6] & CELL_FLAG.Rooted) ink += Math.max(0, cells[o + 4] - 130);
      }
      seen.most = Math.max(seen.most ?? 0, ink - (seen.start ??= ink));
      seen.worn = Math.max(seen.worn ?? 0, grains);
    },
    expect(seen) {
      if (seen.worn < 5) return `violet wore into rock ${seen.worn} times (floor 5)`;
      return seen.most > 0 ? `${seen.most} ink came from nowhere` : null;
    },
  },
  {
    // Two things a pond from the brush rarely does. Left, full wisps sink onto ink that is already
    // pooling, which may only take what fits. Right, wisps sink through water with hot and cold in it:
    // ink moves before heat does, so a cell that turns violet no longer takes a share. That side has no
    // wall under it or beside it, so its wisps also meet the edges of the board.
    name: "ink sinks onto ink, and through hot water",
    w: 64, h: 30, seed: 11, ticks: 90,
    paint() {},
    cells(w, h) {
      const bytes = new Uint8Array(w * h * STRIDE);
      const put = (x, y, kind, energy = 0) => { const o = (y * w + x) * STRIDE; bytes[o] = kind; bytes[o + 1] = x % 8; bytes[o + 2] = 30; bytes[o + 4] = energy; if (kind === M.Moonwater) bytes[o + 6] = CELL_FLAG.Cosmic | CELL_FLAG.Rooted; };
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if ((y >= h - 2 && x < 32) || x < 2 || x === 31 || x === 32) put(x, y, M.Wall);
        else if (x < 31) put(x, y, M.Moonwater, y === 4 ? 252 : 160);
        else put(x, y, M.Water, (x >> 2) % 2 ? 110 : 0);
      }
      for (let x = 35; x < 64; x += 4) put(x, 1, M.Moonwater, 252);
      for (let x = 33; x < 64; x += 6) put(x, h - 2, M.Moonwater, 252);
      return bytes;
    },
    observe(seen, cells, w) {
      seen.fullest ??= 0;
      seen.warmTurned ??= 0;
      for (let o = 0; o < cells.length; o += STRIDE) {
        if (cells[o] !== M.Moonwater) continue;
        const x = (o / STRIDE) % w;
        if (x < 31) seen.fullest = Math.max(seen.fullest, cells[o + 4] | (cells[o + 5] << 8));
        else if (seen.hot?.has(o)) seen.warmTurned++;
      }
      seen.hot = new Set();
      for (let o = 0; o < cells.length; o += STRIDE) if (cells[o] === M.Water && cells[o + 4] > 20) seen.hot.add(o);
    },
    expect(seen) {
      seen.hot = seen.hot.size;
      if (seen.fullest !== 255) return `the fullest cell held ${seen.fullest} (255 when a wisp lands on ink)`;
      return seen.warmTurned >= 20 ? null : `only ${seen.warmTurned} warm cells turned violet (floor 20)`;
    },
  },
  {
    // Pollen is not a seed. Motes of a daisy's own kind fall down the side of a column of its
    // petals; one that brushes it is taken in, and the flower sets a seed (a roll both engines
    // must take in step; the glide itself rolls nothing).
    // The seed glides east, away from the flower, lands on the moss bed, and once the bed is
    // watered it roots in the moss and sprouts.
    name: "a mote sets a seed that glides off and sprouts in watered moss",
    w: 40, h: 30, seed: 7171, ticks: 700,
    cells(w, h) {
      const bytes = new Uint8Array(w * h * STRIDE);
      const put = (x, y, kind, variant = 0, energy = 0, flags = 0, age = 30) => {
        const o = (y * w + x) * STRIDE;
        bytes[o] = kind; bytes[o + 1] = variant; bytes[o + 2] = age;
        bytes[o + 4] = energy & 255; bytes[o + 5] = energy >> 8; bytes[o + 6] = flags & 255; bytes[o + 7] = flags >> 8;
      };
      for (let x = 0; x < w; x++) { put(x, 28, M.Wall); put(x, 29, M.Wall); }
      for (let x = 12; x < w; x++) put(x, 27, M.Moss, 0, 60);
      put(10, 21, M.Wall);
      // Spent petals (under the pollen reserve), so the only motes are the ones placed here.
      for (let y = 2; y < 21; y++) put(10, y, M.Flower, 2, 30);
      for (let y = 2; y < 8; y++) put(11, y, M.Pollen, 2, 150);
      return bytes;
    },
    paint() {},
    act(p, t) { if (t === 250) for (let x = 14; x < 40; x += 2) p(x, 22, 0, M.Water); },
    observe(seen, cells, w, h, tick) {
      const flags = (i) => cells[i * STRIDE + 6] | (cells[i * STRIDE + 7] << 8);
      const isSeed = (i) => cells[i * STRIDE] === M.Seed;
      seen.setAt ??= -1;
      seen.landedAt ??= -1;
      seen.sprouted ??= false;
      for (let i = 0; i < w * h; i++) {
        if (isSeed(i) && flags(i) & CELL_FLAG.Windborne && seen.setAt < 0) seen.setAt = i % w;
        if (isSeed(i) && !(flags(i) & CELL_FLAG.Windborne) && cells[(i + w) * STRIDE] === M.Moss) seen.landedAt = Math.max(seen.landedAt, i % w);
        if (cells[i * STRIDE] === M.Stem && i % w > 11) seen.sprouted = true;
      }
    },
    expect(seen) {
      if (seen.setAt < 0) return "no mote set a seed";
      if (seen.landedAt < seen.setAt + 6) return `seeds were set from x=${seen.setAt} but none landed well east of it (farthest x=${seen.landedAt})`;
      if (!seen.sprouted) return "the landed seed never sprouted in the watered moss";
      return null;
    },
  },
  {
    // The glide's other branches, which the garden above never reaches. A: a seed sailing west
    // into the side of a stalk turns and sails east. B: a seed on top of a flat head rolls
    // along it and drops off the end. C: a seed boxed in among petals stays put, turning.
    name: "a gliding seed turns off a stalk, rolls off a head, and waits when boxed in",
    w: 56, h: 20, seed: 7272, ticks: 60,
    cells(w, h) {
      const bytes = new Uint8Array(w * h * STRIDE);
      const put = (x, y, kind, variant = 0, energy = 0, flags = 0) => {
        const o = (y * w + x) * STRIDE;
        bytes[o] = kind; bytes[o + 1] = variant; bytes[o + 2] = 30;
        bytes[o + 4] = energy & 255; bytes[o + 5] = energy >> 8; bytes[o + 6] = flags & 255; bytes[o + 7] = flags >> 8;
      };
      const glide = CELL_FLAG.Windborne;
      for (let x = 0; x < w; x++) { put(x, 18, M.Wall); put(x, 19, M.Wall); }
      for (let y = 8; y <= 17; y++) put(6, y, M.Stem, 2, 20);
      put(7, 10, M.Seed, 2, 40, glide);
      for (let x = 30; x <= 36; x++) { put(x, 13, M.Wall); put(x, 12, M.Flower, 2, 30); }
      put(31, 11, M.Seed, 2, 40, glide | CELL_FLAG.DriftEast);
      for (const [x, y] of [[49, 11], [51, 11], [49, 12], [50, 12], [51, 12]]) put(x, y, M.Flower, 2, 30);
      for (let x = 48; x <= 52; x++) put(x, 13, M.Wall);
      put(50, 11, M.Seed, 2, 40, glide | CELL_FLAG.DriftEast);
      return bytes;
    },
    paint() {},
    observe(seen, cells, w, h) {
      const flagsAt = (x, y) => cells[(y * w + x) * STRIDE + 6] | (cells[(y * w + x) * STRIDE + 7] << 8);
      const seedAt = (x, y) => cells[(y * w + x) * STRIDE] === M.Seed;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (!seedAt(x, y)) continue;
        const f = flagsAt(x, y);
        if (x < 12 && f & CELL_FLAG.Windborne && f & CELL_FLAG.DriftEast) seen.turned = true;
        if (x > 8 && x < 29 && y === 17 && !(f & CELL_FLAG.Windborne)) seen.landedEastOfStalk = true;
        if (x >= 33 && x <= 36 && y === 11 && f & CELL_FLAG.Windborne) seen.rolled = true;
        if (x >= 37 && x <= 46 && y > 12) seen.droppedOff = true;
      }
      const boxed = flagsAt(50, 11);
      seen.boxedFlips ??= 0;
      if (seedAt(50, 11) && seen.boxedLast !== undefined && (boxed & CELL_FLAG.DriftEast) !== seen.boxedLast) seen.boxedFlips++;
      Object.defineProperty(seen, "boxedLast", { value: boxed & CELL_FLAG.DriftEast, writable: true, enumerable: false, configurable: true });
      seen.boxedStayed = seedAt(50, 11);
    },
    expect(seen) {
      if (!seen.turned) return "the seed sailing into the stalk never turned east";
      if (!seen.landedEastOfStalk) return "the turned seed never landed east of the stalk";
      if (!seen.rolled) return "the seed on the head never rolled along it";
      if (!seen.droppedOff) return "the rolling seed never dropped off the end of the head";
      if (!seen.boxedStayed || seen.boxedFlips < 2) return `the boxed-in seed moved, or turned only ${seen.boxedFlips} times`;
      return null;
    },
  },
  {
    // Moss's burst across a gap (one roll a tick both engines must take in step, after the
    // ordinary spread), and a meteor lighting a charge as star rockets: the star passes through
    // the volley, a star shell flies out longer, and every star spark burns out into stardust.
    name: "watered moss bursts across a gap and a meteor lights star shells",
    w: 48, h: 80, seed: 7373, ticks: 400,
    cells(w, h) {
      const bytes = new Uint8Array(w * h * STRIDE);
      const put = (x, y, kind, energy = 0, flags = 0) => {
        const o = (y * w + x) * STRIDE;
        bytes[o] = kind; bytes[o + 2] = 10;
        bytes[o + 4] = energy & 255; bytes[o + 5] = energy >> 8; bytes[o + 6] = flags & 255; bytes[o + 7] = flags >> 8;
      };
      for (let x = 0; x < w; x++) { put(x, 76, M.Wall); put(x, 77, M.Wall); }
      // Moss on the end of a plank, a one-cell gap, then a second plank; a pool feeds the moss.
      for (let x = 2; x <= 8; x++) put(x, 20, M.Wood, 20);
      put(9, 20, M.Moss, 200, CELL_FLAG.Wet);
      for (let x = 11; x <= 20; x++) put(x, 20, M.Wood, 20);
      for (const x of [2, 9, 11, 20]) for (let y = 21; y < 26; y++) put(x, y, M.Wall);
      for (let x = 3; x <= 8; x++) put(x, 19, M.Water, 60);
      put(2, 19, M.Wall);
      put(9, 19, M.Wall);
      // A charge on the floor and a meteor above it.
      for (let x = 22; x <= 34; x++) for (let y = 72; y <= 75; y++) put(x, y, M.Rocket);
      put(28, 60, M.Meteor, 255);
      return bytes;
    },
    paint() {},
    observe(seen, cells, w, h) {
      const flags = (i) => cells[i * STRIDE + 6] | (cells[i * STRIDE + 7] << 8);
      for (let x = 11; x <= 20; x++) if (cells[(19 * w + x) * STRIDE] === M.Moss || cells[(20 * w + x) * STRIDE] === M.Moss) seen.mossCrossed = true;
      seen.starSparks ??= 0;
      seen.plainSparks ??= 0;
      for (let i = 0; i < w * h; i++) {
        if (cells[i * STRIDE] !== M.Spark) continue;
        if (flags(i) & CELL_FLAG.Cosmic) seen.starSparks++; else seen.plainSparks++;
      }
    },
    expect(seen) {
      if (!seen.mossCrossed) return "the watered moss never crossed the gap";
      if (!seen.starSparks) return "the meteor lit no star rockets";
      return null;
    },
  },
  {
    // Fungus takes moss only when the moss is wet, soaked past energy 90, or older than 120
    // ticks. An engine that reads "soaked" as past 70, the seed's threshold, takes young dry
    // moss between the two on its side only, and the engines part for good. Painted moss starts
    // at 70, so it takes water to land between the two: hence loaded cells, a young dry moss at
    // 80 beside a fungus.
    name: "fungus beside young dry moss between the two soaked thresholds",
    w: 16, h: 16, seed: 19, ticks: 200,
    cells(w, h) {
      const bytes = new Uint8Array(w * h * STRIDE);
      const put = (x, y, kind, energy = 0, age = 0) => { const o = (y * w + x) * STRIDE; bytes[o] = kind; bytes[o + 2] = age; bytes[o + 4] = energy; };
      for (let x = 0; x < w; x++) put(x, 11, M.Wall);
      for (const x of [2, 5, 8, 11]) { put(x, 10, M.Fungus, 80, 61); put(x + 1, 10, M.Moss, 90, 0); }
      return bytes;
    },
    paint() {},
    // Ticks a moss spent in the window, summed over the four pairs: dry, under 120 ticks old,
    // energy 71-90, a fungus beside it. Moss dries about a point a tick, so each pair gives the
    // fungus about twenty ticks to roll in it; with "soaked" read as past 70 on one side, this
    // seed parts at tick 26.
    observe(seen, cells, w, h) {
      seen.window ??= 0;
      for (const x of [2, 5, 8, 11]) {
        const o = (10 * w + x + 1) * STRIDE;
        const flags = cells[o + 6] | (cells[o + 7] << 8), energy = cells[o + 4] | (cells[o + 5] << 8), age = cells[o + 2] | (cells[o + 3] << 8);
        if (cells[o] === M.Moss && cells[(10 * w + x) * STRIDE] === M.Fungus && !(flags & CELL_FLAG.Wet) && age <= 120 && energy > 70 && energy <= 90) seen.window++;
      }
    },
    expect(seen) {
      if (seen.window < 40) return `young dry moss sat between the thresholds for only ${seen.window} pair-ticks`;
      return null;
    },
  },
  (() => {
    let lastFruit = new Set(), lastCharged = new Set();
    return {
    // Mushrooms (`docs/decisions/0030-moss-fungus-mushrooms.md`): fungus painted with the app's
    // brush on a wood log and on a soil bed, and a third patch fed moonwater. Each feeding mat
    // pushes up mushrooms that open whole, stand, rot and crumble back to soil; the
    // moonwater-fed one fruits the blue cone, from a plain cell beside the charge as well as
    // from a charged one. Seed 60 fruits the fly agaric, penny bun, chanterelle and blue cone, two
    // cones of them from plain cells. A cone stands on 13 of 16 seeds here and rises from a plain
    // cell on 6, so a seed that loses it is the dice, not the rule: the interaction audit is what
    // gates its reach.
    name: "fungus mats push up mushrooms that rot back to soil",
    w: 96, h: 48, seed: 60, ticks: 3600,
    paint(p) {
      for (let x = 0; x < 96; x += 2) p(x, 46, 1, M.Wall);
      for (let x = 4; x <= 40; x++) for (let y = 40; y <= 43; y++) p(x, y, 0, M.Wood);
      p(12, 36, 4, M.Fungus, 55);
      for (let x = 52; x <= 92; x++) p(x, 43, 2, M.Soil);
      p(64, 37, 4, M.Fungus, 55);
      p(84, 37, 3, M.Fungus, 55);
    },
    // One splash charges only a few of the mat's surface cells, too few to beat a plain
    // mushroom to the spot, so the moonwater keeps dripping as a player's watering would.
    act(p, t) { if (t < 1600 && t % 40 === 0) p(84, 30, 1, M.Moonwater); },
    observe(seen, cells, w, h) {
      const fruitAt = (i) => cells[i * STRIDE] === M.Fungus && (cells[i * STRIDE + 6] | (cells[i * STRIDE + 7] << 8)) & MUSHROOM_FRUIT;
      seen.designs ??= [];
      seen.whole ??= 0;
      seen.crumbled ??= 0;
      seen.coneOnPlain ??= 0;
      const fruit = new Set(), charged = new Set();
      for (let i = 0; i < w * h; i++) if (cells[i * STRIDE] === M.Fungus && (cells[i * STRIDE + 6] & (CELL_FLAG.Cosmic | MUSHROOM_FRUIT)) === CELL_FLAG.Cosmic) charged.add(i);
      for (let i = 0; i < w * h; i++) {
        if (!fruitAt(i)) continue;
        fruit.add(i);
        if (!((cells[i * STRIDE + 6] | (cells[i * STRIDE + 7] << 8)) & MUSHROOM_BASE)) continue;
        const v = cells[i * STRIDE + 1], x = i % w, y = Math.floor(i / w), shape = MUSHROOM_SHAPES[v % MUSHROOM_SHAPES.length];
        if (!seen.designs.includes(v)) seen.designs.push(v);
        if (v === 5 && !lastFruit.has(i) && !lastCharged.has(i + w)) {
          // The charge that made it a cone: a mat cell, not a mushroom, within the rule's reach.
          const beside = [...lastCharged].some((j) => Math.abs((j % w) - (i % w)) <= 4 && Math.abs(Math.floor(j / w) - Math.floor(i / w) - 1) <= 3);
          if (beside) seen.coneOnPlain++;
        }
        const open = shape.filter(([dx, dy]) => x + dx >= 0 && x + dx < w && y + dy >= 0 && fruitAt((y + dy) * w + x + dx) && cells[((y + dy) * w + x + dx) * STRIDE + 1] === v).length;
        if (open === shape.length) seen.whole++;
      }
      for (const i of lastFruit) if (!fruit.has(i) && cells[i * STRIDE] === M.Soil) seen.crumbled++;
      lastFruit = fruit;
      lastCharged = charged;
    },
    expect(seen) {
      if (!seen.whole) return "no mushroom ever stood whole";
      if (seen.designs.length < 2) return `only ${seen.designs.length} design came up`;
      if (!seen.designs.includes(5)) return "the moonwater-fed mat fruited no blue cone";
      if (!seen.coneOnPlain) return "no blue cone rose from a plain cell beside the charge";
      if (!seen.crumbled) return "no mushroom cell ever crumbled back to soil";
      return null;
    },
    };
  })(),
];

// [crown x, species, flags] for the dry heads. The first shower lands at 78 and the second at 24; a landing
// reaches 26 cells. FROZEN_CROWN and SHELTERED_CROWN stand well inside the first one's reach.
const DRY_CROWNS = [[1, 3, 0], [20, 5, 0], [32, 0, 0], [44, 1, 0], [56, 4, CELL_FLAG.Cosmic], [66, 6, CELL_FLAG.Frozen], [86, 2, 0], [102, 7, 0]];
const FROZEN_CROWN = 5;
const SHELTERED_CROWN = 7;
const WATERED = 20;

// BLOOM_SHAPES 0 (cornflower) and 5 (lavender) from sim/src/lib.rs, for the cut-bloom scenario.
const CUT_BLOOM_SHAPES = {
  0: [[0, -1], [-1, 0], [1, 0], [0, -2], [-1, -1], [1, -1], [0, -3], [-1, -2], [1, -2], [0, -4], [-1, -3], [1, -3], [-2, -2], [2, -2], [0, -5], [-1, -4], [1, -4], [-2, -3], [2, -3], [0, -6], [-1, -5], [1, -5], [-2, -4], [2, -4], [-3, -3], [3, -3], [0, -7], [-1, -6], [1, -6], [-2, -5], [2, -5], [-3, -4], [3, -4], [0, -8], [-1, -7], [1, -7], [-2, -6], [2, -6], [-3, -5], [3, -5], [-4, -4], [4, -4], [-1, -8], [1, -8], [-2, -7], [2, -7], [-3, -6], [3, -6], [-4, -5], [4, -5], [-1, -9], [-2, -8], [1, -9], [2, -8], [-3, -7], [3, -7], [-4, -6], [4, -6], [-5, -5], [5, -5], [-3, -8], [3, -8], [-4, -7], [4, -7], [-3, -9], [-4, -8], [3, -9], [4, -8], [-5, -7], [5, -7]],
  5: [[0, -1], [-1, 0], [1, 0], [0, -2], [-1, -1], [1, -1], [0, -3], [-1, -2], [1, -2], [0, -4], [-1, -3], [1, -3], [-2, -2], [2, -2], [0, -5], [-1, -4], [1, -4], [0, -6], [-1, -5], [1, -5], [-2, -4], [2, -4], [0, -7], [-1, -6], [1, -6], [0, -8], [-1, -7], [1, -7], [-2, -6], [2, -6], [0, -9], [0, -10], [-1, -9], [1, -9]],
};

// The tulip cup and the nodding bluebell, BLOOM_SHAPES 4 and 6, as [crown x, variant, shape]. The
// crowns stand 16 apart, out of each other's reach (HEAD_REACH_X), so neither waits its turn.
// Two crowns seven apart for the turn-taking scenario, as [crown x, variant]: a sunflower and
// a cosmos, the two widest heads.
const TURN_CROWNS = [[14, 3], [21, 7]];

// A poppy and a moonlit sunflower three cells taller, seven apart, as [crown x, crown y, variant,
// flags, shape]: the poppy's petal reaches the sunflower's bud.
const TOUCHING_CROWNS = [
  [10, 13, 1, 0, [[0, -1], [-1, 0], [1, 0], [0, -2], [-1, -1], [1, -1], [-2, 0], [2, 0], [0, -3], [-1, -2], [1, -2], [-2, -1], [2, -1], [-3, 0], [3, 0], [0, -4], [-1, -3], [1, -3], [-2, -2], [2, -2], [-3, -1], [3, -1], [0, -5], [-1, -4], [1, -4], [-2, -3], [2, -3], [-3, -2], [3, -2], [-4, -1], [4, -1], [-1, -5], [1, -5], [-2, -4], [2, -4], [-3, -3], [3, -3], [-4, -2], [4, -2], [-3, -4], [3, -4], [-4, -3], [4, -3], [-5, -2], [5, -2], [-4, -4], [4, -4], [-5, -3], [5, -3], [-4, -5], [-5, -4], [4, -5], [5, -4], [-6, -3], [6, -3], [-5, -5], [-6, -4], [5, -5], [6, -4], [-5, -6], [-6, -5], [5, -6], [6, -5], [-6, -6], [6, -6]]],
  [17, 10, 3, CELL_FLAG.Cosmic, [[0, -1], [-1, 0], [1, 0], [0, -2], [-1, -1], [1, -1], [0, -3], [-1, -2], [1, -2], [-2, -1], [2, -1], [0, -4], [-1, -3], [1, -3], [-2, -2], [2, -2], [-3, -1], [3, -1], [0, -5], [-1, -4], [1, -4], [-2, -3], [2, -3], [-3, -2], [3, -2], [-4, -1], [-3, 0], [4, -1], [3, 0], [0, -6], [-1, -5], [1, -5], [-2, -4], [2, -4], [-3, -3], [3, -3], [-4, -2], [4, -2], [0, -7], [-1, -6], [1, -6], [-2, -5], [2, -5], [-3, -4], [3, -4], [-4, -3], [4, -3], [-5, -2], [5, -2], [0, -8], [-1, -7], [1, -7], [-2, -6], [2, -6], [-3, -5], [3, -5], [-4, -4], [4, -4], [-5, -3], [5, -3], [0, -9], [-1, -8], [1, -8], [-2, -7], [2, -7], [-3, -6], [3, -6], [-4, -5], [4, -5], [-5, -4], [5, -4], [-6, -3], [6, -3], [-1, -9], [1, -9], [-2, -8], [2, -8], [-3, -7], [3, -7], [-4, -6], [4, -6], [-5, -5], [5, -5], [-1, -10], [-2, -9], [1, -10], [2, -9], [-3, -8], [3, -8], [-4, -7], [4, -7], [-5, -6], [5, -6], [-6, -5], [6, -5], [-3, -9], [3, -9], [-4, -8], [4, -8], [-5, -7], [5, -7], [-3, -10], [-4, -9], [3, -10], [4, -9], [-5, -8], [5, -8], [-6, -7], [6, -7]]],
];

const RESHAPED_HEADS = [
  [8, 4, [[0, -1], [-1, 0], [1, 0], [0, -2], [-1, -1], [1, -1], [0, -3], [-1, -2], [1, -2], [-2, -1], [2, -1], [0, -4], [-1, -3], [1, -3], [-2, -2], [2, -2], [0, -5], [-1, -4], [1, -4], [-2, -3], [2, -3], [-3, -2], [3, -2], [0, -6], [-1, -5], [1, -5], [-2, -4], [2, -4], [-3, -3], [3, -3], [0, -7], [-1, -6], [1, -6], [-2, -5], [2, -5], [-3, -4], [3, -4], [-4, -3], [4, -3], [0, -8], [-1, -7], [1, -7], [-2, -6], [2, -6], [-3, -5], [3, -5], [-4, -4], [4, -4], [-3, -6], [3, -6], [-4, -5], [4, -5], [-3, -7], [-4, -6], [3, -7], [4, -6], [-4, -7], [4, -7], [-4, -8], [4, -8]]],
  [24, 6, [[0, -1], [0, -2], [0, -3], [0, -4], [1, -3], [0, -5], [2, -3], [0, -6], [2, -2], [0, -7], [-1, -6], [3, -2], [2, -1], [0, -8], [-2, -6], [4, -2], [3, -1], [2, 0], [0, -9], [-2, -5], [4, -1], [1, -9], [-3, -5], [-2, -4], [4, 0], [1, -10], [-4, -5], [-3, -4], [-2, -3], [2, -10], [-4, -4], [3, -10], [-4, -3], [4, -10], [4, -9], [4, -8], [3, -8], [5, -8], [4, -7], [3, -7], [5, -7], [3, -6], [5, -6]]],
];

// PARITY_ONLY=<text> runs just the scenarios whose name contains it. It exists for
// vacuity-testing: the harness stops at the first failing scenario, so sabotaging a rule that
// several scenarios reach only ever proves the FIRST one notices.
const only = process.env.PARITY_ONLY;
const selected = only ? scenarios.filter((s) => s.name.includes(only)) : scenarios;
if (only && selected.length === 0) throw new Error(`PARITY_ONLY="${only}" matches no scenario`);
for (const s of selected) runScenario(s);
console.log(`Parity harness passed: JS and WASM byte-identical across ${selected.length} scenarios` +
  (only ? ` (filtered by PARITY_ONLY="${only}")` : ""));
