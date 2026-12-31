// The slow world: what a terrarium does while nobody is watching it.
//
// This module owns the whole ABSENCE POLICY — how much time away is worth, in both
// units, and in what order the two are applied. The rules themselves live in the two
// engines (`Universe::slow_step` in `sim/src/lib.rs`, mirrored in `engine.ts`); what
// lives here is everything the app and the harness must agree about.
//
// **Why absence needs a second unit.** The tick catch-up saturates at
// MAX_AWAY_GROWTH_TICKS after about 66 minutes, so measured in ticks a two-day
// absence is identical to a one-hour one. A ten-minute session runs roughly 15,800
// ticks — four times more than any absence can buy — so anything slow enough to be
// invisible while playing is far too slow to show after a night. Slow steps break
// that tie by running only on return. This is the argument; everywhere else that
// needs it should point here rather than restate it.
//
// It must stay free of `import.meta` and of React, exactly like `engine.ts` and
// `materials.ts`: `scripts/slow-world-audit.mjs` compiles it to CommonJS alongside
// the engine and the real renderer, and that is the second consumer that makes this
// a module rather than a private helper in `App.tsx`.

import { BLOOM_SHAPES } from "./engine";
import { CELL_FLAG, CELL_STRIDE, FLOWER_HUSK, MATERIAL } from "./materials";

/** Slow steps added by each doubling of the time away. */
const SLOW_STEPS_PER_DOUBLING = 4;
/** A week away and a month away are the same visit; the world waits, it does not rot. */
const MAX_SLOW_STEPS = 24;
/**
 * Under an hour is a reload, not an absence. Stepping the world for a tab that was
 * closed over lunch would read as the game editing your scene behind your back.
 */
const SLOW_WORLD_MIN_AWAY_SECONDS = 3600;
/**
 * Away-time growth: one tick per second away, capped at ~66 sim-seconds so a long
 * absence enriches a scene without eroding it beyond recognition.
 */
const MAX_AWAY_GROWTH_TICKS = 4000;

/**
 * How many Flower NEIGHBOURS a cell needs before it counts as the crown of an open head.
 *
 * Counting Flower cells was the obvious version and it was wrong: a spent crown is still a
 * Flower cell, so four scattered sticks across a meadow scored as a bloom. The audit caught
 * it — with the stop-early rule sabotaged, the "arrived in flower" assertion still passed.
 * An opened head is a crown ringed by petals, so it is ADJACENCY that separates a flower
 * from its own leftovers: an unopened bud has no Flower neighbours by construction, and a
 * spent crown has only the dried petals of its seed head, which are not counted.
 */
const CROWN_NEIGHBOURS = 3;
/**
 * Catch-up left to run once a head has opened. Not zero: stopping dead would hand over a
 * garden that bloomed entirely off-screen, which is the same complaint as arriving after it.
 * This tail is spent on screen (App paces it at ~6x) so the arrival is WATCHED. It is short
 * enough to be safe — measured live, a head takes roughly 2,000 ticks to shed back down to
 * a bare crown, so 600 lands well inside the flower's life.
 */
export const WAKE_BLOOM_TAIL_TICKS = 600;

/**
 * How the catch-up is spent per frame. Both numbers live here rather than in `App.tsx`
 * because bloom detection happens between chunks, which makes chunk size part of the
 * observable wake policy: change it and the wake lands somewhere else. `slow-world-audit`
 * used to hard-code 250 with a "matches App.tsx" comment, which is precisely the drift this
 * module exists to prevent.
 */
const WAKE_FAST_CHUNK = 250;
const WAKE_TAIL_CHUNK = 2;
/** The tail is watched, so each of its chunks lasts a 60 Hz frame on every screen. */
export const WAKE_TAIL_FRAME_MS = 1000 / 60;

/** Anything that can take a slow step — the engine, without importing its module. */
type SlowSteppable = { slowStep(): void };
/** What a wake needs to read back off the engine to decide where to stop. */
type WakingTerrarium = SlowSteppable & { getCellBytes(): Uint8Array; width(): number };

export type AbsencePlan = {
  /** Between-session steps earned. 1h -> 4, 12h -> 14, a day -> 18, a week -> 24. */
  slowSteps: number;
  /** Ordinary ticks to replay afterwards, one per second away and capped. */
  catchUpTicks: number;
};

export function planAbsence(secondsAway: number): AbsencePlan {
  const away = Number.isFinite(secondsAway) ? Math.max(0, secondsAway) : 0;
  const slowSteps =
    away < SLOW_WORLD_MIN_AWAY_SECONDS
      ? 0
      : Math.min(MAX_SLOW_STEPS, Math.floor(Math.log2(1 + away / 3600) * SLOW_STEPS_PER_DOUBLING));
  return { slowSteps, catchUpTicks: Math.min(Math.floor(away), MAX_AWAY_GROWTH_TICKS) };
}

/**
 * Wake a restored terrarium: take the slow steps the absence earned, and report the
 * catch-up still owed so the caller can replay it at whatever pace it likes.
 *
 * **The order is the feature, which is why it lives in one function.** A slow step
 * only changes conditions — cold char becomes plantable ground, a spent seed head
 * sows into the carpet — and the ordinary sim then plays those conditions forward, so
 * the player arrives to a garden rather than to a diff. Ticking first would leave
 * bare seeds sitting on soil. Both the app and `scripts/slow-world-audit.mjs` come
 * through here, so the gate cannot measure an order the app does not perform.
 */
