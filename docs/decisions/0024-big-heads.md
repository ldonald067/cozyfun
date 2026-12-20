# 0024. Big heads, and weather strengthened on them

- **Date:** 2026-10-29
- **Decided by:** the owner
- **Status:** accepted

## Decision

**Big heads in two waves** (2026-10-29), from a close-up of our own eight designs against the
old heads (`.tmp/bighead/tweak-sheet.png`) and a filmstrip of a watered bed
(`.tmp/bighead/bighead-sheet.png`). Heads are up to 13 cells across and 11 tall, crown at the
bottom; `HEAD_ART` in `rendering/shapeLanguage.ts` draws each as a grid of tones and the sim
grows the same cells (`renderer:probe` holds them together). Cornflower, poppy and cosmos were
redrawn after measuring outline overlap (worst pair 0.77, now 0.71) and the poppy's black
heart sinking into the sky; the bluebell's arch is rounded two cells so it bends over.
Neighbours take turns (`HEAD_REACH_X` 12, `HEAD_REACH_Y` 10): a bud waits with its whole
budget and no pollen while a head is open within reach, and its arc starts when it opens. A
watered bed holds 10-14 big heads at once in each of two waves, about seven minutes in all,
with about twice the flower on screen. Budget: `BLOOM_ENERGY` 250, `PETAL_COST` 1,
`CROWN_RESERVE` 40, or the sunflower stalls (90 of 110 at a reserve of 100).
**Weather on big heads strengthened, not the floors moved** (2026-10-29, from
`.tmp/bighead/states-sheet.png` and `-2.png`): bluer frost tinting further in, char that
browns the whole head behind its ember line, moonlight weighted toward pale petals, and a
dew pattern that cannot miss a head. One floor was re-set on the owner's word: a head's
outline darker than the head, 40 to 28, because big heads draw their own dark rim and the
ring cannot go darker without sinking into the night.
