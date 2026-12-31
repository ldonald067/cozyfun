# 0051. Smoke and steam curl

- **Date:** 2026-12-31
- **Decided by:** the owner, from a moving side-by-side of today and three mock-ups (B, over A soft and C round puffs)
- **Status:** accepted

## Decision

Smoke and steam are drawn as air, not as cells. Each cell of vapour is a soft puff that widens, thins and sways as it
climbs, laid into the open air round it (`app/src/rendering/plume.ts`). A puff leans with the breeze it met as it left
the fire and carries that up with it, so neighbours lean together and a curl rises whole.

Only the drawing changed. Soot, frost, dew and rain still go by the cells, which climb straight up as before.

## Context and measurements

The sim lets vapour out a cell at a time and every cell climbs one row a tick, so over a log, a flame on a pond and
water on lava 34% of its cells touched no other: a fire's smoke was columns of dots. 0017 found that no shading of a
cell mends that, and that slowing or swaying the cells in the sim draws stripes. Both still hold. What it had not tried
is drawing into the empty air between them.

A frame of an ordinary scene costs about the same as before (4 ms). With the whole board alight it is 8.2 ms where it was
7.2, of the 50 a tick lasts.

## What the build adds to the mock-up

- **A great fire thins.** Over 4% of the board in vapour, every puff thins with the crowd. Drawn in full, a board all
  alight had a flat grey sky. An ordinary fire makes 3%.
- **Walls hold it.** A puff spreads only where a straight line of open air joins it to its cell, and leans no further
  than the last open cell on its way, so it stays in a room or a flue.
- **Under water it is still a bubble,** solid and as bright as before. Drawn as air, a boiling pond had holes in it with
  the night showing through.
- **Steam has left the glow layer.** The glow would sit on the straight cells while the puff leans away from them.
- **A meteor's tail is drawn across smoke.** It used to skip smoke's cells, and now that they are see-through, that
  would be a gap in it.

## Tried and dropped

- **A, soft:** the same puffs with no lean. Still a straight column.
- **C, round puffs:** fewer, bigger and crisp. They look like pebbles, and steam off lava like a white rope.
- **Smoke that billows in the sim,** as steam does (0017): it broke into ragged crumbs, and it changes what smoke soots.

## Left

Steam off a hot pond still leaves in the small puffs 0017 chose, and the plume is laid over them. The mist moving water
throws is steam as well, so its hard white dots are now faint soft ones.