/**
 * How much catch-up is left, given what the scene now looks like.
 *
 * **An absence should end on the rising action, not after it.** `catchUpTicks` saturates at
 * MAX_AWAY_GROWTH_TICKS and a bloom runs about that same length end to end, so any absence
 * over an hour used to spend the ENTIRE flowering invisibly: measured against the live
 * deployment, a player coming back after two days arrived at two or three Flower cells —
 * spent crowns, which read as sticks — with the whole event already over. Worse, the first
 * 3,400 of those ticks run 250 to a frame, a quarter-second of wall clock.
 *
 * So the wake stops early once a real head is open, leaving only the tail to play on screen.
 * A scene with nothing growing in it never trips this and spends its full budget exactly as
 * before, which is why the check is on the flowers rather than on a shorter cap: there is no
 * single tick count that lands mid-bloom for every scene, and picking one would be tuning to
 * whichever fixture was measured last.
 *
 * Deliberately NOT an engine rule — it changes how many ticks the app runs, not what a tick
 * does, so both engines stay byte-identical and parity is untouched.
 */
export function catchUpRemaining(
  cells: Uint8Array,
  remaining: number,
  width: number,
  crownsAtWake: ReadonlySet<number>
): number {
  if (remaining <= WAKE_BLOOM_TAIL_TICKS) return remaining;
  for (const crown of openCrowns(cells, width)) {
    // A head that was ALREADY open when the player left is not this wake's doing. Without
    // this the first chunk sees yesterday's flower and cuts 4,000 ticks to 600, so leaving
    // while the garden is in bloom — the likeliest moment to wander off — bought an absence
    // that did almost nothing. Compared by position rather than by count, so a crown that
    // sheds and a different one that opens still reads as new.
    if (!crownsAtWake.has(crown)) return WAKE_BLOOM_TAIL_TICKS;
  }
  return remaining;
}

/** How many ticks of catch-up to spend in one frame, given what is left. */
export function nextCatchUpChunk(remaining: number): number {
  return remaining > WAKE_BLOOM_TAIL_TICKS
    ? Math.min(WAKE_FAST_CHUNK, remaining - WAKE_BLOOM_TAIL_TICKS)
    : Math.min(WAKE_TAIL_CHUNK, remaining);
}

/**
 * Is any bloom currently OPEN — a crown with petals around it, rather than a bud that has
 * not unfurled or a crown that has already shed? Shared with
 * `scripts/slow-world-audit.mjs` on purpose, the same way `wakeTerrarium` is: a gate that
 * restated this would be free to drift from the rule the app actually applies.
 */
export function openCrowns(cells: Uint8Array, width: number): number[] {
  const count = cells.length / CELL_STRIDE;
  const standing = standingHeads(cells, width);
  const crowns: number[] = [];
  for (let i = 0; i < count; i++) {
    if (!standing.has(i)) continue;
    const x = i % width;
    const y = Math.floor(i / width);
    let petals = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny * width + nx >= count) continue;
        const p = (ny * width + nx) * CELL_STRIDE;
        if (cells[p] === MATERIAL.Flower && !isHusk(cells, p)) petals++;
      }
    }
    if (petals >= CROWN_NEIGHBOURS) crowns.push(i);
  }
  return crowns;
}

/**
 * A petal dried on its stalk. Counted as a petal, a dry seed head reads as open already, and one that rain
 * wakes during the catch-up blooms with nobody watching.
 */
function isHusk(cells: Uint8Array, o: number): boolean {
  return ((cells[o + 6] | (cells[o + 7] << 8)) & FLOWER_HUSK) !== 0;
}

/**
 * The cells of every head still standing: a rooted crown and the flowers of its kind at its
 * shape's offsets, which is what the sim holds up (`flower_has_footing`). A head that fell
 * with its cut stalk has lost its rooted crown, so it is loose petals, not a bloom. Counted as
 * one, its landing spot read as a head opening and cut a 3,750-tick catch-up to 600.
 */
function standingHeads(cells: Uint8Array, width: number): Set<number> {
  const count = cells.length / CELL_STRIDE;
  const height = Math.floor(count / width);
  const standing = new Set<number>();
  for (let i = 0; i < count; i++) {
    const o = i * CELL_STRIDE;
    if (cells[o] !== MATERIAL.Flower || !((cells[o + 6] | (cells[o + 7] << 8)) & CELL_FLAG.Rooted)) continue;
    standing.add(i);
    const x = i % width;
    const y = Math.floor(i / width);
    for (const [dx, dy] of BLOOM_SHAPES[cells[o + 1] & 7]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const p = (ny * width + nx) * CELL_STRIDE;
      if (cells[p] === MATERIAL.Flower && cells[p + 1] === cells[o + 1] && !isHusk(cells, p)) standing.add(ny * width + nx);
    }
  }
  return standing;
}

/** Is any bloom open at all? The gate's phrasing of the same question. */
export function aHeadIsOpen(cells: Uint8Array, width: number): boolean {
  return openCrowns(cells, width).length > 0;
}

export type WakeResult = AbsencePlan & {
  /** Crowns already open when the player got back, which this wake cannot take credit for. */
  crownsAtWake: ReadonlySet<number>;
};

export function wakeTerrarium(engine: WakingTerrarium, secondsAway: number): WakeResult {
  const plan = planAbsence(secondsAway);
  for (let step = 0; step < plan.slowSteps; step++) engine.slowStep();
  // Sampled AFTER the slow steps and before any catch-up: this is the board the player
  // actually left, plus what the absence did to it, which is the right baseline for
  // "did something bloom while I was coming back".
  return { ...plan, crownsAtWake: new Set(openCrowns(engine.getCellBytes(), engine.width())) };
}
