# 0005. Soil lies in beds; stone stays unstructured

- **Date:** 2026-09-22
- **Decided by:** measurement and review
- **Status:** accepted

## Decision

Soil lies in horizontal beds instead of taking diagonal stripes from `variant_for`, which is not made a real hash. Plain stone keeps no structure; sandstone is drawn in strata.

## Context, measurements and what was dropped

Soil: horizontal **beds**, plus roots, organic pockets, damp contact, and occasional
moss/moonwater-adjacent green. The bedding is a measured correction, and the bug it fixes
was never in this file at all.

Soil used to lie on the DIAGONAL, and nobody chose that. `variant_for` in the sim reads
like a hash and is a **linear form** — `(x*73856093 + y*19349663 + kind*83492791 + rng) % 8`
— and a linear form taken mod 8 is constant along a diagonal. `materialColor` picks
`palette[variant % length]`, so **every material with a multi-entry palette gets diagonal
stripes for free**, wanted or not. Measured through the renderer, the step across soil's
stripes was 98 redmean and along them 32: a **3.06x** anisotropy, stronger structure than
Wall's actual brickwork at 1.63x. Substituting the variant source proves the cause — with a
genuinely random variant the same field measures 1.03, flat.

That mattered because WOOD got the identical treatment, **2.69x on the same axis**, out of
four browns overlapping soil's four browns. The two softest substrates were one fabric in
two shades, and they are the pair the game puts together most often: a wooden trough
holding a soil bed read as a single brown mass at play zoom, its bottom rail invisible
against the bed. They are also the closest pair in the group by colour — **p10 29 redmean,
under the 45 floor** — so nothing separated them at all.

**The fix is deliberately not to make `variant_for` a real hash.** That is a simulation
change parity would have to carry, it moves every material at once, and it would leave soil
and wood BOTH as flat per-cell noise — separating them by deleting the only texture either
one has. Soil beds horizontally instead, which is what sediment does. Wood kept its diagonal
until the solids batch (2026-10-31), which gave it upright grain, so the two fabrics are further
apart than a diagonal left them. Soil measures **1.14x along the horizontal**
at the 220x140 play grid, and `npm run renderer:probe` gates the pair.

**That 1.14 was first written down as 1.21, and the gate first asserted a floor the real
grid could not clear** — both because the measurement was taken on boards smaller than
anything a player paints. Soil's bedding repeats every eight rows, so a short fixture sees
under two cycles and overstates the anisotropy: 26x14 reports 1.34, 40x24 1.18, 56x32 1.16,
and it converges to 1.14 by 72x40, which is what 220x140 also reports. The gate had been
scoring 134 on the shared 26x14 probe board against a floor of 115 — apparent headroom of
17% covering a play-grid value of **114, below its own floor**. It now measures on 72x40,
the smallest board where the number has converged, with the floor set to 105 from that.
The design was never wrong; only the confidence was. A floor measured on a convenient
board is a floor on the board.

The four bed colours are **derived from the material's own palette, never copied**. They
were hand-copied once, which quietly made soil two sources of truth: `soilColor` no longer
reads the variant-picked `color` at all, so editing `materials.ts` would have moved what
`material:contrast` measures without moving a single pixel on screen — verified, the
sampled cell stayed put under a cyan palette. Reading the palette keeps the contrast gate
honest about the thing actually drawn.

The trade is real and mixed rather than free: `soil.breathes` rises 282 -> **342** and
`soil.reborn` 151 -> **183**, while `soil.falls` drops 142 -> **122** and `soil.feeds`
207 -> 192. Everything stays 4-14x clear of the audit's 24 floor (`soil.roots` is the lowest at 93).

**Stone is the one substrate with no structure at all** and that is a known, unfixed gap
rather than an oversight: it measures 1.08x, isotropic per-cell noise, while this file
claims "chunky block shading, facet shifts, dark crack marks". It causes no confusion —
stone is far from everything in colour and Wall's horizontal courses separate that pair —
so it is an identity problem, not a legibility one. If it is ever taken on, start at the
palette lookup rather than the mark layer, for the reason recorded under Moss/Fungus/Wood.

That gap now has half an answer with a reason behind it. Stone has two ORIGINS — cooled
from lava, or compacted from a flooded sand bed between sessions — and the second carries
`CELL_FLAG.Bedded` and is drawn in strata at 5.65x. So a granular rock and a layered rock
now tell you how each one was made. Lava rock itself is unchanged, and still 1.08x.
