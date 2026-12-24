# 0041. A landing on sand throws the sand up and digs a dent

- **Date:** 2026-12-24
- **Decided by:** the owner, from three moving mocks and then two mixes of the first two, beside the game as it was
- **Status:** accepted; takes sand out of [0037](0037-landing-dust.md), whose dust every other ground keeps

## Decision

A sim rule in both engines. A rock that lands on sand digs a dent three grains deep and up to nine wide, and throws
what was in it: up in a tall splash, over, down, and then one low hop outward from where it lands. That leaves a
raised rim and grains scattered well past it.

- **The sand is moved, not made.** Grains are marked where they lie and go when they are free to. One that is still
  under others waits, or the bed fills with holes.
- **The glass is on the floor of the dent.** The heat used to fuse grains beside the rock, and those are now in the
  air. Glass lying on sand is taken for the floor of an earlier dent, so a second rock digs through it.
- **What stands on sand keeps it.** A column under wood, water, a wall or an old stone path is not dug, and nor is
  frozen sand. A stone under ten seconds old is a pebble from the same shower and shelters nothing.
- **No drawn dust on loose sand.** It hid the grains. Frozen sand holds, so it still raises dust.
- **Nothing overwrites a grain in flight**, and it moves only into open air. It needs no new sink: a grain always
  comes to rest.

## Context, measurements and what was dropped

- **A low ring alone** (mock A) and **a tall splash alone** (mock B). The owner asked for a mix.
- **Thick banks heaved up round the hole** (mock C). Not picked. As a rolling wave it stayed one grain thin.
- **Both heights at once** (mix 1). Not picked over up first and then out (mix 2).

| Median of 24 seeds | before | now | mix 2 |
|---|---|---|---|
| Grains in the air at once, small dab | 0 | 28 | 27 |
| the same, default brush | 0 | 45 | 42 |
| Depth and width of the dent, default brush | 0 | 4 by 19 | 4 by 19 |
| Glass left, default brush | 6 | 10 | 10 |

Eighty showers in eight minutes leave a level beach in low dunes, 10 rows above where it was to 4 below, with 7,794
of its 7,810 grains. A tick costs about what it did (4.1 ms before, 4.3 to 4.9 now, JS engine).

A small landing loses one grain about one time in five. That is ordinary sand sliding back into the dent and covering
another, as in any pour, which loses one grain in nine. Guarding it would change every pour in the game.
