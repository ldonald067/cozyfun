# 0013. Poured oil rests as a sheet, and shows on soil

- **Date:** 2026-10-21 and 2026-10-22
- **Decided by:** the owner
- **Status:** accepted

## Decision

**Oil** (2026-10-21/22): poured oil keeps every cell and rests as a still sheet one cell
deep; only a spring's oil fades, so a spring holds a low, speckled mound of about 7% of the
board. Thinning every moving oil cell was approved first and withdrawn: it emptied open
slicks within 30 s. A thin slick on soil shows a petrol film.

## Context, measurements and what was dropped

**A slick lying one cell deep on soil shows a petrol film** (the owner's pick from three
candidates, 2026-10-22). Poured oil rests as a sheet one cell deep since 2026-10-21, so
every cell of a sheet is both the slick's top and its bottom edge: it took the bottom shadow,
and over soil the smother darkening too. In real pours **491 of 696 sheet cells sat within 45
redmean of the soil under them** (median 43). The slick that smothers a garden was the one
slick nobody could find, and smothering is an absence — seeds that never come up — so an
unseen cause reads as a broken garden. A cell that is both the surface and lying on soil or
char now takes a blue-green film (after the life tint, before frost and the sheen): 0 of 696,
median 171. A deeper pool on soil looks as it did, since its surface does not touch the ground.
The film was picked at a 0.45 mix and is 0.55 after review, the same teal a little brighter at
play size, because at 0.45 a slick on cosmic soil sat at 35. The showcase carries the state: a
one-deep slick on a dry soil bed, right of the two rocks, with bare soil at both ends.

Three cheaper versions were measured and dropped, and are worth not redoing. Lifting the
sheet's brightness on any solid floor walked it into moss and stone (moss 2 → 41 of 116
cells under 45). Dropping only the smother darkening on bare soil moved the median to 63 and
changed nothing visible at play zoom: a one-deep sheet the colour of the ground cannot be
tinted into view. And applying a film or silver glints to EVERY slick put the glints on a pale
wall's mortar (0 → 48 of 696 under 45) and the film on stone's grey (51 → 159), which is why
the film stays on the two grounds it separates. Nothing else lying on soil comes near it
(p10 over every pair: moss 80, seed 85, water 98), and a sheened slick on soil still reads
apart from a plain one at worst 108 — the sheen gate never puts soil under a slick, so that
was checked separately. `renderer:probe` gate 12 judges every sheet cell against the nearest
colour anywhere in the bed, swept over ground energy and flags, variant, energy, frost and
time, in three tiers: **ordinary soil, dry to wet, 87** (8 before, floor 75); **char's ash 65**
(22 before, floor 55); and **soil in every state the sim gives it, 29** (6 before, floor 25).
That last tier is the honest limit. Frozen and cosmic soil carry their own tints toward ice and
starlight, and a FROZEN slick on frozen wet soil is the worst case: oil's frost tint comes after
the film and washes it toward the same rime the soil wears. Both cells are drawn as frost, which
is what they are, so the film does not override frost to win the pair. Review caught that the
first version of the gate swept neither frozen nor cosmic ground.
