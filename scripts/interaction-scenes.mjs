// The interaction scenes, and the one runner that plays them.
//
// Shared because three tools need exactly these scenes: `interaction:audit`; `audit:drift`,
// which replays them over many seeds to separate a real effect from dice; and `clobber:census`,
// which replays them on the JS mirror with a counter attached to every move. A copied scene
// list would drift from the audit's the first time a check changed, and a measurement taken on
// scenes the audit no longer runs certifies nothing.
//
// What makes a good scene is documented at the top of the audit; read that before adding one.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { compileApp } from "./compile-app.mjs";
import { redmeanDistance } from "./redmean.mjs";

const repoRoot = resolve(import.meta.dirname, "..");

// The REAL renderer, compiled from source. Reimplementing the colour rules here would only
// prove the harness agrees with itself; visibility has to be judged on the pixels the player
// is shown. `root` compiles a different checkout's renderer, for comparing two builds.
export function loadRenderer(name, root = repoRoot) {
  const app = compileApp(name, ["rendering/materialColor.ts", "materials.ts"], { root });
  return {
    colorForCell: app.load("rendering/materialColor").colorForCell,
    materials: app.load("materials"),
    // The mushroom designs as the player is shown them; renderer:probe holds them to the sim's
    // MUSHROOM_SHAPES. Absent from a checkout older than mushrooms.
    mushrooms: app.load("rendering/shapeLanguage").MUSHROOM_CELLS ?? [],
  };
}

const current = loadRenderer("audit-renderer");
export const colorForCell = current.colorForCell;

// Material ids and flag bits come from `materials.ts` itself. They were a hand-typed copy
// here — the kind of mirror this repo keeps having to add a check for — and the copy had
// already fallen behind: it had no `Bedded`.
export const M = current.materials.MATERIAL;
// Mist is steam at this energy; steam made by HEAT is born at 120-230. A check about boiling or
// quenching must count only the hot kind, or moving water alone satisfies it: with every
// thermal steam source off, water.boils and fire.softens would still pass on mist. Read from
// the engine rather than copied, and loudly, so a rename cannot quietly zero the filter.
const engineSource = readFileSync(resolve(repoRoot, "app/src/engine.ts"), "utf8");
const mistEnergy = engineSource.match(/^const MIST_ENERGY = (\d+);$/m);
if (!mistEnergy) throw new Error("interaction-scenes: MIST_ENERGY not found in app/src/engine.ts; the thermal-steam checks need it");
export const MIST_ENERGY = Number(mistEnergy[1]);
// How far a seed looks for another plant before it will germinate, read the same way.
const plantSpacing = engineSource.match(/^const PLANT_SPACING = (\d+);$/m);
if (!plantSpacing) throw new Error("interaction-scenes: PLANT_SPACING not found in app/src/engine.ts; the crowding check needs it");
const PLANT_SPACING = Number(plantSpacing[1]);
const thermalSteam = (g, before) => g.appeared(M.Steam, before).filter((i) => g.energyAt(i) > MIST_ENERGY);
// Steam in a body of at least `n` touching cells (diagonals count): what a player reads as a
// puff rather than as a dotted thread. It reads only kinds, so it credits nothing but cells.
function steamInBodies(g, n) {
  const seen = new Uint8Array(g.size), out = [];
  for (const start of g.all(M.Steam)) {
    if (seen[start]) continue;
    const body = [start];
    seen[start] = 1;
    for (let k = 0; k < body.length; k++) {
      const [x, y] = g.xyOf(body[k]);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (g.kindAt(x + dx, y + dy) !== M.Steam) continue;
        const j = (y + dy) * g.w + x + dx;
        if (!seen[j]) { seen[j] = 1; body.push(j); }
      }
    }
    if (body.length >= n) out.push(...body);
  }
  return out;
}
export const F = current.materials.CELL_FLAG;
// On a wellspring, a lesson learned under ice and held until the ice is gone.
const TAUGHT = current.materials.WELLSPRING_TAUGHT;
export const STRIDE = 8;

// Mushrooms are fungus cells that stand in the air above a feeding mat. A check about the mat
// itself growing must not credit them: several checks read "fungus appeared" as the mat
// growing.
const FRUIT = current.materials.MUSHROOM_FRUIT, FRUIT_BASE = current.materials.MUSHROOM_BASE;
const matGrew = (g, before) => g.appeared(M.Fungus, before).filter((i) => !g.hasFlag(i, FRUIT));
// The design a cosmic mat fruits, the blue cone. Read from the engine, like MIST_ENERGY above.
const cosmicDesign = engineSource.match(/^const FRUIT_COSMIC_DESIGN = (\d+);$/m);
if (!cosmicDesign) throw new Error("interaction-scenes: FRUIT_COSMIC_DESIGN not found in app/src/engine.ts; the blue cone check needs it");
const COSMIC_DESIGN = Number(cosmicDesign[1]);
// Every cell of each mushroom standing whole, as drawn: a base and all of its design's cells.
function wholeMushrooms(g) {
  const out = [];
  for (let i = 0; i < g.size; i++) {
    if (g.kindOf(i) !== M.Fungus || !g.hasFlag(i, FRUIT) || !g.hasFlag(i, FRUIT_BASE)) continue;
    const v = g.cells[i * STRIDE + 1], [x, y] = g.xyOf(i);
    const design = current.mushrooms[v % current.mushrooms.length];
    const cells = design.map(({ dx, dy }) => [x + dx, y + dy])
      .filter(([cx, cy]) => cx >= 0 && cy >= 0 && cx < g.w && cy < g.h).map(([cx, cy]) => cy * g.w + cx);
    if (cells.length === design.length && cells.every((j) => g.kindOf(j) === M.Fungus && g.hasFlag(j, FRUIT) && g.cells[j * STRIDE + 1] === v)) {
      out.push(...cells);
    }
  }
  return out;
}

// How many sim ticks a player sees per second. A tick is NOT a frame: `App.tsx` ticks at most
// once per animation frame, and only once SIM_TICK_MS has passed since the last tick, so on a
// 60 Hz display a tick lands every ceil(SIM_TICK_MS / 16.7ms) frames. Every seconds figure a
// harness prints goes through this. Hard-coding 60 makes every duration read three times too
// short: the shipped bundle runs about 20 ticks/s at 60 frames/s.
const simTickMs = readFileSync(resolve(repoRoot, "app/src/App.tsx"), "utf8").match(/^const SIM_TICK_MS = (\d+);$/m);
if (!simTickMs) throw new Error("interaction-scenes: SIM_TICK_MS not found in app/src/App.tsx; the audit cannot turn ticks into seconds without it");
export const TICKS_PER_SECOND = 60 / Math.ceil(Number(simTickMs[1]) / (1000 / 60));

// What "visible" means, in units the player experiences. A cell is 4 screen pixels at the
// shipped 220x140 grid, so a one-cell outcome is a 4x4 speck and a 10-tick one is half a second.
export const MIN_CELLS = 4;      // measured over the outcome's whole life, not at one instant
export const MIN_TICKS = 30;     // about 1.5 s of play on a 60 Hz display, not the 0.5 s once written here
export const MIN_CONTRAST = 24;  // below this the outcome is the same colour as what it replaced

// Engines, as the runner sees them: create a board, paint it, tick it, read its bytes.
export function wasmEngine(exports) {
  return {
    create(w, h, seed) {
      const uni = exports.universe_new(w, h, seed);
      return {
        paint: (x, y, r, mat, d) => exports.universe_paint(uni, x, y, r, mat, d),
        tick: () => exports.universe_tick(uni),
        view: () => new Uint8Array(exports.memory.buffer, exports.universe_cells_ptr(uni), exports.universe_cells_byte_len(uni)),
        free: () => exports.universe_free(uni),
      };
    },
  };
}

/** The shipped wasm build of a checkout — this one unless `root` says otherwise. */
export async function loadWasmEngine(root = repoRoot) {
  const bytes = readFileSync(resolve(root, "app/public/sim/cozy_sandbox_sim.wasm"));
  const { instance } = await WebAssembly.instantiate(bytes, {});
  return wasmEngine(instance.exports);
}

/** The JS mirror. `create` also hands back the engine itself, so a tool can hook it. */
export function jsEngine(createFallbackEngine) {
  return {
    create(w, h, seed) {
      const engine = createFallbackEngine(w, h, seed);
      return {
        engine,
        paint: (x, y, r, mat, d) => engine.paint(x, y, r, mat, d),
        tick: () => engine.tick(),
        view: () => engine.getCellBytes(),
        free: () => engine.dispose(),
      };
    },
  };
}


// A check's `outcome` returns the CELL INDICES that are the interaction, not a boolean.
// That buys two things at once: an empty list means "has not happened yet", and a non-empty
// one can be measured — how many cells, for how long, and how different they look from what
// they replaced. Most helpers are phrased against the `before` snapshot, so a check counts
// what the rule produced rather than what the scene was painted with.
export function grid(cells, w, h) {
  const u16 = (i, off) => cells[i * STRIDE + off] | (cells[i * STRIDE + off + 1] << 8);
  const kindOf = (i) => cells[i * STRIDE];
  const isFlagged = (i, flag) => (u16(i, 6) & flag) !== 0;
  const size = w * h;
  const collect = (pred) => {
    const out = [];
    for (let i = 0; i < size; i++) if (pred(i)) out.push(i);
    return out;
  };
  return {
    w, h, cells, size,
    kindOf, ageAt: (i) => u16(i, 2), energyAt: (i) => u16(i, 4), hasFlag: isFlagged,
    kindAt: (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : cells[(y * w + x) * STRIDE]),
    xyOf: (i) => [i % w, Math.floor(i / w)],
    count: (kind) => collect((i) => kindOf(i) === kind).length,
    all: (kind) => collect((i) => kindOf(i) === kind),
    // Cells that BECAME this kind — never the ones the scene was painted with.
    appeared: (kind, before) => collect((i) => kindOf(i) === kind && before.kindOf(i) !== kind),
    // Cells that STOPPED being this kind; their colour change is still what the player sees.
    vanished: (kind, before) => collect((i) => kindOf(i) !== kind && before.kindOf(i) === kind),
    gained: (kind, flag, before) =>
      collect((i) => kindOf(i) === kind && isFlagged(i, flag) && !(before.kindOf(i) === kind && before.hasFlag(i, flag))),
    lost: (kind, flag, before) =>
      collect((i) => kindOf(i) === kind && !isFlagged(i, flag) && before.kindOf(i) === kind && before.hasFlag(i, flag)),
  };
}

// The colour the player actually sees for one cell, from the shipped renderer. `time` is
// pinned so an animated material is sampled at the same phase before and after — otherwise
// a fire's own flicker would masquerade as the interaction's contrast.
function renderedColor(colorForCell, g, i) {
  const [x, y] = g.xyOf(i);
  const o = i * STRIDE;
  return colorForCell({
    kind: g.cells[o], variant: g.cells[o + 1],
    age: g.cells[o + 2] | (g.cells[o + 3] << 8),
    energy: g.cells[o + 4] | (g.cells[o + 5] << 8),
    flags: g.cells[o + 6] | (g.cells[o + 7] << 8),
    time: 0, cells: g.cells, width: g.w, height: g.h, x, y,
  });
}

// Median, not max: one freak cell should not carry a whole interaction's contrast score.
function medianContrast(colorForCell, now, before, indices) {
  if (!indices.length) return 0;
  const d = indices.map((i) => redmeanDistance(renderedColor(colorForCell, now, i), renderedColor(colorForCell, before, i)));
  d.sort((a, b) => a - b);
  return d[Math.floor(d.length / 2)];
}

/**
 * The audit's verdict on one run of one check — the ONE definition of "passes", shared by
 * `interaction:audit` and `audit:drift` so the two can never disagree about it. `r` is a
 * `runCheck` result spread over its check (so `ticks` and `absent` are present).
 *
 *   vacuous      the predicate was already true on the painted scene
 *   unreachable  it never happened — or, for an `absent` check, it happened, or the state
 *                its `requires` names never held, so its absence proves nothing
 *   faint       it happened but missed a visibility floor; `why` names each one missed
 */
export function auditVerdict(r) {
  if (r.vacuous) return { kind: "vacuous", why: ["true before any tick"] };
  if (r.absent) {
    if (r.firstTick >= 0) return { kind: "unreachable", why: [`leaked at tick ${r.firstTick}`] };
    if (!r.exercised) return { kind: "unreachable", why: ["its precondition never held"] };
    return { kind: "pass", why: [] };
  }
  if (r.firstTick < 0) return { kind: "unreachable", why: [`never happened in ${r.ticks} ticks`] };
  const why = [];
  if (r.spreadCells < MIN_CELLS) why.push(`${r.spreadCells} cells < ${MIN_CELLS}`);
  if (r.visibleTicks < MIN_TICKS) why.push(`shown ${r.visibleTicks} ticks < ${MIN_TICKS}`);
  if (r.contrast < MIN_CONTRAST) why.push(`contrast ${Math.round(r.contrast)} < ${MIN_CONTRAST}`);
  return why.length ? { kind: "faint", why } : { kind: "pass", why: [] };
}

/**
 * Play one check's scene on `engine` and measure its outcome through `colorForCell`.
 * Both are parameters so the same scenes can be run on the shipped build (the audit), on the
 * JS mirror with hooks attached (the clobber census), or on another checkout's build (the
 * drift comparison) — without a second copy of any scene.
 */
export function runCheck(check, { engine, colorForCell }) {
  const { w, h, seed, ticks, paint, act, outcome, absent, requires } = check;
  const uni = engine.create(w, h, seed);
  const view = () => uni.view();
  const brush = (x, y, r, mat, d = 100) => uni.paint(x, y, r, mat, d);
  paint(brush);
  for (let x = 1; x < w; x += 3) brush(x, h - FLOOR_FROM_BOTTOM, 1, M.Wall);

  // The scene exactly as painted. Every helper is phrased against it, so a check reports
  // what the rule produced, never what the brush put down.
  const before = grid(view().slice(), w, h);
  const memo = {};
  let prev = before;
  if (outcome(grid(view(), w, h), before, memo, prev).length) {
    uni.free();
    return { firstTick: 0, vacuous: true };
  }

  let firstTick = -1, peakCells = 0, visibleTicks = 0, peakSnapshot = null, peakIndices = [];
  // Every cell the outcome has ever occupied. A gradual rule — a fungus mat turning back to
  // soil one cell at a time — is plainly visible over its life while never exceeding one
  // cell at any instant, so peak alone would call it invisible.
  const touched = new Set();
  // An `absent` check passes by NOT seeing something, so it passes just as well when its scene
  // never set up the thing it guards. `requires(now, before)` names that state; it must hold on
  // at least one tick. Without it, the hearth's absent check would pass with its ice, or its
  // flame, taken out of the scene.
  let exercised = !requires;
  // Watched for the check's whole duration, not a fixed window after it first fires. A
  // capped window scored slow rules — stone erosion, a fungus mat reverting — as invisible
  // purely because they were still going when the stopwatch ran out. Each check's `ticks`
  // is therefore the honest question: is this visible within a session this long?
  for (let t = 1; t <= ticks; t++) {
    // Some claims are about what the player does *later* — erasing a block, lifting the ice
    // off a wellspring. `act` is that second gesture, mid-run.
    if (act) act(brush, t);
    uni.tick();
    const now = grid(view(), w, h);
    // `prev` is last tick, for rules whose outcome is a transition rather than a state:
    // "was glass, is sand now" is exact where "there is sand" is drowned out by the bed.
    const cellsHit = outcome(now, before, memo, prev);
    if (!exercised && requires(now, before)) exercised = true;
    prev = grid(view().slice(), w, h);
    if (!cellsHit.length) continue;
    if (firstTick < 0) firstTick = t;
    visibleTicks++;
    for (const i of cellsHit) touched.add(i);
    if (cellsHit.length > peakCells) {
      peakCells = cellsHit.length;
      peakIndices = cellsHit;
      peakSnapshot = grid(view().slice(), w, h);
    }
  }
  // Contrast is against the scene as painted, unless the check set `memo.against` to a grid
  // of its own. An outcome that UNDOES an intermediate state — soot rinsed off a rock that was
  // painted clean — would otherwise be scored as clean stone against clean stone, when what
  // the player sees is black turning clean.
  const contrast = peakSnapshot ? medianContrast(colorForCell, peakSnapshot, memo.against ?? before, peakIndices) : 0;
  uni.free();
  return { firstTick, vacuous: false, peakCells, spreadCells: touched.size, visibleTicks, contrast, absent, exercised };
}

// Every scene gets a wall floor four rows off the bottom, painted by runCheck AFTER the
// scene itself. Painting it first was a trap: a radius-3 blob near the bottom punched a
// hole straight through the floor, and the liquid under test drained away through it.
export const FLOOR_FROM_BOTTOM = 4;

// The rocket launch fixture three scenes share: a default-brush pile with a default-brush flame
// dropped on its top. See `rocket.climbs`.
const launchFixture = (p) => { p(15, 37, 4, M.Rocket); p(15, 31, 4, M.Fire); };


// A play-width soil bed, a seed every seven cells and one watering, as a player plants a row.
const wideMeadow = (p) => {
  for (let x = 4; x <= 215; x++) p(x, 40, 3, M.Soil, 55);
  for (let x = 8; x <= 212; x += 7) p(x, 35, 0, M.Seed);
  for (let x = 6; x <= 214; x += 4) p(x, 30, 1, M.Water);
};
// BLOOM_SHAPES 3, 4 and 6 from sim/src/lib.rs, written out because these checks witness
// exactly them: retuning any of these shapes should have to come through here.
const RESHAPED_HEADS = {
  3: [[0, -1], [-1, 0], [1, 0], [0, -2], [-1, -1], [1, -1], [0, -3], [-1, -2], [1, -2], [-2, -1], [2, -1], [0, -4], [-1, -3], [1, -3], [-2, -2], [2, -2], [-3, -1], [3, -1], [0, -5], [-1, -4], [1, -4], [-2, -3], [2, -3], [-3, -2], [3, -2], [-4, -1], [-3, 0], [4, -1], [3, 0], [0, -6], [-1, -5], [1, -5], [-2, -4], [2, -4], [-3, -3], [3, -3], [-4, -2], [4, -2], [0, -7], [-1, -6], [1, -6], [-2, -5], [2, -5], [-3, -4], [3, -4], [-4, -3], [4, -3], [-5, -2], [5, -2], [0, -8], [-1, -7], [1, -7], [-2, -6], [2, -6], [-3, -5], [3, -5], [-4, -4], [4, -4], [-5, -3], [5, -3], [0, -9], [-1, -8], [1, -8], [-2, -7], [2, -7], [-3, -6], [3, -6], [-4, -5], [4, -5], [-5, -4], [5, -4], [-6, -3], [6, -3], [-1, -9], [1, -9], [-2, -8], [2, -8], [-3, -7], [3, -7], [-4, -6], [4, -6], [-5, -5], [5, -5], [-1, -10], [-2, -9], [1, -10], [2, -9], [-3, -8], [3, -8], [-4, -7], [4, -7], [-5, -6], [5, -6], [-6, -5], [6, -5], [-3, -9], [3, -9], [-4, -8], [4, -8], [-5, -7], [5, -7], [-3, -10], [-4, -9], [3, -10], [4, -9], [-5, -8], [5, -8], [-6, -7], [6, -7]],
  4: [[0, -1], [-1, 0], [1, 0], [0, -2], [-1, -1], [1, -1], [0, -3], [-1, -2], [1, -2], [-2, -1], [2, -1], [0, -4], [-1, -3], [1, -3], [-2, -2], [2, -2], [0, -5], [-1, -4], [1, -4], [-2, -3], [2, -3], [-3, -2], [3, -2], [0, -6], [-1, -5], [1, -5], [-2, -4], [2, -4], [-3, -3], [3, -3], [0, -7], [-1, -6], [1, -6], [-2, -5], [2, -5], [-3, -4], [3, -4], [-4, -3], [4, -3], [0, -8], [-1, -7], [1, -7], [-2, -6], [2, -6], [-3, -5], [3, -5], [-4, -4], [4, -4], [-3, -6], [3, -6], [-4, -5], [4, -5], [-3, -7], [-4, -6], [3, -7], [4, -6], [-4, -7], [4, -7], [-4, -8], [4, -8]],
  6: [[0, -1], [0, -2], [0, -3], [0, -4], [1, -3], [0, -5], [2, -3], [0, -6], [2, -2], [0, -7], [-1, -6], [3, -2], [2, -1], [0, -8], [-2, -6], [4, -2], [3, -1], [2, 0], [0, -9], [-2, -5], [4, -1], [1, -9], [-3, -5], [-2, -4], [4, 0], [1, -10], [-4, -5], [-3, -4], [-2, -3], [2, -10], [-4, -4], [3, -10], [-4, -3], [4, -10], [4, -9], [4, -8], [3, -8], [5, -8], [4, -7], [3, -7], [5, -7], [3, -6], [5, -6]],
};
// Every head of this species standing whole: its rooted crown with all of its shape open, or
// all but one (the pollen wedge `a_bud_opens_into_a_petal_crown` allows).
function wholeHeads(g, variant) {
  const shape = RESHAPED_HEADS[variant], out = [];
  const ours = (x, y) => g.kindAt(x, y) === M.Flower && g.cells[(y * g.w + x) * STRIDE + 1] === variant;
  for (const crown of g.all(M.Flower)) {
    const [cx, cy] = g.xyOf(crown);
    if (g.cells[crown * STRIDE + 1] !== variant || !g.hasFlag(crown, F.Rooted)) continue;
    const open = shape.filter(([dx, dy]) => ours(cx + dx, cy + dy));
    if (open.length >= shape.length - 1) out.push(crown, ...open.map(([dx, dy]) => (cy + dy) * g.w + cx + dx));
  }
  return out;
}

// A bed blooms in two waves (HEAD_REACH_X in sim/src/lib.rs). The second opens as the first
// sheds, its last heads near five minutes in and fully open about fifteen seconds later, so a
// check that waits for a given head waits for both. At 6000 ticks a sunflower that had waited
// out its neighbour's last petals was still opening when the check stopped looking.
const TWO_WAVES = 7200;

// Every plant standing under a rooted crown: its stalk (the run of Stem straight under the
// crown), its leaves (Stem beside that run, not itself standing on Stem, and a long leaf's tip
// one cell further out) with how many rows carry one and how many reach two cells, and its head (Flower
// of its species within the widest head's reach of the crown: six either side, ten up).
function grownPlants(g) {
  const plants = [];
  for (const crown of g.all(M.Flower)) {
    if (!g.hasFlag(crown, F.Rooted)) continue;
    const [x, cy] = g.xyOf(crown), variant = g.cells[crown * STRIDE + 1];
    const stalk = [], leaves = [], head = [];
    let leafRows = 0, longLeaves = 0;
    for (let y = cy + 1; y < g.h && g.kindAt(x, y) === M.Stem; y++) {
      stalk.push(y * g.w + x);
      for (const s of [-1, 1]) {
        if (g.kindAt(x + s, y) !== M.Stem || g.kindAt(x + s, y + 1) === M.Stem) continue;
        leaves.push(y * g.w + x + s);
        leafRows++;
        if (g.kindAt(x + 2 * s, y) !== M.Stem || g.kindAt(x + 2 * s, y + 1) === M.Stem) continue;
        leaves.push(y * g.w + x + 2 * s);
        longLeaves++;
      }
    }
    for (let y = cy - 10; y <= cy; y++) for (let hx = x - 6; hx <= x + 6; hx++) {
      if (g.kindAt(hx, y) === M.Flower && g.cells[(y * g.w + hx) * STRIDE + 1] === variant) head.push(y * g.w + hx);
    }
    plants.push({ crown, stalk, leaves, leafRows, longLeaves, head, age: g.cells[crown * STRIDE + 2] | (g.cells[crown * STRIDE + 3] << 8) });
  }
  return plants;
}

// The flame stem.burns sweeps over its garden. Its witness skips stalks under these strokes,
// because a stalk the brush painted over did not catch.
const STEM_FLAMES = Array.from({ length: 9 }, (_, k) => [14 + 4 * k, 14]);

// Stardust that a `from` cell BECAME this tick (where `where` allows), followed as it drifts.
// Stardust never comes to rest: every other tick it steps down, sideways or up a diagonal, so a
// witness that counts the cell it appeared in loses it within a few ticks. A grain is followed
// by identity, not by place: a move carries its bytes, and its age rises by exactly one a tick,
// so it is the cell beside it holding stardust of its variant one tick older. Following
// whatever stardust stepped in next door credits other grains: on the meteor scene, mostly
// trail-spark dust.
const driftingStardust = (from, where = () => true) => (g, before, memo, prev) => {
  memo.grains ??= new Map();
  const variant = (i) => g.cells[i * STRIDE + 1];
  const age = (i) => g.cells[i * STRIDE + 2] | (g.cells[i * STRIDE + 3] << 8);
  const now = new Map();
  for (const [i, grain] of memo.grains) {
    const [x, y] = g.xyOf(i);
    for (const [dx, dy] of [[0, 0], [0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0], [-1, -1], [1, -1]]) {
      const j = (y + dy) * g.w + x + dx;
      if (g.kindAt(x + dx, y + dy) !== M.Stardust || now.has(j)) continue;
      if (variant(j) === grain.variant && age(j) === grain.age + 1) { now.set(j, { variant: grain.variant, age: grain.age + 1 }); break; }
    }
  }
  // Born this tick: a cell written this tick reads age 0. A grain that drifted into the cell
  // `from` just left is older.
  for (let i = 0; i < g.size; i++) {
    if (g.kindOf(i) === M.Stardust && prev.kindOf(i) === from && age(i) === 0 && where(g, i)) now.set(i, { variant: variant(i), age: 0 });
  }
  memo.grains = now;
  return [...now.keys()];
};

