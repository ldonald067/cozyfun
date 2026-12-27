# 0043. A landing in a pond throws up a crown of water, and then a jet

- **Date:** 2026-12-26
- **Decided by:** the owner, from three moving mocks and then two mixes of the first two, beside the game as it was
- **Status:** accepted

## Decision

A sim rule in both engines. A rock that lands in a pond throws the water up in a crown, sheets of it leaning out to
each side and breaking into drops at the edge. As the crown comes down, a jet rises out of the middle, half as
high again, and a low ring runs out over the pond to the banks. Then the pond lies flat again.

- **The water is moved, not made.** Every cell in the air was dug out of the pond, and trades places with air on its
  way. Nothing rolls dice for it: the splash is the same shape each time, and what it meets is what varies.
- **One splash for a shower, and a bigger one.** Rocks that land close together within two seconds share it. Eight or
  more coming down together make it a third taller.
- **Only a pond splashes:** two deep and five across. A trickle, a puddle one deep and a narrow cup take a rock as they
  always did.
- **Thrown water is left alone.** It does not boil on a spark or a hot rock, take up ink, or mist, and nothing that
  moves overwrites it. Only the first rock of a shower hisses. Steam hid the splash otherwise. Lava and fire still take
  it as they take any water.
- **The pond is no emptier for it.** See below.
- **The splash is not saved.** A board loaded in the middle of one lets the water in the air fall.
- **It goes through nothing solid.** Under a lid or a beam it is held down, and it comes down on what it meets.
- **It keeps its colour.** A violet pond throws violet water, and the jet brings up some of the ink.

## Context, measurements and what was dropped

- **The crown alone** (mock A) and **the tall jet alone** (mock B). The owner asked for a mix.
- **One big wave** (mock C). Not picked.
- **The jet through the crown, both at once** (mix 1). Not picked over the crown first and the jet after (mix 2).

| Median of 16 seeds | before | now | mix 2 |
|---|---|---|---|
| Water in the air at once, small dab | 0 | 118 | 111 |
| the same, default brush | 0 | 155 | 138 |
| Highest above the pond, small dab, in cells | 0 | 37 | 34 |
| the same, default brush | 0 | 51 | 47 |

**Water lost** in the two minutes after one landing, in a garden pond of 2,250 cells between soil banks, the average of
32 seeds: 85 cells before and 16 now for a small dab, 104 and 28 for the default brush.

The first build lost more than before, up to 313, and none of it in the air. Moving water throws mist, and three things
kept the surface moving long after: dust buried in the hole faded into gaps under the surface, water lay about in bumps
that could only shuffle to and fro, and the pockets in a mossy bank ran dry and went on leaking. So while a splash
lasts the pond throws no mist, dust floats up, and from five seconds in the surface finds its level (`find_level`). That
last is why a landing now costs a pond less than it did.

**With a wellspring on the board none of that is done.** A spring fills its pond again by itself, and mist is the only
sink it has. Kept from misting, one under a rock every five seconds had 9,900 cells of water on the board after seven
minutes, a third of it, and was still rising; without, 1,700, against 1,900 before the splash existed.

The build departs from the mock in one place. A straggler of the shower that came down ten or twelve columns off threw
a second crown through the first, one shower in four, so a big splash is shared more widely than a small one.
