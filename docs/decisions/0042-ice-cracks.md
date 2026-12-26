# 0042. A landing on ice cracks it, and splinters skate away

- **Date:** 2026-12-26
- **Decided by:** the owner, from three moving mocks and then two mixes of the first two, beside the game as it was
- **Status:** accepted; takes ice out of [0037](0037-landing-dust.md), as [0041](0041-sand-splash.md) took sand

## Decision

A sim rule in both engines. A rock that lands on ice sends a star of cracks racing out through it, and a beat later
the ice gives way along them: pieces hop out of the dent and off the surface, and skate away over the ice, slower and
slower, until they stop and are ice again. The cracks close in about eight seconds. The dent and the scattered bits
stay.

- **The ice is moved, not made or melted.** A strike on ice lights no fire. A rock used to melt what it touched and
  leave a puddle.
- **One star for a shower.** Rocks that land close together within a second share it, or they scribble the ice white.
- **Only ice is slick.** On anything else a splinter grates to a stop and melts to a drop, and over water it melts at
  once. One splinter in a garden or a pond would otherwise freeze it. A skating splinter freezes nothing either.
- **What stands on ice keeps it**, as with sand: wood, a wall or an old stone path. A pebble from the same shower does
  not.
- **A rock melts no ice on its way past.** It melted the sides of the dent, and the water quenched the next rock of
  the shower: one or two of five ever struck. Beside ice, on other ground, it still melts what it touches.
- **No drawn dust on ice.** There is none in it.

## Context, measurements and what was dropped

- **Splinters alone** (mock A) and **cracks alone** (mock B). The owner asked for a mix.
- **A spray of ice bursting up** (mock C). Not picked.
- **Both at the same moment** (mix 1). Not picked over the cracks first and the splinters after (mix 2).

| Median of 24 seeds | before | now | mix 2 |
|---|---|---|---|
| Splinters loose at once, small dab | 0 | 47 | 48 |
| the same, default brush | 0 | 119 | 113 |
| Farthest one from a small dab, in cells | 4 | 66 | 66 |
| Columns the surface is chipped over, small dab | 2 | 18 | 18 |
| Ice lost, small dab | 3 | 0 | 0 |

The build departs from the mock in three places the mock had wrong. A splinter that skates into a wall comes to rest;
it used to glint there for good. A buried one over a gap drops, or it leaves a hole under the surface. And the two
long cracks bend to stay in the ice: painted ice has a ragged top and is often thin, and on such a sheet they ran out
of it at once and the star was 17 cells instead of 65.

Eighty showers in eight minutes leave a level rink rough, 6 rows above where it was to 8 below, with 8,103 of its
8,140 cells (8,041 before). A tick costs about what it did (4.1 ms before, 4.3 now, JS engine).
