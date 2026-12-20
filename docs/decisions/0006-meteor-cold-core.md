# 0006. A meteor in flight is a dark, cold rock

- **Date:** 2026-09-22
- **Decided by:** measurement and review
- **Status:** accepted

## Decision

A meteor in flight is a dark cold-blue rock with no hot nose and no glint; its heat lives on the glow layer.

## Context, measurements and what was dropped

Meteor: a **dark, cold rock inside a warm halo** — and every word of that is a measured
correction. It used to render cream-gold in flight, which put it a median of **53 redmean
from FIRE** across its whole state range (p10 48, p90 61 — never far apart, rather than
occasionally close), against a 45 floor. That is the worst kind of collision this roster
can have, because `meteor.impacts` rings the landing with fire and `meteor.trail` sheds
sparks as it falls: the one event that puts a meteor on screen also puts the two things it
looked like right beside it, and all three are among the ten shortest-lived interactions in
the game. A meteor shower read as a half-second orange smudge.

**The fix is a LUMINANCE, not a hue, and two brighter attempts failed first.** A
violet-white core landed the rock at `#debfdd` and **41 from Stardust**; an ice-white one
landed it **22 from Spark**, worse than the collision it was fixing, because a spark is
white-hot at birth. Fixing a pair by walking into its neighbour is not a fix. Sweeping
candidate cores through the renderer against the whole neighbourhood found the free space:
every other hot or cosmic material here is a light SOURCE and therefore bright, and nothing
in the roster is dark and cold. `#3c4377` measures **404 from fire, 184 from stardust and
196 from the night sky** where the warm rock cleared the 45 floor by 8. Treat the spark
figure with care: an isolated cell against bright sparks reported 160, and the honest
swept number — every position, variant, flight medium and mass geometry, against spark
energies down to 40 — is **78**. The first of those two is the kind of number that hid a
regression here; the gate uses the second. The heat stays on the GLOW layer (`#ff7a30`, untouched), so the
pair reads cool-body/hot-light, which nothing else does: fire is a warm body under a warm
glow, stardust a violet body under a violet one. It is also the honest reading — a meteor
is a rock, and the fire belongs to the air around it.

**There is no burn on the leading face, and the attempt at one is the cautionary tale.**
A 50% orange mix on any cell with meteor above it, as a hot nose on a falling mass, looked
right and REGRESSED the pair this whole treatment exists to protect. Measured by driving
the real engine — 220x140, seed 1107, `paint(110,10,4,Meteor,55)`, four ticks — the worst
meteor/spark pair in an ordinary painted shower went from **79 redmean before the cold core
to 29 with the nose**, under the 45 floor: the warm brown it produced landed on the
meteor's own decayed trail sparks. With the nose gone that pair measures **91**, better
than the warm rock it replaced. The rock is uniformly cold and the heat is the glow
layer's job, which was the design anyway.

**It also carries no glint in flight, and that is a harder rule than it sounds.** The
original gold twinkle (`hash % 11`) was left over from the warm rock; recolouring it to a
cold blue-white was WORSE, because it walked straight into the sky spark (`#7fb0ff`). A
spark can be gold, rose, mint, sky **or white-hot at birth**, so a bright glint of any hue
collides with one of them. The one dark, cold thing in a roster of light sources cannot
afford a twinkle — and does not need one, since its halo is on the glow layer.

**`airborne` mirrors the simulation's own movement test rather than guessing at it.**
`update_meteor` moves with `try_move(..., can_sink_through_gas = true)`, which accepts an
empty target **or Smoke or Steam** — so a rock descending through its own impact smoke is
still falling, while a plain `=== Empty` test called it landed and painted it with the hot
crust. A fourth term, meteor-below, is a deliberate addition rather than part of
`try_move`: such a cell cannot move, but it is part of a falling mass, and at the default
brush **only 18% of a painted meteor has empty space below it**. Without it the cold core
covered less than a fifth of what a player actually makes, and a default-brush stamp sat
**15 redmean from fire**. It now measures 392 at every radius.

**Every one of those three was found by adversarial review, not by the gate**, and the
gate is the part that had to change most. Its first version pinned the rock at ONE position
and ONE variant — so the hash-gated glint never fired — and swept spark energies starting
at 120, while `leave_meteor_trail` spawns at **energy 90**. It reported 148 while the swept
truth was 34. It now sweeps position, variant, what the rock is falling through, and
whether it is the interior or the leading face of a mass, against spark energies down to
40. The floor is **70, set from the swept worst case of 78** rather than from the number a
pinned fixture reported. A floor measured through a pinned fixture is a floor on the
fixture, not on the design.

One consequence of `airborne` covering gas and mass: the `else` branch of `meteorColor` is
now genuinely rare — a rock resting on something solid, which `update_meteor` converts to
stone or stardust on that same tick. An earlier version of this file called that branch
"very nearly dead code" while a plain `=== Empty` test was sending **82% of every painted
meteor** through it. That claim was wrong then and is only approximately right now.
