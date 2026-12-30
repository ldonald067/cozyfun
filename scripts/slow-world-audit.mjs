// Slow-world audit: does an absence actually SHOW?
//
// The slow world's whole promise is that a terrarium looks different when you come
// back to it. That promise is trivially easy to ship broken — every cargo test and
// parity scenario can pass while the effect is a handful of cells nobody would ever
// notice, in colours nobody could tell apart. This gate measures the thing the
// player experiences instead: it plays a scene in, walks away for five different
// lengths of time, and compares the pixels.
//
//   node scripts/slow-world-audit.mjs
//
// Each assertion below is a way the feature could be a lie:
//
//   1. A day away visibly changes the scene: enough cells, in colours far enough apart
//      to see, judged by compiling the REAL renderer rather than restating its rules.
//   2. A day changes MORE than an hour. Without this a curve that saturates after an
//      hour would pass while "come back tomorrow" meant nothing.
//   3. The garden stands in NEW columns: a sown seed that never comes up is clutter.
//   4. You arrive while a head is OPEN, not after the flowering spent itself unseen —
//      and a bloom already open when you left does not cancel the catch-up.
//   5. Nothing the player built changes: the inert zone comes back byte-identical.
//   6. A flooded sand bed turns to rock: a day compacts more than an hour, the rock is
//      visible against the sand it replaced, the lake keeps a loose floor, and the
//      bedded flag survives a save and reload.

import { resolve } from "node:path";
import { compileApp } from "./compile-app.mjs";
import { redmeanDistance } from "./redmean.mjs";

const root = resolve(import.meta.dirname, "..");
const app = compileApp("slow-world-cjs", ["engine.ts", "materials.ts", "slowWorld.ts", "rendering/materialColor.ts"]);
const { createFallbackEngine, BLOOM_SHAPES, SEED_HEADS } = app.load("engine");
// The SAME absence policy the app runs, not a copy of it. `wakeTerrarium` owns the
// step count, the tick count, and the order they are applied in, so this gate cannot
// certify a return path that production does not perform.
const { aHeadIsOpen, catchUpRemaining, nextCatchUpChunk, openCrowns, planAbsence, wakeTerrarium } = app.load("slowWorld");
const { colorForCell } = app.load("rendering/materialColor");
// Material ids, their names and the flags all come from the compiled materials.ts: hand-typed
// copies here drifted silently the first time a material was added.
const { MATERIAL: M, CELL_FLAG, FLOWER_HUSK } = app.load("materials");

const STRIDE = 8;
// Id -> lower-case name, for the "what changed" table.
const KIND_NAME = [];
for (const [name, id] of Object.entries(M)) KIND_NAME[id] = name.toLowerCase();

// Long enough for a painted seed to grow, bloom, and spend itself, and for a lit log
// to burn down to cold char — i.e. long enough to be a scene somebody played in. A head
// is spent only past PETAL_SHED_AGE (3600 since 2026-10-29), and the slow steps run on
// the board as it was left, so a shorter play-in leaves nothing for the night to sow.
const PLAY_IN_TICKS = 4400;

const MIN_CONTRAST = 24; // below this a changed cell is the same colour as before
const MIN_CHANGED_CELLS_AFTER_A_DAY = 20;

