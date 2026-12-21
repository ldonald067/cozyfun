# 0027. Heat is one scale

- **Date:** 2026-10-30
- **Decided by:** the owner, from a moving side-by-side
- **Status:** accepted

## Decision

**Heat is one scale** (2026-10-30), from a moving side-by-side (`.tmp/heat2/heat-tuned.gif`).
`docs/VISUAL_PIPELINE.md` has the rules. Lava is mostly dark skin with heat breaking through: bright
all over read as a heater and as fire. A log keeps the glowing cracks picked on 2026-10-28.

## Context, measurements and what was dropped

**Heat is one scale** (`heatColor` in `shapeLanguage.ts`, the owner's "a mix of realism but still pixel art", 2026-10-30). Colour is temperature, as in life: black-red, deep red, orange, yellow, white. Fire, lava and embers all read off the same ramp, which makes them one family, and each keeps what makes it itself. **Fire** is hottest inside and coolest at its tips, read from the fire above a cell, and its licks run up the flame where the old tongues slid sideways; the white-hot fleck, the wet tint and the firework sheen are as they were. **Lava** was a per-cell speckle that read as confetti and never moved. It is now a calm body that churns over seconds, with hot veins that shift, a crust two rows deep of dark plates of uneven width, and cracks showing the heat underneath. Its body, veins and the crust's cracks dim as it cools (the plates are already near black, and cooling them too would move them 24 redmean, below what shows): lava starts near energy 230 and reaches stone in about 100 s, so this is seen in play. Veins and cracks cross-fade as they move, because a hard threshold and one shared plate clock made them flash on in a single frame (272 redmean between frames 16 ms apart; 33 now). The first version was bright all over and read as an electric heater and as fire; the rule is mostly dark skin with heat breaking through. Plates of even width read as a comb. **Embers** breathe, a slow wave of heat crossing the bed, and the char stays in the mix so a burning log keeps the glowing cracks along its grain at full heat. **Smoke** starts dense and sooty and pales as it ages, **steam** starts white and only thins, a soft billow rolls through both in place of a fixed speckle, and thin vapour fades into the wash behind it, not into a flat dark. Smoke rising from a fire is still a dotted column: the sim emits it a cell at a time, and shading cannot make a plume of cells that are not there. Fire's palette in `materials.ts` no longer colours fire on the board; it still sets the tray swatch and the contrast gate. Cost on a board of lava, smoke and fire: 8.5 to 7.2 ms a frame in Node, cheaper than what it replaced.
