# 0040. A landing flings the seeds out of dry seed heads

- **Date:** 2026-12-24
- **Decided by:** the owner, from three moving mocks beside the game as it was
- **Status:** accepted; adds to the gust of [0039](0039-landing-shakes-flowers.md), and changes what a spent flower
  leaves standing ([0011](0011-flowers.md), [0016](0016-head-outline.md), [0025](0025-garden-pacing.md))

## Decision

Two things, both sim rules in both engines.

**A flower goes to seed as a head, not as one cell.** The petals nearest the crown dry on the stalk instead of
falling: six for most species, a sunflower's whole disc (11), a lavender's spike (12), five bells of a bluebell. The
outer petals fall as before. A dry petal carries a mark, `FLAG_HUSK`. Its age and energy cannot say it, because rain
gives a dry petal its energy back and the head would be half flower again.

**A rock landing within 26 cells flings the seeds out,** away from the rock: up, over and down, 12 to 35 cells on.
Each dry petal that goes becomes one seed, and up to two scraps of husk fly with it and fade.

- **A head empties from the outside in,** so nothing is left hanging in the air. At each seed there is a chance the
  landing stops there, larger farther from the rock. An emptied head is a bare crown and has no more to give.
- **A flung seed is an ordinary seed once it comes down.** On a plant it rolls off, as a seed set by pollen does.
- **Frost holds a head's seeds, and two cells of anything solid shelter it,** as with petals and pollen.
- **Watering still brings a spent flower back.** The husk would have kept water off the crown, so the middle column of
  a dry head passes water down to it. Only the middle: a whole head would catch several times the rain a crown did, and
  light rain is meant to leave a spent garden alone (0025). A crown that opens again drops its husk first.
- **A dry head is not an open one.** It does not hold a neighbour's bud back, makes no pollen, takes none, and is not
  the open flower that ends the catch-up after an absence.

## Context, measurements and what was dropped

- **Leaving the dry head one cell.** Seeds leaving a single brown dot could not be seen at play zoom.
- **Seeds sprinkled round the stalk** (mock A) and **seeds floating off on fluff** (mock C). Not picked.

| | before | now | mock |
|---|---|---|---|
| Seeds one small landing flings (mean of 96) | 0 | 11.7 | 11.7 |
| Dry heads that reopen when watered | 54 of 63 | 61 of 66 | |
| Dry heads the rain room's rain wakes in 5 minutes | 13 of 53 | 7 of 53 | |
| Heads opened in 16 gardens over 7.5 minutes | 320 | 321 | |
| One tick on a garden gone to seed, JS engine | 1.23 ms | 1.22 ms | |

Overnight, a spent crown sows whether or not its head still holds seeds, and sowing does not empty the head. That is
the rule as it was; a returning player cannot tell.

`slow-world:audit` asked whether a day away shows more than an hour on one garden, which 4 of 21 gardens fail with
either version of the game. It now asks six gardens together.