// A wall brick warm through the masonry and not touching the flame, as the hearth rule reads it:
// it touches a brick that touches the flame. Fire is the only flame the scene using it has.
const AROUND = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
const touchesFire = (g, x, y) => AROUND.some(([dx, dy]) => g.kindAt(x + dx, y + dy) === M.Fire);
const warmThroughMasonry = (g, x, y) => g.kindAt(x, y) === M.Wall && !touchesFire(g, x, y) &&
  AROUND.some(([dx, dy]) => g.kindAt(x + dx, y + dy) === M.Wall && touchesFire(g, x + dx, y + dy));

// Whether any of the eight cells around `i` (the engine's neighbour scan) satisfies
// `pred(kind, index)`.
const HEAT = (k) => k === M.Fire || k === M.Lava || k === M.Meteor;
const touching = (g, i, pred) => {
  const [x, y] = g.xyOf(i);
  return AROUND.some(([dx, dy]) => { const k = g.kindAt(x + dx, y + dy); return k >= 0 && pred(k, (y + dy) * g.w + x + dx); });
};
// What a seed's sky may hold for it to germinate (`isGrowable` in the engine).
const growable = (k) => k === M.Empty || k === M.Water || k === M.Moonwater;
// A seed that could sprout, grounded and open above, that water and oil both touch: the state
// the three oil-on-a-seed checks guard. Grounded is on soil or on a rooted seed, as germination
// reads it; without that the seed cannot sprout whatever the oil does (all three would pass
// with the soil painted as wall).
const WATERED_OILED_SEED = (g) => g.all(M.Seed).some((i) => {
  const [x, y] = g.xyOf(i);
  const below = (y + 1) * g.w + x;
  const grounded = g.kindAt(x, y + 1) === M.Soil || (g.kindAt(x, y + 1) === M.Seed && g.hasFlag(below, F.Rooted));
  return grounded && growable(g.kindAt(x, y - 1)) && touching(g, i, (k) => k === M.Water) && touching(g, i, (k) => k === M.Oil);
});
// The wall column `wall.resists` paints at x = 17, above the floor bricks.
const inWallColumn = (g, i) => { const [x, y] = g.xyOf(i); return x >= 16 && x <= 18 && y <= 20; };
// A frozen seed that would germinate if it thawed: on soil, open above, and damp.
const FROZEN_READY_SEED = (g) => g.all(M.Seed).some((i) => {
  const [x, y] = g.xyOf(i);
  return g.hasFlag(i, F.Frozen) && g.kindAt(x, y + 1) === M.Soil && growable(g.kindAt(x, y - 1)) && g.energyAt(i) > 70;
});

// An oil slick three rows deep on a walled pond, for the sheen checks.
const OIL_POND = (p) => {
  for (let y = 32; y <= 46; y++) { p(6, y, 0, M.Wall); p(58, y, 0, M.Wall); }
  for (let x = 8; x <= 56; x++) for (let y = 41; y <= 45; y++) p(x, y, 0, M.Water);
  for (let x = 8; x <= 56; x++) p(x, 38, 0, M.Oil);
};

// The eraser dabs that clear the ice round a wellspring painted at (20, 14) without touching
// it: every dab in the box around it whose plus misses the spring's own five cells.
const SPRING_CELLS = [[20, 13], [19, 14], [20, 14], [21, 14], [20, 15]];
const SPRING_THAW = [];
for (let y = 10; y <= 18; y++) for (let x = 16; x <= 24; x++) {
  const dab = [[x, y], [x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]];
  if (!dab.some(([a, b]) => SPRING_CELLS.some(([c, d]) => a === c && b === d))) SPRING_THAW.push([x, y]);
}

// Stardust dropped on a fungus mat, with no moonwater anywhere: the only way a fungus cell
// here turns cosmic. Both `stardust.energizes` and `fungus.cosmic` claim this rule.
const STARDUST_ON_FUNGUS = { w: 30, h: 26, ticks: 2000,
  // 32 of 32, 11 cells at the least; 0 of 32 with stardust kept from charging fungus in the JS mirror.
  paint: (p) => { p(15, 20, 3, M.Fungus); p(15, 16, 2, M.Stardust); },
  outcome: (g, before) => g.gained(M.Fungus, F.Cosmic, before) };