const W = 96, H = 48, SEED = 20260810;
// Whether a longer absence shows more is asked of these gardens together, never of one. On one garden the
// dice of the catch-up outweigh the night: with the game working, a day showed no more than an hour in 4 of 21.
// Nor of six: over 24, a day shows 64 cells more than an hour, and one six of them showed 13.
const CURVE_SEEDS = [SEED, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

/** A scene somebody built: a garden bed, a hearth, and things that must not move. */
function paintScene(p) {
  for (let x = 0; x < W; x++) p(x, H - 3, 1, M.Wall);
  // Garden: a wide soil bed under a painted seed, watered from above.
  for (let x = 4; x <= 43; x++) p(x, H - 4, 1, M.Soil);
  p(24, H - 5, 1, M.Seed);
  for (let x = 20; x <= 28; x++) p(x, H - 8, 1, M.Water);
  // Hearth: a log pile, lit. By the time the scene is played in this is cold char.
  for (let x = 52; x <= 68; x++) p(x, H - 4, 1, M.Wood);
  p(54, H - 5, 1, M.Fire);
  p(64, H - 5, 1, M.Fire);
  // Inert: a sand pile and a glass pane, well clear of everything living.
  for (let y = H - 8; y < H - 4; y++) for (let x = 76; x <= 90; x++) p(x, y, 1, M.Sand);
  for (let x = 76; x <= 90; x++) p(x, H - 12, 1, M.Glass);
}

function playIn(seed) {
  const played = createFallbackEngine(W, H, seed);
  paintScene((x, y, r, mat, d = 100) => played.paint(x, y, r, mat, d));
  for (let t = 0; t < PLAY_IN_TICKS; t++) played.tick();
  // ...and then waters the bed one last time before closing the tab. This is not a
  // convenience: a seed only comes up in ground that is still damp, so a garden left
  // dry cannot spread no matter what a spent head sows. That is the intended shape of
  // the rule — a tended garden travels, an abandoned one holds still — but it means a
  // gate measured on a bone-dry scene would understate the feature to the point of
  // looking broken. It was, in fact, measured that way first: scattered seeds sat as
  // inert grains for 4,000 ticks and the whole arm read as clutter.
  // Poured from high above, deliberately: `paint` lays down a 3x3 blob at radius 1, and
  // a pour at bed height wrote water straight through the plant that the whole scatter
  // arm depends on. From up here the water is still falling when the slow steps run, so
  // it also cannot block the open cells a seed needs to land in.
  for (let x = 8; x <= 40; x++) played.paint(x, 10, 1, M.Water);
  const cells = played.getCellBytes();
  played.dispose();
  return cells;
}
const playedIn = playIn(SEED);

/** Restore the played-in scene, be away for `secondsAway`, and come back. */
function visitAfter(secondsAway, seed = SEED, saved = playedIn) {
  const engine = createFallbackEngine(W, H, seed);
  if (!engine.loadCellBytes(saved)) throw new Error("slow-world audit: could not restore the scene");
  const plan = wakeTerrarium(engine, secondsAway);
  // The board the instant the slow world is done and before a single ordinary tick.
  // Only here can the "it touched nothing I did not leave alive" claim be checked
  // exactly, because catch-up ticks legitimately move things afterwards.
  const afterSlowSteps = engine.getCellBytes();
  // The app does not simply run catchUpTicks: it stops the invisible fast-forward once a
  // head is open, so the player arrives on the rising action. Replayed here in the same
  // chunks for the same reason wakeTerrarium is shared — a gate that spent a budget the app
  // does not spend would be certifying a return path nobody performs.
  let owed = plan.catchUpTicks;
  while (owed > 0) {
    const chunk = nextCatchUpChunk(owed);
    for (let t = 0; t < chunk; t++) engine.tick();
    owed = catchUpRemaining(engine.getCellBytes(), owed - chunk, W, plan.crownsAtWake);
  }
  const cells = engine.getCellBytes();
  engine.dispose();
  return { steps: plan.slowSteps, afterSlowSteps, cells };
}

function cellAt(cells, i) {
  const o = i * STRIDE;
  return {
    kind: cells[o],
    variant: cells[o + 1],
    age: cells[o + 2] + cells[o + 3] * 256,
    energy: cells[o + 4] + cells[o + 5] * 256,
    flags: cells[o + 6] + cells[o + 7] * 256,
  };
}

/** Cells whose KIND differs, and how far apart they look through the real renderer. */
function compare(baseline, visit) {
  const distances = [];
  for (let i = 0; i < W * H; i++) {
    const a = cellAt(baseline, i);
    const b = cellAt(visit, i);
    if (a.kind === b.kind) continue;
    const x = i % W, y = Math.floor(i / W);
    // Colour the same cell both ways at a fixed time so the comparison is of the
    // materials, not of where each one happens to sit in its own animation.
    const before = colorForCell({ ...a, time: 0, cells: baseline, width: W, height: H, x, y });
    const after = colorForCell({ ...b, time: 0, cells: visit, width: W, height: H, x, y });
    distances.push({ i, x, y, from: a.kind, to: b.kind, distance: redmeanDistance(before, after) });
  }
  const visible = distances.filter((d) => d.distance >= MIN_CONTRAST);
  const median = visible.length
    ? visible.map((d) => d.distance).sort((a, b) => a - b)[Math.floor(visible.length / 2)]
    : 0;
  // NOT `cells`: `visitAfter` already returns a `cells` byte array, and spreading both
  // into one result object silently shadowed the bytes with this list.
  return { changed: distances.length, visible: visible.length, median, visibleCells: visible };
}

const ABSENCES = [
  { label: "an hour", seconds: 3600 },
  { label: "half a day", seconds: 12 * 3600 },
  { label: "a day", seconds: 24 * 3600 },
  { label: "two days", seconds: 48 * 3600 },
  { label: "a week", seconds: 7 * 24 * 3600 },
];

// The baseline is the same absence WITHOUT the slow world, so what is measured is the
// slow world's own contribution and not the tick catch-up's.
//
// It is not a perfectly clean control and the report says so: a slow step consumes
// engine RNG, so the two branches enter catch-up with different RNG state and a few
// cells differ purely from the divergent trajectory. That noise floor is MEASURED, not
// assumed — deleting both slow-world writes while keeping every `chance()` roll leaves
// 5 changed cells and 0 new plant columns, against the floors of 20 and 1 below. The
// signal sits well clear of the noise, and the assertions fail hard without the rules.
function withoutTheNight(seed, saved) {
  const control = createFallbackEngine(W, H, seed);
  control.loadCellBytes(saved);
  for (let t = 0; t < planAbsence(24 * 3600).catchUpTicks; t++) control.tick();
  const cells = control.getCellBytes();
  control.dispose();
  return cells;
}
const baseline = withoutTheNight(SEED, playedIn);

console.log(`Slow-world audit: a ${W}x${H} scene played in for ${PLAY_IN_TICKS} ticks, then left alone.\n`);
console.log("  absence      steps   cells changed   visibly   median contrast");

const results = [];
for (const absence of ABSENCES) {
  const visit = visitAfter(absence.seconds);
  const diff = compare(baseline, visit.cells);
  results.push({ ...absence, ...visit, ...diff });
  console.log(
    `  ${absence.label.padEnd(12)} ${String(visit.steps).padStart(4)}   ` +
      `${String(diff.changed).padStart(11)}   ${String(diff.visible).padStart(7)}   ` +
      `${diff.median.toFixed(1).padStart(15)}`,
  );
}

const failures = [];

// 1. A day away has to be worth coming back to.
const day = results.find((r) => r.label === "a day");
if (day.visible < MIN_CHANGED_CELLS_AFTER_A_DAY) {
  failures.push(
    `a day away changed only ${day.visible} cells visibly (floor ${MIN_CHANGED_CELLS_AFTER_A_DAY}).\n` +
      `    The slow world is running but nobody would notice it. Either its odds are too low\n` +
      `    or its rules touch too little of a real scene.`,
  );
}

// 2. Longer absences have to mean more, or "come back tomorrow" is a lie.
const curve = { hour: 0, day: 0 };
for (const seed of CURVE_SEEDS) {
  const saved = playIn(seed);
  const without = withoutTheNight(seed, saved);
  curve.hour += compare(without, visitAfter(3600, seed, saved).cells).visible;
  curve.day += compare(without, visitAfter(24 * 3600, seed, saved).cells).visible;
}
const perGarden = (n) => Math.round(n / CURVE_SEEDS.length);
console.log(`\n  over ${CURVE_SEEDS.length} gardens: an hour shows ${perGarden(curve.hour)} cells each, a day ${perGarden(curve.day)}`);
if (curve.day <= curve.hour) {
  failures.push(
    `a day away (${perGarden(curve.day)} cells a garden) is no more visible than an hour away (${perGarden(curve.hour)}).\n` +
      `    The absence curve has flattened, so the game no longer rewards actually being away.`,
  );
}

// 3a. The night itself sowed. New columns below are counted against a control that skipped
//     the slow world, but the two branches' dice part ways, so catch-up alone can stand a
//     plant in a column the control's did not: at a 2400-tick play-in, with no head yet
//     spent, this scene still showed four new columns (review, 2026-10-29).
const seedsIn = (cells) => {
  let n = 0;
  for (let i = 0; i < W * H; i++) if (cells[i * STRIDE] === M.Seed) n++;
  return n;
};
if (seedsIn(day.afterSlowSteps) <= seedsIn(playedIn)) {
  failures.push(
    `a day's slow steps sowed nothing (${seedsIn(playedIn)} seeds left, ${seedsIn(day.afterSlowSteps)} after the night).\n` +
      `    No head in the scene was spent when the player left, so any new plant below came\n` +
      `    from catch-up dice, not from the night.`,
  );
}

// 3. The garden has to have MOVED, not merely gained specks. A scattered seed that
//    never comes up is clutter; the payoff is a plant standing somewhere no plant
//    stood before, and that is what this measures.
function plantColumns(cells) {
  const columns = new Set();
  for (let i = 0; i < W * H; i++) {
    const kind = cells[i * STRIDE];
    if (kind === M.Stem || kind === M.Flower) {
      columns.add(i % W);
    }
  }
  return columns;
}
const before = plantColumns(baseline);
const grown = [...plantColumns(day.cells)].filter((column) => !before.has(column));
if (!grown.length) {
  failures.push(
    `after a day away the garden stands in exactly the same columns it started in.\n` +
      `    Seeds may be scattering, but none of them came up, so the scene gained specks\n` +
      `    rather than plants. Check that a sown seed lands on ground that can root it.`,
  );
}

// 3b. You arrive while the garden is IN FLOWER. The catch-up saturates at the same length
//     a bloom takes end to end, so before the wake learned to stop early, a player who had
//     been away over an hour reliably arrived AFTER the flowering: measured against the
//     live deployment, two or three Flower cells, which are spent crowns and read as
//     sticks. Every other assertion here passed happily through that — the scene had
//     changed, in new columns, by plenty of cells. It was just changed into stalks.
//
//     Counting Flower cells does NOT work here and the first version of this check was
//     wrong for that reason: a spent crown is still a Flower cell, so four scattered sticks
//     scored as a bloom and the check passed with the rule sabotaged. An open head is a
//     crown ringed by petals, which is an adjacency question, and `aHeadIsOpen` is imported
//     rather than restated so the gate measures the app's own predicate.
if (!aHeadIsOpen(day.cells, W)) {
  failures.push(
    `a day away ends with no OPEN bloom: there may be flower cells, but none of them is a\n` +
      `    crown ringed by petals, so the player arrives to a garden that has already bloomed\n` +
      `    and shed. The wake is meant to stop its invisible fast-forward once a head opens —\n` +
      `    see catchUpRemaining in app/src/slowWorld.ts.`,
  );
}

// 3c. A bloom the player LEFT open must not spend their absence. This one is checked
//     directly against the policy rather than through a scene, because staging "already in
//     flower when you walked away" as a played-in fixture takes thousands of ticks to reach
//     and then depends on it not shedding. An adversarial review filed it: without the
//     baseline, the first 250-tick chunk sees yesterday's flower and cuts a 4,000-tick
//     catch-up to 600, so leaving while the garden is in bloom — the likeliest moment to
//     wander off — buys an absence that does almost nothing.
// A real head: a rooted crown with a cornflower's petals at their offsets. It was a 3x3 block of
// flowers once, which no plant grows; since only a standing head counts (see 3d), a block with
// no rooted crown is not a bloom.
const w = 12;
const headAt = (cy, rooted) => {
  const cells = new Uint8Array(w * 12 * STRIDE);
  const put = (x, y, flags) => { const o = (y * w + x) * STRIDE; cells[o] = M.Flower; cells[o + 6] = flags; };
  put(5, cy, rooted ? CELL_FLAG.Rooted : 0);
  for (const [dx, dy] of BLOOM_SHAPES[0]) put(5 + dx, cy + dy, 0);
  return cells;
};
{
  const cells = headAt(4, true);
  // The baseline is built with the same function production uses. Hand-picking the centre
  // cell was wrong and this check caught it: several cells of a head have three flower
  // neighbours, so a head contributes several crowns, not one.
  const asNew = catchUpRemaining(cells, 4000, w, new Set());
  const asOld = catchUpRemaining(cells, 4000, w, new Set(openCrowns(cells, w)));
  if (asNew !== 600) {
    failures.push(`a head opening during the wake should leave only the tail, got ${asNew} ticks`);
  }
  if (asOld !== 4000) {
    failures.push(
      `a head that was ALREADY open when the player left cut the catch-up to ${asOld} ticks.\n` +
        `    The absence is then spent on a bloom this wake had nothing to do with.`,
    );
  }
}

// 3d. A head that falls with its cut stalk during the wake is not a new bloom. Blooms stand on
//     their stalks now, so a cut plant's head comes down; when a player returns while that is
//     happening, the head lands somewhere new. Counted by position as an open head, that cut
//     a 3,750-tick catch-up to 600 and stunted the whole terrarium. Review found it.
{
  const standing = headAt(4, true);
  const fallen = headAt(7, false);
  const left = catchUpRemaining(fallen, 4000, w, new Set(openCrowns(standing, w)));
  if (left !== 4000) {
    failures.push(`a head that FELL with its cut stalk read as a new bloom and cut the catch-up to ${left} ticks`);
  }
}

// 3e. A dry seed head is not an open flower. Its petals are still on the stalk, so counted as one it would be
//     in the baseline, and rain waking it during the catch-up would never read as a head opening.
{
  const dry = headAt(4, true);
  for (const [i, [dx, dy]] of BLOOM_SHAPES[0].entries()) {
    const o = ((4 + dy) * w + 5 + dx) * STRIDE;
    if (i < SEED_HEADS[0]) dry[o + 6] = FLOWER_HUSK;
    else dry[o] = 0;
  }
  const crowns = openCrowns(dry, w);
  if (crowns.length) failures.push(`a dry seed head reads as an open flower (${crowns.length} crowns)`);
  const left = catchUpRemaining(headAt(4, true), 4000, w, new Set(crowns));
  if (left !== 600) failures.push(`a seed head that woke and opened during the catch-up should leave only the tail, got ${left} ticks`);
}

// 4. What the player did not leave living must come back untouched — and that is a
//    BYTE claim, not a colour one. Comparing rendered differences after catch-up could
//    only ever show that no *visible kind change* landed there; age, energy, flags and
//    variant would all slip through, and the catch-up ticks are entitled to move things
//    anyway. So this compares the raw bytes of the board immediately after the slow
//    steps against the board that went in. The sand pile and glass pane occupy x >= 76.
const trespass = [];
for (let i = 0; i < W * H; i++) {
  if (i % W < 76) continue;
  for (let b = 0; b < STRIDE; b++) {
    if (playedIn[i * STRIDE + b] !== day.afterSlowSteps[i * STRIDE + b]) {
      trespass.push({ x: i % W, y: Math.floor(i / W), byte: b });
      break;
    }
  }
}
if (trespass.length) {
  const { x, y, byte } = trespass[0];
  failures.push(
    `the slow world altered ${trespass.length} cells in the inert zone, first at (${x},${y}) byte ${byte}.\n` +
      `    Walls, sand and glass are not the game's to rearrange while the player is gone.`,
  );
}

// What actually changed, so a future reader can see whether the number above is one
// rule carrying the whole feature or several pulling together.
const transitions = new Map();
for (const cell of day.visibleCells) {
  const key = `${KIND_NAME[cell.from] ?? cell.from} -> ${KIND_NAME[cell.to] ?? cell.to}`;
  transitions.set(key, (transitions.get(key) ?? 0) + 1);
}
console.log("\n  after a day, the visible changes are:");
for (const [key, count] of [...transitions].sort((a, b) => b[1] - a[1])) {
  console.log(`    ${String(count).padStart(3)}  ${key}`);
}

// 5. SEDIMENT TURNS TO ROCK, and that has to be worth coming back to.
//
//    A scene of its own rather than a corner of the one above, for two reasons. That board
//    is fully claimed — garden, hearth, and an inert zone checked as "everything at x >= 76"
//    — and a lake there would have to live inside the zone that promises nothing changes.
//    And every chance() roll the new rule takes shifts the shared RNG stream, so bolting a
//    lake onto that scene would have moved every threshold above for reasons unrelated to
//    sediment. Separate scene, same `wakeTerrarium`, same real renderer.
const LW = 32, LH = 24;
// The lake is made the way a player makes one: a walled pond, then sand POURED onto the
// water at the app's default brush (radius 4) and powder density (55), stroke by stroke.
// Until sinking existed the sand had to be painted underneath the water, because a poured
// grain sat on the surface forever — which meant this audit certified a lake bed no player
// could build. The basin is deep enough to hold the water the sand displaces; a shallower
// one overflowed its rim in the prototype.
function pourLake(engine) {
  const p = (x, y, r, mat, d = 100) => engine.paint(x, y, r, mat, d);
  // Water first, masonry last: the brush spills a cell and the walls must win.
  for (let y = 14; y <= 21; y++) for (let x = 3; x <= 28; x++) p(x, y, 1, M.Water);
  for (let x = 0; x < LW; x++) p(x, 22, 1, M.Wall);
  for (let y = 3; y < 22; y++) { p(1, y, 1, M.Wall); p(30, y, 1, M.Wall); }
  for (let t = 0; t < 30; t++) engine.tick();
  // Two sweeps across the pond. x stays within 7..24 so a radius-4 stamp never paints
  // over the walls at 1 and 30.
  for (let pass = 0; pass < 2; pass++) {
    for (let x = 7; x <= 24; x += 2) { p(x, 6, 4, M.Sand, 55); engine.tick(); }
  }
}
const isBedded = (cells, i) =>
  cells[i * STRIDE] === M.Stone && (cells[i * STRIDE + 6] | (cells[i * STRIDE + 7] << 8)) & CELL_FLAG.Bedded;

function lakeAfter(secondsAway) {
  const engine = createFallbackEngine(LW, LH, SEED);
  pourLake(engine);
  for (let t = 0; t < 300; t++) engine.tick();
  const before = engine.getCellBytes();
  const plan = wakeTerrarium(engine, secondsAway);
  let owed = plan.catchUpTicks;
  while (owed > 0) {
    const chunk = nextCatchUpChunk(owed);
    for (let t = 0; t < chunk; t++) engine.tick();
    owed = catchUpRemaining(engine.getCellBytes(), owed - chunk, LW, plan.crownsAtWake);
  }
  const after = engine.getCellBytes();
  engine.dispose();

  let bedded = 0, looseFloor = 0;
  const distances = [];
  for (let i = 0; i < LW * LH; i++) {
    const x = i % LW, y = Math.floor(i / LW);
    if (after[i * STRIDE] === M.Sand && y > 0 && after[(i - LW) * STRIDE] === M.Water) looseFloor++;
    if (!isBedded(after, i)) continue;
    bedded++;
    const a = cellAt(before, i), b = cellAt(after, i);
    const was = colorForCell({ ...a, time: 0, cells: before, width: LW, height: LH, x, y });
    const now = colorForCell({ ...b, time: 0, cells: after, width: LW, height: LH, x, y });
    distances.push(redmeanDistance(was, now));
  }
  distances.sort((p, q) => p - q);
  return { steps: plan.slowSteps, bedded, looseFloor, after,
    median: distances.length ? distances[Math.floor(distances.length / 2)] : 0 };
}

const lakeHour = lakeAfter(3600);
const lakeDay = lakeAfter(24 * 3600);
console.log(`\n  a flooded sand bed:   an hour -> ${lakeHour.bedded} cells of sandstone (${lakeHour.steps} steps)` +
  `   a day -> ${lakeDay.bedded} (${lakeDay.steps} steps), median contrast ${lakeDay.median.toFixed(1)}`);

if (lakeDay.bedded < 60) {
  failures.push(`a day away turned only ${lakeDay.bedded} cells of a flooded sand bed into sandstone.`);
}
if (lakeDay.bedded <= lakeHour.bedded) {
  failures.push(`a day compacted ${lakeDay.bedded} cells of sediment and an hour ${lakeHour.bedded}. ` +
    `Rock is supposed to be the slow thing — if a day is no further along than an hour, ` +
    `"come back tomorrow" means nothing.`);
}
if (lakeDay.median < MIN_CONTRAST) {
  failures.push(`sandstone renders ${lakeDay.median} redmean from the sand it replaced, under ` +
    `the ${MIN_CONTRAST} floor — the lake bed turned to rock and nobody can see it.`);
}
if (lakeDay.looseFloor < 10) {
  failures.push(`only ${lakeDay.looseFloor} cells of loose sand left under the water: the layer ` +
    `the lake rests on should stay sand, so the bed keeps a floor on top of the rock.`);
}
// The flag has to survive a save. `load_cells` keeps only what FLAG_MASK names, and a reload
// is exactly when the slow world runs — so a flag missing from the mask would be stripped the
// next time the game opened, and every sandstone in the terrarium would quietly turn back into
// plain lava rock. Nothing else in this file would notice: the steps above create the flag
// AFTER the load, not before it.
{
  const reloaded = createFallbackEngine(LW, LH, SEED);
  if (!reloaded.loadCellBytes(lakeDay.after)) failures.push("a compacted lake could not be reloaded at all.");
  const cells = reloaded.getCellBytes();
  reloaded.dispose();
  let survived = 0;
  for (let i = 0; i < LW * LH; i++) if (isBedded(cells, i)) survived++;
  if (survived !== lakeDay.bedded) {
    failures.push(`a save and reload kept ${survived} of ${lakeDay.bedded} sandstone cells bedded — ` +
      `the flag is missing from a load mask, so rock forgets it was ever sediment.`);
  }
}

if (failures.length) {
  console.error("\nSlow-world audit FAILED:\n");
  for (const failure of failures) console.error(`  - ${failure}\n`);
  process.exit(1);
}

console.log(
  `\nSlow-world audit passed: a day away visibly changes ${perGarden(curve.day)} cells a garden ` +
    `(${perGarden(curve.hour)} for an hour, over ${CURVE_SEEDS.length} gardens) at median contrast ${day.median.toFixed(1)}, grows the garden into ` +
    `${grown.length} new column${grown.length === 1 ? "" : "s"}, leaves the inert zone alone, ` +
    `and turns a flooded sand bed to rock (${lakeDay.bedded} cells in a day, ${lakeHour.bedded} in an hour).`,
);
