# 0029. Solids break the way solids break

- **Date:** 2026-10-31; walls 2026-12-10
- **Decided by:** the owner, from a moving side-by-side
- **Status:** accepted

## Decision

**Solids break the way solids break** (2026-10-31), from a moving side-by-side
(`.tmp/solids/solids.gif`) and `.tmp/solids/full-board.png`. `docs/VISUAL_PIPELINE.md` has the rules.
Stone is broken faces with cracks on about half their edges, wood upright grain round knots, ice a
pale rim deepening to blue with long fractures, sand a sunny and a shaded slope with quartz glints,
soil dark topsoil over paler earth with pebbles, a wall's block one tone, glass a sheen that jogs.

## Context, measurements and what was dropped

**Solids break the way solids break** (the owner's "realism but still pixel art", from a moving side-by-side, 2026-10-31). All of it is drawn in the cells the sim already makes, with no sim change. Stone, ice, wood and soil's pebbles come from 256x256 tiles in `rendering/solidFields.ts`, built once at load and looked up per cell, because those shapes run across many cells and a variant changes cell by cell. Building them takes about 24 ms on the Mac, once; a frame only reads them, and stone and wood got cheaper (8.2 to 6.5 ms, 7.4 to 5.1 ms on a board two-thirds full). Four things shaped this and should not be undone by accident. The tile is wider than the 220x140 board because a 64-cell tile showed four copies of every knot side by side. Shapes are dense enough that a 16x12 dab shows some, because a board-sized look left a small mound blank. Only half of a face's edges crack, because cracking all of them reads as crazy paving rather than one rock. Wood's grain is upright because sideways shares soil's axis, which `renderer:probe` scores as zero. Stone's body sits 8 levels under its old mean: sandstone meets it with no lit edge between them, both being Stone, so tone alone keeps them apart. A stone's pattern is keyed on position, so a falling stone slides through it for a moment; it was looked at in the film and accepted. Sand's glints swell and fade rather than switch, and the probe holds that. Ice had glints too, on its top edge, and they were deleted: the rim is already near white, so one moved a cell from 244 to 252 and nobody could see it. **Weather lies on a solid and does not fill it** (walls, 2026-12-10, from a before/after sheet). Beads, frost and stars are drawn cell by cell, so over masonry they turn it to static: stone redraws its cracks after the weather, and a wall its joints, whenever it is damp, frozen or cosmic. Of every face and joint pair on a wall, the joint was the visibly darker one in 0.82 wet, 0.68 frozen and 0.85 cosmic, and is in 0.97, 1.00 and 1.00; `renderer:probe` holds each, and frost had been whitening the bed joints outright. Scorch never hid them. A wet wall's dark drips sit along the bottom row of each block, where water gathers: scattered over the face they read as broken joints. The probe asks for drips on the bottom row and the beads too, and caps drips in mid-face: review found the joints and the cap alone passed a wall that had lost its whole wet look. In play the weather is a skin one to three cells deep, where joints went from 0.40 to 0.71, so the change shows most on a thin wall standing in water or ice.
