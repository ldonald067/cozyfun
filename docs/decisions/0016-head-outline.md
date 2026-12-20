# 0016. A head is outlined in its own colour

- **Date:** 2026-10-22; adjusted 2026-10-29
- **Decided by:** the owner, from the design canvas
- **Status:** accepted

## Decision

Open air touching a petal is drawn in a deep, violet-pushed shade of the plant's own colour. The other three depth candidates were not picked.

## Context, measurements and what was dropped

**A head is outlined in a deep shade of its own colour** (the owner's pick from four
candidates on the design canvas, 2026-10-22). The reference sheets the owner brought get
their depth from heads 12-16 pixels across, where each petal ramps through three or four
tones and a dark outline in the flower's own hue makes up a quarter to a half of the head.
Ours are seven cells across, about 23 px on a laptop and 12 on a phone, and a petal is ONE
cell, so a ramp inside a petal cannot exist. Measured on the 15 heads of a meadow grown from
painted soil, seeds and one watering, a head's darkest-to-lightest luminance spread was **85**
against about 210 on the sheet. The outline is the part of that depth that survives at our
size: open air touching a petal is drawn in the plant's dark colour pushed toward a deep
violet (a hue-shifted shadow, not grey) and a third of the way to the night, which takes the
spread to **133** and draws a head nine cells wide instead of seven. It lives in
`airColor`, read in the same neighbour pass as stardust's twinkle: 0.15 ms a frame on the
full board, against 0.42 ms for a loop of its own. Only petals are ringed, never a rooted
crown, so a bud and a seed head stay one cell on a stalk, and the ring follows the petal's
weather (frosted, silvered by moonlight, gone into the dark when charred). Every petal colour,
and so every flower gate above, is untouched. `renderer:probe` gate 13 holds the ring at least
110 from the night (120 swept), 40 darker than its head's mean petal (46), and absent round a
bud and a seed head. On the painted night (2026-10-29) that floor is held against the wash's
brightest and most violet cells as well as its darkest: there the violet push sank the
bluebell's, poppy's and cosmos's rings into the sky (75 from the violet wash). So a ring gives
back only as much of its push as keeps it 120 from the sky behind it (`RING_FROM_SKY`); on the
deep night every ring is the one picked, and a pale or golden head never gives any back, since
the push is what holds its ring darker than its petals (unpushed, a wet sunflower's ring came
within 3 of its head). The owner picked this over rings the sky shows through, from
`.tmp/nightsky/outline-options.png`. Swept over every tone the wash takes: 120 from the
night, 42 darker than the head.
The comparison is with the head's mean, not the petal it touches: a
poppy's blotch and a sunflower's disc reach the rim and are darker than the ring, as a mark
should be. Three other candidates were drawn and not picked: lighting each head from above
(spread 118, hard to see at play size, and the daisy's white undersides go grey), a deep rim
INSIDE the head round a lighter body, the sheet's own layering (75: against the night the rim
reads as missing petals), and petals split three by three inside the cell (127 and fourteen
tones up close, but a third of a cell is half a pixel on a phone, and lavender and bluebell
turn to dots). The outline alone shipped.
