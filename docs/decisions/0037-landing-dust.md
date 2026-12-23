# 0037. A meteor's landing rolls dust out along the ground

- **Date:** 2026-12-23
- **Decided by:** the owner, from three moving mocks beside the game as it was
- **Status:** accepted; adds to the shower of [0034](0034-meteor-shower.md)

## Decision

Where a meteor lands, a low roll of dust spreads out both ways along the ground, follows a slope, stops at a
wall or a drop, and is gone in about two seconds. It is a pale version of the ground that was hit, and it
is lit by the fire round it. It is drawn into open air by `rendering/landingDust.ts` and moves nothing.

- **The renderer remembers one tick back.** A landed rock is an ordinary stone or stardust, and the
  stardust wanders off, so where it came down shows only by setting a tick beside the one before. This is
  the only drawing that does so. It is kept for one board, holds still while the game is paused, and is
  dropped when time is skipped. A scene loaded over the board keeps the same engine and tick, so the app
  calls `forgetLandings` where it loads one; without that the old dust lay on the new scene.
- **No dust** from water, oil or lava, where a rock never reaches ground, nor from two rocks meeting in the air.
- **The bottom of an empty board counts as ground.** It is where a new player's first meteors land. The dust
  there is the rock's own grey.
- **Rocks that land close together share a roll.** A sky full of meteors then draws about a quarter of the cells.
- **A slab of stone painted right over falling meteors** does raise some. To the renderer it is a landing.

## Context, measurements and what was dropped

A shower lands about 18 rocks in three seconds, and nothing showed that they had weight. Setting two ticks
side by side finds 98% of the places a rock stopped (2,352 of 2,393, over seven dry grounds and 12 seeds of each).

- **A soft puff** (mock A). The gentlest, but in a shower it stood where the stardust falls, and hid it.
- **A splash of grit** (mock C). The most energy, but its grains were lost among the sparks and stardust.
- **A table of dust colours, one a material.** Taking the ground's own colour, evened out and paled, gives
  the same ones and covers starlit, charred and bedded ground without a line for each.
- **Less dust on wet ground.** Ground in play is wet under standing water, and the water turns a meteor to
  stone before it lands, so nobody would have seen it.
- **A pebble counted as ground.** Rocks that met in the air left puffs 38 cells up.

It costs 0.1 to 0.2 ms a frame, and 1 to 1.5 ms under a sky full of meteors (Node on the owner's Mac; those frames
are 2 to 7 ms).
