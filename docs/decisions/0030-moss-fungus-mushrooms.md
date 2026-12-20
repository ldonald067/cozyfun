# 0030. Moss, fungus and mushrooms

- **Date:** 2026-12-15 and 2026-12-16
- **Decided by:** the owner, from a filmed side-by-side
- **Status:** accepted

## Decision

**Moss, fungus and mushrooms** (2026-12-15), from a moving side-by-side (`.tmp/living/lapse.gif`)
and a mock of six mushrooms at game scale. Moss is drawn by depth with cushion crowns; the fungus
mat is mycelium; mushrooms are grown by the sim from six original designs after real species
(fly agaric, penny bun, inky cap, lilac parasol, chanterelle, a blue cone for a cosmic mat),
never copied from the reference sheet in `.tmp/mushrooms-ref/`, which is stock art never to ship
or commit. They count under `fungus.digests`, because fungus already has the six roles a toolbar
material may document. Rates, lifespan and the design per variant were first guesses the owner
accepted; tune them freely. `docs/VISUAL_PIPELINE.md` has the rule and the numbers.

## Context, measurements and what was dropped

Moss and fungus, realism pass (2026-12-16, the owner's pick from a filmed side-by-side). **Moss** is drawn by how deep a cell sits under more mat (`coverAbove`, up to three): the top row is a lit crown shaped into cushions along the column (`MOSS_CUSHION`, 3-6 cells wide, with a dark dip between), the row under it a shaded flank, and anything deeper the brown-green of dead moss underneath. **The fungus mat is mycelium**: a lit skin on its top row, in the colour of what it eats, over dark matter threaded with pale hyphae (`MYCELIUM`, 640 walkers in a 256-cell tile, about a fifth of the cells, as long sideways threads); spores fleck only the skin. The in-mat caps that came before it were replaced because a cap drawn inside a solid mat has no silhouette and the owner could not see one. **Mushrooms are sim cells**: a feeding mat pushes them up (`update_mushroom`, under `fungus.digests`), and `mushroomColor` draws each cell by its offset from the base out of `MUSHROOM_ART`, six original designs after real species (fly agaric, penny bun, inky cap, lilac parasol, chanterelle, blue cone for a cosmic mat). A cell whose base is gone is drawn rotting; a mushroom past `MUSHROOM_LIFE` browns, ramping up from nothing (the largest one-tick step is 3; it began at 20% on one tick until review, an 85-107 jump); a wet one darkens (107 from dry at the faintest design, where it once drew identical); scorched and frozen tint it. `renderer:probe` holds the art to the sim's `MUSHROOM_SHAPES` in both engines and measures 288 of 288 cells drawn in their design's colour, the faintest design 50 from its mat (floor 45, the lilac parasol) and 318 from the night.
Moss/Fungus/Wood, before the realism pass (the history below still explains the wood marks): leafy clusters, fungus cap/gill/spore role colors clustered on a half-resolution hash so the mat reads lumpier than a grain — moss and fungus were measurably the same fabric (luminance 176 +/- 31 against 169 +/- 31, cell-to-cell step 33 apiece) and with colour removed had no boundary between them at all. **The clustering is a nudge, not a solution, and the honest numbers are small**: on the current showcase the two mats sit at 17% against 14% of adjacent cell pairs repeating their neighbour, and mean steps of 27 against 32. Colour still carries this distinction (155 redmean apart) and the texture is a faint second channel. Pushing it further has been tried and made things worse — moving the cap/gill LATTICE to half resolution as well, so a 2x2 patch shares its role outright, dropped fungus to 13% against moss's 15%, because hard 2-cell bands step harder at their boundaries than speckle does and the per-cell palette pick underneath is the real grain. If this is ever worth another attempt, it starts at the palette lookup, not at the role marks. Also: oil/heat/cosmic contact cues, damp moonwater tint, char/damp contact cues, end-grain, and woodgrain lines.
