# 0031. Sculpted heads, species-true seeds, pollen tinted by its flower

- **Date:** 2026-12-17
- **Decided by:** the owner
- **Status:** accepted

## Decision

**Sculpted heads, species-true seeds, pollen tinted by its flower** (2026-12-17), the owner's
three picks from `.tmp/heads/heads.png` and `seeds-pollen.png` (today and options of each). Renderer
only. A head is lit as a dome from the top left in four tones of its own colour, its rim giving way
to petal on the lit side; light from straight above barely showed at play zoom (a median 28 on a
grown meadow, 45 sculpted), and a backlit look was dropped because pale rims are how a moonlit
head is drawn. The crown stays flat, being the cell that becomes the seed head. A seed is drawn as
the seed its variant will grow into, so a painted patch is a speckled mix; green only once fed.
Plain brown grains were offered and dropped: 70% of their cells matched sand or soil. Pollen takes
its flower's colour. `renderer:probe` holds all three, and the heads' older floors moved less than
their slack (species 74 to 68, a poppy's heart 131 to 122, moonlit pinks 36 to 37). Review caught
two seed faults, both fixed and probed: a dry seed lying on dry soil drew rooted and green, and a
patch's mean hid single grains of two species landing 14 apart. The showcase has a dry seed tray.

## Context, measurements and what was dropped

Seed: since 2026-12-17 drawn as the seed of the flower it will grow into (`SEED_LOOKS`: a sunflower's striped black, a poppy's slate, a daisy's buff, a bluebell's glossy blue-black), one grain a cell, lit on its top left; a painted patch is a mix, because each cell takes its species when painted. Green only once fed (wet, rooted or moonlit), then the sprout climbs as before; a dry seed lying on dry soil is not rooted and keeps its colour (review: touching soil alone used to green it, so seeds sown on a bed hid their species). A seam shades a grain only where it sits on another seed. `renderer:probe` holds a patch of one species' dry seed 60 from another's (76; one look for all, 13), a single grain 24 from another species' at the same cell, alone, on soil or in a pile (27; 0), a dry seed on dry soil 60 from the same seed watered there (85; 15), and a painted mound 45 from the nearest other loose material by mean (50, stone; the old green-flecked seed sat 48 from moss).
