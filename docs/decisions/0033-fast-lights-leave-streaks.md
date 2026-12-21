# 0033. Fast lights leave streaks, and stardust is calm amethyst

- **Date:** 2026-12-21
- **Decided by:** proposed to the owner with moving side-by-sides; not yet accepted
- **Status:** proposed; keeps 0004 (a shell's hues), 0006 (the rock is dark and cold) and 0027 (one heat scale)

## Decision

**Streaks.** A falling meteor has a burning tail, a lit rocket has exhaust, and a spark has a ray behind
it, along the way it was thrown. They are drawn by `rendering/wakes.ts` into open air only, from state
the sim already keeps, and move nothing.

**Shed sparks are hot metal.** A spark that comes off a rock or a climbing rocket cools down the heat
scale. A shell's sparks keep gold, rose, mint and sky, and a star shell keeps its violet.

**Stardust** is an amethyst drift with pinpoints of starlight in it. A grain keeps its shade as it falls,
its stars shine and fade along the fall, and a grain falling alone is all sparkle.

## Context, measurements and what was dropped

One cell of light has no shape. At play size a shower was scattered white dots and a shell was a ring of
them; what an eye follows in the real things is the streak. The rock could not carry the heat itself: a
hot nose lands on its own sparks (0006). Behind it, in the air, the heat is free.

Stardust read as static. On a painted drift 38.5% of its cells changed visibly between two frames, because
every grain pulsed at about 3 Hz and took a new hue each time it fell a cell. Now none do.

- **Violet dust.** The first calm palette was violet, and 93% of its cells came within 45 of moonwater,
  which dust is poured into water to make. Amethyst brings that to 4%. Pinker palettes landed on fungus
  (40 to 71% of cells).
- **A star told by the grain alone.** The brush lays the same variant at the same place each time, so a
  poured column is one variant from top to bottom, and its star drew a gold stripe down the drift.
- **A gold haze round the drift.** At low opacity on the night it went khaki and read as grit.

The streaks cost about 0.1 ms a frame, with a board of 576 meteors.
