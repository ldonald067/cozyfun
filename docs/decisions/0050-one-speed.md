# 0050. One speed on every screen

- **Date:** 2026-12-31
- **Decided by:** the owner said to start on it, from the fix list; the speed kept is the one 60 Hz screens had
- **Status:** accepted

## Decision

- **The game runs at 20 ticks a second on every screen.** A frame's leftover time is owed to the next one
  (`FrameClock` in `app/src/frameClock.ts`).
- **The end of a catch-up, the part that is watched, lasts five seconds on every screen.**
- A frame takes one tick at most. A device that cannot draw 20 frames a second slows down, as before.
- More than a tick behind is dropped, so a tab back from the background does not play a burst.

## Context and measurements

The shipped page, given frames at made-up refresh rates:

| Screen | 30 Hz | 60 Hz | 75 Hz | 90 Hz | 120 Hz | 144 Hz |
|---|---|---|---|---|---|---|
| Ticks a second, before | 15 | 20 | 25 | 22.5 | 24 | 24 |
| Ticks a second, now | 20 | 20 | 20 | 20 | 20 | 20 |
| End of a catch-up, before | 10.0 s | 5.0 s | | | 2.5 s | 2.1 s |
| End of a catch-up, now | 5.0 s | 5.0 s | | | 5.0 s | 5.0 s |

A tick used to wait for 38 ms and then for the next frame, and the leftover was thrown away.

**A frame within 1 ms of its tick counts as on time.** Three 60 Hz frames are exactly one tick, so with 0.4 ms of noise in
the frame times and no slack the gaps between ticks ran two to four frames, on the most common screen. With it they
are three, always. At 2 ms, seven 144 Hz frames would pass for a tick and that screen would run 3% fast.

## The cost

Where a tick is not a whole number of frames the gaps differ by one frame: one and two at 30 Hz, three and four at 75 Hz.
They were even before, at the wrong speed.
