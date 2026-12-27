# 0045. A landing splashes in lava however thin, and its pool keeps its lava

- **Date:** 2026-12-27
- **Decided by:** the owner, on being told the two things 0044 left short: a small pool lost lava at each landing, and
  shallow lava swallowed a rock
- **Status:** accepted. Amends [0044](0044-lava-crown.md): only its five-deep rule, its two blobs that could clear the
  bank, and what a small pool loses

## Decision

- **Every blob comes down in its pool.** The whole splash leans in together, until the blob that goes furthest lands
  two cells inside the bank. A foot that would stand on the bank moves in off it. A wide pool's splash is as it was.
- **A splash is as big as its pool is deep.** From five deep, all that 0044 throws. Four deep: two blobs, a thinner
  crown and a shorter big blob. Three: the same, lower. Two: two small blobs off a low lip. One: the two small blobs.
- **Whole blobs, and all of a size's or a smaller size.** A pool with too little lava round the rock for its blobs gets
  the next size down, and the crown and the strings leave enough for the blobs still to come.
- **The bed stays covered,** unless one layer is all there is, and a splash takes nothing out of the pool next door,
  which 0044's did over a thin wall.
- Lava still turns to rock when it comes down on anything that is not its pool, such as a shelf over it.

## Context and measurements

One press of the brush on bare ground leaves lava one to three deep, so thin lava is how a player meets it first, and
there a landing did nothing.

| Average of 6 seeds, against a pool left alone | 0044 | now |
|---|---|---|
| Lava lost: small dab in a pool 37 wide | 29 | 1 |
| default brush in the same pool | 53 | 2 |
| default brush in a garden pool 45 wide | 51 | 1 |
| Lava in the air at once, small dab in a wide pool (the look 0044 settled) | 135 | 138 |
| the same, default brush | 221 | 209 |

| Highest above the pool, small dab in a pool 37 wide | 1 deep | 2 | 3 | 4 | 5 and more |
|---|---|---|---|---|---|
| in cells | 8 | 12 | 18 | 20 | 23 |

Over pools 5 to 101 wide and 1 to 10 deep, no landing costs more than two cells on average. One leak is left, and it
is older than the splash: thirty rocks on a cup five wide, filled to two cells under its brim, push a cell or two over
it.

Part of what 0044 lost was a fault. The bit that marks a blob back in the pool also marks a whole shower's splash, so
a blob dug up again before it melted in flew off with the wrong one, and fell as rock.

**Open: a shower can burn a garden.** In a pool dug in bare soil, a shower's stardust falls down the hole and charges
the bed, which greens to wet moss. Wet moss runs through bare soil, and the lava lights it. It takes a minute to show,
and the first count, over twenty seconds, missed most of it.

| A default brush in a garden pool, after 60 seconds | Before lava splashed | 0044 | 0045 | 0045, if lava melted stardust |
|---|---|---|---|---|
| gardens | 48 | 96 | 96 | 96 |
| lost over 300 cells of soil | 0 | 11 | 27 | 0 |
| lost their wood | 0 | 11 | 23 | 0 |
| any of that, or moss over 100 cells deep in the ground | 4 | 20 | 31 | 7 |

The last column is a trial on a copy of the JS engine, not a rule: stardust beside lava that is not in the air goes,
one chance in 8 a tick. Tried and too weak: melting only the dust right under lava, keeping moss off soil that touches
lava, and no greening within three cells of it.

Tried and dropped on the way:

- **Each blob leaning in by itself.** They crossed on the way up and took cells out of each other. Leaning in together
  keeps them apart.
- **As many blobs as there was lava for.** One pour threw a blob to one side and crumbs to the other, and then a neck
  with nothing on it.
- **Letting the crown and strings dig all they could.** The big blob goes last, and in a small pool found nothing left.
- **A blob waiting for the crown to clear its place.** It went up in bits. Where the crown stands in a blob's place,
  that much of the crown is now the blob, which is what letting go of it looks like anyway.
- **Tumbling to the lowest ground within two columns** (0044). It kept strings from standing on end on the banks, where
  nothing lands now, and in the pool it changed nothing.
