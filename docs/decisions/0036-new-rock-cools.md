# 0036. The rock water makes of lava glows while it cools

- **Date:** 2026-12-23
- **Decided by:** the owner, from three moving mocks beside the game as it was
- **Status:** accepted; adds to lava's crust ([0027](0027-heat-one-scale.md)) and uses the light of
  [0035](0035-light-lands-on-things.md)

## Decision

Stone made by water out of lava, or out of a falling meteor, starts orange and cools from the outside in:
the skin of the mass goes dark in one to two seconds, its heart in about four, and the splits in it last,
at up to nine. While it is hot it lights the water and steam round it. After that it is scorched stone, as
before.

It is drawn, not simulated. The sim keeps no heat in stone, but a quenched cell starts scorched and at age
nought, and `rendering/freshCrust.ts` reads that. The rock's colour, its light and its haze all ask that
one function.

- **Soot leaves the same mark** on a stone painted over a fire. So the glow also asks what is close by: lava,
  or water or steam with no smoke. A few cells of a stone painted over a fire beside a pond, or over a log
  burning on lava, still slip through for a few seconds.
- **Water that runs past washes the scorch off**, by the sim's own rule, and the cell goes dark with it.
- **Water poured on top of lava** changes little: the crust is one cell deep there, against lava that is
  already bright. What shows is the glints in the water.

## Context, measurements and what was dropped

New rock sinks through a pond as a sieve, one row stone and one row water, and only packs once it lands.
A crack drawn across that is a scatter of dots. Rock falls straight down, though, so a split that runs up
and down stays in its column the whole way, and the same split is there when the heap has settled.

Against the same cell drawn cold, in redmean where an eye needs about 45: 282 at birth; two seconds on, 114
at the heart and 38 at the skin; 0 by ten seconds. Once settled, 7% of the heap still glows.

- **A quick glow** (mock A). Orange, then dark in under two seconds. The quietest, and gone before it lands.
- **Dark at once, then splits open** (mock C). Closest to the first idea, but while the rock sinks its splits
  read as sparks.
- **One brightness for all of it, by age alone.** The settled heap was lit by its own glow and went the
  brown of soil. Each cell now lights by its own heat, squared, so splits do not light the heap round them.
- **Telling new rock by scorch and age alone.** A stone shelf painted over a campfire glowed like lava, 240
  of its 287 cells.

It costs nothing measurable on a default pour and 0.6 ms on a board with 1,900 hot cells (Node on the
owner's Mac; that frame is 11 ms).
