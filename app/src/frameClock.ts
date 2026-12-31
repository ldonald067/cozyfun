/** Sim time between ticks: 20 a second. `scripts/interaction-scenes.mjs` reads it here to turn ticks into seconds. */
export const SIM_TICK_MS = 50;

/** Three frames at 60 Hz are exactly one tick, so without some slack the noise in a frame's time makes the gaps two,
 *  three and four frames, and falling sand stutters. At 2 ms a 144 Hz screen would run 3% fast. */
const ON_TIME_MS = 1;

/**
 * Turns frames into steps of a fixed length, so the game runs at one speed on every screen
 * (docs/decisions/0050-one-speed.md). What a frame leaves over is owed to the next one: thrown away, it made a 75 Hz
 * screen run a quarter fast and a 30 Hz one a quarter slow.
 */
export class FrameClock {
  private readonly stepMs: number;
  private readonly most: number;
  private last: number;
  private owed = 0;

  constructor(stepMs: number, mostPerFrame: number, now: number) {
    this.stepMs = stepMs;
    this.most = mostPerFrame;
    this.last = now;
  }

  /** How many steps to take in this frame. */
  due(time: number): number {
    this.owed += time - this.last;
    this.last = time;
    const steps = Math.min(Math.floor((this.owed + ON_TIME_MS) / this.stepMs), this.most);
    if (steps < 1) return 0;
    const left = this.owed - steps * this.stepMs;
    // More than a step behind is a tab back from the background or the end of a catch-up: dropped, or it plays as a burst.
    this.owed = Math.abs(left) <= ON_TIME_MS || left > this.stepMs ? 0 : left;
    return steps;
  }
}