export const CHECKS = [
  // ---- Hard materials -----------------------------------------------------------------
  { m: "Wall", covers: "wall.anchored", role: "stays anchored where natural stone falls", w: 24, h: 24, seed: 1, ticks: 120,
    paint: (p) => { p(8, 8, 1, M.Wall); p(16, 8, 1, M.Stone); },
    outcome: (g, before) => (g.kindAt(8, 8) === M.Wall ? g.appeared(M.Stone, before) : []) },
  { m: "Wall", covers: "wall.stains", role: "takes soot from smoke", w: 24, h: 24, seed: 2, ticks: 600,
    paint: (p) => { p(12, 18, 2, M.Wood); p(12, 16, 1, M.Fire); p(12, 10, 3, M.Wall); },
    outcome: (g, before) => g.gained(M.Wall, F.Scorched, before) },
  { m: "Stone", covers: "stone.slumps", role: "falls when left unsupported", w: 24, h: 24, seed: 3, ticks: 120,
    paint: (p) => { p(12, 8, 2, M.Stone); },
    outcome: (g, before) => g.appeared(M.Stone, before) },
  { m: "Stone", covers: "stone.slumps", role: "a pillar holds", w: 24, h: 30, seed: 158, ticks: 600,
    absent: true,
    // A five-wide stone pillar standing on the floor, painted as a block so every column reaches
    // the floor (the brush's own disc leaves its edge columns a row short, and those drop). The
    // witness is stone anywhere it was not painted. It never appears, on 32 of 32; with stone
    // slipping diagonally like sand in the JS mirror it leaks from the first tick, 70 cells over
    // the run, on 32 of 32. It requires stone resting on something with open air diagonally
    // below it, where a grain would slip, so it fails with the pillar painted as wall.
    paint: (p) => { for (let y = 8; y <= 25; y++) for (let x = 11; x <= 13; x++) p(x, y, 1, M.Stone); },
    requires: (g) => g.all(M.Stone).some((i) => {
      const [x, y] = g.xyOf(i);
      return g.kindAt(x, y + 1) !== M.Empty && (g.kindAt(x - 1, y + 1) === M.Empty || g.kindAt(x + 1, y + 1) === M.Empty);
    }),
    outcome: (g, before) => g.appeared(M.Stone, before) },
  { m: "Stone", covers: "stone.hosts", role: "hosts moss on damp stone", w: 30, h: 24, seed: 4, ticks: 1200,
    paint: (p) => { p(15, 18, 3, M.Stone); p(15, 14, 2, M.Water); p(10, 18, 1, M.Moss); },
    outcome: (g, before) => g.appeared(M.Moss, before) },
  { m: "Stone", covers: "stone.born", role: "is born from lava cooling", w: 30, h: 26, seed: 5, ticks: 900,
    paint: (p) => { p(15, 20, 3, M.Lava); p(15, 12, 3, M.Water); },
    outcome: (g, before) => g.appeared(M.Stone, before) },
  // "Sustained water" means a stream, and the game has exactly one endless source, so this
  // paints one: a wellspring above a stone mound, pouring over it. A finite blob of water
  // pools in the first hollow it wears and then stops flowing — which is the rule working,
  // not failing, but it makes a poor exhibit for a clause about SUSTAINED water.
  { m: "Stone", covers: "stone.erodes", role: "erodes into sand under sustained water", w: 220, h: 140, seed: 6, ticks: 4000,
    // The real board, because a spring's pool scales with the board: in a 30x26 box a spring
    // fills the box to its own height inside 400 ticks and the rock is under a lake before it
    // can wear. A default-brush boulder with a spring pouring onto it is the scene a player
    // makes.
    paint: (p) => {
      for (const [x, y] of [[110, 128], [104, 130], [116, 130], [110, 122]]) p(x, y, 4, M.Stone);
      p(110, 100, 1, M.Wellspring); p(110, 97, 1, M.Water);
    },
    outcome: (g, before) => g.appeared(M.Sand, before) },

  // ---- Powders and liquids ------------------------------------------------------------
  { m: "Sand", covers: "sand.clumps", role: "clumps wet when watered", w: 24, h: 24, seed: 7, ticks: 300,
    paint: (p) => { p(12, 18, 3, M.Sand); p(12, 13, 2, M.Water); },
    outcome: (g, before) => g.gained(M.Sand, F.Wet, before) },
  { m: "Sand", covers: "sand.clumps", role: "falls at half pace when wet", w: 26, h: 64, seed: 143, ticks: 400,
    // The check above sees sand get wet, not slow: with wet sand let move every tick in the
    // JS mirror it still passes. Here a pile on a wall shelf is watered, then the shelf is
    // erased under it. Wet sand falls a cell every other tick and dry sand two cells every
    // tick, so the witness is a wet grain that fell into its cell last tick and held still this
    // one with air under it: a clump falling at half pace, which a dry grain never does. Review
    // found that without the fall, wet sand that never moved at all passed. 32 of 32, thin by
    // nature (46 ticks: the fall is 46 rows, a hang on every other tick); 0 of 32 without the
    // water, with wet sand let move every tick, or with it never moving.
    paint: (p) => { for (let x = 9; x <= 17; x++) p(x, 14, 1, M.Wall); p(13, 11, 2, M.Sand); },
    act: (p, t) => {
      if (t === 20) p(13, 6, 1, M.Water);
      if (t === 120) for (let x = 9; x <= 17; x++) p(x, 14, 1, M.Empty);
    },
    outcome: (g, before, memo, prev) => {
      const back = memo.back ?? before; // the board two ticks back
      memo.back = prev;
      return g.all(M.Sand).filter((i) => {
        if (prev.kindOf(i) !== M.Sand || !prev.hasFlag(i, F.Wet) || back.kindOf(i) === M.Sand) return false;
        const [x, y] = g.xyOf(i);
        return prev.kindAt(x, y + 1) === M.Empty && g.kindAt(x, y + 1) === M.Empty;
      });
    } },
  { m: "Sand", covers: "sand.vitrifies", role: "fuses into glass under lava", w: 30, h: 26, seed: 8, ticks: 900,
    paint: (p) => { p(15, 20, 3, M.Sand); p(15, 15, 2, M.Lava); },
    outcome: (g, before) => g.appeared(M.Glass, before) },
  { m: "Sand", covers: "sand.settles", role: "sinks through a pond to the bed", w: 30, h: 28, seed: 132, ticks: 600,
    // Poured onto a walled pond from above, the way a player makes a lake bed. The outcome is
    // sand with water above it in its own column — sand that got UNDER the surface, which a
    // grain resting on top of the pond can never satisfy.
    paint: (p) => {
      for (let y = 18; y <= 25; y++) for (let x = 9; x <= 21; x++) p(x, y, 1, M.Water);
      p(15, 8, 3, M.Sand);
      for (let x = 6; x <= 24; x++) p(x, 26, 1, M.Wall);
      for (let y = 12; y <= 26; y++) { p(7, y, 1, M.Wall); p(23, y, 1, M.Wall); }
    },
    outcome: (g) => g.all(M.Sand).filter((i) => {
      const [x, y] = g.xyOf(i);
      for (let ay = y - 1; ay >= 0; ay--) {
        const above = g.kindAt(x, ay);
        if (above === M.Water) return true;
        if (above !== M.Sand) return false;
      }
      return false;
    }) },
  { m: "Sand", covers: "sand.settles", role: "sinks through oil to the bed", w: 30, h: 28, seed: 144, ticks: 600,
    // The pond above, poured full of oil instead of water. That check has no oil in it, so it
    // passes with sinking through oil taken out of the JS mirror. The witness is sand with oil
    // above it in its own column: under the oil's surface. 32 of 32, every grain; 0 of 32 with
    // a grain kept from sinking into oil.
    paint: (p) => {
      for (let y = 18; y <= 25; y++) for (let x = 9; x <= 21; x++) p(x, y, 1, M.Oil);
      p(15, 8, 3, M.Sand);
      for (let x = 6; x <= 24; x++) p(x, 26, 1, M.Wall);
      for (let y = 12; y <= 26; y++) { p(7, y, 1, M.Wall); p(23, y, 1, M.Wall); }
    },
    outcome: (g) => g.all(M.Sand).filter((i) => {
      const [x, y] = g.xyOf(i);
      for (let ay = y - 1; ay >= 0; ay--) {
        const above = g.kindAt(x, ay);
        if (above === M.Oil) return true;
        if (above !== M.Sand) return false;
      }
      return false;
    }) },
  { m: "Water", covers: "water.boils", role: "boils away to steam over sustained flame", w: 30, h: 26, seed: 9, ticks: 2000,
    paint: (p) => { p(15, 20, 3, M.Wall); p(15, 16, 3, M.Water); p(15, 21, 2, M.Lava); },
    outcome: thermalSteam },
  { m: "Water", covers: "water.flows", role: "throws a faint mist where it moves", w: 40, h: 34, seed: 133, ticks: 600,
    // The water sink must be VISIBLE (`docs/decisions/0007-water-rebalance.md`): moving water
    // throws mist rather than silently vanishing. A pour into a walled basin with no heat
    // anywhere, so every wisp counted is spray — and it has to clear the same floors as any
    // other interaction, or "visible" is a claim nobody checked.
    paint: (p) => { for (let y = 16; y <= 29; y++) { p(6, y, 1, M.Wall); p(33, y, 1, M.Wall); } },
    act: (p, t) => { if (t < 90 && t % 3 === 0) p(20, 6, 4, M.Water); },
    outcome: (g, before, memo) => {
      memo.wisps ??= new Set();
      for (const i of g.appeared(M.Steam, before)) memo.wisps.add(i);
      return [...memo.wisps].filter((i) => g.kindOf(i) === M.Steam);
    } },
  { m: "Water", covers: "water.rinses", role: "rinses soot from scorched stone", w: 40, h: 34, seed: 10, ticks: 2200,
    // Burn beside the rock first, THEN wash it — the order a player uses. Soot is smoke
    // touching dry stone, and smoke rises straight up, so it blackens a face it climbs past:
    // a stone pillar dragged up beside a log fire, not a mound with a flame at its side.
    //
    // A mound with a one-cell dab of fire soots one stone cell at most, and then a witness
    // scores the pour wetting the rock, not soot coming off it. The pillar soots 12 cells up
    // its face on every seed, and the pour on its top runs down the face and rinses nearly all
    // of them.
    //
    // The witness is stone that was sooty and is now clean and wet, and it is measured against
    // the scene on the last tick before anything washed off, because black turning clean is
    // what a player sees. Against the rock as painted, it would score clean against clean.
    paint: (p) => { for (let y = 25; y >= 12; y--) p(24, y, 4, M.Stone); p(15, 26, 3, M.Wood); p(15, 20, 4, M.Fire, 55); },
    act: (p, t) => { if (t === 700) p(24, 4, 4, M.Water, 55); },
    outcome: (g, before, memo) => {
      memo.sooty ??= new Set();
      memo.rinsed ??= new Set();
      for (const i of g.all(M.Stone)) if (g.hasFlag(i, F.Scorched)) memo.sooty.add(i);
      for (const i of memo.sooty) {
        if (g.kindOf(i) === M.Stone && !g.hasFlag(i, F.Scorched) && g.hasFlag(i, F.Wet)) memo.rinsed.add(i);
      }
      if (!memo.rinsed.size) memo.against = grid(g.cells.slice(), g.w, g.h);
      return [...memo.rinsed].filter((i) => g.kindOf(i) === M.Stone && !g.hasFlag(i, F.Scorched));
    } },
  { m: "Water", covers: "water.rinses", role: "rinses soot from a scorched wall", w: 40, h: 34, seed: 154, ticks: 2200,
    // The stone scene above with a wall pillar. The witness is wall that was sooty and is now
    // clean. 32 of 32, 9 cells at the least; 0 of 32 without the pour, and 0 of 32 with the wall
    // arm's rinse taken out of the JS mirror.
    paint: (p) => { for (let y = 25; y >= 12; y--) p(24, y, 4, M.Wall); p(15, 26, 3, M.Wood); p(15, 20, 4, M.Fire, 55); },
    act: (p, t) => { if (t === 700) p(24, 4, 4, M.Water, 55); },
    outcome: (g, before, memo) => {
      memo.sooty ??= new Set();
      memo.rinsed ??= new Set();
      for (const i of g.all(M.Wall)) if (g.hasFlag(i, F.Scorched)) memo.sooty.add(i);
      for (const i of memo.sooty) if (g.kindOf(i) === M.Wall && !g.hasFlag(i, F.Scorched)) memo.rinsed.add(i);
      if (!memo.rinsed.size) memo.against = grid(g.cells.slice(), g.w, g.h);
      return [...memo.rinsed].filter((i) => g.kindOf(i) === M.Wall && !g.hasFlag(i, F.Scorched));
    } },
  { m: "Moonwater", covers: "moonwater.cleans", role: "cleans oil into stardust", w: 30, h: 26, seed: 11, ticks: 900,
    paint: (p) => { p(15, 20, 3, M.Oil); p(15, 15, 3, M.Moonwater); },
    outcome: (g, before) => g.appeared(M.Stardust, before) },
  { m: "Moonwater", covers: "moonwater.marks", role: "marks touched cells cosmic", w: 30, h: 26, seed: 12, ticks: 600,
    paint: (p) => { p(15, 20, 3, M.Soil); p(15, 16, 3, M.Moonwater); },
    outcome: (g, before) => [...g.gained(M.Soil, F.Cosmic, before), ...g.gained(M.Moss, F.Cosmic, before)] },
  { m: "Oil", covers: "oil.floats", role: "floats up above water", w: 30, h: 26, seed: 13, ticks: 600,
    paint: (p) => { p(15, 17, 3, M.Water); p(15, 21, 2, M.Oil); },
    outcome: (g, before) => {
      let botWater = -1;
      for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (g.kindAt(x, y) === M.Water) botWater = Math.max(botWater, y);
      return g.appeared(M.Oil, before).filter((i) => g.xyOf(i)[1] < botWater);
    } },

  // ---- Heat ---------------------------------------------------------------------------
  { m: "Fire", covers: "fire.ignites", role: "ignites wood into ember", w: 30, h: 26, seed: 14, ticks: 900,
    // A flame at the default brush on a log. A one-cell dab caught on tick 1-3 or never: it
    // burns out so fast that on 4 seeds of 32 it missed the log entirely. The brush catches on
    // 32 of 32 with at least 32 ember cells; wood.burns below is the same scene, and moved the
    // same way.
    paint: (p) => { p(15, 20, 4, M.Wood); p(15, 13, 4, M.Fire, 55); },
    outcome: (g, before) => g.appeared(M.Ember, before) },
  { m: "Fire", covers: "fire.softens", role: "softens into steam against water", w: 30, h: 26, seed: 15, ticks: 400,
    // Water poured from above onto a flame, which is how a player puts a fire out. A blob
    // painted beside the fire just falls past it before anything can happen. At the default
    // brush, the pour half a second after the flame: a one-cell dab under a small blob made
    // 2 cells of steam on 1 seed of 32; this makes at least 53 on all 32.
    paint: (p) => { p(15, 20, 4, M.Fire, 55); },
    act: (p, t) => { if (t === 10) p(15, 11, 4, M.Water, 55); },
    outcome: thermalSteam },
  { m: "Lava", covers: "lava.cools", role: "crusts into stone on its own", w: 26, h: 24, seed: 16, ticks: 3000,
    paint: (p) => { p(13, 18, 2, M.Lava); },
    outcome: (g, before) => g.appeared(M.Stone, before) },
  { m: "Lava", covers: "lava.cools", role: "a poured pool sets into stone from within", w: 40, h: 30, seed: 167, ticks: 2000,
    // The water budget's basin, lava poured into it for 4.5 s at the default brush. Lava never
    // deletes lava, so the pour stays a pool, and lava deep in it cools too (LAVA_DEEP_COOLS).
    // The witness is stone that was lava last tick with three or more hot neighbours, and no
    // water or moonwater touching it, so it set from within rather than crusting at an edge or
    // being quenched; counted while it stays stone.
    paint: (p) => {
      for (let x = 0; x < 40; x++) p(x, 28, 1, M.Wall);
      for (let y = 10; y <= 28; y++) { p(1, y, 1, M.Wall); p(38, y, 1, M.Wall); }
    },
    act: (p, t) => { if (t <= 90 && t % 3 === 1) p(20, 4, 4, M.Lava); },
    outcome: (g, before, memo, prev) => {
      memo.set ??= new Set();
      for (let i = 0; i < g.size; i++) {
        if (prev.kindOf(i) !== M.Lava || g.kindOf(i) !== M.Stone) continue;
        if (touching(prev, i, (k) => k === M.Water || k === M.Moonwater)) continue;
        const [x, y] = g.xyOf(i);
        let hot = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && HEAT(prev.kindAt(x + dx, y + dy))) hot++;
        if (hot >= 3) memo.set.add(i);
      }
      return [...memo.set].filter((i) => g.kindOf(i) === M.Stone);
    } },
  { m: "Ember", covers: "ember.cools", role: "cools into inert char", w: 26, h: 24, seed: 17, ticks: 2000,
    paint: (p) => { p(13, 18, 3, M.Wood); p(13, 15, 1, M.Fire); },
    outcome: (g) => g.all(M.Ember).filter((i) => g.energyAt(i) < 60) },
  { m: "Ice", covers: "ice.freezes", role: "freezes nearby water", w: 26, h: 24, seed: 18, ticks: 600,
    paint: (p) => { p(13, 18, 3, M.Water); p(13, 15, 2, M.Ice); },
    outcome: (g, before) => g.appeared(M.Ice, before) },
  { m: "Ice", covers: "ice.freezes", role: "never freezes water warmer than itself", w: 30, h: 26, seed: 141, ticks: 600,
    absent: true,
    // A slab of ice in a basin, a flame held to it for nine seconds, a dab every fourth tick.
    // Water's energy is its heat, and ice's energy is its warmth: water no warmer than the ice
    // (ICE_TEMP, 40) freezes against it, and warmer water gives the ice its heat instead. The
    // witness is ice where water over ICE_TEMP stood last tick. It requires warm water touching
    // ice, so it fails with the flame taken out.
    paint: (p) => {
      for (let x = 6; x <= 24; x++) p(x, 21, 1, M.Wall);
      for (let y = 12; y <= 21; y++) { p(6, y, 1, M.Wall); p(24, y, 1, M.Wall); }
      for (let y = 16; y <= 19; y++) for (let x = 9; x <= 21; x++) p(x, y, 1, M.Ice);
    },
    act: (p, t) => { if (t >= 20 && t < 200 && t % 4 === 0) p(15, 12, 3, M.Fire); },
    requires: (g) => g.all(M.Water).some((i) => g.energyAt(i) > 40 && touching(g, i, (k) => k === M.Ice)),
    outcome: (g, before, memo, prev) => g.all(M.Ice).filter((i) => prev.kindOf(i) === M.Water && prev.energyAt(i) > 40) },
  { m: "Ice", covers: "ice.freezes", role: "warm water melts it from within, and the melt stays melted", w: 30, h: 26, seed: 164, ticks: 600,
    // The same basin: a flame held to a slab for nine seconds. The flame melts what it touches;
    // the meltwater it warms spreads its heat through the pool (HEAT_SHARE) and gives it to the
    // ice around it, which melts once it has taken enough (ICE_MELT). The witness is ice that
    // turned to water with no flame, lava or meteor touching it last tick or now, which only
    // that warmth can do, counted while it stays water. "Now" is not a nicety: the brush lands
    // after last tick's view is taken, so a dab of flame beside the slab melts ice that view
    // shows untouched, and without it the check would pass with warmth never melting anything.
    // Nor is skipping any cell steam has ever touched: frost from steam brings its heat too,
    // and counting it, the check would pass with warm water giving the ice nothing.
    paint: (p) => {
      for (let x = 6; x <= 24; x++) p(x, 21, 1, M.Wall);
      for (let y = 12; y <= 21; y++) { p(6, y, 1, M.Wall); p(24, y, 1, M.Wall); }
      for (let y = 16; y <= 19; y++) for (let x = 9; x <= 21; x++) p(x, y, 1, M.Ice);
    },
    act: (p, t) => { if (t >= 20 && t < 200 && t % 4 === 0) p(15, 12, 3, M.Fire); },
    outcome: (g, before, memo, prev) => {
      memo.melted ??= new Set();
      memo.steamed ??= new Set();
      for (let i = 0; i < g.size; i++) {
        if (touching(prev, i, (k) => k === M.Steam)) memo.steamed.add(i);
        if (prev.kindOf(i) === M.Ice && g.kindOf(i) === M.Water && !memo.steamed.has(i) && !touching(prev, i, HEAT) && !touching(g, i, HEAT)) memo.melted.add(i);
      }
      return [...memo.melted].filter((i) => g.kindOf(i) === M.Water);
    } },
  { m: "Ice", covers: "ice.condenses", role: "condenses steam into frost", w: 26, h: 26, seed: 19, ticks: 900,
    paint: (p) => { p(13, 20, 3, M.Water); p(13, 21, 2, M.Lava); p(13, 10, 2, M.Ice); },
    outcome: (g, before) => g.appeared(M.Ice, before) },
  { m: "Ice", covers: "ice.condenses", role: "takes the steam's heat, so lava's steam melts it rather than growing it", w: 50, h: 30, seed: 1165, ticks: 900,
    // An ice block on a soil bed and lava poured four cells off: it runs to the ice and
    // quenches into steam beside it. Frost from steam brings the steam's heat into the ice that
    // catches it, so the flood melts the block. The witness is ice that turned to water with no
    // flame, lava or meteor touching it last tick or now, counted while it stays water. Lava is
    // thick, so it creeps the gap rather than running it, and reaches the block in time on 30
    // seeds of 32.
    paint: (p) => {
      for (let x = 4; x <= 46; x++) { p(x, 25, 0, M.Wall); p(x, 26, 0, M.Wall); }
      for (let x = 6; x <= 44; x++) { p(x, 23, 0, M.Soil); p(x, 24, 0, M.Soil); }
      for (let y = 18; y <= 22; y++) for (let x = 27; x <= 32; x++) p(x, y, 0, M.Ice);
    },
    act: (p, t) => { if (t >= 300 && t < 340 && t % 4 === 0) p(20, 17, 1, M.Lava, 60); },
    outcome: (g, before, memo, prev) => {
      memo.melted ??= new Set();
      for (let i = 0; i < g.size; i++) {
        if (prev.kindOf(i) === M.Ice && g.kindOf(i) === M.Water && !touching(prev, i, HEAT) && !touching(g, i, HEAT)) memo.melted.add(i);
      }
      return [...memo.melted].filter((i) => g.kindOf(i) === M.Water);
    } },
  { m: "Ice", covers: "ice.stresses", role: "frost-stresses damp hard materials", w: 40, h: 30, seed: 20, ticks: 1500,
    // A rock, a pour over it, then ice against its flank — one gesture after another, at the
    // default brush and the app's own water density, the way a player switches materials.
    //
    // The ice has to TOUCH the rock: painted one cell clear of the flank, frost reaches the
    // stone only if the pour freezes into a bridge across the gap, which it does only when the
    // ice is already waiting for the water.
    //
    // Painted touching, it does not matter which comes first: pour then ice passes 32 of 32
    // with at least 6 frosted cells, still 32 of 32 with the ice seven seconds late (stone
    // stays wet until its dampness drains), and ice then pour passes 32 of 32 with at least 4.
    //
    // Only the pour makes it happen: dry masonry must not frost. The check below is this exact
    // scene without the pour, and it must stay bare.
    paint: (p) => { p(20, 21, 4, M.Stone); },
    act: (p, t) => { if (t === 20) p(20, 12, 4, M.Water, 55); if (t === 60) p(13, 21, 4, M.Ice); },
    outcome: (g, before) => g.gained(M.Stone, F.Frozen, before) },
  { m: "Ice", covers: "ice.stresses", role: "leaves dry stone and wall bare", w: 40, h: 30, seed: 20, ticks: 1500,
    absent: true,
    // The scene above, gesture for gesture, without the pour — so it cannot pass merely because
    // the ice never reached anything. The ice touches the rock and the dry floor bricks under it.
    // It requires ice touching masonry the rule reads as dry (no wet flag, energy 40 or less), so
    // it fails with the ice taken out; with dry masonry let frost in the JS mirror it frosts on 32
    // of 32 the tick the ice lands.
    paint: (p) => { p(20, 21, 4, M.Stone); },
    act: (p, t) => { if (t === 60) p(13, 21, 4, M.Ice); },
    requires: (g) => g.all(M.Ice).some((i) => touching(g, i, (k, j) =>
      (k === M.Stone || k === M.Wall) && !g.hasFlag(j, F.Wet) && g.energyAt(j) <= 40)),
    outcome: (g, before) => [...g.gained(M.Stone, F.Frozen, before), ...g.gained(M.Wall, F.Frozen, before)] },

  // ---- Life ---------------------------------------------------------------------------
  { m: "Soil", covers: "soil.greens", role: "greens into moss when watered", w: 30, h: 26, seed: 21, ticks: 900,
    paint: (p) => { p(15, 20, 4, M.Soil); p(15, 14, 3, M.Water); },
    outcome: (g, before) => g.appeared(M.Moss, before) },
  { m: "Seed", covers: "seed.germinates", role: "germinates into a climbing stalk", w: 40, h: 34, seed: 22, ticks: 3000,
    paint: (p) => { p(20, 28, 4, M.Soil); p(20, 23, 3, M.Seed); p(20, 18, 3, M.Water); },
    outcome: (g, before) => g.appeared(M.Stem, before) },
  { m: "Seed", covers: "seed.germinates", role: "pushes up through standing water", w: 40, h: 40, seed: 155, ticks: 3000,
    // A walled planter, soil and a seed row along its floor, flooded deep over the seeds. The
    // witness is stalk where water stood the tick before. 32 of 32, 8 cells at the least; 0 of
    // 32 without the water, and 0 of 32 with nothing let grow into water in the JS mirror.
    paint: (p) => {
      for (let y = 12; y <= 34; y++) { p(10, y, 1, M.Wall); p(30, y, 1, M.Wall); }
      for (let x = 12; x <= 28; x++) p(x, 33, 1, M.Soil);
      for (let x = 12; x <= 28; x++) p(x, 30, 1, M.Seed);
      for (const x of [14, 20, 26]) p(x, 16, 3, M.Water);
    },
    outcome: (g, before, memo, prev) => {
      memo.climbed ??= new Set();
      for (const i of g.all(M.Stem)) if (prev.kindOf(i) === M.Water) memo.climbed.add(i);
      return [...memo.climbed].filter((i) => g.kindOf(i) === M.Stem);
    } },
  { m: "Seed", covers: "seed.germinates", role: "grows taller fed cosmic", w: 220, h: 40, seed: 169, ticks: 4000,
    // A seed row on a soil bed the shipped board's width, watered with moonwater. A sprout's
    // height is fixed by its variant, and a cosmic one gets a segment more, so only a cosmic
    // variant-3 seed reaches eleven cells; a plain stalk stops at ten. The witness is a column
    // of eleven stalk cells or more. 31 of 32 (the miss grew no cosmic variant-3 plant); 0 of
    // 32 with no cosmic segment in the JS mirror. Only one seed in four is variant 3: 60 cells
    // wide, it passed 21 of 32.
    paint: (p) => {
      for (let x = 8; x <= 212; x++) { p(x, 34, 1, M.Soil); p(x, 31, 0, M.Seed); }
      for (let x = 14; x <= 212; x += 12) p(x, 24, 2, M.Moonwater);
    },
    outcome: (g) => {
      const tall = [];
      for (let x = 0; x < g.w; x++) {
        let run = [];
        for (let y = 0; y <= g.h; y++) {
          const i = y * g.w + x;
          if (y < g.h && g.kindOf(i) === M.Stem) run.push(i);
          else { if (run.length >= 11) tall.push(...run); run = []; }
        }
      }
      return tall;
    } },
  { m: "Flower", covers: "flower.opens", role: "opens into a multi-cell head", w: 40, h: 34, seed: 23, ticks: 4000,
    paint: (p) => { p(20, 28, 4, M.Soil); p(20, 23, 3, M.Seed); p(20, 18, 3, M.Water); },
    outcome: (g) => (g.count(M.Flower) >= 4 ? g.all(M.Flower) : []) },
  // The tulip cup and the nodding bluebell (`docs/decisions/0011-flowers.md`), grown from
  // painted soil, seeds and one watering on a bed as wide as the play board. A plant's species
  // is its seed's variant, so which ones come up is dice; thirty plants make a meadow with no
  // tulip or no bluebell rare. The witness is a WHOLE new head, and neither a seven-wide
  // notched crown nor bells on an upright stalk fits it; it is unreachable on every seed with
  // the watering left out. Over 32 seeds the tulip passes 30 and the bluebell 29, and every
  // miss is a meadow where no plant of that species came up; wherever one did, it grew whole.
  { m: "Flower", covers: "flower.opens", role: "opens a tulip into a cup", w: 220, h: 48, seed: 25, ticks: TWO_WAVES,
    paint: wideMeadow, outcome: (g) => wholeHeads(g, 4) },
  { m: "Flower", covers: "flower.opens", role: "nods a bluebell's bells off a bent scape", w: 220, h: 48, seed: 26, ticks: TWO_WAVES,
    paint: wideMeadow, outcome: (g) => wholeHeads(g, 6) },
  { m: "Flower", covers: "flower.opens", role: "opens a sunflower whole, the biggest head", w: 220, h: 48, seed: 29, ticks: TWO_WAVES,
    // The budget check in play: 109 petals is the most a crown opens, and at a reserve of 100 a
    // lone sunflower stalls at 90 of 110 cells. STAT_SUNFLOWER.
    paint: wideMeadow, outcome: (g) => wholeHeads(g, 3) },
  { m: "Flower", covers: "flower.opens", role: "a bed watered once blooms again in a second wave", w: 220, h: 48, seed: 30, ticks: 7200,
    // Heads 13 across on plants seven apart take turns, so a bed blooms in two waves. A head's
    // arc starts when it opens, so its crown's age says when: the witness is five heads of
    // twenty cells or more, all opened after the third minute, open at once. Over 32 seeds 7 to
    // 12 are; 4 at the most with any one part of taking turns taken out (buds that never wait,
    // drain while they wait, puff pollen while they wait, or keep their bud's age), or with
    // petals letting go at 1200 ticks.
    paint: wideMeadow,
    outcome: (g, before, memo) => {
      memo.t = (memo.t ?? -1) + 1; // called once before the first tick, then once a tick
      const late = grownPlants(g).filter((pl) => pl.head.length >= 20 && pl.age <= memo.t - 3600);
      return late.length >= 5 ? late.flatMap((pl) => pl.head) : [];
    } },
  { m: "Flower", covers: "flower.opens", role: "a watered bed stays in bloom for minutes", w: 220, h: 48, seed: 27, ticks: 3200,
    // A head holds its petals for PETAL_SHED_AGE, so a bed watered once is in full bloom for
    // about three minutes. The witness is six heads, each opened two minutes ago or more and
    // still at least twenty cells. Over 32 seeds the bed holds 10 to 14 such heads at once
    // (half the bed: heads take turns); with petals letting go at 1200 ticks it holds 1 at the
    // most.
    paint: wideMeadow,
    outcome: (g) => {
      const held = grownPlants(g).filter((pl) => pl.age >= 2400 && pl.head.length >= 20);
      return held.length >= 6 ? held.flatMap((pl) => pl.head) : [];
    } },
  { m: "Pollen", covers: "pollen.drifts", role: "is released by a mature flower", w: 40, h: 34, seed: 24, ticks: 5000,
    paint: (p) => { p(20, 28, 4, M.Soil); p(20, 23, 3, M.Seed); p(20, 18, 3, M.Water); },
    outcome: (g, before) => g.appeared(M.Pollen, before) },
  { m: "Stem", covers: "stem.climbs", role: "unfurls side leaves as it climbs", w: 60, h: 34, seed: 25, ticks: 3500,
    // A generous watering. A stalk's height is fixed by the seed's energy when it germinates,
    // and puddles on open ground dry as mist, so a thin pour leaves the bed's top dry too soon:
    // a short stalk and no leaves on 5 seeds of 8. Watering again later does not help — the
    // height is already decided.
    //
    // A dragged BED, not one stamp — "paint a bed, not a plot" (docs/HARNESS.md). Plants keep
    // six cells apart, so a single seed stamp holds two or three plants and lives or dies on
    // whether they leaf, even at the default brush: a stamp is still one plot. A player's
    // planter watered once grows a median of 13 plants and 12 leaves on the play board; this
    // bed, at the app's density, passes 32 of 32 with at least 4 leaves. (The witness counts
    // each leaf together with the stalk cell it clings to, so the audit reports that as 8
    // cells.)
    paint: (p) => {
      for (let x = 14; x <= 46; x++) p(x, 28, 4, M.Soil, 55);
      for (let x = 14; x <= 46; x++) p(x, 23, 4, M.Seed, 55);
      for (let x = 14; x <= 46; x += 2) p(x, 17, 4, M.Water, 55);
    },
    outcome: (g) => g.all(M.Stem).filter((i) => {
      const [x, y] = g.xyOf(i);
      return g.kindAt(x - 1, y) === M.Stem || g.kindAt(x + 1, y) === M.Stem;
    }) },
  { m: "Stem", covers: "stem.climbs", role: "grows a tall stalk with long lower leaves", w: 220, h: 48, seed: 28, ticks: 1500,
    // A stalk of 7 to 10 cells, its leaves one at every third segment, the lower ones two cells
    // long (`docs/decisions/0025-garden-pacing.md`). The witness is fourteen plants at least
    // seven cells tall carrying two leaves or more, one of them two cells long. Over 32 seeds
    // 16 to 23 plants do (median 20); with one-cell leaves on every segment none, as no leaf
    // reaches two cells.
    paint: wideMeadow,
    outcome: (g) => {
      const leafy = grownPlants(g).filter((pl) => pl.stalk.length >= 7 && pl.leafRows >= 2 && pl.longLeaves >= 1);
      return leafy.length >= 14 ? leafy.flatMap((pl) => [...pl.stalk, ...pl.leaves]) : [];
    } },
  { m: "Moss", covers: "moss.spreads", role: "bursts across a narrow gap when well watered", w: 40, h: 30, seed: 162, ticks: 1500,
    // Two wood planks with a one-cell gap (the brush paints a plus, so the left plank's centres
    // stop at x=8 and the right's start at x=12), moss on the left, watered. The witness is
    // moss on the right plank: nothing but a spore bridges the gap, so it fails with the burst
    // taken out.
    paint: (p) => {
      for (let x = 2; x <= 8; x++) p(x, 18, 0, M.Wood);
      for (let x = 12; x <= 30; x++) p(x, 18, 0, M.Wood);
      p(3, 16, 0, M.Moss);
    },
    act: (p, t) => { if (t < 300 && t % 12 === 0) p(5, 10, 0, M.Water); },
    outcome: (g, before) => g.appeared(M.Moss, before).filter((i) => g.xyOf(i)[0] >= 12) },
  { m: "Moss", covers: "moss.spreads", role: "spreads across damp wood", w: 30, h: 26, seed: 26, ticks: 1500,
    paint: (p) => { p(15, 20, 4, M.Wood); p(15, 15, 3, M.Water); p(9, 20, 1, M.Moss); },
    outcome: (g, before) => g.appeared(M.Moss, before) },
  { m: "Moss", covers: "moss.dew", role: "sheds dew droplets when saturated", w: 26, h: 26, seed: 27, ticks: 1500,
    paint: (p) => { p(13, 14, 3, M.Wall); p(13, 13, 3, M.Moss); p(13, 10, 3, M.Water); },
    outcome: (g) => g.all(M.Water).filter((i) => g.xyOf(i)[1] >= 16) },
  { m: "Fungus", covers: "fungus.rots", role: "rots a wet seed", w: 30, h: 26, seed: 28, ticks: 1500,
    paint: (p) => { p(15, 20, 3, M.Soil); p(15, 17, 2, M.Seed); p(19, 17, 1, M.Fungus); p(15, 13, 3, M.Water); },
    outcome: matGrew },
  { m: "Fungus", covers: "fungus.collapses", role: "collapses back into soil once starved", w: 24, h: 24, seed: 29, ticks: 6000,
    paint: (p) => { p(12, 18, 2, M.Wall); p(12, 16, 2, M.Fungus); },
    outcome: (g, before) => g.appeared(M.Soil, before) },
  { m: "Oil", covers: "oil.smothers", role: "smothers hydration so seeds cannot sprout", w: 30, h: 26, seed: 30, ticks: 2000,
    absent: true,
    // A seed on soil under oil, watered from above. It requires WATERED_OILED_SEED, so it fails
    // with the water taken out or the soil painted as wall. It never sprouts, on 32 of 32; with
    // oil kept from drying what it touches in the JS mirror it sprouts on 32 of 32. Smothering
    // is two rules, and the clause names both: oil drying what it touches does nearly all of
    // it, and water refusing to feed an oiled cell (once its own clause, `water.oilblocked`)
    // sprouts the seed on 5 to 7 of 32 when taken out alone.
    paint: (p) => { p(15, 20, 3, M.Soil); p(15, 17, 1, M.Seed); p(15, 15, 2, M.Oil); p(15, 12, 3, M.Water); },
    requires: WATERED_OILED_SEED,
    outcome: (g, before) => g.appeared(M.Stem, before) },

  // ---- Cosmic and festival ------------------------------------------------------------
  { m: "Stardust", covers: "stardust.charges", role: "charges water into moonwater", w: 26, h: 24, seed: 31, ticks: 600,
    paint: (p) => { p(13, 18, 3, M.Water); p(13, 14, 2, M.Stardust); },
    outcome: (g, before) => g.appeared(M.Moonwater, before) },
  { m: "Stardust", covers: "stardust.charges", role: "and the violet sinks into the pond in wisps", w: 60, h: 48, seed: 31, ticks: 600,
    // Below where dust or a film of violet could reach: only ink gets ten rows down a still pond.
    paint: (p) => {
      for (let y = 14; y <= 46; y += 2) for (const x of [2, 57]) p(x, y, 1, M.Wall);
      for (let x = 1; x < 60; x += 2) p(x, 45, 1, M.Wall);
      for (let y = 18; y <= 43; y++) for (let x = 4; x <= 55; x++) p(x, y, 0, M.Water);
      p(30, 8, 3, M.Stardust);
    },
    outcome: (g, before) => g.appeared(M.Moonwater, before).filter((i) => Math.floor(i / 60) >= 28) },
  { m: "Stardust", covers: "stardust.snuffs", role: "snuffs fire into a sparkle burst", w: 26, h: 24, seed: 32, ticks: 600,
    paint: (p) => { p(13, 18, 2, M.Wood); p(13, 16, 1, M.Fire); p(13, 12, 2, M.Stardust); },
    outcome: (g, before) => g.vanished(M.Fire, before) },
  { m: "Meteor", covers: "meteor.impacts", role: "impacts into stone and fire", w: 30, h: 34, seed: 33, ticks: 900,
    paint: (p) => { p(15, 28, 3, M.Stone); p(15, 6, 1, M.Meteor); },
    outcome: (g, before) => [...g.appeared(M.Stardust, before), ...g.appeared(M.Fire, before)] },
  { m: "Stardust", covers: "stardust.melts", role: "melts away on lava", w: 40, h: 34, seed: 195, ticks: 300,
    // Two dabs let go over a pool in a walled basin. The witness is lava lying bare where a grain lay on it the tick before
    // and no grain is within a cell now, which is one that went into it: a grain moves one cell at most.
    paint: (p) => {
      for (let x = 6; x <= 33; x++) for (let y = 14; y <= 31; y++) if (x < 9 || x > 30 || y > 29) p(x, y, 0, M.Wall);
      for (let x = 9; x <= 30; x++) for (let y = 21; y <= 29; y++) p(x, y, 0, M.Lava);
      p(14, 15, 3, M.Stardust); p(25, 15, 3, M.Stardust);
    },
    outcome: (g, before, memo, prev) => {
      // Set against the grain that lay there, or a thing gone scores no contrast.
      memo.gone ??= new Set(); memo.lay ??= g.cells.slice();
      const dust = (i) => g.kindOf(i) === M.Stardust;
      for (const i of prev.all(M.Stardust)) if (prev.energyAt(i) > 60 && touching(prev, i, (k) => k === M.Lava) && !dust(i) && !touching(g, i, (k) => k === M.Stardust)) {
        memo.gone.add(i);
        memo.lay.set(prev.cells.subarray(i * STRIDE, (i + 1) * STRIDE), i * STRIDE);
      }
      memo.against = grid(memo.lay, g.w, g.h);
      return [...memo.gone].filter((i) => !dust(i));
    } },
  { m: "Stardust", covers: "stardust.melts", role: "so a shower on lava dug in a garden leaves the garden standing", w: 120, h: 70, seed: 196, ticks: 1000,
    absent: true,
    // A pit of lava in bare soil with moss a few cells off. Dust that lasts at the bottom of it greens the bed, and the
    // moss runs out under the garden and burns: 2,400 cells of soil or none. It counts from 600, clear of what one rock
    // lights by itself.
    paint: (p) => {
      for (let x = 0; x < 120; x++) for (let y = 44; y < 68; y++) {
        const pit = x >= 52 && x <= 68 && y < 58;
        if (y >= 46 && !pit) p(x, y, 0, M.Soil);
        else if (y >= 48 && pit) p(x, y, 0, M.Lava);
        else if (y < 46 && x >= 22 && x <= 46) p(x, y, 0, M.Moss);
      }
      for (let x = 0; x < 120; x++) p(x, 68, 0, M.Wall);
    },
    act: (p, t) => { if (t === 10) p(60, 8, 4, M.Meteor, 55); },
    requires: (g) => g.all(M.Lava).filter((i) => g.hasFlag(i, F.Windborne)).length >= 30,
    outcome: (g, before) => { const lost = g.vanished(M.Soil, before); return lost.length > 600 ? lost : []; } },
  { m: "Meteor", covers: "meteor.impacts", role: "lands as stardust", w: 30, h: 34, seed: 150, ticks: 900,
    // The scene above with a default-brush meteor; the check above passes on its fire ring alone.
    // The witness is stardust a meteor became where it stopped, followed as it drifts. 32 of
    // 32, 83 cells at the least; 0 of 32 with a meteor always landing as stone in the JS mirror,
    // and 0 of 32 with the stardust it lands as living a single tick.
    paint: (p) => { p(15, 28, 3, M.Stone); p(15, 8, 3, M.Meteor); },
    outcome: driftingStardust(M.Meteor) },
  { m: "Meteor", covers: "meteor.impacts", role: "shakes petals and pollen loose from the flowers beside it", w: 110, h: 60, seed: 185, ticks: 1700,
    // Two beds, grown from seed and a few drops, with a stone path between them; then one small dab on the
    // path. The witness is motes riding the gust, counted once a petal and pollen have each flown on both
    // sides of the landing, and away from it: a mote's side is where it stands, and its drift must agree.
    paint: (p) => {
      for (let x = 0; x < 110; x += 2) { p(x, 57, 1, M.Wall); for (const y of [50, 53]) p(x, y, 1, x > 48 && x < 62 ? M.Stone : M.Soil); }
      for (const x of [7, 19, 31, 43, 67, 79, 91, 103]) p(x, 47, 0, M.Seed);
    },
    act: (p, t) => {
      if (t === 20 || t === 200) for (const x of [7, 19, 31, 43, 67, 79, 91, 103]) p(x, 42, 1, M.Water, 60);
      if (t === 1500) p(55, 6, 1, M.Meteor);
    },
    outcome: (g, before, memo) => {
      const flown = g.all(M.Pollen).filter((i) => g.hasFlag(i, F.Windborne) && g.hasFlag(i, F.DriftEast) === (i % g.w >= 55));
      memo.kinds ??= new Set();
      for (const i of flown) memo.kinds.add(`${g.hasFlag(i, F.Rooted)} ${i % g.w >= 55}`);
      return memo.kinds.size === 4 ? flown : [];
    } },
  { m: "Meteor", covers: "meteor.impacts", role: "flings the seeds out of dry seed heads beside it", w: 110, h: 60, seed: 186, ticks: 5700,
    // The two beds above, left to go to seed, then two default-brush showers on the path. The witness is the
    // burst, once a seed has flown: seeds and scraps of husk in the air, on their way from the landing. Not on
    // both sides, as above: a bed's heads open in two waves, so one side often has none dry yet.
    paint: (p) => {
      for (let x = 0; x < 110; x += 2) { p(x, 57, 1, M.Wall); for (const y of [50, 53]) p(x, y, 1, x > 48 && x < 62 ? M.Stone : M.Soil); }
      for (const x of [7, 19, 31, 43, 67, 79, 91, 103]) p(x, 47, 0, M.Seed);
    },
    act: (p, t) => {
      if (t === 20 || t === 200) for (const x of [7, 19, 31, 43, 67, 79, 91, 103]) p(x, 42, 1, M.Water, 60);
      if (t === 5400 || t === 5540) p(55, 6, 4, M.Meteor, 55);
    },
    outcome: (g, before, memo) => {
      const away = (i) => g.hasFlag(i, F.Windborne) && g.hasFlag(i, F.Bedded) && g.hasFlag(i, F.DriftEast) === (i % g.w >= 55);
      const seeds = g.all(M.Seed).filter(away);
      if (!(memo.flown ||= seeds.length > 0)) return [];
      return seeds.concat(g.all(M.Pollen).filter((i) => g.hasFlag(i, F.Rooted) && away(i)));
    } },
  { m: "Meteor", covers: "meteor.trail", role: "sheds a spark trail as it falls", w: 40, h: 140, seed: 34, ticks: 250,
    // The real board's height, and a meteor at the default brush. On a 40-row board the rock
    // hits bottom almost at once, and a default-brush meteor's trail sits at the 30-tick floor.
    // Falling the height of the tray it trails for at least 129 ticks on all 32. Only a meteor
    // makes sparks here.
    paint: (p) => { p(20, 6, 4, M.Meteor, 55); },
    outcome: (g) => g.all(M.Spark) },
  { m: "Meteor", covers: "meteor.trail", role: "its fanned trail lights a fuse it passes", w: 48, h: 140, seed: 175, ticks: 1020,
    // A fuse on a wall ledge, six cells from where meteors fall past it, one dropped every 30
    // ticks for 24 drops: a shower dragged down one column. The trail fans down and out, and a
    // spark that reaches the fuse lights it. The witness is fuse powder gone from the ledge
    // against the line as it settled, and only while no meteor has yet STOPPED beside the ledge
    // (turned to stone or stardust there): a meteor knocked sideways by earlier debris can land
    // on the ledge's end and light the fuse with its impact, which is not a trail passing. The
    // real board's height keeps the debris pile far below the ledge. 26 of 32; on the others a
    // meteor landed on the ledge first, as a shower spreads while it falls. 0 of 32 with trail
    // sparks flying straight down only in the JS mirror. One meteor alone lights it on 2 of 32 at
    // this distance.
    paint: (p) => { for (let x = 26; x <= 38; x++) p(x, 60, 1, M.Rocket); for (let x = 24; x <= 40; x++) p(x, 62, 0, M.Wall); },
    act: (p, t) => { if (t % 30 === 1 && t <= 720) p(19, 8, 0, M.Meteor); },
    outcome: (g, before, memo, prev) => {
      memo.t = (memo.t ?? -1) + 1;
      if (memo.t <= 5) { memo.against = grid(g.cells.slice(), g.w, g.h); return []; }
      const gone = g.vanished(M.Rocket, memo.against).filter((i) => {
        const [x, y] = g.xyOf(i);
        return x >= 23 && y >= 57 && y <= 61;
      });
      if (!memo.lit) {
        for (let i = 0; i < g.size; i++) {
          const [x, y] = g.xyOf(i);
          if (x >= 21 && y >= 50 && y <= 63 && prev.kindOf(i) === M.Meteor && (g.kindOf(i) === M.Stone || g.kindOf(i) === M.Stardust)) memo.landed = true;
        }
        if (gone.length) memo.lit = true;
      }
      return memo.landed ? [] : gone;
    } },
  { m: "Meteor", covers: "meteor.bursts", role: "bursts into stardust against moonwater", w: 30, h: 34, seed: 35, ticks: 900,
    paint: (p) => { p(15, 28, 4, M.Moonwater); p(15, 6, 1, M.Meteor); },
    outcome: (g, before) => g.appeared(M.Stardust, before) },
  { m: "Rocket", covers: "rocket.lights", role: "is lit by flame and launches", w: 30, h: 40, seed: 36, ticks: 900,
    paint: (p) => { p(15, 34, 2, M.Rocket); p(15, 32, 1, M.Fire); },
    outcome: (g) => g.all(M.Spark) },
  { m: "Rocket", covers: "rocket.lights", role: "a meteor lights it as star rockets whose shells rain stardust", w: 48, h: 80, seed: 161, ticks: 600,
    // A meteor dropped on a charge. The witness is a STAR spark (a cosmic one), and the
    // stardust each one burns out into, followed as it falls: only a rocket a meteor lit, or
    // one a star rocket passed its star to, throws them, so a flame-lit charge, the meteor's
    // own fire ring and the 1 in 6 plain sparks that leave stardust are never credited. The
    // sparks alone are a volley under two seconds long, under the floor on a third of seeds. It
    // also requires the rain itself, 9 in 10 star burnouts leaving stardust (below).
    paint: (p) => {
      for (let x = 4; x <= 44; x++) p(x, 76, 0, M.Wall);
      for (let x = 18; x <= 30; x += 2) for (let y = 72; y <= 74; y += 2) p(x, y, 0, M.Rocket);
      p(24, 40, 0, M.Meteor);
    },
    outcome: (g, before, memo, prev) => {
      memo.dust ??= new Set();
      memo.burnouts ??= 0;
      memo.rained ??= 0;
      if (prev) {
        // A star spark about to burn out (it loses 10 a tick and dies under 30) that is gone
        // from its cell: did it leave stardust? Plain sparks do 1 in 6; a star spark always.
        for (let i = 0; i < g.size; i++) {
          if (prev.kindOf(i) !== M.Spark || !prev.hasFlag(i, F.Cosmic) || prev.energyAt(i) >= 40 || g.kindOf(i) === M.Spark) continue;
          memo.burnouts++;
          if (g.kindOf(i) === M.Stardust) memo.rained++;
        }
        for (const i of [...memo.dust]) {
          if (g.kindOf(i) === M.Stardust) continue;
          memo.dust.delete(i);
          const [x] = g.xyOf(i);
          for (const j of [i + g.w, i + g.w - 1, i + g.w + 1, i - 1, i + 1]) {
            if (j < 0 || j >= g.size || Math.abs(g.xyOf(j)[0] - x) > 1) continue;
            if (g.kindOf(j) === M.Stardust && prev.kindOf(j) !== M.Stardust) { memo.dust.add(j); break; }
          }
        }
        for (let i = 0; i < g.size; i++) {
          if (prev.kindOf(i) === M.Spark && prev.hasFlag(i, F.Cosmic) && g.kindOf(i) === M.Stardust) memo.dust.add(i);
        }
      }
      // Review: with star sparks burning out 1 in 6 like plain ones, the shell and its scant
      // dust still passed. So nothing counts unless they rain: 9 in 10 burnouts leave stardust.
      if (memo.burnouts < 6 || memo.rained < memo.burnouts * 0.9) return [];
      return [...g.all(M.Spark).filter((i) => g.hasFlag(i, F.Cosmic)), ...memo.dust];
    } },
  { m: "Rocket", covers: "rocket.lights", role: "is lit by lava", w: 30, h: 40, seed: 159, ticks: 900,
    // The scene above with a dab of lava for the flame. Only rockets make sparks here. 32 of 32,
    // thin by nature (35 ticks at the least: a launch is over in under two seconds); 0 of 32 with
    // lava kept from lighting powder in the JS mirror.
    paint: (p) => { p(15, 34, 2, M.Rocket); p(15, 31, 1, M.Lava); },
    outcome: (g) => g.all(M.Spark) },
  { m: "Rocket", covers: "rocket.lights", role: "is lit by a hot ember", w: 50, h: 40, seed: 160, ticks: 1500,
    // A plank with powder at its far end and a flame held to its near end for three seconds, a
    // dab every fourth tick, thirteen cells from the powder. Wood catches as ember, and the ember
    // creeps along the plank to the powder. 32 of 32, thin by nature (33 ticks at the least);
    // 0 of 32 without the plank, and 0 of 32 with embers kept from lighting powder in the JS
    // mirror. A meteor lights powder too, but through the fire ring its impact throws: with its
    // own lighting taken out of the mirror, a meteor dropped on powder still launched it on 8 of 8.
    paint: (p) => { for (let x = 28; x <= 40; x++) p(x, 33, 2, M.Wood); p(43, 33, 2, M.Rocket); },
    act: (p, t) => { if (t <= 60 && t % 4 === 1) p(28, 29, 1, M.Fire); },
    outcome: (g) => g.all(M.Spark) },
  { m: "Spark", covers: "spark.hisses", role: "hisses into steam over water", w: 30, h: 40, seed: 37, ticks: 900,
    paint: (p) => { p(15, 34, 4, M.Water); p(15, 28, 2, M.Rocket); p(15, 26, 1, M.Fire); },
    outcome: (g, before) => g.appeared(M.Steam, before) },
  { m: "Wellspring", covers: "wellspring.pours", role: "drinks a source and then pours it forever", w: 30, h: 26, seed: 38, ticks: 3000,
    paint: (p) => { p(15, 18, 1, M.Wellspring); p(15, 15, 1, M.Water); },
    outcome: (g, before) => g.appeared(M.Water, before) },
  { m: "Wellspring", covers: "wellspring.pours", role: "pushes up through its own pool", w: 40, h: 34, seed: 162, ticks: 2500,
    // A spring on the floor of a narrow walled basin, taught water by a dab. Pouring only into a
    // bare face, it stops once its own pool covers it; feeding through its body, it keeps the
    // pool rising. The witness is water three rows and more above the spring's top. 32 of 32,
    // 14 cells at the least; 0 of 32 with the spring pouring only into a bare face in the JS mirror.
    paint: (p) => {
      for (let y = 12; y <= 29; y++) { p(15, y, 0, M.Wall); p(25, y, 0, M.Wall); }
      p(20, 26, 0, M.Water); p(20, 28, 1, M.Wellspring);
    },
    outcome: (g) => g.all(M.Water).filter((i) => g.xyOf(i)[1] <= 24) },
  { m: "Wellspring", covers: "wellspring.pours", role: "fills a basin to the brim and never the board", w: 160, h: 110, seed: 179, ticks: 4000, absent: true,
    // A spring over a walled basin, left to run (`SPRINGS_HOLD`). It has to fill the basin, or the check has
    // seen nothing, and spill over it without drowning the board. The outcome that must not come is a
    // quarter more water than the springs may hold.
    paint: (p) => {
      for (let y = 74; y <= 102; y++) { p(60, y, 1, M.Wall); p(100, y, 1, M.Wall); }
      p(80, 54, 2, M.Wellspring); p(80, 50, 1, M.Water);
    },
    requires: (g) => g.all(M.Water).filter((i) => g.xyOf(i)[1] === 75 && Math.abs(g.xyOf(i)[0] - 80) < 18).length >= 30,
    outcome: (g) => { const water = g.all(M.Water); return water.length > 2700 ? water : []; } },
  { m: "Glass", covers: "glass.shatters", role: "shatters back to sand under meteor impact", w: 30, h: 34, seed: 39, ticks: 1200,
    // The pane is painted directly here, which is the one composition in this file that a
    // player could not do from the tray. It is deliberate: reaching glass at all is proved
    // by its own check above ("Sand fuses into glass under lava"), so re-deriving it here
    // would only test that rule twice and leave this one measuring a two-cell chip. Every
    // route that grows the pane in-scene fails for a timing reason — the meteor reaches a
    // lava pool about a dozen ticks before any sand beside it has fused, and a meteor's own
    // vitrify only makes two or three cells.
    paint: (p) => { p(15, 26, 4, M.Glass); p(15, 3, 1, M.Meteor); },
    // Sticky: a transition exists for one tick, but what the player looks at is the wreckage
    // it leaves. Scoring the instant would call every conversion rule invisible.
    outcome: (g, before, memo, prev) => {
      memo.shattered ??= new Set();
      for (const i of g.all(M.Sand)) if (prev.kindOf(i) === M.Glass) memo.shattered.add(i);
      return [...memo.shattered].filter((i) => g.kindOf(i) === M.Sand);
    } },
  { m: "Steam", covers: "steam.condenses", role: "condenses onto hard surfaces", w: 26, h: 30, seed: 40, ticks: 1200,
    paint: (p) => { p(13, 24, 3, M.Water); p(13, 25, 2, M.Lava); p(13, 14, 3, M.Wall); },
    outcome: (g, before) => g.gained(M.Wall, F.Wet, before) },
  { m: "Smoke", covers: "smoke.rises", role: "rises off open flame", w: 26, h: 30, seed: 41, ticks: 900,
    paint: (p) => { p(13, 24, 3, M.Wood); p(13, 21, 1, M.Fire); },
    outcome: (g, before) => g.appeared(M.Smoke, before) },
  { m: "Smoke", covers: "smoke.rises", role: "fades once the fire is out", w: 30, h: 30, seed: 163, ticks: 2400,
    // A log burnt out under the top of the board, where its smoke gathers. Smoke here otherwise
    // only moves, so a cloud that thins is smoke fading. The witness is the cells the cloud held
    // at its thickest that are empty now, once it is down to half, scored against that thickest
    // cloud. 32 of 32, 12 cells at the least; 0 of 32 with smoke never ageing out in the JS mirror.
    paint: (p) => { p(15, 24, 3, M.Wood); p(15, 21, 1, M.Fire); },
    outcome: (g, before, memo) => {
      const smoke = g.count(M.Smoke);
      if (smoke >= (memo.peak ?? 0)) { memo.peak = smoke; memo.against = grid(g.cells.slice(), g.w, g.h); return []; }
      if (smoke * 2 > memo.peak) return [];
      return memo.against.all(M.Smoke).filter((i) => g.kindOf(i) === M.Empty);
    } },
  // ---- Coverage completion: the remaining documented roles ------------------------------
  // Written against docs/MATERIAL_AUDIT.md clause by clause, so `npm run material:audit`'s
  // matrix and this gate cannot drift apart. Grouped by material, in matrix order.

  { m: "Eraser", covers: "eraser.clears", role: "clears cells without adding state", w: 24, h: 24, seed: 50, ticks: 200,
    // A wall, because it is the one material that cannot move on its own: if it leaves its
    // cell, the eraser is the only thing that can have done it.
    paint: (p) => { p(12, 12, 2, M.Wall); },
    act: (p, t) => { if (t === 60) p(12, 12, 2, M.Empty); },
    outcome: (g, before) => g.vanished(M.Wall, before) },

  { m: "Wall", covers: "wall.blocks", role: "blocks flow as sealed construction", w: 30, h: 26, seed: 51, ticks: 400,
    paint: (p) => { p(15, 18, 3, M.Wall); p(15, 12, 3, M.Water); },
    outcome: (g, before) => g.appeared(M.Water, before).filter((i) => {
      const [x, y] = g.xyOf(i);
      return g.kindAt(x, y + 1) === M.Wall;
    }) },
  { m: "Wall", covers: "wall.resists", role: "resists casual moss crossing", w: 34, h: 26, seed: 52, ticks: 2500,
    absent: true,
    // A watered soil bed with moss on it, running right up to a wall column, so moss can touch
    // it. There is no far bed: moss past the column would credit soil there greening by itself
    // once water hops it. The witness is a brick of the column turning to moss. It requires
    // plain moss over 150 touching a damp brick of the column, all the rule asks but the cosmic
    // charge, so it fails with the water taken out. Never on 32 of 32; with plain moss let take
    // a wall in the JS mirror it takes the column on 32 of 32. The charged twin is under
    // `moss.colonizes`.
    paint: (p) => { p(8, 20, 3, M.Soil); p(13, 20, 3, M.Soil); p(10, 15, 2, M.Water); p(8, 20, 1, M.Moss); for (let y = 14; y < 22; y += 2) p(17, y, 1, M.Wall); },
    requires: (g) => g.all(M.Moss).some((i) => g.energyAt(i) > 150 && !g.hasFlag(i, F.Cosmic) && touching(g, i, (k, j) =>
      k === M.Wall && inWallColumn(g, j) && (g.hasFlag(j, F.Wet) || g.energyAt(j) > 40))),
    outcome: (g, before, memo, prev) => g.all(M.Moss).filter((i) => prev.kindOf(i) === M.Wall && inWallColumn(g, i)) },
  { m: "Wall", covers: "wall.stains", role: "takes damp and frost stains", w: 30, h: 26, seed: 53, ticks: 1500,
    paint: (p) => { p(15, 19, 3, M.Wall); p(15, 15, 2, M.Water); p(19, 15, 1, M.Ice); },
    outcome: (g, before) => [...g.gained(M.Wall, F.Wet, before), ...g.gained(M.Wall, F.Frozen, before)] },
  { m: "Wall", covers: "wall.hearth", role: "hearth masonry dries its damp nook", w: 30, h: 26, seed: 54, ticks: 3000,
    // A masonry column with a soaked stone face on one side and the flame on the OTHER,
    // out of the fire's own reach, so anything that dries can only have been dried by the
    // wall. The flame is kept alive by `act`; a single painted fire burns out in ~20 ticks.
    paint: (p) => {
      for (const y of [14, 16, 18, 20]) p(16, y, 0, M.Wall);
      for (const y of [15, 17, 19]) p(14, y, 1, M.Stone);
      p(14, 12, 2, M.Water);
    },
    act: (p, t) => { if (t % 30 === 1 && t < 2500) { p(18, 16, 1, M.Fire); p(18, 20, 1, M.Fire); } },
    // Stone that lost the wet flag WHILE STILL HOLDING moisture. That qualifier is the whole
    // check: wet flags also clear on their own once a cell's energy drains, so "was wet, is dry
    // now" scores identically with the fire taken out of the scene entirely: it measures stone
    // drying out, not masonry drying it. Only the hearth clears the flag without draining what
    // is behind it.
    outcome: (g, before, memo) => {
      memo.damp ??= new Set();
      for (const i of g.all(M.Stone)) if (g.hasFlag(i, F.Wet)) memo.damp.add(i);
      return [...memo.damp].filter((i) => g.kindOf(i) === M.Stone && !g.hasFlag(i, F.Wet) && g.energyAt(i) > 0);
    } },
  { m: "Wall", covers: "wall.hearth", role: "thaws only against a brick touching the flame", w: 30, h: 26, seed: 166, ticks: 2500,
    absent: true,
    // A three-row wall bar, soaked, then a dab of ice on its top over the second and third
    // columns, then a flame held to its left end. The first column touches the flame, the
    // second is warm through the first, and frost on the third column touches only the second.
    // The witness is a brick from the third column on losing its frost. It never does, on 32 of
    // 32; with every warm brick thawing in the JS mirror it does on 32 of 32. It requires a
    // frosted brick there beside a brick warm through the wall, so it fails with the ice or the
    // flame taken out instead of passing on a scene that never set the rule up.
    paint: (p) => { for (let x = 6; x <= 20; x++) p(x, 16, 0, M.Wall); },
    act: (p, t) => {
      if (t === 1) p(10, 11, 3, M.Water, 60);
      if (t === 60) p(7, 13, 1, M.Ice);
      if (t >= 120 && t % 20 === 0) p(3, 16, 1, M.Fire);
    },
    requires: (g) => g.all(M.Wall).some((i) => {
      const [x, y] = g.xyOf(i);
      return x >= 7 && g.hasFlag(i, F.Frozen) && AROUND.some(([dx, dy]) => warmThroughMasonry(g, x + dx, y + dy));
    }),
    outcome: (g, before, memo, prev) => g.all(M.Wall).filter((i) =>
      g.xyOf(i)[0] >= 7 && prev.kindOf(i) === M.Wall && prev.hasFlag(i, F.Frozen) && !g.hasFlag(i, F.Frozen)) },
  { m: "Wall", covers: "wall.crumbles", role: "freeze-thaw stress crumbles it into stone", w: 30, h: 26, seed: 55, ticks: 30000,
    // Stress accrues per cycle and the wall only crumbles once it is carrying a lot of it,
    // so the scene has to keep the masonry DAMP and cycle it: a static ice/fire pairing
    // thaws once and stops. This is a player leaving a wet wall out through many frosts.
    paint: (p) => { p(15, 20, 4, M.Wall); },
    act: (p, t) => {
      if (t % 200 === 20) p(15, 15, 3, M.Water);
      if (t % 200 === 90) { p(10, 20, 1, M.Ice); p(20, 20, 1, M.Ice); }
      if (t % 200 === 150) { p(10, 20, 1, M.Fire); p(20, 20, 1, M.Fire); }
    },
    outcome: (g, before) => g.appeared(M.Stone, before) },

  { m: "Stone", covers: "stone.blocks", role: "blocks flow as natural hard substrate", w: 30, h: 26, seed: 56, ticks: 400,
    // A stone basin, so the pooling persists instead of the water sluicing off a slab. The
    // water starts clear of the stone: painted onto it, the check would be true before a tick.
    paint: (p) => { p(15, 19, 3, M.Stone); p(9, 16, 2, M.Stone); p(21, 16, 2, M.Stone); p(15, 8, 3, M.Water); },
    // Water standing on stone NOW, not every cell that has ever held water over stone, which
    // goes on counting water with no stone left under it.
    outcome: (g) => g.all(M.Water).filter((i) => {
      const [x, y] = g.xyOf(i);
      return g.kindAt(x, y + 1) === M.Stone;
    }) },
  { m: "Stone", covers: "stone.weathers", role: "condenses steam harder than sealed wall", w: 26, h: 30, seed: 57, ticks: 1500,
    paint: (p) => { p(13, 24, 3, M.Water); p(13, 25, 2, M.Lava); p(13, 14, 3, M.Stone); },
    outcome: (g, before) => g.gained(M.Stone, F.Wet, before) },

  { m: "Sand", covers: "sand.pours", role: "pours fast as dry powder, two cells per tick", w: 26, h: 64, seed: 58, ticks: 120,
    // Painted at row 6 with radius 1, so the lowest grain starts at row 7. The witness is sand
    // below row 7 + 1.5t after t ticks: a pour keeping up a pace no one-cell fall can.
    //
    // Slower bars are fooled: a one-cell fall reaches row 9 too, and at row 7 + t a lead gained
    // in the first ticks lasts the whole fall, so either passes with the two-cell drop
    // sabotaged; at 1.5 a tick that is 0 of 32. The pace needs room to show, and 64 rows is
    // under half the app's 140-row world; it is on screen at least 34 ticks, so this is a thin
    // pass by nature, not by staging.
    paint: (p) => { p(13, 6, 1, M.Sand); },
    outcome: (g, before, memo) => {
      memo.t = (memo.t ?? -1) + 1; // called once before the first tick, then once a tick
      return g.all(M.Sand).filter((i) => g.xyOf(i)[1] > 7 + 1.5 * memo.t);
    } },
  { m: "Sand", covers: "sand.drains", role: "drains dry back to loose grains", w: 26, h: 26, seed: 59, ticks: 3000,
    paint: (p) => { p(13, 19, 3, M.Sand); p(13, 15, 1, M.Water); },
    outcome: (g, before, memo) => {
      memo.wet ??= new Set();
      for (const i of g.all(M.Sand)) if (g.hasFlag(i, F.Wet)) memo.wet.add(i);
      return [...memo.wet].filter((i) => g.kindOf(i) === M.Sand && !g.hasFlag(i, F.Wet));
    } },

  { m: "Water", covers: "water.flows", role: "flows and pools sideways", w: 34, h: 26, seed: 60, ticks: 400,
    paint: (p) => { p(17, 12, 4, M.Water); },
    outcome: (g, before, memo) => {
      memo.spread ??= new Set();
      for (const i of g.appeared(M.Water, before)) if (Math.abs(g.xyOf(i)[0] - 17) > 4) memo.spread.add(i);
      return [...memo.spread].filter((i) => g.kindOf(i) === M.Water);
    } },
  { m: "Water", covers: "water.flows", role: "a poured heap finds its level in seconds", w: 150, h: 80, seed: 178, ticks: 400,
    // Six seconds of the app's brush into a wide tank (`docs/decisions/0048-water-finds-its-level.md`). The
    // witness is water by the two walls, far from the pour, with the whole surface within two rows, and it has
    // to be there within 7 s of the pour's end or it does not count.
    paint: (p) => { for (let y = 10; y <= 72; y++) { p(10, y, 1, M.Wall); p(139, y, 1, M.Wall); } },
    act: (p, t) => { if (t <= 120) p(75, 12, 5, M.Water, 55); },
    outcome: (g, before, memo) => {
      memo.t = (memo.t ?? -1) + 1;
      if (memo.t < 120 || (memo.level === undefined && memo.t > 260)) return [];
      const deep = Array.from({ length: 126 }, () => 0);
      const water = g.all(M.Water);
      for (const i of water) { const x = g.xyOf(i)[0]; if (x >= 12 && x < 138) deep[x - 12]++; }
      deep.sort((a, b) => a - b);
      if (deep[2] < 3 || deep.at(-3) - deep[2] > 2) return [];
      memo.level ??= memo.t;
      return water.filter((i) => Math.abs(g.xyOf(i)[0] - 75) > 45);
    } },
  { m: "Water", covers: "water.hydrates", role: "hydrates soil and life", w: 30, h: 26, seed: 61, ticks: 600,
    paint: (p) => { p(15, 19, 3, M.Soil); p(15, 15, 2, M.Water); },
    // Sticky: damp soil greens into moss, so the flag itself is fleeting even though the
    // hydration plainly happened and is what drives everything downstream.
    outcome: (g, before, memo) => {
      memo.damp ??= new Set();
      for (const i of g.all(M.Soil)) if (g.hasFlag(i, F.Wet)) memo.damp.add(i);
      return [...memo.damp].filter((i) => g.kindOf(i) === M.Soil || g.kindOf(i) === M.Moss);
    } },
  { m: "Water", covers: "water.quenches", role: "quenches lava into scorched stone", w: 30, h: 26, seed: 62, ticks: 900,
    paint: (p) => { p(15, 20, 3, M.Lava); p(15, 14, 4, M.Water); },
    outcome: (g) => g.all(M.Stone).filter((i) => g.hasFlag(i, F.Scorched)) },
  { m: "Moonwater", covers: "moonwater.moves", role: "supercharges growth like water", w: 40, h: 34, seed: 64, ticks: 3000,
    paint: (p) => { p(20, 28, 4, M.Soil); p(20, 23, 3, M.Seed); p(20, 18, 3, M.Moonwater); },
    outcome: (g, before) => g.appeared(M.Stem, before) },
  { m: "Moonwater", covers: "moonwater.bursts", role: "bursts meteor contact into stardust", w: 30, h: 34, seed: 65, ticks: 900,
    paint: (p) => { p(15, 28, 4, M.Moonwater); p(15, 5, 1, M.Meteor); },
    outcome: (g, before) => g.appeared(M.Stardust, before) },
  { m: "Moonwater", covers: "moonwater.freezes", role: "freezes into cosmic ice", w: 26, h: 26, seed: 66, ticks: 900,
    // Ice set into the pool rather than perched above it, so there is real contact area.
    paint: (p) => { p(13, 20, 4, M.Moonwater); p(9, 19, 1, M.Ice); p(17, 19, 1, M.Ice); },
    outcome: (g, before) => g.appeared(M.Ice, before) },

  { m: "Smoke", covers: "smoke.soots", role: "soots hard surfaces", w: 26, h: 30, seed: 67, ticks: 1200,
    paint: (p) => { p(13, 24, 2, M.Wood); p(13, 22, 1, M.Fire); p(13, 15, 3, M.Stone); },
    outcome: (g, before) => g.gained(M.Stone, F.Scorched, before) },

  { m: "Steam", covers: "steam.rises", role: "rises and fades", w: 26, h: 30, seed: 68, ticks: 1200,
    paint: (p) => { p(13, 24, 3, M.Water); p(13, 25, 2, M.Lava); },
    outcome: (g, before, memo) => {
      memo.high ??= new Set();
      for (const i of g.all(M.Steam)) if (g.xyOf(i)[1] < 18) memo.high.add(i);
      return [...memo.high].filter((i) => g.kindOf(i) === M.Steam);
    } },
  { m: "Steam", covers: "steam.rises", role: "billows into soft puffs over a held flame", w: 40, h: 34, seed: 171, ticks: 400,
    // A cup of water and a flame held to it for 15 s, as a player boils a kettle (fire at the
    // app's brush density). Steam billows the first time it meets open air; without that it
    // rises as a dotted thread. The witness is steam in a body of 8 or more touching cells.
    // Over 16 seeds it shows for 118 ticks at the least; without billowing, 19 at the most,
    // under the floor on all 16. A bigger flame (radius 4) makes bodies without billowing too.
    paint: (p) => {
      for (let x = 10; x <= 30; x++) p(x, 30, 0, M.Wall);
      for (let y = 23; y <= 29; y++) { p(10, y, 0, M.Wall); p(30, y, 0, M.Wall); }
      p(20, 27, 3, M.Water); p(15, 27, 2, M.Water); p(25, 27, 2, M.Water);
    },
    act: (p, t) => { if (t < 300 && t % 4 === 0) p(20, 23, 3, M.Fire, 55); },
    outcome: (g) => steamInBodies(g, 8) },
  { m: "Steam", covers: "steam.frosts", role: "frosts into ice near ice", w: 26, h: 30, seed: 69, ticks: 1500,
    // A pond, lava dropped into it a second later, and ice held over the steam — at the default
    // brush. The old scene was a small pool and a small ice dab: the lava quenches in about 60
    // ticks, so the steam comes as one brief narrow burst, and most of it rose past the dab,
    // which caught 2-3 cells on 4 seeds of 32. This catches at least 13 on all 32.
    //
    // The witness is ice that was STEAM the tick before. Counting any new ice also took water
    // that splashed up and froze: 6 of 707 cells over 32 seeds here.
    paint: (p) => { p(13, 23, 4, M.Water, 55); p(13, 12, 4, M.Ice); },
    act: (p, t) => { if (t === 20) p(13, 23, 4, M.Lava, 55); },
    outcome: (g, before, memo, prev) => {
      memo.frost ??= new Set();
      for (const i of g.appeared(M.Ice, before)) if (prev.kindOf(i) === M.Steam) memo.frost.add(i);
      return [...memo.frost].filter((i) => g.kindOf(i) === M.Ice);
    } },
  { m: "Soil", covers: "soil.falls", role: "falls as organic substrate", w: 26, h: 26, seed: 70, ticks: 300,
    paint: (p) => { p(13, 8, 2, M.Soil); },
    outcome: (g, before) => g.appeared(M.Soil, before) },
  { m: "Soil", covers: "soil.greens", role: "ground under a rooted seed still germinates", w: 40, h: 34, seed: 71, ticks: 3000,
    // The observable consequence of the claim: if moss took the claimed ground, this bed would
    // carpet over and nothing would ever sprout.
    paint: (p) => { p(20, 28, 4, M.Soil); p(20, 23, 3, M.Seed); p(20, 18, 3, M.Water); },
    outcome: (g, before) => g.appeared(M.Stem, before) },
  { m: "Soil", covers: "soil.breathes", role: "breathes a petrichor mist when watered after a dry spell", w: 30, h: 26, seed: 72, ticks: 2000,
    // A soil pocket walled into stone so it sits still and dries out, then a splash arrives
    // long after. The mist only comes off soil that is both old and bone dry.
    // A whole bed left to dry out, then watered — which is what a player does. One soil
    // cell breathes one wisp for one tick; a bed breathes visibly.
    paint: (p) => { p(15, 19, 6, M.Soil); },
    // A sprinkle, not a downpour: the brush has a density control and a solid column of
    // water lands on the vents and drowns the wisps it just released.
    act: (p, t) => { if (t >= 800 && t < 860 && t % 6 === 0) p(15, 11, 5, M.Water, 12); },
    // Steam hotter than mist. Petrichor vents its wisp at energy 90 and moving water throws
    // spray at MIST_ENERGY, and nothing in this scene is hot, so nothing else makes steam.
    // Counting every steam cell counts the sprinkle's own spray, and passes with the soil
    // painted as stone, with no soil at all, or with the water arriving before the soil has a
    // dry spell to break; this witness passes 0 of 32 in each of those, and 32 of 32 as staged.
    outcome: (g) => g.all(M.Steam).filter((i) => g.energyAt(i) > MIST_ENERGY) },
  { m: "Soil", covers: "soil.breathes", role: "vents from a side face under a downpour", w: 30, h: 26, seed: 165, ticks: 2000,
    // The bed above, watered with a downpour instead of a sprinkle: water landing on a cell's
    // top closes the face a wisp would rise through. A wisp vented straight up is born over the
    // soil that breathed it, which took its first water that tick; the witness is a wisp with
    // anything else under it, counted where it was born while it stays mist (under a pour it
    // sits in the water). 32 of 32, thin by nature (33 ticks at the least, about a wisp's life);
    // 0 of 32 with soil venting straight up only in the JS mirror, and 0 of 32 with the bed
    // painted as stone or watered before its dry spell.
    paint: (p) => { p(15, 19, 6, M.Soil); },
    act: (p, t) => { if (t >= 800 && t < 830 && t % 3 === 0) p(15, 11, 5, M.Water); },
    outcome: (g, before, memo, prev) => {
      memo.born ??= new Set();
      for (let i = 0; i < g.size; i++) {
        const age = g.cells[i * STRIDE + 2] | (g.cells[i * STRIDE + 3] << 8);
        if (g.kindOf(i) !== M.Steam || age !== 0 || prev.kindOf(i) === M.Steam || g.energyAt(i) <= MIST_ENERGY) continue;
        const under = i + g.w;
        if (under < g.size && prev.kindOf(under) === M.Soil && prev.energyAt(under) === 0 && g.energyAt(under) > 0) continue;
        memo.born.add(i);
      }
      return [...memo.born].filter((i) => g.kindOf(i) === M.Steam && g.energyAt(i) > MIST_ENERGY);
    } },
  { m: "Soil", covers: "soil.roots", role: "roots wet seeds for blooming", w: 30, h: 26, seed: 73, ticks: 900,
    paint: (p) => { p(15, 20, 3, M.Soil); p(15, 17, 1, M.Seed); p(15, 14, 2, M.Water); },
    outcome: (g, before) => g.gained(M.Seed, F.Rooted, before) },
  { m: "Soil", covers: "soil.feeds", role: "feeds fungus decomposition", w: 30, h: 26, seed: 74, ticks: 2500,
    paint: (p) => { p(15, 20, 4, M.Soil); p(15, 16, 1, M.Fungus); p(15, 13, 2, M.Water); },
    outcome: matGrew },
  { m: "Soil", covers: "soil.reborn", role: "is reborn where a starved fungus collapses", w: 24, h: 24, seed: 75, ticks: 6000,
    paint: (p) => { p(12, 18, 2, M.Wall); p(12, 16, 2, M.Fungus); },
    outcome: (g, before) => g.appeared(M.Soil, before) },

  { m: "Wood", covers: "wood.burns", role: "burns through the ember arc instead of vanishing", w: 30, h: 26, seed: 76, ticks: 1500,
    // Lit at the default brush, for the reason given at fire.ignites: a dab missed the log on
    // 4 seeds of 32.
    paint: (p) => { p(15, 20, 4, M.Wood); p(15, 13, 4, M.Fire, 55); },
    outcome: (g, before) => g.appeared(M.Ember, before) },
  { m: "Wood", covers: "wood.steams", role: "vents steam while wet before igniting", w: 30, h: 26, seed: 77, ticks: 1500,
    // The flame beside the soaked log, not stacked three cells above it with the water in
    // between — the water simply drowned the fire before either could touch the wood.
    paint: (p) => { p(15, 20, 3, M.Wood); p(15, 16, 2, M.Water); },
    act: (p, t) => { if (t === 300) p(20, 20, 1, M.Fire); },
    outcome: (g, before) => g.appeared(M.Steam, before) },
  { m: "Wood", covers: "wood.hosts", role: "hosts moss spread", w: 30, h: 26, seed: 78, ticks: 2000,
    paint: (p) => { p(15, 20, 4, M.Wood); p(15, 15, 3, M.Water); p(9, 20, 1, M.Moss); },
    outcome: (g, before) => g.appeared(M.Moss, before) },
  { m: "Wood", covers: "wood.feeds", role: "feeds fungus digestion", w: 30, h: 26, seed: 79, ticks: 2500,
    paint: (p) => { p(15, 20, 4, M.Wood); p(15, 16, 1, M.Fungus); p(15, 13, 2, M.Water); },
    outcome: matGrew },

  { m: "Fire", covers: "fire.ignites", role: "ignites fuel with per-material burn odds", w: 30, h: 26, seed: 80, ticks: 600,
    paint: (p) => { p(15, 20, 3, M.Oil); p(15, 16, 1, M.Fire); },
    outcome: (g, before) => g.appeared(M.Fire, before) },
  { m: "Fire", covers: "fire.dries", role: "dries and scorches wet cells first", w: 30, h: 26, seed: 81, ticks: 1500,
    paint: (p) => { p(15, 20, 6, M.Wood); p(15, 13, 4, M.Water); },
    act: (p, t) => { if (t === 300) { p(22, 20, 1, M.Fire); p(8, 20, 1, M.Fire); } },
    // Wood that was wet last tick and is dry and scorched now, counted while it stays dry and
    // scorched: water can wet it again without clearing the scorch, and that is not the
    // outcome. Heat scorches only WET wood, so the transition is the drying itself; smoke soots
    // only dry wood and cannot make it.
    //
    // Counting any wood ever scorched, while it is wood or ember, passes with the water left
    // out: most of that count is ember, and the scorch it finds on dry wood is smoke. Embers
    // dry wet fuel as a flame does, so none skip the step: 32 of 32 on the usual seeds (81 +
    // k*1000), on screen at least 54 ticks, and 0 of 32 without the water or without the flame;
    // seeds 1-32 give 29, the other three scorching fewer than 4 cells. Scorched wood the pool
    // has wet again is leftovers, not this outcome.
    outcome: (g, before, memo, prev) => {
      memo.dried ??= new Set();
      for (const i of g.all(M.Wood)) {
        if (g.hasFlag(i, F.Scorched) && !g.hasFlag(i, F.Wet) && prev.kindOf(i) === M.Wood && prev.hasFlag(i, F.Wet)) memo.dried.add(i);
      }
      return [...memo.dried].filter((i) => g.kindOf(i) === M.Wood && g.hasFlag(i, F.Scorched) && !g.hasFlag(i, F.Wet));
    } },
  { m: "Fire", covers: "fire.dries", role: "the embers it leaves dry wet fuel the same way", w: 30, h: 26, seed: 138, ticks: 1500,
    // The check above counts wood dried by flame and by ember together, so it passed 10 of 32
    // with ember drying taken out of the JS mirror. This is its scene, counting only wood dried
    // with no flame, lava or meteor beside it last tick: an ember did it. And only wood not
    // already scorched: a warm hearth brick clears the wet from wood the pool wet again, and
    // that leftover scorch let one seed pass with ember drying taken out. 29 of 32, a median of
    // 14 cells; on the other three the embers dry 0, 1 and 0 cells. 0 of 32 with ember drying
    // taken out, without the water, or without the flame.
    paint: (p) => { p(15, 20, 6, M.Wood); p(15, 13, 4, M.Water); },
    act: (p, t) => { if (t === 300) { p(22, 20, 1, M.Fire); p(8, 20, 1, M.Fire); } },
    outcome: (g, before, memo, prev) => {
      memo.dried ??= new Set();
      memo.t = (memo.t ?? -1) + 1; // called once before the first tick, then once a tick
      // The flames land on tick 300 after `prev` was taken, so `prev` cannot see what they
      // dry on that tick; it credited 60 of 470 cells over 32 seeds to embers.
      if (memo.t === 300) return [...memo.dried].filter((i) => g.kindOf(i) === M.Wood && g.hasFlag(i, F.Scorched) && !g.hasFlag(i, F.Wet));
      for (const i of g.all(M.Wood)) {
        if (!g.hasFlag(i, F.Scorched) || g.hasFlag(i, F.Wet) || prev.kindOf(i) !== M.Wood || !prev.hasFlag(i, F.Wet)) continue;
        if (prev.hasFlag(i, F.Scorched)) continue;
        const [x, y] = g.xyOf(i);
        let flame = false;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const k = prev.kindAt(x + dx, y + dy);
          if (k === M.Fire || k === M.Lava || k === M.Meteor) flame = true;
        }
        if (!flame) memo.dried.add(i);
      }
      return [...memo.dried].filter((i) => g.kindOf(i) === M.Wood && g.hasFlag(i, F.Scorched) && !g.hasFlag(i, F.Wet));
    } },
  { m: "Fire", covers: "fire.thaws", role: "thaws frozen cells", w: 30, h: 26, seed: 82, ticks: 3000,
    paint: (p) => { p(15, 20, 3, M.Stone); p(15, 16, 1, M.Water); },
    act: (p, t) => { if (t === 200) p(15, 17, 1, M.Ice); if (t === 1400) p(15, 16, 2, M.Fire); },
    outcome: (g, before, memo) => {
      memo.frozen ??= new Set();
      for (const i of g.all(M.Stone)) if (g.hasFlag(i, F.Frozen)) memo.frozen.add(i);
      return [...memo.frozen].filter((i) => g.kindOf(i) === M.Stone && !g.hasFlag(i, F.Frozen));
    } },
  { m: "Fire", covers: "fire.vitrifies", role: "vitrifies dry sand while young and hot", w: 30, h: 26, seed: 83, ticks: 900,
    paint: (p) => { p(15, 20, 4, M.Sand); p(15, 16, 2, M.Fire); },
    outcome: (g, before) => g.appeared(M.Glass, before) },

  { m: "Lava", covers: "lava.flows", role: "pours into a pool instead of thinning to a film", w: 40, h: 30, seed: 168, ticks: 600,
    // The same pour. Lava never deletes lava, so the pour pools instead of thinning to a film.
    // The witness is lava with three more stacked above it, a pool at least four deep, from 15
    // s on, so the pour itself (a falling column) is not counted: about 300 cells, and none
    // when lava may delete lava.
    paint: (p) => {
      for (let x = 0; x < 40; x++) p(x, 28, 1, M.Wall);
      for (let y = 10; y <= 28; y++) { p(1, y, 1, M.Wall); p(38, y, 1, M.Wall); }
    },
    act: (p, t) => { if (t <= 90 && t % 3 === 1) p(20, 4, 4, M.Lava); },
    outcome: (g, before, memo) => ((memo.t = (memo.t ?? -1) + 1) < 300 ? [] : g.all(M.Lava).filter((i) => {
      const [x, y] = g.xyOf(i);
      return [1, 2, 3].every((k) => g.kindAt(x, y - k) === M.Lava);
    })) },
  { m: "Lava", covers: "lava.flows", role: "heaps where it is poured on an open floor", w: 80, h: 40, seed: 172, ticks: 900,
    // Lava is thick: moving as water does, a pour mid-floor would level into a sheet one grain
    // deep and set off to one side. The witness is lava four deep within six columns of the
    // pour, from 10 s on, after the brush stopped, counting only lava standing clear of the
    // floor's bumps: counted from the bottom of the floor's pockets, water-like lava passes
    // with 8 cells.
    paint: (p) => p(40, 12, 3, M.Lava),
    act: (p, t) => { if (t <= 60 && t % 3 === 0) p(40, 12, 3, M.Lava); },
    outcome: (g, before, memo) => ((memo.t = (memo.t ?? -1) + 1) < 200 ? [] : g.all(M.Lava).filter((i) => {
      const [x, y] = g.xyOf(i);
      return Math.abs(x - 40) <= 6 && y < 40 - FLOOR_FROM_BOTTOM - 1 && [1, 2, 3].every((k) => g.kindAt(x, y - k) === M.Lava);
    })) },
  { m: "Lava", covers: "lava.flows", role: "flows slowly and ignites fuel", w: 30, h: 26, seed: 84, ticks: 900,
    paint: (p) => { p(15, 20, 3, M.Wood); p(15, 15, 2, M.Lava); },
    // Wood ignites into ember rather than bare flame, so ignition is either of the two.
    outcome: (g, before) => [...g.appeared(M.Fire, before), ...g.appeared(M.Ember, before)] },
  { m: "Lava", covers: "lava.quenched", role: "is quenched by water into scorched stone", w: 30, h: 26, seed: 85, ticks: 900,
    paint: (p) => { p(15, 20, 3, M.Lava); p(15, 14, 4, M.Water); },
    outcome: (g) => g.all(M.Stone).filter((i) => g.hasFlag(i, F.Scorched)) },
  { m: "Lava", covers: "lava.quenched", role: "water never deletes the lava it meets", w: 70, h: 44, seed: 169, ticks: 1200,
    absent: true,
    // Lava poured beside a splash of water on a walled floor. Water flowing into a cell lava
    // entered that tick must not overwrite it: the pour keeps all of itself, as rock or as lava
    // still molten. Here lava becomes nothing but stone, and only where it stands, so the
    // witness is lava that is gone without stone where it stood: last tick's lava, less this
    // tick's, less the cells that set, counted as that many of the cells lava left. It requires
    // lava touching water, so it fails with the water left out; it leaks on 32 of 32 with water
    // let through the guard. Grains are kept off fresh lava by the same guard, but that half
    // shows here on 1 seed of 32. It counts lava only: water sinking into a steam cell a
    // falling grain took that tick still deletes the grain, one cell of quench stone or sand on
    // 3 of 32 seeds. Lava is thick, so it creeps toward the splash, which sits in the floor's
    // pockets, rather than running to it, and the two meet on 31 seeds of 32.
    paint: (p) => {
      for (const x of [1, 67]) for (let y = 20; y <= 39; y++) { p(x, y, 0, M.Wall); p(x + 1, y, 0, M.Wall); }
      p(22, 26, 4, M.Lava); p(47, 26, 3, M.Water);
    },
    requires: (g) => g.all(M.Lava).some((i) => touching(g, i, (k) => k === M.Water)),
    outcome: (g, before, memo, prev) => {
      const was = prev.all(M.Lava);
      const deleted = was.length - g.all(M.Lava).length - was.filter((i) => g.kindOf(i) === M.Stone).length;
      return deleted > 0 ? was.filter((i) => g.kindOf(i) !== M.Lava && g.kindOf(i) !== M.Stone).slice(0, deleted) : [];
    } },
  { m: "Lava", covers: "lava.vitrifies", role: "vitrifies dry sand into glass", w: 30, h: 26, seed: 86, ticks: 900,
    paint: (p) => { p(15, 20, 4, M.Sand); p(15, 15, 2, M.Lava); },
    outcome: (g, before) => g.appeared(M.Glass, before) },
  { m: "Lava", covers: "lava.scorches", role: "dries, scorches and thaws its neighbours", w: 50, h: 34, seed: 87, ticks: 1500,
    // A wall watered, then lava set beside it five seconds later, at the default brush. Lava
    // dries a wet neighbour it touches and leaves it scorched; the witness is cells that were
    // PAINTED as wall and gained the scorch, never anything the lava itself became.
    //
    // Most of that scorch lands on the scene's wall FLOOR, not the slab: the pour runs off the
    // slab and spreads thin across the floor, and the lava flows over the wet bricks. The slab
    // alone gives 0-3 cells and passes no seed; the floor gives the rest. So this is lava
    // meeting masonry that still has water spread on it, which is what scorches in play; a
    // floor a player builds is that surface. A tray deep enough to hold a pool did worse (25-28
    // of 32), because a pool quenches the lava instead.
    //
    // A rock, a water splash and lava is the wrong scene: counting any stone that gains the
    // scorch counts lava quenched into scorched stone, which is lava.quenched, and the painted
    // rock alone gets 2-3 cells. Lava rarely scorches stone in play: the water that wets the
    // rock boils against the lava and crusts it into a stone wall between them, and once the
    // pour has run off, a rock dries before the lava arrives. Here the scorch is plainly
    // visible: a median of about 12 cells at contrast 130 or more, 31 of 32 seeds, and 31-32
    // with the lava at tick 60, 140 or 200, so the timing is not tuned. The low seed is real
    // rather than staging: how much wet surface the lava reaches depends on where the pour ran.
    paint: (p) => { p(25, 25, 4, M.Wall); },
    act: (p, t) => { if (t === 20) p(25, 16, 4, M.Water, 55); if (t === 100) p(16, 25, 4, M.Lava, 55); },
    outcome: (g, before) => g.gained(M.Wall, F.Scorched, before).filter((i) => before.kindOf(i) === M.Wall) },
  { m: "Lava", covers: "lava.scorches", role: "thaws frosted masonry it touches", w: 40, h: 30, seed: 87, ticks: 900,
    // A wall bar soaked, frosted by a dab of ice on its top, the ice cleared with the eraser
    // dragged along the bar, then lava poured onto the frosted bricks. Lava melting ICE stays
    // out of reach by touch: a pool kept against an ice wall barely melts it, because the melt
    // quenches the lava into a stone crust between them (0 of 16, not kept), and lava poured on
    // this bar with the ice still on it crusts the same way. So this witnesses the frost.
    //
    // A thaw is a painted brick, frosted last tick and touching lava, that lava warmed (its 72
    // heat: up 60 or more) and unfrosted, or cracked to stone, counted while it stays thawed;
    // contrast is against the frosted wall. The hearth also thaws a brick beside a hot one, but
    // only clears the flag: "lost its frost beside lava" still counted 6-13 bricks with lava's
    // thaw taken out of the JS mirror, and this counts none. 32 of 32, 4-11 bricks, contrast
    // 179 or more; 0 of 32 with lava's thaw taken out.
    paint: (p) => { for (let x = 8; x <= 26; x++) p(x, 20, 0, M.Wall); },
    act: (p, t) => {
      if (t === 1) p(17, 15, 3, M.Water, 60);
      if (t === 60) p(20, 17, 1, M.Ice);
      if (t === 200) { p(17, 14, 3, M.Empty); for (let x = 10; x <= 24; x++) p(x, 17, 1, M.Empty); }
      if (t === 210) p(17, 13, 2, M.Lava, 55);
    },
    outcome: (g, before, memo, prev) => {
      memo.thawed ??= new Set();
      for (let i = 0; i < g.size; i++) {
        if (before.kindOf(i) !== M.Wall || prev.kindOf(i) !== M.Wall || !prev.hasFlag(i, F.Frozen)) continue;
        if (!touching(prev, i, (k) => k === M.Lava)) continue;
        const warmed = g.kindOf(i) === M.Wall && !g.hasFlag(i, F.Frozen) && g.energyAt(i) >= prev.energyAt(i) + 60;
        if (warmed || g.kindOf(i) === M.Stone) { memo.thawed.add(i); memo.against ??= prev; }
      }
      return [...memo.thawed].filter((i) => (g.kindOf(i) === M.Wall && !g.hasFlag(i, F.Frozen)) || g.kindOf(i) === M.Stone);
    } },
  { m: "Ice", covers: "ice.pauses", role: "pauses life in frozen dormancy", w: 30, h: 26, seed: 88, ticks: 2500,
    absent: true,
    // Ice set right on the seed bed. Perched two cells up it never chilled the seed, which
    // germinated on schedule and made this read as a leak rather than a scene fault.
    // It requires a frozen seed that would sprout if it thawed: on soil, open above, and damp, so
    // it fails with the soil painted as wall. It never sprouts, on 32 of 32; with a frozen seed let grow in the JS mirror it sprouts on 32
    // of 32, even with the water taken out, since freezing leaves a seed damp.
    paint: (p) => { p(15, 20, 3, M.Soil); p(15, 17, 1, M.Seed); p(15, 15, 1, M.Water); p(15, 16, 1, M.Ice); },
    requires: FROZEN_READY_SEED,
    outcome: (g, before) => g.appeared(M.Stem, before) },
  { m: "Ice", covers: "ice.melts", role: "melts back to water near heat", w: 26, h: 26, seed: 89, ticks: 1200,
    paint: (p) => { p(13, 19, 3, M.Ice); p(13, 15, 2, M.Fire); },
    outcome: (g, before) => g.appeared(M.Water, before) },

  { m: "Moss", covers: "moss.colonizes", role: "colonizes damp stone slowly", w: 30, h: 26, seed: 90, ticks: 2500,
    paint: (p) => { p(15, 20, 3, M.Stone); p(15, 16, 2, M.Water); p(10, 20, 1, M.Moss); },
    outcome: (g, before) => g.appeared(M.Moss, before) },
  { m: "Moss", covers: "moss.colonizes", role: "takes a soaked wall once moonwater has charged it", w: 34, h: 26, seed: 145, ticks: 2500,
    // Moss on a soil bed beside a wall column, and moonwater poured between them: it charges
    // the moss and soaks the wall. The witness is wall that became moss, counted while it stays
    // moss. 32 of 32, 13 cells at the least; 0 of 32 with the pour as plain water, and 0 of 32
    // with the wall arm taken out of the JS mirror. Plain moss never taking a wall is
    // `wall.resists`.
    paint: (p) => {
      p(8, 20, 3, M.Soil); p(8, 20, 1, M.Moss);
      for (let y = 14; y < 22; y += 2) p(17, y, 1, M.Wall);
      p(12, 14, 2, M.Moonwater);
    },
    outcome: (g, before, memo, prev) => {
      memo.took ??= new Set();
      for (let i = 0; i < g.size; i++) if (g.kindOf(i) === M.Moss && prev.kindOf(i) === M.Wall) memo.took.add(i);
      return [...memo.took].filter((i) => g.kindOf(i) === M.Moss);
    } },
  { m: "Moss", covers: "moss.overtaken", role: "is overtaken by fungus when old or wet", w: 30, h: 26, seed: 91, ticks: 3000,
    paint: (p) => { p(15, 20, 4, M.Moss); p(15, 16, 1, M.Fungus); p(15, 13, 2, M.Water); },
    outcome: matGrew },
  { m: "Moss", covers: "moss.dries", role: "dries and scorches before burning", w: 60, h: 30, seed: 92, ticks: 900,
    // The moss has to be WET first: on a dry mat, fire skips straight to burning and the scorch
    // step the docs describe never happens at all.
    //
    // A soaked carpet lit from one end, soon after watering. The scorch is a moving front —
    // each cell holds it for only ~20 ticks before it burns — so it is seen on a strip the
    // fire has to travel, not on a mound it eats in thirty ticks.
    //
    // Carpet and flame are painted at the DEFAULT brush, which is what a player does: a
    // two-cell strip lit by a one-cell flame is a coin flip on whether the flame goes out
    // before the fire catches, which measures the fixture, not the rule. At the default brush:
    // 32 of 32, at least 52 cells each.
    paint: (p) => { for (let x = 10; x <= 50; x++) p(x, 22, 4, M.Moss); for (let x = 10; x <= 50; x += 2) p(x, 12, 1, M.Water); },
    act: (p, t) => { if (t === 150) p(10, 15, 4, M.Fire); },
    // Moss that is scorched NOW, not every cell ever scorched: moss the fire did not finish
    // recovers once the standing water re-wets it, and counting it reports a front long gone.
    // The moving front is what a player sees, and it is on screen 65-85 ticks.
    outcome: (g) => g.all(M.Moss).filter((i) => g.hasFlag(i, F.Scorched)) },
  { m: "Seed", covers: "seed.roots", role: "roots on soil, and on other rooted seeds through a bed", w: 40, h: 34, seed: 93, ticks: 1500,
    paint: (p) => { p(20, 28, 4, M.Soil); p(20, 23, 3, M.Seed); p(20, 18, 3, M.Water); },
    outcome: (g, before) => g.gained(M.Seed, F.Rooted, before) },
  { m: "Seed", covers: "seed.germinates", role: "never sprouts in the shadow of a neighbouring plant", w: 40, h: 34, seed: 94, ticks: 4000,
    absent: true,
    // Two plant BASES closer together than the spacing rule allows. A base is a rooted stalk
    // cell, which is exactly what germination produces, so crowding shows up here and nowhere
    // else. It requires a rooted seed with open sky within PLANT_SPACING of a stalk, the state
    // the spacing rule refuses, so it fails with the water taken out. Never on 32 of 32; with
    // the spacing rule taken out of the JS mirror two bases stand together on 32 of 32.
    paint: (p) => { p(20, 28, 4, M.Soil); p(20, 23, 3, M.Seed); p(20, 18, 3, M.Water); },
    requires: (g) => {
      const plants = [...g.all(M.Stem), ...g.all(M.Flower)].map((j) => g.xyOf(j));
      return g.all(M.Seed).some((i) => {
        const [x, y] = g.xyOf(i);
        return g.hasFlag(i, F.Rooted) && growable(g.kindAt(x, y - 1)) &&
          plants.some(([px, py]) => Math.abs(px - x) <= PLANT_SPACING && Math.abs(py - y) <= PLANT_SPACING);
      });
    },
    outcome: (g) => {
      const bases = g.all(M.Stem).filter((i) => g.hasFlag(i, F.Rooted));
      return bases.filter((i) => {
        const [x, y] = g.xyOf(i);
        return bases.some((j) => {
          if (j === i) return false;
          const [bx, by] = g.xyOf(j);
          return Math.abs(bx - x) < 5 && Math.abs(by - y) < 5;
        });
      });
    } },
  { m: "Seed", covers: "seed.settles", role: "settles into the carpet when it lands wet on moss", w: 30, h: 26, seed: 95, ticks: 2500,
    paint: (p) => { p(15, 20, 4, M.Moss); p(15, 16, 2, M.Seed); p(15, 13, 3, M.Water); },
    outcome: (g, before) => g.appeared(M.Moss, before) },
  { m: "Seed", covers: "seed.rots", role: "rots into fungus under decay pressure", w: 30, h: 26, seed: 96, ticks: 2000,
    paint: (p) => { p(15, 20, 3, M.Soil); p(15, 17, 2, M.Seed); p(19, 17, 1, M.Fungus); p(15, 13, 3, M.Water); },
    outcome: matGrew },
  { m: "Seed", covers: "seed.dormant", role: "waits dormant when frozen", w: 30, h: 26, seed: 97, ticks: 2500,
    absent: true,
    // The `ice.pauses` scene on other dice.
    paint: (p) => { p(15, 20, 3, M.Soil); p(15, 17, 1, M.Seed); p(15, 15, 1, M.Water); p(15, 16, 1, M.Ice); },
    requires: FROZEN_READY_SEED,
    outcome: (g, before) => g.appeared(M.Stem, before) },
  { m: "Seed", covers: "seed.smothered", role: "is smothered by an oil coating", w: 30, h: 26, seed: 98, ticks: 2000,
    absent: true,
    // The `oil.smothers` scene on other dice; 31 of 32 sprout with oil's drying taken out.
    paint: (p) => { p(15, 20, 3, M.Soil); p(15, 17, 1, M.Seed); p(15, 15, 2, M.Oil); p(15, 12, 3, M.Water); },
    requires: WATERED_OILED_SEED,
    outcome: (g, before) => g.appeared(M.Stem, before) },

  { m: "Flower", covers: "flower.pollen", role: "puffs pollen from the head's open rim", w: 40, h: 34, seed: 99, ticks: 5000,
    paint: (p) => { p(20, 28, 4, M.Soil); p(20, 23, 3, M.Seed); p(20, 18, 3, M.Water); },
    outcome: (g, before) => g.appeared(M.Pollen, before) },
  { m: "Flower", covers: "flower.pollen", role: "a moonlit garden puffs pollen more often than a plain one", w: 60, h: 34, seed: 99, ticks: 3000,
    // Two plantings a wall apart, one watered with water and one with moonwater, which grows a
    // moonlit plant. A single garden cannot see this rate: a bloom puffing more is as much its
    // budget as its odds. A puff is pollen born this tick (a cell written this tick reads age
    // 0) that is not a shed petal, counted per side against the head cells that could have
    // puffed last tick: budget over POLLEN_RESERVE, past 24 ticks, an open face. The witness is
    // the moonlit side's pollen once each side has puffed 20 times and its rate is 1.5 times
    // the plain one. 30 of 32, at 1.75-3.4 times (the rule is 1 roll in 90 against 1 in 200); 0
    // of 32 with a moonlit head puffing at the plain odds, at 0.7-1.3. On the two misses (seeds
    // 22 and 26) the plain planting puffs 18 times, short of the 20 waited for, at 3.0-3.4
    // times the rate.
    paint: (p) => {
      for (let y = 6; y <= 29; y++) p(30, y, 0, M.Wall);
      p(15, 28, 4, M.Soil); p(15, 23, 3, M.Seed); p(15, 18, 3, M.Water);
      p(45, 28, 4, M.Soil); p(45, 23, 3, M.Seed); p(45, 18, 3, M.Moonwater);
    },
    outcome: (g, before, memo, prev) => {
      const age = (grid, i) => grid.cells[i * STRIDE + 2] | (grid.cells[i * STRIDE + 3] << 8);
      const side = (grid, i) => (grid.xyOf(i)[0] < 30 ? 0 : 1);
      memo.puffs ??= [0, 0];
      memo.open ??= [0, 0];
      for (const i of prev.all(M.Flower)) {
        if (prev.energyAt(i) <= 41 || age(prev, i) < 24) continue;
        if (touching(prev, i, (k) => k === M.Empty)) memo.open[side(prev, i)]++;
      }
      for (const i of g.all(M.Pollen)) if (age(g, i) === 0 && !g.hasFlag(i, F.Rooted)) memo.puffs[side(g, i)]++;
      if (memo.puffs[0] < 20 || memo.puffs[1] < 20) return [];
      const [plain, moonlit] = memo.puffs.map((n, k) => n / memo.open[k]);
      if (moonlit < 1.5 * plain) return [];
      return g.all(M.Pollen).filter((i) => side(g, i) === 1 && !g.hasFlag(i, F.Rooted));
    } },
  { m: "Flower", covers: "flower.wilts", role: "sheds spent petals, leaving the crown as a seed head", w: 40, h: 40, seed: 100, ticks: 9000,
    paint: (p) => { p(20, 34, 4, M.Soil); p(20, 29, 3, M.Seed); p(20, 24, 3, M.Water); },
    outcome: (g, before, memo) => {
      memo.peak = Math.max(memo.peak ?? 0, g.count(M.Flower));
      return memo.peak >= 5 && g.count(M.Flower) < memo.peak ? g.all(M.Flower) : [];
    } },
  { m: "Flower", covers: "flower.wilts", role: "the middle of the head dries on the stalk", w: 40, h: 40, seed: 100, ticks: 9000,
    // The same planting. The witness is dried petals still on a crown, and only once its living ones are gone.
    paint: (p) => { p(20, 34, 4, M.Soil); p(20, 29, 3, M.Seed); p(20, 24, 3, M.Water); },
    outcome: (g) => {
      const petals = g.all(M.Flower).filter((i) => !g.hasFlag(i, F.Rooted));
      return petals.length >= 5 && petals.every((i) => g.hasFlag(i, F.Bedded)) ? petals : [];
    } },
  { m: "Flower", covers: "flower.wilts", role: "a shed petal falls and lies in its flower's colour, not as pollen", w: 40, h: 40, seed: 100, ticks: 6000,
    // The same planting. A shed petal is a pollen cell the sim marks with the rooted bit, of
    // its flower's species, or the renderer would draw every fallen petal as pollen. The
    // witness is a marked mote of the plant's own species, counted only once the plant has
    // puffed plain pollen, so marking every mote cannot pass. Contrast is against the same
    // cells drawn as plain pollen: how far a petal is from what it was.
    paint: (p) => { p(20, 34, 4, M.Soil); p(20, 29, 3, M.Seed); p(20, 24, 3, M.Water); },
    outcome: (g, before, memo) => {
      const species = new Set(g.all(M.Flower).map((i) => g.cells[i * STRIDE + 1] & 7));
      const motes = g.all(M.Pollen);
      if (!memo.puffed) memo.puffed = motes.some((i) => !g.hasFlag(i, F.Rooted));
      if (!memo.puffed) return [];
      const petals = motes.filter((i) => g.hasFlag(i, F.Rooted) && species.has(g.cells[i * STRIDE + 1] & 7));
      // runCheck keeps the snapshot of the tick with the most cells, so the grid it is scored
      // against is taken on exactly that tick.
      if (petals.length > (memo.peak ?? 0)) {
        memo.peak = petals.length;
        const plain = g.cells.slice();
        for (const i of petals) plain[i * STRIDE + 6] &= ~F.Rooted;
        memo.against = grid(plain, g.w, g.h);
      }
      return petals;
    } },

  { m: "Pollen", covers: "pollen.drifts", role: "drifts down and settles where it lands", w: 40, h: 34, seed: 101, ticks: 5000,
    paint: (p) => { p(20, 28, 4, M.Soil); p(20, 23, 3, M.Seed); p(20, 18, 3, M.Water); },
    outcome: (g, before, memo) => {
      memo.low ??= new Set();
      for (const i of g.all(M.Pollen)) if (g.xyOf(i)[1] > 26) memo.low.add(i);
      return [...memo.low].filter((i) => g.kindOf(i) === M.Pollen);
    } },
  { m: "Pollen", covers: "pollen.seeds", role: "pollinates a flower of its kind, whose seed glides off and sows a new plant", w: 80, h: 40, seed: 102, ticks: 6000,
    // One plant on a wide bed, watered now and then like rain. Pollen is not a seed: the
    // witness is a stalk sprouting from a seed that came down after GLIDING (it carried the
    // windborne flag in the frame before it landed), followed down if it sinks through a
    // puddle, so a painted seed, which never glides, is never credited, and with pollination
    // taken out there is nothing to count. Pollen does not root straight into wet soil: a
    // garden's soil is moss by the time it blooms, so that would leave this clause no witness
    // at all. 30 of 32; on the other two no seed came down clear of a plant's shade within the
    // 6,000 ticks.
    paint: (p) => {
      for (let x = 4; x <= 76; x++) p(x, 36, 3, M.Soil, 55);
      p(40, 31, 1, M.Seed);
      p(40, 26, 3, M.Water);
    },
    // The rain falls from above the tallest plant: the brush writes over whatever it covers, so
    // lower down it would paint into a big head.
    act: (p, t) => { if (t % 400 === 200) for (let x = 6; x <= 74; x += 3) p(x, 4, 1, M.Water, 30); },
    outcome: (g, before, memo, prev) => {
      memo.landed ??= new Set();
      memo.sown ??= new Set();
      if (prev) {
        // Follow each landed seed down: one that comes down on a puddle sinks through it and
        // sprouts on the bed beneath, a cell or more from where it landed.
        for (const i of [...memo.landed]) {
          if (g.kindOf(i) === M.Seed) continue;
          memo.landed.delete(i);
          if (g.kindOf(i) === M.Stem) { memo.sown.add(i); continue; }
          const [x] = g.xyOf(i);
          for (const j of [i + g.w, i + g.w - 1, i + g.w + 1]) {
            if (j >= g.size || Math.abs(g.xyOf(j)[0] - x) > 1) continue;
            if (g.kindOf(j) === M.Seed && prev.kindOf(j) !== M.Seed) { memo.landed.add(j); break; }
          }
        }
        for (let i = 0; i < g.size; i++) {
          if (prev.kindOf(i) === M.Seed && g.kindOf(i) === M.Seed && prev.hasFlag(i, F.Windborne) && !g.hasFlag(i, F.Windborne)) memo.landed.add(i);
        }
      }
      // The sown plant, stalk and bloom: no other plant stands within PLANT_SPACING of it.
      const out = [];
      for (const s of memo.sown) {
        const [sx, sy] = g.xyOf(s);
        for (let y = Math.max(0, sy - 16); y <= sy; y++) for (let x = sx - 3; x <= sx + 3; x++) {
          const k = g.kindAt(x, y);
          if (k === M.Stem || k === M.Flower) out.push(y * g.w + x);
        }
      }
      return out;
    } },
  { m: "Pollen", covers: "pollen.fades", role: "lives out a full drift before fading", w: 40, h: 34, seed: 103, ticks: 6000,
    // Measured as the aged mote still on screen, not the hole it leaves: an empty cell has
    // no colour to compare against an empty baseline, so a disappearance always scores zero
    // contrast. What a player actually sees is the mote drifting out its life.
    paint: (p) => { p(20, 28, 4, M.Soil); p(20, 23, 3, M.Seed); p(20, 18, 3, M.Water); },
    outcome: (g) => g.all(M.Pollen).filter((i) => g.energyAt(i) < 120) },

  { m: "Stem", covers: "stem.climbs", role: "climbs from a rooted seed and blooms at its tip", w: 40, h: 34, seed: 104, ticks: 4000,
    paint: (p) => { p(20, 28, 4, M.Soil); p(20, 23, 3, M.Seed); p(20, 18, 3, M.Water); },
    outcome: (g, before) => g.appeared(M.Flower, before) },
  { m: "Stem", covers: "stem.footing", role: "collapses whole when the stalk is severed", w: 40, h: 34, seed: 105, ticks: 5000,
    paint: (p) => { p(20, 28, 4, M.Soil); p(20, 23, 3, M.Seed); p(20, 18, 3, M.Water); },
    // Cut across the whole column the stalk could be standing in, since where it grew is up to
    // the sim, then watch the segments above the cut come down. Sever the BASE only: clearing
    // the whole band erases the stalk outright and leaves no fallen segments to count, which
    // measures a wipe, not a collapse.
    act: (p, t) => { if (t === 2500) for (let x = 16; x <= 24; x++) p(x, 22, 1, M.Empty); },
    // A segment DROPPING: stem in a cell that had none, with stem above it the tick before,
    // counted while it lies where it landed, and only after the cut: counting every stalk cell
    // that appears measures the plant growing. 0 of 32 without the cut and 27 of 32 with it: on
    // the misses the stalk grows from the soil or moss beside the seed pile and stands wholly
    // below the cut, which takes its tip and leaves nothing above to fall.
    outcome: (g, before, memo, prev) => {
      memo.fallen ??= new Set();
      for (const i of g.all(M.Stem)) if (i >= g.w && prev.kindOf(i) !== M.Stem && prev.kindOf(i - g.w) === M.Stem) memo.fallen.add(i);
      return [...memo.fallen].filter((i) => g.kindOf(i) === M.Stem);
    } },
  { m: "Stem", covers: "stem.footing", role: "a severed stalk's bloom comes down with it", w: 60, h: 34, seed: 106, ticks: 3500,
    // The garden stem.burns grows (a dragged seed bed, generously watered), cut along the
    // stalks' bases with an eraser stroke once it has bloomed. The check above watches the
    // stalk fall; this one watches the bloom, because a bloom had no footing rule at all and
    // hung in the air for about two minutes after its stalk went. Here, not the one-plant
    // scene above: one watering grows a 1-5 cell head that drops about three rows, and that
    // passed 15 of 32 for being small, not for hanging.
    //
    // The witness is a bloom cell DROPPING once the cut is made: a flower where there was
    // none, under the bottom of a run of flower cells whose top has emptied, so the run moved
    // down. A petal unfurling under another petal moves nothing above it, and late blooms
    // still do that past the cut. 32 of 32; 0 of 32 without the cut, and 0 of 32 on the
    // build before blooms had footing.
    paint: (p) => {
      for (let x = 14; x <= 46; x++) p(x, 28, 4, M.Soil, 55);
      for (let x = 14; x <= 46; x++) p(x, 23, 4, M.Seed, 55);
      for (let x = 14; x <= 46; x += 2) p(x, 17, 4, M.Water, 55);
    },
    act: (p, t) => { if (t === 2500) for (let x = 14; x <= 46; x++) p(x, 18, 1, M.Empty); },
    outcome: (g, before, memo, prev) => {
      memo.t = (memo.t ?? -1) + 1; // called once before the first tick, then once a tick
      memo.down ??= new Set();
      if (memo.t >= 2500) {
        for (const i of g.all(M.Flower)) {
          if (i < g.w || prev.kindOf(i) === M.Flower || prev.kindOf(i - g.w) !== M.Flower) continue;
          let top = i - g.w;
          while (top >= g.w && prev.kindOf(top - g.w) === M.Flower) top -= g.w;
          if (g.kindOf(top) !== M.Flower) memo.down.add(i);
        }
      }
      return [...memo.down].filter((i) => g.kindOf(i) === M.Flower);
    } },
  { m: "Stem", covers: "stem.burns", role: "burns like living growth", w: 60, h: 34, seed: 106, ticks: 3500,
    // The garden stem.climbs grows (a dragged seed bed, generously watered), then a flame
    // swept over it at the default brush.
    //
    // Measured as a stalk CATCHING, not as the scorch flag: scorch is the step heat takes on
    // WET growth, and a stalk standing a while is dry enough to skip it. And never a stalk the
    // flame's own brush painted over: that is paint, not burning. 31 of 32, on screen at least
    // 33 ticks: a burning cell turns to smoke at 1 in 18 a tick, so fire here is a flare, and a
    // stalk fire is about that long. The miss, seed #6, flares 28 ticks; the rest hold a median
    // of 114 ticks on screen.
    paint: (p) => {
      for (let x = 14; x <= 46; x++) p(x, 28, 4, M.Soil, 55);
      for (let x = 14; x <= 46; x++) p(x, 23, 4, M.Seed, 55);
      for (let x = 14; x <= 46; x += 2) p(x, 17, 4, M.Water, 55);
    },
    act: (p, t) => { if (t === 2500) for (const [x, y] of STEM_FLAMES) p(x, y, 4, M.Fire, 55); },
    outcome: (g, before, memo, prev) => {
      memo.burnt ??= new Set();
      for (let i = 0; i < g.size; i++) {
        if (prev.kindOf(i) !== M.Stem) continue;
        const [x, y] = g.xyOf(i);
        if (STEM_FLAMES.some(([fx, fy]) => (x - fx) ** 2 + (y - fy) ** 2 <= 16)) continue;
        if (g.kindOf(i) === M.Fire || g.kindOf(i) === M.Ember) memo.burnt.add(i);
      }
      return [...memo.burnt].filter((i) => g.kindOf(i) === M.Fire || g.kindOf(i) === M.Ember);
    } },
  { m: "Stem", covers: "stem.burns", role: "freezes like living growth", w: 60, h: 34, seed: 146, ticks: 3000,
    // The garden above, with ice swept along the flame's path instead. Ice the brush lays
    // replaces whatever it covers, so it can paint no frozen stalk. The witness is a stalk cell
    // that froze, counted while it stays frozen, its contrast against the tick before the first
    // did. 32 of 32, 6 cells at the least; 0 of 32 without the ice, and 0 of 32 with ice kept
    // from freezing a stalk in the JS mirror.
    paint: (p) => {
      for (let x = 14; x <= 46; x++) p(x, 28, 4, M.Soil, 55);
      for (let x = 14; x <= 46; x++) p(x, 23, 4, M.Seed, 55);
      for (let x = 14; x <= 46; x += 2) p(x, 17, 4, M.Water, 55);
    },
    act: (p, t) => { if (t === 2500) for (const [x, y] of STEM_FLAMES) p(x, y, 4, M.Ice, 55); },
    outcome: (g, before, memo, prev) => {
      memo.froze ??= new Set();
      for (const i of g.all(M.Stem)) {
        if (!g.hasFlag(i, F.Frozen) || prev.kindOf(i) !== M.Stem || prev.hasFlag(i, F.Frozen)) continue;
        memo.froze.add(i);
        memo.against ??= prev;
      }
      return [...memo.froze].filter((i) => g.kindOf(i) === M.Stem && g.hasFlag(i, F.Frozen));
    } },

  { m: "Glass", covers: "glass.forms", role: "forms as a pane where strong heat fuses dry sand", w: 30, h: 26, seed: 107, ticks: 900,
    paint: (p) => { p(15, 20, 4, M.Sand); p(15, 15, 2, M.Lava); },
    outcome: (g, before) => g.appeared(M.Glass, before) },
  { m: "Glass", covers: "glass.beads", role: "beads steam back into water so a terrarium cycles", w: 26, h: 30, seed: 108, ticks: 2500,
    paint: (p) => { p(13, 24, 3, M.Water); p(13, 25, 2, M.Lava); p(13, 16, 4, M.Glass); },
    outcome: (g, before) => g.gained(M.Glass, F.Wet, before) },

  { m: "Ember", covers: "ember.glows", role: "glows hot and weakly spreads fire", w: 30, h: 26, seed: 109, ticks: 1500,
    paint: (p) => { p(15, 20, 4, M.Wood); p(15, 16, 1, M.Fire); },
    // Ember that is hot NOW. Remembering every ember once hot and counting it while it was
    // ember at all counted cooled char: 97% of its cell-ticks over 32 seeds. This witnesses the
    // glow only: with ember ignition taken out of the sim it still passes 28 of 32, because the
    // painted flame lights enough of the log itself. The next check witnesses the spread.
    outcome: (g) => g.all(M.Ember).filter((i) => g.energyAt(i) > 150) },
  { m: "Ember", covers: "ember.glows", role: "an ember lights the wood beside it", w: 30, h: 26, seed: 135, ticks: 600,
    // The glow check's own scene. The witness is wood that caught last tick with no flame,
    // lava or meteor anywhere beside it, so only an ember can have lit it, counted while it is
    // still a live ember (the sim's COLD_CHAR_ENERGY, 30). Most of the log catches this way, in
    // under 50 ticks. 32 of 32, 25 cells or more; 0 of 32 with ember ignition taken out of the
    // JS mirror, where the glow check above still passes 28.
    paint: (p) => { p(15, 20, 4, M.Wood); p(15, 16, 1, M.Fire); },
    outcome: (g, before, memo, prev) => {
      memo.caught ??= new Set();
      for (let i = 0; i < g.size; i++) {
        if (g.kindOf(i) !== M.Ember || prev.kindOf(i) !== M.Wood) continue;
        const [x, y] = g.xyOf(i);
        let flame = false;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const k = prev.kindAt(x + dx, y + dy);
          if (k === M.Fire || k === M.Lava || k === M.Meteor) flame = true;
        }
        if (!flame) memo.caught.add(i);
      }
      return [...memo.caught].filter((i) => g.kindOf(i) === M.Ember && g.energyAt(i) >= 30);
    } },
  { m: "Ember", covers: "ember.glows", role: "a burnt log smoulders in glowing cracks", w: 30, h: 26, seed: 137, ticks: 900,
    // The glow check's own scene. The witness is ember still glowing (60, where the renderer
    // shows heat and no ash) 20 s after its cell caught, with no flame, lava or meteor beside it
    // now, so it was not relit. Without cracks a log was dark 7 s after it lit, so nothing here
    // could pass: this is the ember's slow crack arc (`EMBER_CRACK_CLOCK`) and nothing else.
    // It was 10 s, which cannot see the arc's length. By this test a crack's longest glow is
    // 23.9-24.4 s at the clock of 32, 13.9-14.0 s at 16 and 4.3 s with no hold, on every one of
    // 32 seeds. 32 of 32, 13 cells shown 4-7 s; 0 of 32 at 16, and 0 with the hold taken out.
    paint: (p) => { p(15, 20, 4, M.Wood); p(15, 16, 1, M.Fire); },
    outcome: (g, before, memo) => {
      memo.t = (memo.t ?? 0) + 1;
      memo.lit ??= new Map();
      const out = [];
      for (let i = 0; i < g.size; i++) {
        if (g.kindOf(i) !== M.Ember) { memo.lit.delete(i); continue; }
        if (!memo.lit.has(i)) memo.lit.set(i, memo.t);
        if (memo.t - memo.lit.get(i) < 20 * TICKS_PER_SECOND || g.energyAt(i) < 60) continue;
        const [x, y] = g.xyOf(i);
        let heat = false;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const k = g.kindAt(x + dx, y + dy);
          if (k === M.Fire || k === M.Lava || k === M.Meteor) heat = true;
        }
        if (!heat) out.push(i);
      }
      return out;
    } },
  { m: "Ember", covers: "ember.quenched", role: "running water washes cold char away", w: 30, h: 26, seed: 136, ticks: 900,
    // A log burnt out, then water poured over its cold char. The whole log is cold char by tick
    // 150; the pour starts at 200, above the log so the brush paints over none of it. The
    // witness is a cell that was cold char last tick and is not ember now, counted while it
    // stays so. Ember never moves and nothing else in a tick removes it, so that is the wash.
    // Its contrast is against the tick before the first wash, not the painted wood. 32 of 32,
    // thin by nature (5 cells at the least, 10 at the median: the pour runs off the log), every
    // counted cell water at the end; 0 of 32 without the pour or with the wash taken out.
    paint: (p) => { p(15, 20, 4, M.Wood); p(15, 16, 1, M.Fire); },
    act: (p, t) => { if (t >= 200 && t < 260 && t % 4 === 0) p(15, 8, 3, M.Water); },
    outcome: (g, before, memo, prev) => {
      memo.washed ??= new Set();
      for (let i = 0; i < g.size; i++) {
        if (prev.kindOf(i) !== M.Ember || prev.energyAt(i) >= 30 || g.kindOf(i) === M.Ember) continue;
        memo.washed.add(i);
        memo.against ??= prev;
      }
      return [...memo.washed].filter((i) => g.kindOf(i) !== M.Ember);
    } },
  { m: "Ember", covers: "ember.quenched", role: "quenches wet under water", w: 30, h: 26, seed: 110, ticks: 4000,
    // Water poured on the log two seconds after it is lit, while it still burns. A log this
    // size catches all at once and is cold char five to seven seconds later, so a later pour
    // witnesses cold char getting wet, never a quench.
    //
    // The witness is a live ember (energy at least the sim's COLD_CHAR_ENERGY, 30) that turned
    // wet and lost 20 or more energy in one tick, counted while it stays wet. The quench takes
    // 120 at once; natural cooling never takes 20, and "any drop" passed 32 of 32 on cooling
    // alone with the quench sabotaged. Its contrast is against the tick before the first
    // quench, not the painted wood. 32 of 32 as staged; 0 of 32 with the pour at 75 s, and 0
    // of 32 with the quench sabotaged. The clause's second half, running water washing cold
    // char away, is the check above.
    paint: (p) => { p(15, 20, 4, M.Wood); p(15, 16, 1, M.Fire); },
    act: (p, t) => { if (t === 40) p(15, 13, 4, M.Water); },
    outcome: (g, before, memo, prev) => {
      memo.quenched ??= new Set();
      for (const i of g.all(M.Ember)) {
        if (!g.hasFlag(i, F.Wet) || prev.kindOf(i) !== M.Ember || prev.hasFlag(i, F.Wet)) continue;
        if (prev.energyAt(i) < 30 || prev.energyAt(i) - g.energyAt(i) < 20) continue;
        memo.quenched.add(i);
        memo.against ??= prev;
      }
      return [...memo.quenched].filter((i) => g.kindOf(i) === M.Ember && g.hasFlag(i, F.Wet));
    } },
  { m: "Ember", covers: "ember.quenched", role: "a burning log doused hisses up a cloud of steam", w: 30, h: 26, seed: 1110, ticks: 600,
    // The scene above, watched for its steam: a hot ember meeting water hisses (1 roll in 2)
    // and each wisp billows. The witness is steam in a body of 80 or more cells. A body of 24
    // cannot see the hiss's odds: at 1 in 6 that passes 15 of 16. Over 32 seeds the biggest
    // cloud is 71-153 cells at 1 in 2 (one seed under 85) and 26-74 at 1 in 6, so 80 is the
    // hiss and not the dice: 0 of 32 at 1 in 6, with the hiss taken out (biggest 3) and with the
    // billow taken out (22). Water runs off the log rather than heaping on it, so some dousings
    // are short: 100 of 120 seeds get there.
    paint: (p) => { p(15, 20, 4, M.Wood); p(15, 16, 1, M.Fire); },
    act: (p, t) => { if (t === 40) p(15, 13, 4, M.Water); },
    outcome: (g) => steamInBodies(g, 80) },

  { m: "Fungus", covers: "fungus.overtakes", role: "overtakes old or wet moss", w: 30, h: 26, seed: 111, ticks: 3000,
    paint: (p) => { p(15, 20, 4, M.Moss); p(15, 16, 1, M.Fungus); p(15, 13, 2, M.Water); },
    outcome: matGrew },
  { m: "Fungus", covers: "fungus.digests", role: "digests wood and soil", w: 30, h: 26, seed: 112, ticks: 3000,
    paint: (p) => { p(15, 20, 4, M.Wood); p(15, 16, 1, M.Fungus); p(15, 13, 2, M.Water); },
    outcome: matGrew },
  { m: "Fungus", covers: "fungus.digests", role: "digests soil", w: 30, h: 26, seed: 153, ticks: 3000,
    // A dab of fungus on a dry soil mound: dry, so no moss grows for the fungus to take instead.
    // The witness is fungus where soil was the tick before. 32 of 32, 35 cells at the least; 0 of
    // 32 with soil left undigested in the JS mirror.
    paint: (p) => { p(15, 20, 4, M.Soil); p(15, 15, 1, M.Fungus); },
    outcome: (g, before, memo, prev) => {
      memo.ate ??= new Set();
      for (const i of g.all(M.Fungus)) if (prev.kindOf(i) === M.Soil) memo.ate.add(i);
      return [...memo.ate].filter((i) => g.kindOf(i) === M.Fungus);
    } },
  { m: "Fungus", covers: "fungus.digests", role: "pushes up mushrooms while it feeds", w: 40, h: 34, seed: 154, ticks: 2400,
    // Fungus brushed at the app's density onto a wood log. The witness is a mushroom standing
    // whole, every cell of its design, as the renderer draws it. 16 of 16 seeds, the first
    // whole by 2,020 ticks and most by 900, and 0 of 4 with fruiting switched off. The sim
    // checks room for the whole design, not only the stalk's column, or a dab's leftover bump
    // leaves a stalk foot unopened for the mushroom's whole life.
    paint: (p) => {
      for (let x = 6; x <= 34; x++) for (let y = 24; y <= 27; y++) p(x, y, 0, M.Wood);
      p(20, 21, 3, M.Fungus, 55);
    },
    outcome: wholeMushrooms },
  { m: "Fungus", covers: "fungus.cosmic", role: "charges cosmic near stardust and moonwater", w: 30, h: 26, seed: 113, ticks: 2000,
    paint: (p) => { p(15, 20, 3, M.Fungus); p(15, 16, 2, M.Moonwater); },
    outcome: (g, before) => g.gained(M.Fungus, F.Cosmic, before) },
  { m: "Fungus", covers: "fungus.cosmic", role: "charges cosmic near stardust", seed: 152, ...STARDUST_ON_FUNGUS },
  { m: "Fungus", covers: "fungus.cosmic", role: "fruits the blue cone when moonwater feeds it", w: 48, h: 34, seed: 155, ticks: 3600,
    // Fungus brushed onto a soil bed and watered with moonwater a few drops at a time, as a
    // player pouring would. The witness is a blue cone, the cosmic design, standing whole. 31
    // of 32 seeds in three minutes: the moonwater charges only the few surface cells it touches,
    // so a plain cell within FRUIT_CHARGE_X and FRUIT_CHARGE_Y of one fruits the cone too. On the
    // one miss a fly agaric rises at the far end of the mat, with no charge near it.
    paint: (p) => { for (let x = 8; x <= 40; x++) p(x, 27, 2, M.Soil); p(24, 21, 3, M.Fungus, 55); },
    act: (p, t) => { if (t < 1600 && t % 40 === 0) p(24, 14, 1, M.Moonwater); },
    outcome: (g) => wholeMushrooms(g).filter((i) => g.cells[i * STRIDE + 1] === COSMIC_DESIGN) },
  { m: "Fungus", covers: "fungus.fairyring", role: "sows a stardust grain as a charged fairy ring", w: 30, h: 26, seed: 114, ticks: 6000,
    // 31 of 32: one seed sows 3 grains in five minutes against a median of 45. The ring is
    // slow by design; at 9000 ticks that seed reaches 4. Lengthening the window would change
    // the question this check asks, so it is left.
    paint: (p) => { p(15, 20, 6, M.Soil); p(15, 15, 4, M.Fungus); p(15, 10, 4, M.Moonwater); },
    outcome: (g, before, memo) => {
      memo.grains ??= new Set();
      for (const i of g.appeared(M.Stardust, before)) memo.grains.add(i);
      return [...memo.grains].filter((i) => g.kindOf(i) === M.Stardust);
    } },

  { m: "Oil", covers: "oil.floats", role: "sheets sideways when supported", w: 34, h: 26, seed: 115, ticks: 900,
    // A dab on a flat wall shelf, not a rounded pedestal: oil dropping diagonally off a dome
    // reaches the witness with every sideways oil move taken out. The witness is oil lying on
    // the shelf more than six columns from the dab, which a heap this size cannot reach by
    // dropping alone.
    paint: (p) => { for (let x = 2; x <= 32; x++) p(x, 19, 1, M.Wall); p(17, 10, 3, M.Oil); },
    outcome: (g, before, memo) => {
      memo.sheet ??= new Set();
      for (const i of g.appeared(M.Oil, before)) if (Math.abs(g.xyOf(i)[0] - 17) > 6 && g.xyOf(i)[1] === 17) memo.sheet.add(i);
      return [...memo.sheet].filter((i) => g.kindOf(i) === M.Oil);
    } },
  { m: "Oil", covers: "oil.floats", role: "pours into a pool instead of thinning to a film", w: 40, h: 30, seed: 182, ticks: 600,
    // The water budget's basin pour. Oil never deletes oil, so the pour pools instead of
    // thinning to a film. The witness is oil with three more stacked above it, a pool at least
    // four deep, from 15 s on, so the falling pour is not counted.
    paint: (p) => {
      for (let x = 0; x < 40; x++) p(x, 28, 1, M.Wall);
      for (let y = 10; y <= 28; y++) { p(1, y, 1, M.Wall); p(38, y, 1, M.Wall); }
    },
    act: (p, t) => { if (t <= 90 && t % 3 === 1) p(20, 4, 4, M.Oil); },
    outcome: (g, before, memo) => ((memo.t = (memo.t ?? -1) + 1) < 300 ? [] : g.all(M.Oil).filter((i) => {
      const [x, y] = g.xyOf(i);
      return [1, 2, 3].every((k) => g.kindAt(x, y - k) === M.Oil);
    })) },
  { m: "Oil", covers: "oil.floats", role: "runs out both ways from a dab and comes to rest", w: 100, h: 26, seed: 183, ticks: 600,
    // A dab on a flat wall floor (the audit's own floor is bumped, and a pocket holds oil still
    // whatever it does). Oil moving on one pass direction only would slide one way until
    // something stopped it, thinning to dots on the way. The witness is oil that has lain still
    // for 30 ticks between ten and thirty cells out from the dab, on whichever side has less of
    // it, so a slick that runs one way, one that never stops shifting, or one that only stops
    // against the board's edge shows nothing.
    paint: (p) => { for (let x = 0; x < 100; x++) p(x, 19, 1, M.Wall); p(50, 8, 4, M.Oil); },
    outcome: (g, before, memo, prev) => {
      memo.t = (memo.t ?? 0) + 1;
      memo.since ??= new Map();
      const still = [[], []];
      for (const i of g.all(M.Oil)) {
        if (prev.kindOf(i) !== M.Oil) memo.since.set(i, memo.t);
        const dx = g.xyOf(i)[0] - 50;
        if (memo.t - (memo.since.get(i) ?? 0) >= 30 && Math.abs(dx) > 10 && Math.abs(dx) <= 30) still[dx < 0 ? 0 : 1].push(i);
      }
      return still[0].length <= still[1].length ? still[0] : still[1];
    } },
  { m: "Oil", covers: "oil.floats", role: "a spring's oil fades once the spring is gone", w: 64, h: 40, seed: 184, ticks: 1500,
    // A spring taught oil pours for 15 s and is erased. Only oil a spring poured fades: without
    // that a spring has no sink and floods a third of the board. The witness is oil the spring
    // left lying on the floor, gone since the erasing with no new oil beside it, against how it
    // looked then. Only the bottom of its slick is counted, and only a cell no oil has moved in
    // beside: oil that slid away is motion, not fading.
    paint: (p) => { p(16, 20, 1, M.Wellspring); p(16, 18, 1, M.Oil); },
    act: (p, t) => { if (t === 300) p(16, 20, 2, M.Empty); },
    outcome: (g, before, memo, prev) => {
      memo.t = (memo.t ?? 0) + 1;
      if (memo.t === 301) {
        memo.against = prev;
        memo.resting = prev.all(M.Oil).filter((i) => {
          const [x, y] = prev.xyOf(i);
          return ![M.Empty, M.Wellspring, M.Oil].includes(prev.kindAt(x, y + 1));
        });
      }
      const moved = (x, y) => [-2, -1, 0, 1, 2].some((dx) => [-1, 0, 1].some((dy) =>
        g.kindAt(x + dx, y + dy) === M.Oil && memo.against.kindAt(x + dx, y + dy) !== M.Oil));
      return (memo.resting ?? []).filter((i) => g.kindOf(i) === M.Empty && !moved(...g.xyOf(i)));
    } },
  { m: "Oil", covers: "oil.floats", role: "a poured slick keeps every cell", w: 64, h: 40, seed: 185, ticks: 1500,
    absent: true,
    // The scene above with a slick poured into a tray walled off beside the spring: only oil a
    // spring poured fades. The tray has walls of its own on both sides, because the audit's
    // floor leaves the last column open. The witness is the tray holding fewer cells than were
    // poured. It requires the slick lying in the tray, so it fails with the slick taken out.
    paint: (p) => {
      p(16, 20, 1, M.Wellspring); p(16, 18, 1, M.Oil);
      for (let y = 20; y <= 35; y++) for (const x of [40, 41, 61, 62]) p(x, y, 0, M.Wall);
      p(51, 28, 3, M.Oil);
    },
    act: (p, t) => { if (t === 300) p(16, 20, 2, M.Empty); },
    requires: (g) => g.all(M.Oil).filter((i) => g.xyOf(i)[0] >= 43 && g.xyOf(i)[1] >= 33).length >= 20,
    outcome: (g, before) => {
      const tray = (grid) => grid.all(M.Oil).filter((i) => grid.xyOf(i)[0] >= 43);
      return tray(g).length < tray(before).length ? tray(g) : [];
    } },
  { m: "Oil", covers: "oil.ignites", role: "ignites readily near heat", w: 30, h: 26, seed: 131, ticks: 600,
    // Left as it is at 31 of 32, on purpose. The short seed shows its fire for 27 ticks, and
    // that is how long oil burns: a burning cell turns to smoke at 1 in 18 a tick, so a pool
    // this size flares for about a second and a half. Re-staging did not help. A settled
    // default-brush pool sheets thin across the floor's bumps into separate puddles (14-23
    // of 32), and oil poured onto a burning log flares just as briefly (27-30). A flame
    // painted ONTO a settled pool would also count the oil it painted over as catching.
    paint: (p) => { p(15, 20, 3, M.Oil); p(15, 16, 1, M.Fire); },
    outcome: (g, before, memo, prev) => {
      memo.caught ??= new Set();
      for (let i = 0; i < g.size; i++) if (prev.kindOf(i) === M.Oil && g.kindOf(i) === M.Fire) memo.caught.add(i);
      return [...memo.caught].filter((i) => g.kindOf(i) === M.Fire);
    } },
  { m: "Oil", covers: "oil.cleaned", role: "is cleaned into stardust by moonwater", w: 30, h: 26, seed: 116, ticks: 900,
    paint: (p) => { p(15, 20, 3, M.Oil); p(15, 15, 3, M.Moonwater); },
    outcome: (g, before) => g.appeared(M.Stardust, before) },
  { m: "Oil", covers: "oil.ignites", role: "is set alight by falling sparks", w: 64, h: 64, seed: 176, ticks: 400,
    // Fireworks under a wall ceiling beside an oil slick on a pond, lit by a flame held to the
    // pile for three seconds, eleven cells from the oil. Their shells burst against the ceiling
    // and the sparks rain onto the slick. The witness is fire on the pond. 31 of 32; on the
    // other no spark reached the slick. 0 of 32 with sparks unable to light oil in the JS mirror,
    // and 0 of 32 with no fireworks.
    paint: (p) => {
      for (let x = 4; x <= 60; x++) p(x, 41, 0, M.Wall);
      for (let y = 51; y <= 60; y++) { p(26, y, 0, M.Wall); p(60, y, 0, M.Wall); }
      for (let x = 28; x <= 58; x++) for (let y = 55; y <= 59; y++) p(x, y, 0, M.Water);
      for (let x = 28; x <= 58; x++) p(x, 52, 0, M.Oil);
      p(17, 56, 3, M.Rocket);
    },
    act: (p, t) => { if (t <= 60 && t % 10 === 1) p(17, 54, 0, M.Fire); },
    outcome: (g) => g.all(M.Fire).filter((i) => g.xyOf(i)[0] >= 27 && g.xyOf(i)[1] >= 48) },
  { m: "Oil", covers: "oil.sheen", role: "takes a rainbow sheen from stardust", w: 64, h: 50, seed: 177, ticks: 300,
    // Four dabs of stardust dropped over a slick on a pond. Stardust touches only the top film;
    // the sheen spreads through the rest. The witness is oil that gained the cosmic flag, which
    // the renderer draws as rainbow bands. 32 of 32, 149 cells at the least; 0 of 32 with
    // stardust leaving oil plain in the JS mirror.
    paint: (p) => { OIL_POND(p); for (const x of [16, 28, 40, 50]) p(x, 26, 1, M.Stardust); },
    outcome: (g, before) => g.gained(M.Oil, F.Cosmic, before) },
  { m: "Oil", covers: "oil.sheen", role: "a sheened slick burns like a firework", w: 64, h: 50, seed: 178, ticks: 420,
    // The sheen above, then a flame at one end at ten seconds. Nothing here is a rocket, so every
    // spark is one the burning sheen threw. 32 of 32; 0 of 32 with a sheened slick burning plain
    // in the JS mirror, and 0 of 32 with no stardust (a plain slick burning).
    paint: (p) => { OIL_POND(p); for (const x of [16, 28, 40, 50]) p(x, 26, 1, M.Stardust); },
    act: (p, t) => { if (t >= 300 && t <= 303) p(9, 35, 0, M.Fire); },
    outcome: (g) => g.all(M.Spark) },

  { m: "Stardust", covers: "stardust.energizes", role: "energizes life and soil with cosmic marks", w: 30, h: 26, seed: 117, ticks: 1200,
    paint: (p) => { p(15, 20, 3, M.Soil); p(15, 16, 2, M.Stardust); },
    outcome: (g, before) => [...g.gained(M.Soil, F.Cosmic, before), ...g.gained(M.Moss, F.Cosmic, before)] },
  { m: "Stardust", covers: "stardust.energizes", role: "energizes fungus", seed: 152, ...STARDUST_ON_FUNGUS },
  { m: "Stardust", covers: "stardust.etches", role: "etches constellation marks onto stone and wall", w: 30, h: 26, seed: 118, ticks: 1500,
    paint: (p) => { p(15, 19, 3, M.Stone); p(15, 15, 2, M.Stardust); },
    outcome: (g, before) => g.gained(M.Stone, F.Cosmic, before) },
  { m: "Stardust", covers: "stardust.etches", role: "etches a wall", w: 30, h: 26, seed: 151, ticks: 1500,
    // The scene above on a wall block; nothing else here marks a wall cosmic. 32 of 32, 24 cells
    // at the least; 0 of 32 with stardust etching stone only in the JS mirror.
    paint: (p) => { p(15, 19, 3, M.Wall); p(15, 15, 2, M.Stardust); },
    outcome: (g, before) => g.gained(M.Wall, F.Cosmic, before) },

  { m: "Meteor", covers: "meteor.falls", role: "falls as impact heat", w: 30, h: 64, seed: 119, ticks: 300,
    // A tall sky, because that is where a meteor is seen: in a 34-row scene it is on screen
    // for 24 ticks, barely a second, and the fall itself never registers.
    paint: (p) => { p(15, 5, 1, M.Meteor); },
    // Its descent, measured from below the row it was painted on — the whole fall is what
    // the player watches, but counting the painted cell itself would be measuring the brush.
    outcome: (g, before, memo) => {
      memo.fell ??= new Set();
      for (const i of g.all(M.Meteor)) if (g.xyOf(i)[1] > 7) memo.fell.add(i);
      return [...memo.fell].filter((i) => g.kindOf(i) === M.Meteor);
    } },
  { m: "Meteor", covers: "meteor.falls", role: "a shower reaches the ground", w: 80, h: 140, seed: 176, ticks: 400,
    // One dab at the default brush and the board's height. The witness is where rocks came down, and
    // it counts only once a third of those painted have: a rock's own cell turned to new stone or
    // stardust at the ground. 47 to 81% get there on 32 seeds; when a rock burst on its own shower's
    // sparks, 4 to 24% did.
    paint: (p) => { for (let x = 0; x < 80; x += 2) p(x, 138, 1, M.Wall); p(40, 10, 4, M.Meteor, 55); },
    outcome: (g, before, memo, prev) => {
      memo.sites ??= new Set();
      memo.landed ??= 0;
      memo.painted ??= g.all(M.Meteor).length;
      for (let i = 130 * g.w; i < g.size; i++) {
        const fresh = (g.cells[i * STRIDE + 2] | (g.cells[i * STRIDE + 3] << 8)) === 0;
        if (prev?.kindOf(i) === M.Meteor && fresh && (g.kindOf(i) === M.Stone || g.kindOf(i) === M.Stardust)) { memo.sites.add(i); memo.landed++; }
      }
      return memo.landed * 3 < memo.painted ? [] : [...memo.sites].filter((i) => g.kindOf(i) !== M.Empty);
    } },
  { m: "Meteor", covers: "meteor.shocked", role: "is shocked into scorched stone by water", w: 30, h: 34, seed: 120, ticks: 900,
    // A pond, then a meteor dropped into it, at the default brush. The witness is the stone
    // each SHOCK makes: a meteor cell turning straight into scorched stone, which is what the
    // water does to it, followed as that stone sinks (it only moves down or diagonally down).
    //
    // Not any scorched stone, which passes without the pond: a meteor landing on something
    // solid makes plain stone, and its own fire ring's smoke soots it. Nor all new stone once
    // any shock has happened, which credits stone the meteor's own cells make by landing on
    // each other in mid-air. 32 of 32, at least 15 cells, and 0 of 32 with no pond. The scorch
    // itself is brief: the stone sinks through water the impact has stirred, which rinses it,
    // so it stays past the floor on 26 of 32 seeds and is gone within a second on the rest.
    paint: (p) => { p(15, 28, 4, M.Water, 55); },
    act: (p, t) => { if (t === 20) p(15, 6, 4, M.Meteor, 55); },
    outcome: (g, before, memo, prev) => {
      memo.tracked ??= new Set();
      const next = new Set();
      for (const i of memo.tracked) {
        if (g.kindOf(i) === M.Stone) { next.add(i); continue; }
        for (const j of [i + g.w, i + g.w - 1, i + g.w + 1]) {
          if (j < g.size && g.kindOf(j) === M.Stone && prev.kindOf(j) !== M.Stone && !next.has(j)) { next.add(j); break; }
        }
      }
      for (const i of g.all(M.Stone)) if (prev.kindOf(i) === M.Meteor && g.hasFlag(i, F.Scorched)) next.add(i);
      memo.tracked = next;
      return [...next];
    } },
  { m: "Meteor", covers: "meteor.impacts", role: "throws the sand it lands on up and outward", w: 110, h: 60, seed: 187, ticks: 300,
    // A beach poured from the brush and one default dab on it. The witness is thrown grains above the beach, on
    // their way from the landing, counted once some have flown to each side.
    paint: (p) => { for (let x = 0; x < 110; x += 2) { p(x, 57, 1, M.Wall); p(x, 51, 3, M.Sand); } },
    act: (p, t) => { if (t === 40) p(55, 6, 4, M.Meteor, 55); },
    outcome: (g, before, memo) => {
      const up = g.all(M.Sand).filter((i) => i < 46 * g.w && g.hasFlag(i, F.Windborne) && g.hasFlag(i, F.DriftEast) === (i % g.w >= 55));
      memo.sides ??= new Set();
      for (const i of up) memo.sides.add(i % g.w >= 55);
      return memo.sides.size === 2 ? up : [];
    } },
  { m: "Meteor", covers: "meteor.impacts", role: "leaves a dent in the sand", w: 110, h: 60, seed: 188, ticks: 300,
    // The scene above. The witness is air where the beach was, once every grain has come to rest.
    paint: (p) => { for (let x = 0; x < 110; x += 2) { p(x, 57, 1, M.Wall); p(x, 51, 3, M.Sand); } },
    act: (p, t) => { if (t === 40) p(55, 6, 4, M.Meteor, 55); },
    outcome: (g, before, memo) => {
      const flying = g.all(M.Sand).some((i) => g.hasFlag(i, F.Windborne));
      memo.flew ||= flying;
      if (!memo.flew || flying) return [];
      return before.all(M.Sand).filter((i) => g.kindOf(i) === M.Empty);
    } },
  { m: "Meteor", covers: "meteor.impacts", role: "cracks the ice it lands on", w: 110, h: 60, seed: 189, ticks: 300,
    // A sheet of ice from the brush and one default dab on it. The witness is the star once it shows, counted when
    // it has run a dozen cells out to each side of the landing.
    paint: (p) => { for (let x = 0; x < 110; x += 2) { p(x, 57, 1, M.Wall); p(x, 51, 3, M.Ice); } },
    act: (p, t) => { if (t === 40) p(55, 6, 4, M.Meteor, 55); },
    outcome: (g) => {
      const star = g.all(M.Ice).filter((i) => g.hasFlag(i, F.Bedded) && g.ageAt(i) >= 1000);
      return star.some((i) => i % g.w <= 43) && star.some((i) => i % g.w >= 67) ? star : [];
    } },
  { m: "Meteor", covers: "meteor.impacts", role: "sends splinters of the ice skating away over it", w: 110, h: 60, seed: 190, ticks: 300,
    // The scene above. The witness is splinters on top of the sheet, a dozen cells or more from the landing and
    // still going away from it, once some have gone each way.
    paint: (p) => { for (let x = 0; x < 110; x += 2) { p(x, 57, 1, M.Wall); p(x, 51, 3, M.Ice); } },
    act: (p, t) => { if (t === 40) p(55, 6, 4, M.Meteor, 55); },
    outcome: (g, before, memo) => {
      const off = g.all(M.Ice).filter((i) => i < 48 * g.w && Math.abs((i % g.w) - 55) >= 12
        && g.hasFlag(i, F.Windborne) && g.hasFlag(i, F.DriftEast) === (i % g.w >= 55));
      memo.sides ??= new Set();
      for (const i of off) memo.sides.add(i % g.w >= 55);
      return memo.sides.size === 2 ? off : [];
    } },
  { m: "Meteor", covers: "meteor.impacts", role: "throws up a crown of water, and then a jet, from a pond", w: 110, h: 70, seed: 191, ticks: 300,
    // A pond from the brush and one default dab over it. Thrown water carries its sheet and its row in its age. The
    // witness is that water once the crown has stood a dozen columns out to each side, and then the jet, on the
    // spot, a dozen rows clear of the pond.
    paint: (p) => { for (let x = 0; x < 110; x += 2) { p(x, 67, 1, M.Wall); p(x, 60, 5, M.Water); } for (const x of [1, 108]) for (let y = 40; y < 66; y += 2) p(x, y, 1, M.Wall); },
    act: (p, t) => { if (t === 40) p(55, 6, 4, M.Meteor, 55); },
    outcome: (g, before, memo) => {
      const up = g.all(M.Water).filter((i) => g.hasFlag(i, F.Windborne)), jet = (i) => g.ageAt(i) >= 4 * 72 * 64, off = (i) => (i % g.w) - 55;
      const crown = up.filter((i) => !jet(i));
      if (crown.some((i) => off(i) <= -12) && crown.some((i) => off(i) >= 12)) memo.crowned = true;
      if (!memo.crowned) return [];
      return up.filter((i) => !jet(i) || (Math.abs(off(i)) <= 14 && i < 42 * g.w));
    } },
  { m: "Meteor", covers: "meteor.impacts", role: "sends a ring running out over a pond", w: 160, h: 70, seed: 192, ticks: 300,
    // The scene above on a wider pond, since it goes out at the bank. The witness is the ring, a dozen columns or more from the landing and still going away from it.
    paint: (p) => { for (let x = 0; x < 160; x += 2) { p(x, 67, 1, M.Wall); p(x, 60, 5, M.Water); } for (const x of [1, 158]) for (let y = 40; y < 66; y += 2) p(x, y, 1, M.Wall); },
    act: (p, t) => { if (t === 40) p(80, 6, 4, M.Meteor, 55); },
    outcome: (g, before, memo) => {
      const ring = g.all(M.Water).filter((i) => g.hasFlag(i, F.Windborne) && g.ageAt(i) >= 7 * 72 * 64 && Math.abs((i % g.w) - 80) >= 12
        && g.hasFlag(i, F.DriftEast) === (i % g.w >= 80));
      memo.sides ??= new Set();
      for (const i of ring) memo.sides.add(i % g.w >= 80);
      return memo.sides.size === 2 ? ring : [];
    } },
  { m: "Meteor", covers: "meteor.impacts", role: "throws glowing blobs out of a pool of lava, and then a big one", w: 110, h: 70, seed: 193, ticks: 300,
    // A pool from the brush and one default dab over it. Thrown lava carries its part of the splash in its age. The
    // witness is that lava once blobs have flown twenty columns out to each side, and then the big blob, on the
    // spot, a dozen rows clear of the pool.
    paint: (p) => { for (let x = 0; x < 110; x += 2) { p(x, 67, 1, M.Wall); p(x, 60, 5, M.Lava); } for (const x of [1, 108]) for (let y = 40; y < 66; y += 2) p(x, y, 1, M.Wall); },
    act: (p, t) => { if (t === 40) p(55, 6, 4, M.Meteor, 55); },
    outcome: (g, before, memo) => {
      const up = g.all(M.Lava).filter((i) => g.hasFlag(i, F.Windborne)), part = (i) => Math.floor(g.ageAt(i) / (72 * 64)), off = (i) => (i % g.w) - 55;
      const blobs = up.filter((i) => part(i) >= 4 && part(i) < 10);
      if (blobs.some((i) => off(i) <= -20) && blobs.some((i) => off(i) >= 20)) memo.flew = true;
      if (!memo.flew) return [];
      return up.filter((i) => part(i) >= 10 && Math.abs(off(i)) <= 10 && i < 42 * g.w);
    } },
  { m: "Meteor", covers: "meteor.impacts", role: "splashes in one pour of lava on the ground, however thin", w: 110, h: 70, seed: 194, ticks: 400,
    // One press of the brush, let go on bare ground, where it lies one to three deep: how a player meets lava first.
    // The witness is what a landing threw, once it has been four rows clear of the ground on both sides of it: lava in
    // the air, and the blobs lying where they fell until they melt in.
    paint: (p) => { for (let x = 0; x < 110; x += 2) p(x, 67, 1, M.Wall); p(55, 45, 4, M.Lava); },
    act: (p, t) => { if (t === 180) p(55, 6, 4, M.Meteor, 55); },
    outcome: (g, before, memo) => {
      const thrown = g.all(M.Lava).filter((i) => g.hasFlag(i, F.Windborne) || g.hasFlag(i, F.Bedded));
      const flew = (side) => thrown.some((i) => g.hasFlag(i, F.Windborne) && i < 62 * g.w && side(i % g.w));
      if (flew((x) => x < 50) && flew((x) => x > 60)) memo.flew = true;
      return memo.flew ? thrown : [];
    } },
  { m: "Meteor", covers: "meteor.vitrifies", role: "vitrifies nearby sand on impact", w: 30, h: 34, seed: 121, ticks: 900,
    paint: (p) => { p(15, 28, 6, M.Sand); p(15, 5, 1, M.Meteor); p(21, 5, 1, M.Meteor); p(9, 5, 1, M.Meteor); },
    outcome: (g, before, memo) => {
      memo.fused ??= new Set();
      for (const i of g.appeared(M.Glass, before)) memo.fused.add(i);
      return [...memo.fused].filter((i) => g.kindOf(i) === M.Glass);
    } },

  { m: "Rocket", covers: "rocket.falls", role: "falls and piles as inert powder", w: 30, h: 34, seed: 122, ticks: 400,
    paint: (p) => { p(15, 10, 3, M.Rocket); },
    outcome: (g, before) => g.appeared(M.Rocket, before) },
  { m: "Rocket", covers: "rocket.climbs", role: "a lit grain climbs fast with a glittering trail", w: 30, h: 44, seed: 123, ticks: 900,
    // The launch fixture this and the next two scenes share: a pile at the DEFAULT brush with a
    // default-brush flame dropped on its top, which is what a player paints. The size is not
    // what makes `rocket.climbs` pass: 32 of 32 here, and 11 with rockets unable to shove
    // through their own charge.
    paint: (p) => launchFixture(p),
    outcome: (g, before, memo) => {
      memo.high ??= new Set();
      for (const i of [...g.all(M.Rocket), ...g.all(M.Spark)]) if (g.xyOf(i)[1] < 24) memo.high.add(i);
      return [...memo.high].filter((i) => g.kindOf(i) === M.Rocket || g.kindOf(i) === M.Spark);
    } },
  { m: "Rocket", covers: "rocket.fuses", role: "a lit line of powder burns its length", w: 80, h: 30, seed: 134, ticks: 400,
    // A line dragged along the floor with a flame dropped on its left end, which is how a
    // player lays a fuse. The outcome is lit grain more than 24 cells from the flame: the
    // light has to travel along the line to get there, one grain lighting the next.
    paint: (p) => { for (let x = 6; x <= 70; x++) p(x, 24, 1, M.Rocket); p(6, 22, 1, M.Fire); },
    outcome: (g) => g.all(M.Rocket).filter((i) => g.energyAt(i) > 0 && g.xyOf(i)[0] > 30) },
  { m: "Rocket", covers: "rocket.fuses", role: "a wide gap of air stops it", w: 90, h: 70, seed: 174, ticks: 600,
    absent: true,
    // Two lines on a wall ledge in open sky, six cells of air between them, and a flame held to
    // the left end for three seconds (one dab burnt out without catching on 4 of 64 seeds). The
    // witness is lit powder past the gap. It requires powder painted at the near line's end to
    // have left the ledge, which only a lit grain does: a lit grain merely flying through those
    // columns would satisfy a looser guard with the line cut short of the gap. It holds on 128
    // of 128; with a lit grain lighting powder eight cells along its row in the JS mirror it
    // leaks on 32 of 32. Grains never light across a gap, but one bursting low beside it
    // chain-lights the far side (`rocket.bursts`): in open sky one cell of air was crossed on
    // 11 of 32 seeds, two on 5 of 32, three on 3 of 64, four on 2 of 128; and with a wall two
    // rows over the line, which makes grains burst there, six cells on 8 of 8. The gap is
    // called wide rather than that being changed, so no width is promised
    // (`docs/decisions/0008-small-rulings.md`).
    paint: (p) => {
      for (let x = 6; x <= 36; x++) p(x, 58, 1, M.Rocket);
      for (let x = 45; x <= 78; x++) p(x, 58, 1, M.Rocket);
      for (let x = 4; x <= 82; x++) p(x, 60, 0, M.Wall);
    },
    act: (p, t) => { if (t <= 60 && t % 10 === 1) p(6, 55, 1, M.Fire); },
    requires: (g, before) => before.all(M.Rocket).some((i) => g.xyOf(i)[0] >= 35 && g.xyOf(i)[0] <= 37 && g.kindOf(i) !== M.Rocket),
    outcome: (g) => g.all(M.Rocket).filter((i) => g.energyAt(i) > 0 && g.xyOf(i)[0] >= 44) },
  { m: "Rocket", covers: "rocket.bursts", role: "bursts into a firework shell of sparks and stardust", w: 30, h: 44, seed: 124, ticks: 900,
    paint: (p) => launchFixture(p),
    outcome: (g, before) => g.appeared(M.Stardust, before) },
  { m: "Rocket", covers: "rocket.bursts", role: "bursts against a ceiling", w: 30, h: 44, seed: 157, ticks: 900,
    // The launch fixture under a wall ceiling eight rows above the pile, which every rocket hits
    // well before its fuse would burst it. The witness is the stardust a rocket became in the
    // four rows under the ceiling, followed as it drifts. 32 of 32, 84 cells at the least; 0 of 32
    // without the ceiling (fuses burst far higher), 0 of 32 with a blocked rocket fizzling to
    // smoke in the JS mirror, and 0 of 32 with a burst's stardust living a single tick.
    paint: (p) => { for (let x = 4; x <= 26; x++) p(x, 22, 1, M.Wall); launchFixture(p); },
    outcome: driftingStardust(M.Rocket, (g, i) => g.xyOf(i)[1] > 22 && g.xyOf(i)[1] <= 26) },
  { m: "Rocket", covers: "rocket.bursts", role: "chain-lights powder beside a burst", w: 50, h: 80, seed: 172, ticks: 900,
    // The launch fixture's pile and flame on a tall board, with a powder heap on a ledge to each
    // side at the height where the volley bursts, out of reach of any climbing grain. The
    // witness is heap powder gone from the heaps as they had settled by tick 10. 32 of 32, 27
    // cells at the least; 0 of 32 with neither the shell nor its sparks lighting powder in the
    // JS mirror, and 0 of 32 without the volley. One heap alone launched on 30 of 32.
    paint: (p) => {
      for (const cx of [14, 36]) { p(cx, 41, 3, M.Rocket); for (let x = cx - 6; x <= cx + 6; x++) p(x, 46, 0, M.Wall); }
      p(25, 72, 4, M.Rocket); p(25, 66, 4, M.Fire);
    },
    outcome: (g, before, memo) => {
      memo.t = (memo.t ?? -1) + 1;
      if (memo.t <= 10) { memo.against = grid(g.cells.slice(), g.w, g.h); return []; }
      return g.vanished(M.Rocket, memo.against).filter((i) => {
        const [x, y] = g.xyOf(i);
        return y >= 36 && y <= 45 && Math.abs(x - 25) >= 6;
      });
    } },

  { m: "Spark", covers: "spark.flies", role: "flies outward from a burst then droops and fades", w: 30, h: 44, seed: 125, ticks: 900,
    paint: (p) => launchFixture(p),
    outcome: (g, before, memo) => {
      memo.flung ??= new Set();
      for (const i of g.all(M.Spark)) if (Math.abs(g.xyOf(i)[0] - 15) > 3) memo.flung.add(i);
      return [...memo.flung].filter((i) => g.kindOf(i) === M.Spark);
    } },
  { m: "Spark", covers: "spark.lights", role: "lights rocket powder it reaches in flight", w: 60, h: 44, seed: 126, ticks: 1200,
    // Three default-brush charges on the floor of a room, the middle one lit. The ROOF is what
    // makes this reachable now. A lit charge goes up whole (`try_thrust`) and bursts some 25
    // cells up, and outward sparks never come back down that far — so in open air a second
    // charge catches on 2 seeds of 32. Under a Wall ceiling the rockets burst against it and
    // the sparks reach the floor: 32 of 32 with the roof at y=28, 30 or 32 alike.
    paint: (p) => {
      p(30, 37, 4, M.Rocket); p(15, 37, 4, M.Rocket); p(45, 37, 4, M.Rocket);
      for (let x = 1; x < 59; x++) p(x, 30, 1, M.Wall);
      p(30, 33, 2, M.Fire);
    },
    // A far charge that has caught, and once one has, the sparks thrown out over it — what is
    // lit NOW, with no cell remembered. Remembering every cell a lit grain touched would score
    // a far pile's leftover UNLIT powder for the rest of the run. The sparks wait for the catch
    // because the lit charge's own shell reaches this far too: with both far piles taken out,
    // sparks alone can pass.
    outcome: (g, before, memo) => {
      const caught = g.all(M.Rocket).filter((i) => g.energyAt(i) > 0 && Math.abs(g.xyOf(i)[0] - 30) > 8);
      if (caught.length) memo.caught = true;
      return memo.caught ? [...caught, ...g.all(M.Spark).filter((i) => Math.abs(g.xyOf(i)[0] - 30) > 10)] : [];
    } },

  { m: "Wellspring", covers: "wellspring.drinks", role: "drinks the identity of the first source that touches it", w: 30, h: 26, seed: 130, ticks: 900,
    // A dormant spring stores nothing; once it has drunk, it carries the remembered
    // material's id as its energy, so a non-zero reading is the attunement itself.
    paint: (p) => { p(15, 19, 1, M.Wellspring); p(15, 15, 1, M.Water); },
    outcome: (g) => g.all(M.Wellspring).filter((i) => g.energyAt(i) > 0) },
  { m: "Wellspring", covers: "wellspring.blocks", role: "blocks flow like sealed construction while dormant", w: 30, h: 26, seed: 127, ticks: 400,
    // Stone dropped on the springs, because a dormant spring drinks the first source that
    // touches it, and sand, water, soil and oil are all sources. Sand would wake both springs
    // on the first grain, and a spring attuned to sand pushes its own sand up through the pile.
    // Stone is no source, so the spring stays dormant under it. The witness is stone resting on
    // a spring that is still dormant now. The next check is the clause's other half, an attuned
    // spring between pours.
    paint: (p) => { p(13, 19, 1, M.Wellspring); p(17, 19, 1, M.Wellspring); p(9, 19, 2, M.Wall); p(21, 19, 2, M.Wall); p(15, 8, 4, M.Stone); },
    outcome: (g) => g.all(M.Stone).filter((i) => {
      const [x, y] = g.xyOf(i);
      return g.kindAt(x, y + 1) === M.Wellspring && g.energyAt((y + 1) * g.w + x) === 0;
    }) },
  { m: "Wellspring", covers: "wellspring.blocks", role: "blocks flow between pours once attuned", w: 30, h: 26, seed: 137, ticks: 600,
    // The dormant scene, with a splash of water first: both springs drink it and pour water.
    // Stone dropped on them sinks through their pool, and a spring pours only into open air
    // or through its own material, so stone resting on one holds while it pours its other
    // faces. The witness is stone resting on a spring attuned NOW. 32 of 32, 6 cells; 0 of 32
    // with the springs painted as Wall, without the water, or with a grain let fall through an
    // attuned spring in the JS mirror (the dormant check above still passes all 32).
    paint: (p) => { p(13, 19, 1, M.Wellspring); p(17, 19, 1, M.Wellspring); p(9, 19, 2, M.Wall); p(21, 19, 2, M.Wall); p(15, 16, 1, M.Water); },
    act: (p, t) => { if (t === 100) p(15, 8, 4, M.Stone); },
    outcome: (g) => g.all(M.Stone).filter((i) => {
      const [x, y] = g.xyOf(i);
      return g.kindAt(x, y + 1) === M.Wellspring && g.energyAt((y + 1) * g.w + x) !== 0;
    }) },
  { m: "Wellspring", covers: "wellspring.stilled", role: "is stilled by nearby ice", w: 30, h: 26, seed: 128, ticks: 3000,
    absent: true,
    // It requires a spring that learned water touching ice, so it fails with the dab taken out or
    // painted as sand (the witness counts only water). Never on 32 of 32; with ice kept from
    // stilling a spring in the JS mirror it pours on 32 of 32.
    paint: (p) => { p(15, 19, 1, M.Wellspring); p(15, 16, 1, M.Water); p(11, 19, 2, M.Ice); p(19, 19, 2, M.Ice); },
    act: (p, t) => { if (t % 300 === 0) { p(11, 19, 2, M.Ice); p(19, 19, 2, M.Ice); } },
    requires: (g) => g.all(M.Wellspring).some((i) => g.energyAt(i) === M.Water && touching(g, i, (k) => k === M.Ice)),
    outcome: (g, before) => g.appeared(M.Water, before).filter((i) => g.xyOf(i)[1] > 20) },
  { m: "Wellspring", covers: "wellspring.stilled", role: "pours again once the ice is erased", w: 40, h: 34, seed: 161, ticks: 1500,
    // A spring taught water by a dab and ringed with ice four ticks later, which also freezes
    // what it has poured. At tick 500 the eraser clears everything round it but the spring. The
    // witness is water that was not there when the eraser came, counted only while there is
    // more water than then. 32 of 32; 0 of 32 with a stilled spring never pouring again in the
    // JS mirror, and 0 of 32 with the ice left in place.
    paint: (p) => { p(20, 14, 1, M.Wellspring); p(20, 10, 0, M.Water); },
    act: (p, t) => {
      if (t === 4) for (const [x, y] of [[17, 14], [23, 14], [20, 11], [20, 17]]) p(x, y, 1, M.Ice);
      if (t === 500) for (const [x, y] of SPRING_THAW) p(x, y, 1, M.Empty);
    },
    outcome: (g, before, memo) => {
      memo.t = (memo.t ?? -1) + 1;
      if (memo.t < 500) { memo.against = grid(g.cells.slice(), g.w, g.h); memo.water = g.count(M.Water); return []; }
      if (g.count(M.Water) <= memo.water) return [];
      return g.all(M.Water).filter((i) => memo.against.kindOf(i) !== M.Water);
    } },
  { m: "Wellspring", covers: "wellspring.reattune", role: "re-drinks a new source while held under that chill", w: 60, h: 40, seed: 129, ticks: 1500,
    // A spring painted at the default brush and taught water, ice set beside it, then sand
    // dropped on top. The witness is spring cells HOLDING sand as a lesson, once they had
    // remembered water, measured against the last tick before any did: the listening frost
    // turning into the learned look, which is what a player sees.
    //
    // "Sand that appeared" is no witness: the scene's own sand dabs appear, and it passes with
    // the wellspring painted as plain Wall. A chilled spring must not drink its own pool the
    // tick after the sand, or the lesson fades (`learn_or_adopt` in sim/src/lib.rs).
    paint: (p) => { p(30, 28, 4, M.Wellspring); },
    act: (p, t) => {
      if (t === 20) p(30, 18, 4, M.Water, 55);
      if (t === 120) p(21, 28, 4, M.Ice);
      if (t === 160) p(30, 18, 4, M.Sand, 55);
    },
    outcome: (g, before, memo) => {
      const springs = g.all(M.Wellspring);
      if (springs.some((i) => g.energyAt(i) === M.Water)) memo.knewWater = true;
      const learned = memo.knewWater ? springs.filter((i) => g.energyAt(i) === M.Sand && g.hasFlag(i, TAUGHT)) : [];
      if (!learned.length) memo.against = grid(g.cells.slice(), g.w, g.h);
      return learned;
    } },
];
