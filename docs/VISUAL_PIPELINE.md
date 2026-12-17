# Visual Pipeline

The sandbox renders as a grid of cells, but the grid does not need to look flat. Neighbor-aware color rules make materials recognizable by texture and silhouette, with facets, puffs, heat seams, liquid surfaces, and subtle local light layered on the same renderer boundary.

## Layers

- Wash canvas: the painted night behind the board (`rendering/nightWash.ts`, the owner's B2, 2026-10-29), a still watercolour of deep blue, indigo and violet with dried tide lines and paper grain, painted at 4 px a cell with at least 16 cells of sky past each edge, and more when the frame leaves a wider margin (`washMarginFor`), so a snapped board's margin is sky too. Postcard, clip and visual QA draw the board's part of it under the base. Harnesses measure air against `washAt(x, y)`, the same pixels averaged per cell.
- Base canvas: crisp pixel data for the simulation, always one pixel a cell (220x140), which every export, capture and audit reads. Open air is transparent in it; a lit or outlined air cell (ember sparks, a meteor's halo, stardust's twinkle, a head's outline) is a colour laid over the wash at an opacity.
- Display canvas: what is shown instead of the base under the "smooth" fit — the base blown up nearest-neighbour to the next whole multiple, which the browser scales down to fill the tray. Where the board sits, and which of the two is shown, is `rendering/pixelFit.ts`: every cell must reach the screen at one size, and `npm run pixels:even` measures that on screen. Below 2x, where it keeps at least 90% of the board, the base is shown instead at a whole number of device pixels a cell, centred ("snap"); everywhere else the fit smooths.
- Glow canvas: blurred additive-feeling light for fire, lava, ember, steam, stardust, meteor, moonwater, pollen, flowers, cosmic moss, and firework sparks. Four materials reach it only in a particular state — an attuned wellspring, a lit rocket grain, glass while the vitrify flash is still cooling (`age < 70`), and constellation-etched stone — so `hasGlow` is a predicate over `(kind, flags, energy, age)`, not a set membership test.
- Motes canvas: full-screen room dust, separate from the simulation.

Steam is deliberately the dimmest thing on the glow layer. It is lit *by* sources rather than being one, and an earlier shared floor had a kettle out-glowing the fire boiling it.

## Cell Rendering

Each frame, `renderer.ts` asks `materialColor.ts` for a color per cell. That color is built in three stages:

1. Palette lookup from `materials.ts`.
2. Broad animation and state treatment, such as fire pulse, water shimmer, smoke fade, or seed sprout tint.
3. Shape-language treatment in `shapeLanguage.ts`, such as ice facets or stone cracks.

## Shape Language

Shape language is intentionally procedural:

- Sand: grain speckles, warmer exposed surfaces, a sunny and a shaded slope, quartz glints on the dry surface, and damp/heat contact tint.
- Soil: horizontal **beds**, plus roots, organic pockets, damp contact, and occasional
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
- Seed: since 2026-12-17 drawn as the seed of the flower it will grow into (`SEED_LOOKS`: a sunflower's striped black, a poppy's slate, a daisy's buff, a bluebell's glossy blue-black), one grain a cell, lit on its top left; a painted patch is a mix, because each cell takes its species when painted. Green only once fed (wet, rooted or moonlit), then the sprout climbs as before; a dry seed lying on dry soil is not rooted and keeps its colour (review: touching soil alone used to green it, so seeds sown on a bed hid their species). A seam shades a grain only where it sits on another seed. `renderer:probe` holds a patch of one species' dry seed 60 from another's (76; one look for all, 13), a single grain 24 from another species' at the same cell, alone, on soil or in a pile (27; 0), a dry seed on dry soil 60 from the same seed watered there (85; 15), and a painted mound 45 from the nearest other loose material by mean (50, stone; the old green-flecked seed sat 48 from moss).
- Ice: pale at a thin rim and bluer through a thick block, long white fracture planes, and trapped bubbles.
- Wall: brick-like structure with one tone to a block, mortar lines, lit exposed edges, chips, and heat/wet/plant staining.
- Stone: broken faces, each a plane tilted to the light, cracks that run and show through weather, damp edge staining, lichen flecks, and warm heat contact. **Sandstone** — stone carrying `CELL_FLAG.Bedded`, laid down as sediment rather than cooled from lava — is drawn in two-row strata with a dark bedding plane between layers, a pale grey-buff, and none of the igneous block and crack structure. See the slow world below for where it comes from and `SANDSTONE_BEDS` in `shapeLanguage.ts` for why every colour in it is where it is.
- Smoke/Steam: edge-softened puff clusters with age fade, plus distinct dry soot cues for smoke and wet condensation/frost cues for steam. A solid body of steam draws as a soft white cloud; a lone cell draws as a speck. **Until 2026-10-23 steam did not form bodies, and no renderer change could fix that — this was tried and reverted.** Steam is emitted ONE CELL AT A TIME (a vent here, a vent there) and rises immediately, so it never gathers into a body the way smoke off a burning log does: measured on the same `update_gas` code, **26% of steam cells touch another steam cell against smoke's 75%**, and the neighbour histogram is blunter still — **74% of steam cells have ZERO cardinal neighbours**, 9% have two or more. Pouring water on lava therefore reads as a one-cell-wide vertical dotted thread rather than as vapour. The attempted fix was to thin a cell by how gathered it is, so a stray speck became a wisp while a real plume stayed solid. It worked as designed and still did not earn its place: an isolated cell went from 285 redmean off the night to 198, the airborne cells in a real pour dropped 38%, and at native resolution the before and after are all but indistinguishable — while six documented interactions lost 25-30% of their contrast (`water.boils` 395 → 275, `soil.breathes` 282 → 158). **A one-cell-wide dotted line stays a dotted line however it is shaded**; you cannot paint a plume out of cells that are not there. So the sim makes the cells now. **Hot steam billows** (`billow` in the sim, the owner's pick from a filmstrip of two, 2026-10-23): the first time a hot wisp meets open air it puffs into the empty cells of a diamond around it (`PUFF_SHAPE`, up to 12), marked as puffs, which fade in about 3 s (`PUFF_ENERGY`), never turn back into water or ice, and wet nothing: review made water from a puff by heating a wall it had wetted, which vents as ordinary steam. A puff goes only where air joins it to the wisp or an earlier puff, so none appears through a wall. A puff that meets ice is gone at once: puffs crowding an ice face kept wisps from reaching it, and steam frosting the audit's small ice dab fell from 32 seeds of 32 to 29. It is 31 now, with a median of 8 frost cells either way; the one miss frosts 3 against a floor of 4. Mist never billows, and a wisp billows once. In a flame-held kettle, steam with no steam beside it went from 82% to 24% and steam in bodies of four or more from 0% to 65%; over a doused burning log the biggest cloud is about 120 cells, where it was 9, helped by a hot ember now hissing on 1 roll in 2 instead of 1 in 6. It is a choice about vapour volume and it was measured as one, on the 220x140 board at the default brush: water poured on a lava pool peaks at 0.51-0.67% of the board (0.20-0.23% before), a doused bonfire at 0.68-0.99% (0.13-0.18%), past the 0.8% the lava pour once set on 2 seeds of 4, and a flame held to a pond at 0.17-0.25% (0.06-0.10%). Water on lava still looks much as it did, because the lava crusts under the first water and little steam reaches the air.

  Five other shapes were measured and dropped, and are worth not redoing. A plus of four is invisible at play size. Slowing hot steam, a swaying breeze, and a core shedding a dimmer halo all drew stripes or dashes, because gas here rises in lockstep. Puffs born at a faded age read as dim stripes beside bright wisps, which is why a puff is born as bright as its wisp and expires on energy instead. And a first version puffed from the cell a bubble had just swapped a wisp out of, without marking the wisp: steam riding a hot pond's surface puffed every tick and sprayed lines of puffs to the walls, which looked like billowing clouds and was a bug.
- Water/Moonwater: connected surface highlights, lower shadow, heat-contact brightness, ordinary water earth/oil/life contact ripples, and moonwater hard-surface/oil/life shimmer.
- **Water moves as a body** (`waterCurrent` in `shapeLanguage.ts`, the owner's pick "currents", 2026-10-30, over a painted wash and today's look, from a moving mock). The per-cell speckle is calmed toward a tone set by depth, because over the palette's speckle the first bands were not visible at all: neighbouring body cells step 77 redmean on the old look and 34 now, and bands read only below about 55. Slanted bands then drift sideways through the body, wavering so they read as a current and not as stripes on glass, glints travel along the surface, and foam marks where water lands. **Depth and falling water are modelled on real water, the owner's word after seeing the first build (2026-10-30).** Depth is absorption: each channel decays exponentially toward deep blue over 20 cells, red fastest (0.22), then green (0.13), then blue (0.07), so a pond is pale and a little teal at the top, falls fast, and flattens toward navy, with the calm stronger with depth (0.6 to 0.9) or the bright palette holds the deep end up, and the current dimming with depth without leaving it. Luminance runs 113 near the surface, 81 at 11 cells and 60 at 23, and the deepest water stays 167 from the night, 165 from oil and 134 from stone. Falling water has a strand pattern running through the square root of the distance fallen, so strands leave the lip short and slow, then stretch and quicken (1.59 times as many a row high on a thread as low on it), and the stream takes on air, going whiter over its first 20 cells of fall. The distance is followed up the thread because a thread wanders a column either way as it falls, and bridges up to three empty rows because about four rows in ten of a thread are empty at any moment; a walk straight up, stopping at a gap, left a stream only 1 luminance whiter in its lower half, where the close-ups had looked fine. It has no upper limit: at a limit every cell below shares one strand position and a tall stream flashes. Depth is distance to air, up or down: counted only upward, a fifth of the water falling from a held big brush drew as dark as the floor of a pond, measured on real pours after review found it on a hand-built clump. Now a falling mass is pale at both ends and only its core darkens, as a thick body of water does; 1.5% of a held radius-12 brush's airborne water is that dark, on a mass that is thick enough to earn it. The count also stops at open air within two cells of the column, sampled every fourth row, because otherwise the middle of a clump in a stream counted up to the pool the stream left and drew navy, and a stream standing on a pond drew a dark stripe through it. The tone table is rounded to integers: fractional colours slowed every `mixRgb` in the renderer, not only water's, by about 2 ms a frame. It is all drawn from neighbours and the clock, so a still pond keeps drifting; the sim is untouched. The layer sits under the heat, earth, plant and oil tints so every cue stays on top, and hot water (energy over 120) and sooty water skip it, because the calm would wash out their bubbles and murk. Three rules exist because of what still water would otherwise do: a one-wide thread needs water above it, foam needs a thread two cells tall or a drop in the air, since a one-cell bump is common on a settled surface and foamed for ever without that (18 cells on the probe's pond; the rule makes it 0), and a thread needs open air beside it, or the neck of a sealed bottle showed dashes and foam for ever (9 cells, found in review). So a one-wide stream walled on both sides draws as still water. **A broad pour is not traced.** On the default brush (radius 4, density 55) about 27% of airborne cells take the streak; the rest are clumps that take bands or glints. It was looked at and left: it falls broken up and reads as tumbling water, and tracing it would need a search along every row of every water cell. The mock the owner picked from tested for a material that does not exist, so its streaks never drew; `renderer:probe` now plays a painted pour on the real engine and judges by pixels. Cost: 9.3 to 12.5 ms a frame in Node on a board two-thirds deep water, the worst realistic case. Not timed on a phone.
- **Moonwater has water's depth in its own hue** (`moonwaterCurrent`, the same pick). The same absorption runs toward indigo, keeping red longer than water and losing green first, so a deep pool goes violet where a pond goes navy (108 redmean from deep water, 244 from the night). Depth counts water above it as one body, as `sameLiquid` does; plain water still counts only water, so water is untouched. Its bands run slower than water's (380 ms a step against 220) and the other way, so the two read apart in one pool. In the air and on the surface it keeps its crescents, and the pulse, sparkles and life and oil tints all stay on top. Cost: 7.7 to 11.3 ms in Node on a board two-thirds moonwater, the same range as water.
- **Heat is one scale** (`heatColor` in `shapeLanguage.ts`, the owner's "a mix of realism but still pixel art", 2026-10-30). Colour is temperature, as in life: black-red, deep red, orange, yellow, white. Fire, lava and embers all read off the same ramp, which makes them one family, and each keeps what makes it itself. **Fire** is hottest inside and coolest at its tips, read from the fire above a cell, and its licks run up the flame where the old tongues slid sideways; the white-hot fleck, the wet tint and the firework sheen are as they were. **Lava** was a per-cell speckle that read as confetti and never moved. It is now a calm body that churns over seconds, with hot veins that shift, a crust two rows deep of dark plates of uneven width, and cracks showing the heat underneath. All of it dims as it cools, crust included: lava starts near energy 230 and reaches stone in about 100 s, so this is seen in play. Veins and cracks cross-fade as they move, because a hard threshold and one shared plate clock made them flash on in a single frame (272 redmean between frames 16 ms apart; 33 now). The first version was bright all over and read as an electric heater and as fire; the rule is mostly dark skin with heat breaking through. Plates of even width read as a comb. **Embers** breathe, a slow wave of heat crossing the bed, and the char stays in the mix so a burning log keeps the glowing cracks along its grain at full heat. **Smoke** starts dense and sooty and pales as it ages, **steam** starts white and only thins, a soft billow rolls through both in place of a fixed speckle, and thin vapour fades into the wash behind it, not into a flat dark. Smoke rising from a fire is still a dotted column: the sim emits it a cell at a time, and shading cannot make a plume of cells that are not there. Fire's palette in `materials.ts` no longer colours fire on the board; it still sets the tray swatch and the contrast gate. Cost on a board of lava, smoke and fire: 8.5 to 7.2 ms a frame in Node, cheaper than what it replaced.
- Oil: a dark slick with a faint green-violet band on its top face. A **sheened** slick (stardust's cosmic flag) is drawn in two-cell rainbow bands over every cell, drifting slowly, with glints. It was strengthened after the owner saw a filmstrip (2026-10-15). On an open pond it measured 155 redmean from plain oil at the least (289 median), and **that number did not survive review**: the heat, life and frost contact tints were applied after the sheen and washed it out, to 134 against moss and **30** with frost and a flame beside it. The sheen is now the LAST thing oil gets, and `renderer:probe` sweeps every neighbour a slick can have (air, oil, water, moss, seed, wall, fire, on three sides), frost, variant, energy and time: worst **95**, floor 85. A sheened slick's flame is mixed 0.7 toward the firework hues after the white-hot fleck (before it, one flame cell in 17 never showed a colour); a quarter of the time a cell sits on the gold hue, fire's own colour, so the gate scores each cell's best phase: worst **188**, floor 170. The showcase's oil basin carries a sheened half beside a plain one, walled apart because the sheen spreads.
- **Solids break the way solids break** (the owner's "realism but still pixel art", from a moving side-by-side, 2026-10-31). All of it is drawn in the cells the sim already makes, with no sim change. Stone, ice, wood and soil's pebbles come from 256x256 tiles in `rendering/solidFields.ts`, built once at load and looked up per cell, because those shapes run across many cells and a variant changes cell by cell. Building them takes about 24 ms on the Mac, once; a frame only reads them, and stone and wood got cheaper (8.2 to 6.5 ms, 7.4 to 5.1 ms on a board two-thirds full). Four things shaped this and should not be undone by accident. The tile is wider than the 220x140 board because a 64-cell tile showed four copies of every knot side by side. Shapes are dense enough that a 16x12 dab shows some, because a board-sized look left a small mound blank. Only half of a face's edges crack, because cracking all of them reads as crazy paving rather than one rock. Wood's grain is upright because sideways shares soil's axis, which `renderer:probe` scores as zero. Stone's body sits 8 levels under its old mean: sandstone meets it with no lit edge between them, both being Stone, so tone alone keeps them apart. A stone's pattern is keyed on position, so a falling stone slides through it for a moment; it was looked at in the film and accepted. Sand's glints swell and fade rather than switch, and the probe holds that. Ice had glints too, on its top edge, and they were deleted: the rim is already near white, so one moved a cell from 244 to 252 and nobody could see it. **Weather lies on a solid and does not fill it** (walls, 2026-12-10, from a before/after sheet). Beads, frost and stars are drawn cell by cell, so over masonry they turn it to static: stone redraws its cracks after the weather, and a wall its joints, whenever it is damp, frozen or cosmic. Of every face and joint pair on a wall, the joint was the visibly darker one in 0.82 wet, 0.68 frozen and 0.85 cosmic, and is in 0.97, 1.00 and 1.00; `renderer:probe` holds each, and frost had been whitening the bed joints outright. Scorch never hid them. A wet wall's dark drips sit along the bottom row of each block, where water gathers: scattered over the face they read as broken joints. The probe asks for drips on the bottom row and the beads too, and caps drips in mid-face: review found the joints and the cap alone passed a wall that had lost its whole wet look. In play the weather is a skin one to three cells deep, where joints went from 0.40 to 0.71, so the change shows most on a thin wall standing in water or ice.
- **Oil's colour follows its thickness** (the owner's "realism but still pixel art", from a moving side-by-side, 2026-10-30). A slick of one or two cells shows the interference order, gold through rose, violet and blue to green, at 0.62 (`OIL_FILM`, `oilFilm`): long lazy swirls from two sine waves drifting against each other, so the colours slide and fold rather than scroll, about 1.4% of frames changing a cell. A pool is too thick to split the light, so its top keeps the same film at 0.3, and under the skin it runs amber, then near-black (`OIL_BODY`), where light stops getting in. Thickness is oil cells down the column from a surface cell, so a hump on a pool reads as the pool under it. Dark ground takes none of this: gold and rose sit too close to soil's browns (the probe's slick-on-soil floors fell to 24 and 53), so the teal petrol film stays there alone. Heat takes none either. The cosmic sheen is still the last thing oil gets. Cost: 6.8 to 7.0 ms in Node on a board two-thirds oil.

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
- Stardust: bright twinkles, nearby star glints, and a brighter violet treatment near moonwater.
- Fire/Lava: heat cores, exposed flame tips, cooling crust, glowing seams, and ember-dark edges.
- Meteor: a **dark, cold rock inside a warm halo** — and every word of that is a measured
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

- Moss and fungus, realism pass (2026-12-16, the owner's pick from a filmed side-by-side). **Moss** is drawn by how deep a cell sits under more mat (`coverAbove`, up to three): the top row is a lit crown shaped into cushions along the column (`MOSS_CUSHION`, 3-6 cells wide, with a dark dip between), the row under it a shaded flank, and anything deeper the brown-green of dead moss underneath. **The fungus mat is mycelium**: a lit skin on its top row, in the colour of what it eats, over dark matter threaded with pale hyphae (`MYCELIUM`, 640 walkers in a 256-cell tile, about a fifth of the cells, as long sideways threads); spores fleck only the skin. The in-mat caps that came before it were replaced because a cap drawn inside a solid mat has no silhouette and the owner could not see one. **Mushrooms are sim cells**: a feeding mat pushes them up (`update_mushroom`, under `fungus.digests`), and `mushroomColor` draws each cell by its offset from the base out of `MUSHROOM_ART`, six original designs after real species (fly agaric, penny bun, inky cap, lilac parasol, chanterelle, blue cone for a cosmic mat). A cell whose base is gone is drawn rotting; a mushroom past `MUSHROOM_LIFE` browns, ramping up from nothing (the largest one-tick step is 3; it began at 20% on one tick until review, an 85-107 jump); a wet one darkens (107 from dry at the faintest design, where it once drew identical); scorched and frozen tint it. `renderer:probe` holds the art to the sim's `MUSHROOM_SHAPES` in both engines and measures 288 of 288 cells drawn in their design's colour, the faintest design 50 from its mat (floor 45, the lilac parasol) and 318 from the night.
- Moss/Fungus/Wood, before the realism pass (the history below still explains the wood marks): leafy clusters, fungus cap/gill/spore role colors clustered on a half-resolution hash so the mat reads lumpier than a grain — moss and fungus were measurably the same fabric (luminance 176 +/- 31 against 169 +/- 31, cell-to-cell step 33 apiece) and with colour removed had no boundary between them at all. **The clustering is a nudge, not a solution, and the honest numbers are small**: on the current showcase the two mats sit at 17% against 14% of adjacent cell pairs repeating their neighbour, and mean steps of 27 against 32. Colour still carries this distinction (155 redmean apart) and the texture is a faint second channel. Pushing it further has been tried and made things worse — moving the cap/gill LATTICE to half resolution as well, so a 2x2 patch shares its role outright, dropped fungus to 13% against moss's 15%, because hard 2-cell bands step harder at their boundaries than speckle does and the per-cell palette pick underneath is the real grain. If this is ever worth another attempt, it starts at the palette lookup, not at the role marks. Also: oil/heat/cosmic contact cues, damp moonwater tint, char/damp contact cues, end-grain, and woodgrain lines.
- Ember: pulsing heat cores that dim into cold char, with spark flecks above hot beds. **A bed that goes out wears ash.** Cold char measured **52 redmean from the EMPTY TRAY** — under the 45 palette floor's neighbourhood, while every other element in the roster sits 185-578 from the night — so a burnt-out hearth read as erased rather than as spent, and `ember.cools` promised relightable fuel a player could not find. Ash builds continuously as the bed cools, reaching full at the sim's own `COLD_CHAR_ENERGY`, and forms only where the bed meets air, so a deep pile keeps a dark mass under a powdered crust instead of turning into a grey slab. Measured through the renderer itself on the one-cell-deep bed a burnt log leaves, worst case over the whole cooling range and a full time sweep, char went from **52 to 213** from the night, and wet char from **30 to 127** from dry char. Ash is suppressed entirely on a soaked bed — wet ash is a slurry, not a powder — which is what keeps `ember.quenched` visible; laying the ash under the wet wash instead pulled the pair to 23, under the interaction audit's own 24 floor. The trade is deliberate and shows in the gate: `ember.cools` drops from 183 to 132 contrast, because ash is a smaller step down from a hot ember than black was. Being findable in the scene is worth more than being maximally different from the state before it. **Two earlier numbers here were wrong and are worth knowing why**: a capture-based measurement reported 54 → 150 and 6 → 30, because the showcase's wet-char row is not reliably wet by the time the shutter opens. `npm run renderer:probe` asks the renderer instead of a photograph. Ash is matte and lands on the base layer only — an ember at zero energy still emits no glow, so a dead hearth never reads as lit. **The first ash colour fixed one pair and broke another, and only a re-review caught it**: a mid warm grey put a spent bed 213 from the night and **29 from STONE**, under the palette floor — and a hearth is char against a stone firebox, which is the commoner adjacency of the two. Nobody burns a log in mid-air. Pale grey ash, which is what wood ash actually is, clears the whole neighbourhood: night 296, stone 93, wall 231, wood 71, soil 159, sand 225, smoke 166, steam 70, ice 185, wet char 204. `renderer:probe` now gates char against its hearth surround as well as against the tray, because nothing checked the pair that broke.
- Glass: a mostly see-through pane — the interior starts from the night sky and takes only a whisper of mint (0.085 of the palette colour, which puts it ~42 redmean from the night behind it; at 0.18 it sat at ~90, twice the distance the contrast gate demands between two different materials, and a sealed dome went murky), so the rims and a drifting diagonal sheen band carry the identity rather than the fill. Fresh panes flash warm as they vitrify. Condensation (steam nearby, or the wet flag) is a thin haze plus scattered beads streaked by vertical clear runs, which read *darker* than the fog because the drop has wiped the pane behind it — not a flat grey wash.
- Pollen/Stem/Flower: bobbing motes the colour of their own flower's pollen (since 2026-12-17: lilac off a poppy, orange off a sunflower, gold off a daisy; 23 of 28 species pairs read apart, against 9 when every puff was gold), a grain now and then catching the light; climbing stalks whose leaves are real cells; since the realism pass of 2026-12-16 the stalk is the cooler, bluer green, woody olive at its foot and darkening into a collar under the head, and a leaf is told by age, a fresh yellow-green near the head and a deeper green low on the plant, lit on the side facing the light, with a long leaf's tip lit brightest (`renderer:probe` holds a leaf 24 from its stalk and the youngest leaf 100 from the oldest; before it they measured 4 and 0); and blooms built from a cluster of Flower cells. Since 2026-12-17 an open head is sculpted: lit as a dome from the top left in four tones of its own colour (`HEAD_RAMPS`, stopping short of black and white, which pulled the species together), its rim giving way to petal on the lit side, its heart stippled into florets, and its crown left flat because the crown is the cell that becomes the seed head (shaded, it came within 45 of the husk; flat, 101). Moonlight weighs a cell's paleness without the sculpt's lift, or the highlights drew two pinks to 33. `renderer:probe` holds a head's lit half 120 from its shaded half (162; flat, 0). A bloom cell's role is read off state the sim already keeps, not off new cell data: a rooted crown past `PETAL_SHED_AGE` with its budget under `POLLEN_RESERVE` is a dry seed head, a rooted crown with no Flower neighbours is an unopened bud, the rooted crown with petals around it is the golden disc, and everything else is a petal. **Spent is the sim's own three-term test, not "has no petals left"** — the same three terms `slow_step` reads before it sows, so what looks like a seed head is exactly what sows while you are away. A bare-crown test would draw one essentially never: measured on a real garden, a crown runs its budget to zero by ~1200 ticks but the head almost always keeps a stubborn petal, which is the identical trap that left the sow rule dead on arrival. The seed head stays **dry and speciesless** — it reads as an ending, never as a ninth flower colour, and `renderer:probe` holds every one at least 60 from its own bloom (168 at the worst species) — but the two whose seed heads everyone knows keep their own dry form: a poppy's green capsule dries to a pale tan one, and a sunflower's olive middle ripens into a dark disc of grey seeds. The other six are husk. The crown is the cell that changes stage, so `renderer:probe` also holds each living centre at least 45 from the seed head it becomes, with its last petals still on (52 at the worst species); review caught a first pass at 25 for the poppy and 12 for the sunflower, which the check against the petal colour could not see. Before it had a branch of its own, a bud and a spent crown of the same species rendered **52-66 redmean apart** at the cell, barely over the distance the contrast gate demands between two different *materials*, so the two ends of a plant's life were one picture; they now sit **70 apart at the worst species, phase and age** the sim can produce (`npm run renderer:probe` sweeps it; 118-216 was a sample presented as a range), and a spent crown renders identically whether or not petals are still hanging on it, because the test is the sim's, not a petal count. Petal hue comes from the cell's `variant` alone — one flat garden hue per plant — because deriving it from a per-cell hash turned a multi-cell head into confetti. Counting neighbours cannot find the disc on its own: the stem takes one of the crown's four cardinal sides, so no cell in a real head ever has four Flower neighbours.

  **A petal is drawn by where it sits in its head** (the owner's flower batch, chosen from a
  design canvas, 2026-10-19). Each petal finds its own crown — the nearest rooted Flower cell
  of the same species that it could have grown from, i.e. with the petal inside that species'
  reach (`FLOWER_REACH`, the bounding box of its row of `BLOOM_SHAPES`, which `renderer:probe`
  checks against the engine; nearest alone let a taller neighbour claim a lavender's top
  petal) — and is coloured by its offset: the ring round the crown is the HEART, a petal with nothing beyond it is a
  tip, one with nothing under it is shaded, and neighbouring petals alternate a little so a
  head reads as petals rather than one block. Each species then has the mark it is known by:
  a poppy's black blotch round a grey-green capsule, a sunflower's speckled seed disc, a
  daisy's gold eye three cells wide, a cornflower's violet heart and frilled rim, a cosmos's
  deep magenta heart, a tulip's lit streak, a lavender's alternating buds, a bluebell's lit
  bell mouths over a dark scape. A tulip, lavender and bluebell hold their petals above the
  crown, so theirs is the green calyx the head sits in. Swept over species, four placements
  and the petal energies a head drains through before it sheds, a head's heart against the
  rest of its petals went from **5 to 132**. In the five species with a heart, a crown with
  only its first petal or two out keeps the bud's colour and its first petals are outer
  colour, so a heart never shows before the head has opened; the rule is theirs alone,
  because a full lavender's crown touches one petal and a full bluebell's two (review). A
  heart cell is dusted gold while it is itself puffing pollen — every Flower cell puffs on its
  own budget, so the cue reads the cell's own energy over `POLLEN_RESERVE` and age past 24,
  not the crown's — and never while the head is opening. Stalks take a darker node every
  third cell.

  **Weather is drawn as what it is, not as one tint over the head.** Wet petals deepen and a
  few rim cells hold a bead of dew; frost grows in from the rims and glints while the heart
  keeps its colour, dimmed; char eats in from the rim with a live ember line where it meets
  the petal; and moonlight silvers the plant's OWN colours, brightest at the rim, under a
  starlight glow. Moonlight used to swap every species for one shared lilac palette, so all
  eight moonlit heads were the same flower — worst pair **0**, now **40**. Against the same
  head without the state, worst over species, placement and petal energy: frozen 31 -> 62,
  scorched 157 -> 102, moonlit 73 -> 57. Scorched and moonlit fell on purpose: each used to
  turn the whole head one colour, which a whole-head mean rewards. Dew sits on a regular
  lattice of rim cells rather than a hash, so every head gets its share wherever it stands,
  and it is gated as what it is — the brightest bead against the same cell dry, **16 -> 92**
  — because a whole-head mean cannot see points (it read 14 before and 15 after). All of
  these are gated in `renderer:probe`, swept the same way.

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

  **Fallen petals** (2026-10-28). A petal that wilts off used to become a Pollen cell
  identical to a puff, so every fallen petal was drawn as gold pollen. The sim now marks it
  (`FLAG_PETAL`, the rooted bit on pollen; `POLLEN_PETAL` here) and its variant carries the
  species, so `shedPetalColor` draws it in its flower's colour at the head's full fade (0.4
  toward the spent grey), tumbling between its light and dark face while it falls, browning
  as it lies, and with no glow: pollen's gold glow would draw it as pollen again after dark.
  Swept through the real renderer over every age a mote reaches (0-140), cell position,
  tumble phase, falling and lying, a petal is 146 or more redmean from the night and 64 or
  more from a puff of the same variant: the daisy's white against a moonlit cream puff, with
  every other species 101 or more (`.tmp/petals/sweep.mjs`). A moonlit petal takes no
  starlight tint, because the tint pulled that daisy pair to 48 (review); a petal is rarely
  still moonlit when it lets go anyway, since its energy and the flag run out first. A puff
  is drawn exactly as before, and the showcase hangs three tulip petals beside its pollen.
- Rocket: crimson grains with paper flecks when inert, a bright white-gold firework head when lit.
- Spark: white-hot birth, a firework hue (gold, rose, mint, sky) that reads apart from cool Stardust, glitter blinks, and an ember-red fade. **The hue belongs to the spark, not to the cell it is standing in.** It used to be keyed on position, so a spark re-rolled its colour every time it moved and a shell had no colour identity at all — proved on a board of spark cells with identical kind, variant, age and energy laid out in a row, which came out a rainbow. It now rides on `variant`, the birth direction and the one thing constant for a spark's whole flight. `SPARK_DIRS` is a compass in order, so indexing the four hues by `variant & 3` gives opposite arms of a shell the same colour and neighbouring arms different ones: the burst reads as a four-fold starburst instead of confetti. One hue for the WHOLE shell would be truer still and is deliberately not done — `variant` is a 3-bit field by contract (`load_cells` masks imported bytes to `& 7`) and it is already spent on direction, so a per-shell identity would need new cell state for an effect that lasts under two seconds (a burst's sparks are gone 21-36 ticks after they are thrown). Four hues rather than five is load-bearing for the symmetry; the magenta that went was also the closest of the set to Stardust, which a burst throws into its own shell. Dropping it pulled Spark's averaged palette to 42 from Steam, under the 45 floor — `material:contrast` catching a change made for reasons it cannot see — so the sky deepened from `#a4c6ff` to `#7fb0ff`, which puts that pair at 50 and leaves the roster's closest pair unmoved. **A star shell has a colour of its own** (the owner's call, 2026-10-18): a rocket a meteor lit throws sparks with the cosmic flag, drawn in `STAR_HUES` (violet starlight in four tints, keyed on direction for the same symmetry), twinkling and fading toward the violet of the stardust each burns out into, with a violet glow. In the firework hues a meteor-lit volley looked like a flame-lit one until it landed. Violet because no plain spark ever passes through it: the first palette was silver, which read apart at its best moment (190) and came within 17 of a plain spark blinking toward white at its worst. `renderer:probe` gate 11 judges the worst moment, swept every 10 ms past the birth flash (81, floor 70), and the meteor's rivals include star sparks. About half of a meteor-lit volley is star: the meteor's own fire ring still lights part of the pile plainly.
- Wellspring: the chiselled rim's lit and shadowed faces are **exclusive** — a cell exposed on opposite sides takes the highlight, not both. Taking both averaged them back to a flat mid grey, and every arm of the five-cell plus the brush stamps is exposed on opposite sides: measured, all four arms of a dormant spring came out at 124-125, identical, with the rune lattice erased. Stone's own mottle spans luminance **45 to 136**, so a dormant spring set into a stone wall had no cell anywhere outside the band stone already occupies — you could not find the block you had just painted, which is a bad way to start with the one material you aim other materials at. The arms now read 147-148 around a 74 core: a bright ring with a dark eye, which is a structure mottle does not produce. Comparing against a neighbour's MEAN is what hid this; the honest test is whether a cell falls outside the neighbour's own p10-p90 band. **A first version of this note said the fix works in stone and not in wall, and that was measured on the wrong thing.** At the SMALLEST stamp a player can make — radius 1, five cells — a spring in stone clears the surrounding band on four of five cells and a spring in wall clears none, which is where that claim came from. But the app's brush slider runs 1 to 12 and **defaults to 4**, a 49-cell disc, and at that size the spring is plainly visible in both — in wall arguably more so, because the brick grid is REGULAR and a blob breaks the pattern, while stone's mottle is irregular and a blob joins it. The p10-p90 band test cannot see that difference: it scores noise, not pattern, and it ranked wall the worse of the two while a crop shows the opposite. So this is a minimum-brush-size edge case, not a property of Wall, and no change is warranted. The test is OPPOSITE faces, not "exposed on both a lit and a shadowed side": a bank's bottom-left corner is exposed left and bottom, which are ADJACENT faces, so it is a real corner and keeps both treatments. Conflating the two was a first attempt that silently re-lit every such corner while claiming large banks were untouched. Beyond the rim it is a dark **basalt** rune-carved block with THREE rune states, separated by brightness rather than hue because attunement already borrows every material's colour. Dormant shimmers pewter, attuned runes GLOW with the remembered material rather than being painted in it, and a spring held under ice goes dark under a rime of frost pips — it is listening, and will re-drink the next source to touch it. That last one was first drawn as a pale blue glow and measured 22 from a water-attuned spring, i.e. a chilled dormant block read as already attuned; dark and frosted measures 219 from attuned and 195 from dormant. Both halves of that are measured corrections. The block's palette used to be blue (`#41598c`), so an attuned water spring sat in the same hue family as its own fountain; and mixing the raw material colour into the runes at any strength simply made the block that material — a water spring measured 25-77 redmean from the water it poured, i.e. the source was invisible in the output. Lifting the tint 55% toward white before mixing gives a lit-from-within stone that stays ≥104 from the water and ≥99 from a dormant block. `npm run renderer:probe` gates all three states against each other now — sleeping, remembering and listening have to be three different blocks, and no palette gate can see them because attunement borrows every material's colour. Sampled on the arms of the smallest stamp a player can make, the three pairs measure **dormant/attuned 66, dormant/chilled 186, attuned/chilled 243**; the ≥99 above was measured on the rune pixels rather than the arm mean, so it is a tighter sample of the same thing rather than a contradiction. **Every number in this paragraph is a radius-1 number, and that is the problem with all of them.** The identity here is an EDGE treatment, and edge cells are 80% of a five-cell stamp but 41% of the default 49-cell disc, 22% at radius 8 and 13% at radius 12 — so the design gets harder to read the more of it a player paints, and every fix recorded above was measured at the one size where it works. Measured on the WHOLE block with ice ringed right around it, the worst of the three pairs was **68 at radius 1, 10 at the default brush, 8 at radius 8 and 4 at radius 12** — a 45 bar it met only at the smallest stamp. The cause was not the rim at all: **every state treatment was applied only to RUNE cells**, and the two lattices select about one cell in five once a block is bigger than a couple of stamps, so attunement and chill were landing on 20% of the block and being averaged away. The state now also washes the block's BODY at a deliberately weak strength — 0.3 toward the lifted tint when attuned, 0.6 toward cold blue on the cells the sim actually stills — and the same three pairs measure **129 / 52 / 69 / 56**, above the bar at every size a player can paint. The wash is capped low for the reason recorded above: at full strength the block becomes the material it pours. Measured after the change it stays **75-157 redmean from its own fountain** across all eleven sources and all three radii, so that failure has not come back.

**Chill is legitimately rim-only and the metric had to say so.** `chilled` is a per-cell ice-neighbour test in the sim, so a big block's interior is not stilled and the renderer must not draw it as though it were. A whole-block mean averaged a frosted rim into a dormant middle and reported 13 / 10 / 4 — a number describing neither. The probe now samples chill pairs on the cells the sim actually stills.

**A caveat that no floor can see: attunement is per-cell and never reaches a block's interior.** Each wellspring cell drinks a source touching IT, and an interior cell is surrounded by its own kind forever. Driving the real sim with a pour landing on the crown, and stable from 200 ticks to 3,000: **5/5 cells attune at radius 1, 12/13 at radius 2, 28/49 at the default brush, 60/197 at radius 8.** A painted block is an attuned shell around a permanently dormant heart, so the uniformly-attuned block the probe gates is an upper bound, exactly reachable only at radius 1-2.

**That shell-and-core look is now a decision, not an accident: it stays.** The stone is lit where it drank and dark where nothing ever touched it, which is a truthful reading of a per-cell rule rather than a compromise. Two consequences follow for anyone tempted to "fix" it later. The probe's uniform block is deliberately an upper bound — do not chase a floor that assumes every cell attunes, because the sim cannot produce that above radius 2. And a future pass on source-vs-source separation should aim at making the SHELL read, not at making the whole block one colour.

**A fourth state: learned.** A chilled spring that has learned a new material holds it until the
ice is gone, and a water spring's own pool usually freezes solid around it, so it can stay chilled
long after the lesson. Drawn as listening, a player who did everything right saw nothing change.
A learned cell is drawn lit with what it learned, under a light rime and the listening state's
frost pips. It starts from the attuned look on purpose. Frost with a little tint passed through
the dormant pewter on the way, and for some materials it landed within 2-11 redmean of a dormant
spring, which reads as a spring that forgot. Over every attunable material, rim cells, four
brush sizes and a time sweep, learned sits **142-242 from listening and 76-91 from dormant**.
`renderer:probe` gates both. It is deliberately close to attuned (4-25): the same memory, held.
- Nearby light: hot and cosmic materials (including flying sparks) can tint adjacent cells without changing simulation state.
- Interaction cues: water near heat brightens toward steam, ordinary water picks up earth/plant/oil contact, oil warms at hot edges, lava near cool liquids darkens into crust, moonwater near life or hard surfaces becomes pearly blue-violet, and newly cooled stone picks up a faint wet edge.

Rules can inspect neighboring cells through `cells.ts`, but they should not modify simulation state. Shared edge/contact helpers such as `edgeInfo` and `contactInfo` belong in `cells.ts`; material-specific palette choices stay in `shapeLanguage.ts`.

## Simulation Feel

Material behavior belongs in `sim/src/lib.rs`, with the JavaScript fallback mirrored in `app/src/engine.ts`. Keep these changes direct and legible: a user action should produce an understandable response, but not turn every contact into an explosive reaction.

Current life/water rules:

- Water and moonwater hydrate seeds, moss, fungus, and soil by raising cell energy.
- Watered rooted seeds can bloom into generated flowers.
- Water soaks down through a seed bed, and a wet seed is grounded by soil *or* by another grounded seed, so a bed roots as a whole and sprouts from its surface. Only a seed with something growable above it germinates, since a buried one would make a stalk that can never climb. This is what actually makes flowers reachable: measured on a hand-painted planter, the old rules produced **zero** rooted seeds in 3600 ticks, because the seeds touching soil were buried out of the water's reach while the seeds the water reached were sitting on other seeds.
- Growth pushes up through standing water as well as open air. A watered garden pools, and requiring bare air left a bed sprouting only around the pond's dry margins while its whole middle stayed bare — which is exactly what a player who waters generously sees.
- Ground a living seed is standing on stops greening into moss, and moss cannot spread into it from the side either. Guarding only the soil's own greening left the claim porous: the bed still carpeted over, just from a neighbour. The claim is released when the seed dries out, so an abandoned bed still completes the soil → moss → fungus → soil loop.
- A stalk climbs seven to ten cells and unfurls a leaf at every third segment counted from its base, alternating sides, the lower two reaching two cells out (the owner's pick from a mock, 2026-12-16: a leaf on every segment read as a zipper). A stalk cell stands on its own base or clings to a neighbouring stalk cell that has one, and a long leaf's tip holds to the leaf cell beside the stalk, one cell further and no more, so leaves stay attached while a cut stalk still collapses whole.
- A bloom arrives as a closed bud and opens petal by petal into a head around the rooted crown, dusts pollen from the head's open faces, then sheds spent petals as drifting motes and leaves the crown standing as a seed head. The bud wears the colour it is about to open; the seed head is dry husk in every species. That contrast is the garden's clock, and it is the one a returning player reads first — an absence ends on a bed of buds or a bed of husks, and those must not be the same picture.
- A plant is one of **eight species**, chosen by `variant & 7`: cornflower, poppy, daisy, sunflower, tulip, lavender, bluebell, cosmos. Cornflower and poppy were the closest pair with colour removed — both solid caps — so the cornflower's crest is notched into a frilled rosette and the poppy's outer petals droop below its rim. Colour crowding was a separate problem, found by measuring rendered heads rather than palettes: slots 0, 6 and 7 were three blues sitting 77, 107 and 126 apart while every other pairing was 168 or more, so a third of the garden's variety went to one hue. The bluebell went deep and the eighth species became a magenta COSMOS, which lifts the worst pair in the row to 140. Silhouette lives in `BLOOM_SHAPES` (`sim/src/lib.rs`); hue and centre live in `SPECIES` (`shapeLanguage.ts`). **The two tables are indexed by the same number and MUST stay in the same order** — swap one and plants get a sunflower's shape with a bluebell's colour.

  Breaking up the blue trio moved the crowding rather than removing it, which is worth
  knowing before anyone "fixes" the row again. Measured on PETAL CELLS across all 28 pairs
  (`npm run renderer:probe`, which gates this now), the tightest pair is no longer a blue one
  — it is **tulip against cosmos at 79**, the pink and the magenta that Phase 19 created when
  slot 7 stopped being a forget-me-not. That clears the 45 floor and their silhouettes are
  nothing alike — a ten-cell cup against a five-cell cross with a gold eye — so it is
  acceptable rather than a defect. The "worst pair 140" recorded above was measured a
  different way and the two numbers are not comparable; petal-cell means are what the gate
  uses, because a box drawn around a head is mostly night sky and compresses every pair
  toward zero.

  **That 79 was measured on heads the sim no longer grows.** The gate kept its own copy of
  the old five-wide shapes after the heads widened to seven; it now reads `BLOOM_SHAPES` out
  of the engine. On the real heads the row measured 81, and with petals drawn by position
  (above) it is **98, poppy against cosmos**. The first attempt at that drawing put the
  cornflower and the bluebell 34 apart — a violet heart pulled one toward the other while
  lit bells pulled the other back — and both were retuned: the cornflower stays bright sky
  blue round a softer violet, the bluebell stays deep.
- **A petal exposed both above and below is a bell hanging free, not the edge of a mass.** The rim rule darkens a petal in proportion to how little of the head it touches, and the top-crest highlight and underside shade each need one side attached — so a free-hanging petal took the deepest rim and neither cue. Measured head brightness against each plant's own stalk (p90 of the head's lit pixels against p90 of the stem below it), the bluebell came out at **94 against 188**: the only bloom in the row that was half the brightness of the green it stood on, which is why it read as damage rather than as a flower. Lighting a free bell like a crest takes the bluebell to 130 and the lavender from 126 to 160, and leaves poppy, tulip, cornflower, sunflower and cosmos where they were. What is left of the bluebell's gap is the **price of its deep hue and is deliberate**: every blue-violet bright enough to clear a green stalk lands within 115-133 of the cornflower, well under the separation the deep hue buys, so re-brightening it would undo the measured Phase 19 fix that broke up the blue trio. A deep-blue flower reading darker than foliage is honest.
- **Heads are up to 13 cells across and 11 tall since 2026-10-29**, the owner's pick from a close-up against heads of 3 to 7 cells, which read as blobs of one colour. Each head is drawn as a grid in `HEAD_ART` (`rendering/shapeLanguage.ts`) whose letters are its tones — rim, petal, light, centre, dark centre, green, capsule — so a petal's colour is its place in the head's design; the crown sits at the bottom of every head, on the stalk's tip. Plants still stand seven apart, so neighbours take turns to open (`HEAD_REACH_X`): a watered bed blooms in two waves of big heads, about seven minutes in all. The paragraphs below are the history of the seven-wide heads. Seven was the span before that; five was the old span and the smallest that can hold a shape at all — at three there are too few pixels to be anything but a block or a cross — but at five a bloom reads as a coloured speck rather than a flower. Two silhouettes were redrawn after looking at captures rather than reasoning: a filled 5x2 poppy read as a red bar until its top corners came off, and a notch at the poppy's crest split the head into two separate blocks because the dark eye already cuts the row below it. **The widening reintroduced that exact bug in the cornflower** — a notched centre split its head into two blobs — and it was caught by rendering the candidates, not by reading the offsets.

  **Then the fix for that created a worse one, and only a measurement found it.** Filling the cornflower's centre gave it a regular notched rim over a full row — the tulip's exact rhythm — and made **the tulip a STRICT SUBSET of the cornflower**, identical but for one dropped row. Silhouette overlap between the two hit **0.85**, worse than any pair before the widening, and a greyscale render showed it plainly while a glance at the offsets did not: the eye called it "similar" and moved on. Measured as intersection-over-union across all 28 pairs, the worst case went 0.78 → 0.85. The cornflower is a ragged ROSETTE now (paired crest petals, full body, two outers dropped below) and the tulip a CUP (pronged rim, full shoulder, tapered base), which puts that pair at **0.64** and the worst pair back to 0.78 — the level before the heads grew. Shape crowding is not something `renderer:probe` can see: it gates colour pairs, and two species can be 79 redmean apart while sharing a silhouette.

  **The tulip and bluebell were reshaped on 2026-10-22**, from the design canvas, because colour could not rescue either: a seven-wide tulip with a notched rim read as a crown rather than a cup, and bells on a bare upright stalk read as damage. The tulip is now a CUP five wide and four tall: three lips at the rim, a full shoulder and body, two petals beside the crown, lit at the lips, deepening to the base, a pale streak down the near petal and the far side shaded. The bluebell is a green scape that climbs from the crown and arches over to one side, with deep blue bells hanging under the arch and off the scape, each lit at its mouth; its crown is the scape's green too. Fifteen and twelve cells, both inside the petal budget below. Silhouette overlap measured across all 28 pairs: the worst stays **0.75** (cornflower against sunflower), the tulip's nearest goes 0.64 → **0.58** (now the sunflower; the cornflower is 0.50), and the bluebell's is **0.40**, the lavender. `the_tulip_opens_a_cup_and_the_bluebell_nods` asserts the shapes as shapes (a cup about as deep as it is wide, lipped and with nothing below the crown; a bluebell leaning off its stalk with bells hanging free) and fails on the old ones; a parity scenario grows both whole in both engines; and two `flower.opens` checks witness each whole head in a meadow grown from painted materials (both fail on every seed against the old engine).

  **A head cannot be bigger than a bloom can afford.** For the big heads: `BLOOM_ENERGY` 250, `PETAL_COST` 1 and `CROWN_RESERVE` 40, the pollen reserve; on a lone stalk the 110-cell sunflower opened 90 cells at a reserve of 100 and 108 at 60, and every head opens whole at 40. Before them: petals cost `PETAL_COST` each and stop opening at `CROWN_RESERVE`, so with `BLOOM_ENERGY` at 200 a head can open roughly nineteen or twenty petals before its budget runs out. The first seven-wide sunflower asked for 24 and opened only 20: the shape table would have been promising a silhouette the sim can never draw. It was trimmed to 20 rather than raising the energy, because `BLOOM_ENERGY` also sets how long a bloom lives and how much pollen it puffs. `a_bud_opens_into_a_petal_crown` now measures the PEAK over a bloom's life against each shape's full size, tolerating exactly one petal for the documented pollen wedge, and its failure message names the budget so the next person widening a head knows what the ceiling is.

  **Lavender and bluebell stay sparse on purpose.** A tall spike and nodding bells are those two plants' whole identity, and filling them in would buy size at the cost of the only silhouettes in the row nothing else shares.

  **BLOOM_SHAPES exists in three places** — `sim/src/lib.rs`, `app/src/engine.ts`, and `scripts/material-showcase.mjs` — and parity only compares the first two. The showcase copy carried a comment asking for it to be kept in step, which is not a check: it went stale the moment the shapes changed and quietly exhibited heads the sim could no longer grow. `npm run renderer:probe` now parses all three and fails when they disagree.
- A petal may open through the head's own drifting pollen. A mote that lands on top of a bloom is wedged — the bloom is underneath it, so it cannot fall — and it otherwise holds the last petal site until it ages out, leaving large heads permanently one petal short at the crest.
- A seed will not germinate within `PLANT_SPACING` of an existing plant. Without that every cell of a watered bed sprouts and the meadow is one continuous wall of petals with no silhouette at all. The spacing tracks the head size, and **seven-wide heads take six** rather than seven. That number was chosen by growing the same watered bed three ways and counting, not by matching the head width: at spacing 5 the bed grows 25 plants and 204 flower cells, at **6 it grows 21 plants and 232 flower cells**, at 7 only 18 plants and 213. Six is the most bloom of the three while costing four plants against the old spacing. Merging was measured rather than eyeballed — the longest horizontal run of flower cells at spacing 6 is exactly **7**, one head's width, across all 113 runs, so no two heads touch. (An eyeball read of the same picture said they did.) The run test catches side-by-side merging, which is what spacing controls; two heads at different heights overlapping is the case it would not see.
- Watered moss uses that energy to spread into nearby soil or wood more readily.
- Watered soil stores moisture briefly and can green up into moss even after the water has moved away.
- Fungus can rot wet seeds or overtake old wet moss, keeping decay distinct from plant growth.
- A fungus that has run out of anything to eat eventually collapses back into fresh soil, closing the soil → moss → fungus → soil loop so a terrarium recovers instead of ending as a dead mat.
- Flowers are generated outcomes, not toolbar materials. They mark seed success, while moss remains surface carpet.

Current temperature rules:

- Ice freezes nearby water, condenses steam into frost, and marks nearby living/substrate cells as frozen.
- **Ice frosts stone and wall only where they hold water.** A dry rock against ice stays bare;
  pour water over it and the frost takes hold where the ice touches, and a field note marks
  the first time. It is a discovery nothing in the tray mentions, chosen by the owner on
  2026-09-30 because a wet rock meeting ice happens in ordinary play.
  Dry masonry used to frost as well. It fell through to the generic 1-in-4 freeze, and the 72
  energy that wrote was read as dampness over 40 the next tick. Measured on the audit's scene,
  a dry rock frosted 7 cells at contrast 296 against 290 wet, on the same tick, so "damp" in
  the clause meant nothing.
- Frozen seeds and growth stay dormant until they thaw.
- Heat thaws frozen cells first, then dries wet scorchable cells, then burns only after that buffer is gone.
- **The buffer's steam is the only part of it a player can see, so it has to have room to
  rise.** Drying vents a wisp upward, and that vent used to be tried in exactly ONE cell —
  straight up — and dropped in silence when something was already there. That is the usual
  case rather than the exception: the flame doing the drying is very often the thing sitting
  on top of what it dries. The vent now falls back to the two upper diagonals, which keeps it
  rising without letting vapour appear beside its source, and consumes no RNG in either
  engine so the shared stream is untouched. Measured through the interaction audit, this is
  not a small effect: wet wood venting went from 43 cells to **115**, water boiling from 30
  cells at contrast 115 to **93 at 395**, fire against water from 66 to 111. It also costs
  something and the trade is real — more vapour around lava cools it faster, so
  `lava.scorches` is on screen 281 ticks instead of 1074 and `lava.quenched` 378 instead of
  899. Both stay far clear of the audit's floors, and lava crusting into stone is unmoved.
  It did not fog a scene: peak steam was **0.8% of the board** with water poured straight
  onto a lava pool, 0.5% on average. Steam billows since 2026-10-23; Smoke/Steam above has the
  bound re-measured.
- **Thawing was given the same vent and it was reverted, which is worth not redoing.** The
  reasoning was that a frost leaving a cell is the buffer's first stage and emits nothing at
  all. Measured, the change was completely inert — the before/after audit tables were
  byte-identical to the widening alone across all 115 checks — because the frozen cells those
  scenes thaw are already carrying the wet flag, so the vent was firing anyway. A rule with
  no measurable effect and a real cost is worse than no rule. The reachable case it was aimed
  at (a *dry* frozen cell, which `ice.pauses` does produce) is real but rare, and nothing
  showed it mattered.
- Frozen and scorched flags are renderer cues too: they tint seeds, moss, fungus, flowers, soil, wood, and oil before a material changes.

Current substrate rules:

- **Things sink.** Everything that falls as a grain — sand, soil, seed, stone, unlit rocket
  powder, a cut stalk — settles through water, moonwater and oil, trading places with the
  liquid so the liquid comes up on top. It settles on one tick in three, so a grain dropped
  into a pond visibly drifts down rather than vanishing to the bed, and the gate is tick
  parity rather than a roll, so it costs no RNG in either engine. Pollen and stardust stay
  light on purpose: motes floating on a pond is the right picture, and stardust charges the
  water it touches. Lava is not a liquid anything sinks into — what touches lava reacts.

  Until this existed, nothing sank at all. `try_move` only enters empty cells or gas, so a
  measured pour left a mountain of sand standing on a pond's surface with every water cell
  intact underneath it — and a lake bed, the thing sandstone needs, could only be made by
  painting sand UNDER the water first. It is now what happens when you pour sand in.

  Two things came with it. **A grain never overwrites a liquid** (`try_fall`): sinking
  pushes water up into the path of the next grain, and the old move rule then deleted
  213 of a 392-cell pond. And **only soil at rest greens into moss**: soaked soil used to
  green on the way down and hang in the water as a floating clump.
- **The water budget: moving water throws mist, still water keeps every drop.** Each time a
  water or moonwater cell actually moves it turns to low-energy steam at 1 in `MIST_ODDS`
  (450), and water never deletes water. Mist is given an odd variant so it always disperses:
  expiring steam condenses back into a droplet when `variant & 3 == 0`, and mist that kept
  its water's variant rained back forever, so a puddle never finished drying. **Oil was not
  conserved** at first: conserving a liquid needs a sink, and review measured an oil spring
  flooding 31.9% of the board when it was included. Since 2026-10-21 it is, with a sink that
  spares a slick: only oil a spring poured fades (`OIL_SPRING_FADES`). Until ROADMAP Phase 20 nothing in the sim
  decided how much water a scene held: the move clobber did, by letting flowing water
  overwrite water that had flowed into the same cell a moment earlier. Mist is that sink
  made deliberate and visible. The consequences, all measured and all chosen by the owner:
  - **A settled pond keeps every cell** (392 of 392 for 12,000 ticks), because water with
    nowhere to go never moves. A pour loses 18% on the way in — it lost 16% to the old accidental sink.
  - **A puddle on open ground dries** as a faint mist: a small one in 350-1,650 ticks, one
    poured at the default brush in 1,400-2,550 — roughly twenty seconds to two minutes of
    play. This was first written "15-30 seconds", which is those ticks read at 60 a second;
    the app runs about 20 (see `TICKS_PER_SECOND` in `scripts/interaction-scenes.mjs`). Its cells never
    settle — they hop sideways forever — so it evaporates, where a pond that fills its
    basin does not. That same surface motion is what bounds a spring, so the two are one
    knob: at 1-in-1000 puddles would last twice as long and a spring's lake reach ~11%.
  - **Lakes are a feature.** A water spring settles at ~7% of the board (2,126 cells at
    4,000 ticks), a real pond that stops growing. It used to hold ~260 cells, and only
    because the clobber was quietly deleting its water.
  - **The world is wetter, and five rules had to be told what "running water" means.**
    Soot rinsing and the char wash both now need water that could actually MOVE — below, the
    lower diagonals, or sideways — so a stone or a quenched hearth under a still pond keeps
    its look. Their first version reused erosion's looser test (any empty neighbour), which
    counts open air above a still pond as flow; review caught a shallow open pond rinsing a
    sunken stone on tick 1 with zero water moves. Erosion keeps the looser test, which is what
    lets a pond's waterline wear, as documented under erosion below. Steam condensing on stone
    wets it without scrubbing the soot. Only moonwater-charged moss takes a wall, because
    plain moss beside a permanent pond was always strongly fed and ate every wall it
    touched — wall to moss to fungus to soil. And the steam field note needs fire or lava on
    the board, since mist would otherwise spend "fire and water argue" on a fireless pour.
- Sand, wall, stone, and wood can hold short-lived dampness from water or moonwater.
- Damp sand reads darker and moves more slowly, making it clump instead of behaving like dry loose grains.
- Wet sand drains back to loose sand when its stored moisture is gone.
- Oil rises over water/moonwater, sheets out both ways over oil and comes to rest as a still sheet on anything else, and keeps its smothering boundary around hydratable materials.
- **Erosion needs FLOW, and the water takes the grain.** Running water wears saturated stone into a wet grain, the grain drops into the cell the water came from and the water advances into the rock — which is the only shape of the rule that can cut a channel. Leaving the grain where the stone had been built a one-cell sand skin over the rock, the water never touched stone again, the stone dried back under saturation, and erosion was over permanently: measured on a spring pouring across a stone lip, 21 cells by tick 8,000 and not one more in the next 12,000. Still water carves nothing, and that half protects what a player built — eroding on contact alone took a stone bowl holding standing water from 169 stone cells to 45 in 20,000 ticks, a dissolved sand pit where the pond had been. A pond now wears only its waterline and holds — the gate is water with an empty neighbour, which is a proxy for flow rather than a proof of it, so an open pond's surface does qualify and only sealed water is exempt outright. **A fed stream reaches that same equilibrium, and it is the honest limit of the rule**: on a solid boulder under a steady pour, 38 of 1,169 stone cells wear in 20,000 ticks and then nothing more, because the trough fills with the water that cut it and every stone cell still touching water — all 41 of them, all fully saturated — fails the flow gate. The rock protects itself with its own puddle. A channel deepens only until it holds water, which is why the matrix clause promises a trough rather than a channel. A **wall** basin is untouched at any depth, which is the Wall/Stone split earning its keep. One accepted wrinkle: erosion `break`s out of the neighbour loop, so on the tick a cell erodes it stops watering neighbours later in row-major order. That makes one tick of hydration depend on which side the rock is on — the same shape as the pre-existing lava-quench branch, which rewrites the water cell and carries on — and at a 1-in-2000 roll it is not worth restructuring the whole arm to serialise.
- **Hearth warmth starts where the flame TOUCHES the stonework.** A brick is warm if it
  touches the fire or touches a brick that does, so the reach is two bricks from contact —
  and a fire sitting in the middle of a firebox, touching only its own fuel, warms nothing at
  all. Measured on a chimney breast with 92 soaked bricks: a log pile pushed against the
  cheek dries **10** of them while still holding their moisture, and an identical cold hearth
  dries **none**, which is what makes the drying attributable to the masonry rather than to
  time. `wall.hearth` scores 4 cells in the interaction audit because that scene is a
  deliberately minimal column, not because the rule is that small. Modest and local is the
  intent: a damp rim quietly going away beside a fire is ambience, not an event.
- Stone and wall split their roles along two axes. Stone is the natural hard substrate: it weathers, takes condensation more strongly, and **falls straight down when nothing supports it** — and water is not support, so it settles through a pond like any other grain. Wall is sealed construction that stains but resists casual moss, and never moves under any circumstance. Wall is therefore the only material that can hold a scaffold, frame, basin, or ceiling in place — build test fixtures and showcase stands out of it.
- Damp stone can be colonized by moss more readily than wall, while wood remains the faster soft substrate.
- Oil strips nearby wet flags and blocks plain water hydration, creating a smothering boundary around life.
- Smoke leaves soot/scorch flags on wall, stone, and wood. Steam condenses into wet flags on hard surfaces and still frosts near ice.

Current cosmic rules:

- Stardust touching ordinary water charges it into moonwater.
- Moonwater can clean oil into stardust instead of being blocked like ordinary water.
- Meteor contact with moonwater produces a stardust burst, giving cosmic materials a visible special-case outcome.
- A falling meteor sheds sparks in its wake, flung straight down or down and out to either side, so a shower's tail fans into a glittering cone — and those sparks can light rocket fuses and oil it passes, or hiss into steam over water. They used to fly straight down only, into the cell the meteor was about to strike, so they met nothing its impact did not light the same tick (no powder lit before a meteor stopped, on 32 of 32 seeds). A trail spark's hue follows its direction like any spark's, so a fanned tail is sky, gold and rose where it used to be all gold; the owner saw that in a filmstrip and kept it (2026-10-15).
- **Sparks light oil**, and only oil: oil asks whether a spark touches it, while Spark stays out of `is_hot`, so a spark beside a plank or a block of ice does nothing. Fireworks raining onto a slick set it alight.
- **Stardust gives oil a firework sheen.** Stardust settling on a slick sets the cosmic flag on the oil it touches, and the sheen spreads cell to cell through the slick (1 in `SHEEN_SPREAD` a tick beside a sheened cell), so a dusted pool turns rainbow within a few seconds. Lit, a sheened cell burns as cosmic fire, drawn in the firework hues with a glow that steps through them, and throws one spark up or up-diagonally. Painted oil sits at energy 0, and `age_and_decay` drops the cosmic flag from any cell at 0, so the sheen lifts the oil to 36 as stardust's stone etch does.
- A cosmic-charged fungus sows a stardust grain instead of spreading as it digests, spending the charge: the fairy ring.
- A fungus mat that is still feeding pushes up mushrooms into open air above it (2026-12-16): a mat cell at least `FRUIT_AGE` (60 ticks) old, touching food, with its column clear, wins a 1-in-`FRUIT_ODDS` (12) roll, and only then is the whole design checked for room and for another mushroom within `MUSHROOM_REACH` (11 across, 12 up). The base opens its design a cell at a time, about a cell every other tick; it rots to soil after `MUSHROOM_LIFE` (1,800 ticks, about 90 s) and any cell whose base is gone crumbles to soil. Mushrooms are fungus cells carrying `FLAG_FRUIT` (the windborne bit), the base `FLAG_FRUIT_BASE` (the rooted bit); the design is the cell's variant. A checks-only-the-column version left a stalk foot unopened whenever a dab's leftover bump sat beside the base: the interaction audit passed 10 of 16 seeds on it, 16 of 16 now.
- Rocket powder is inert until any flame lights its fuse; the lit grain climbs fast and bursts into a spark shell that droops, twinkles out, and can light more powder.
- **A lit charge goes up whole, and a lit line burns its length.** Two rules do it together,
  and the second exists because the first broke something.

  A lit grain used to take anything above it for a ceiling and burst there, so a pile lit by
  a flame dropped onto it went off where it lay: on the 220x140 board at the default brush, a
  median of **2 grains of ~24 flew and 12 burst on the ground**, most of them under the very
  flame that lit them — while the tray promises powder that "leaps skyward and bursts".
  `try_thrust` now trades places with the charge — unlit powder, a grain lit this tick, the
  flame, and the spark, smoke and stardust the grain ahead leaves — when the cell is part of
  the charge at both ends of the tick. Anything else, sand, wall or a lid, is still a ceiling.

  **Those ground bursts were also the only thing relaying the light through a charge**, and
  nothing documented that. A line of powder dragged at the default brush and lit at one end
  used to crackle along its length on the ground — full length on 7 of 16 seeds — and with
  grains flying it burned about 6 cells: the ones at the lit end left and the rest never
  caught. `light_touching_powder` relays it directly instead: a lit grain lights the unlit
  powder it touches, the way a flame does, with no roll.

  Measured over 32 seeds with both: **12 grains fly from a default-brush pile (18 from a small
  dab of flame), 13 are in the air at once, none bursts on the ground and none is left
  unlit**, and a dragged line burns its full length on **16 of 16** seeds (a thin one on 14 of
  16, against none before) as a wave of launches sweeping along it. The push is straight up,
  so a pile's volley rises as one column and fans out only in open air.

  Two costs are measured and were accepted. **Separate piles rarely set each other off now**:
  12 cells apart the second catches on 12 of 32 seeds against 30, and 16 apart on 1 against
  12 — the ground bursts were what threw sparks across the gap. Piles that touch share the
  light, and a line of powder between two piles is now the reliable fuse, which is what a fuse
  is. And about one burst in eight goes off above the reach of a single fuse (45 of 373 air
  bursts, against 2 of 91): a burst re-lights a neighbour already in flight (`ignited_cell`
  resets its fuse), and a volley is what puts grains side by side.
- Wellspring blocks drink the first touching source material and pour it back out, feeding
  *through* their own pool rather than only into bare faces. A spring submerges itself within
  seconds, and an adjacent-empty rule then blocks every face and stops the source dead —
  measured at a permanent 3-4 cells of standing water. There is no output cap: one was
  tried and no scene could be built where it changed the outcome.

  **What bounds a water spring is mist, and it used to be an accident.** This section once
  credited "every substrate drinking standing water", and nothing in the game does: water
  resting on soil, sand, wall or stone keeps every cell for 3,000 ticks, measured. The real
  bound was the move clobber — flowing water deleting water — which held a spring at about
  260 cells. Since ROADMAP Phase 20 the bound is deliberate: the spring's pool surface keeps
  shifting, moving water throws mist, and the lake settles at **~7% of the 220x140 board**
  (2,126 cells at 4,000 ticks, 2,190 at 16,000). `npm run water:budget` measures it.

  **A powder spring is bounded another way**, since nothing deletes sand either. It ENTOMBS
  itself: the grain piles up until no empty cell lies within `WELLSPRING_REACH` of any face,
  and the pour halts. Measured on the shipped grid at the default brush, sand and rocket reach
  **23% of the terrarium in about a minute** and then never grow again; soil takes three
  minutes to the same ceiling, seed stops at 4%. Lava keeps creeping to 8% because it flows
  away.

  **It is blocked, not dead, and that is what makes it fair.** Carve a sealed cavity beside a
  buried spring and it pours again within a few hundred ticks with its attunement intact (+299
  cells in 400, measured). Digging with the brush alone usually does not revive it, because the
  pile simply slumps back into the hole — which is powder behaving like powder, not a defect.
  `a_buried_spring_stops_and_then_resumes_when_given_air` pins both halves. Nearby ice stills the flow *and* reopens the drinking branch: a chilled spring learns the first NEW material that touches it, never its own pool, holds that lesson until the ice is gone and about 30 seconds after, and the lesson spreads through every attuned cell. Attunement is re-teachable rather than a permanent first-touch commitment. It used to drink whatever touched it first every tick, so it drank the offered sand and then its own pool, and the lesson faded; docs/MATERIAL_AUDIT.md has the measurements.

The slow world (between sessions only):

- Three rules run on their own clock at wake, never during play: cold char that is not
  under water settles into fresh soil, a spent seed head sows a seed clear of its own
  shadow, and **a flooded sand bed compacts into sandstone**. All three live in
  `Universe::slow_step`, are mirrored in `engine.ts`, and consume the same RNG stream as
  `tick()`, so parity applies to them exactly as it does to movement.
- **Sediment turns to rock, which closes the one loop the roster was missing.** Lava cools
  to stone, running water wears stone to sand, heat fuses sand to glass and a meteor
  shatters glass back to sand — but nothing turned sand into stone. Sand lying under its own
  deposit at the bottom of standing water now compacts into **bedded** stone while you are
  away (`CELL_FLAG.Bedded`), and when running water later wears that stone away it becomes
  plain sand again, flag and all. The loop closes on its own.

  **The test is the deposit's position under the water, not the sand's own wetness**, and
  that was measured rather than assumed. Water does not soak down through a sand bed here:
  on a real painted pond only the top two to five rows ever carried the wet flag, and the
  deep bed stayed bone dry. So "wet and covered" fired on about nine cells in a whole lake,
  and "wet at all" compacted only the surface, capping loose sand with a lid of rock. What
  compacts now is sand covered by at least one layer of its own deposit, in a column whose
  deposit is topped by water — a lake bed, not a beach. The layer the water rests on stays
  loose, so a finished lake keeps a sand floor over its rock.

  **"Its own deposit" means sand and sandstone, never plain stone.** The first version let
  any stone count as cover, so water standing on a painted stone LID petrified the dry sand
  sealed beneath it — adversarial review built that three separate ways and turned 88 to 124
  cells of sand that never touched water into rock in a day. Plain stone now ends the scan:
  a lid is something somebody built, and only rock the lake itself laid down is part of its
  bed. `water_on_a_stone_lid_does_not_petrify_the_sand_under_it` and a matched lake/lid
  parity scenario pin it, the latter failing as vacuous if the open lake beside the lid
  stops compacting.

  It is the slowest odds in the slow world, 1 in 8 per step: an hour away (4 steps) sets
  about 40% of a flooded bed, a day (18) about 90%, measured at 79 and 168 cells on the
  audit's lake — which is poured, sand onto water, now that sand sinks. `npm run slow-world:audit` asserts that a day beats an hour, that the rock is
  visible (224 redmean from the sand it replaced), that the floor stays loose, and that the
  flag survives a save — `load_cells` keeps only the bits the mask names, and a reload is
  exactly when the slow world runs.
- **Absence needs its own unit because ticks cannot express it** — the argument is
  written out once, in `app/src/slowWorld.ts`, which owns the whole absence policy.
  The curve: 1h earns 4 steps, a day 18, capped at 24 so a week away does not erase what
  you built. Under an hour earns none — that is a reload, not an absence.
- **Nothing the player built changes.** This used to read "only what you left living
  changes", and sandstone is what showed that living was a proxy: a lake bed is not alive,
  but nobody built it either. The real promise is that a week away does not edit your
  construction. So a flooded deposit may set into rock, while a dry dune — buried or not —
  comes back byte-identical, because a dune on a shelf is a thing somebody made. A scene of
  walls, dry sand and glass still returns byte-identical, a cargo test and the audit's
  raw-byte inert check both say so, and `a_dry_dune_is_never_turned_to_stone` covers the
  buried case the older test could not see. **Rain filling a basin is geology, by
  decision.** An open window can fill a sand-floored basin the player built, and that IS a
  flooded bed — review measured 81 cells compacting after a day. It was weighed and kept on
  2026-09-26: the player built the basin, but the weather made the lake, and a lake bed turns
  to rock. What stays protected is sand the water never stood on — a dry dune, or sand sealed
  under a stone lid. Note that a puddle standing at save time counts even if it would have
  drained, because the slow steps run before the catch-up; that is part of the same decision,
  not a loophole in it. (The ordinary catch-up ticks that follow are a
  separate thing and will still settle anything mid-fall, as they would during play.) Char
  under water is spared too: a quenched hearth is a look somebody chose.
- A sown seed **displaces the one patch of moss it lands on back to soil**. A watered bed
  is a solid moss carpet within about twenty seconds of play and moss does not root a
  seed, so without that the whole arm produced inert grains — measured, not reasoned.
  It opens a planting hole, it does not strip a carpet.
- **You arrive while it is in flower.** The catch-up saturates at the same length a bloom
  takes end to end, so any absence over an hour used to spend the whole flowering
  invisibly — measured against the live deployment, a player back after two days found two
  or three Flower cells, which are spent crowns and read as sticks. The wake now stops its
  fast-forward once a crown is ringed by petals and plays out a short tail on screen. An
  open head is an ADJACENCY question, not a count: a spent crown is still a Flower cell, and
  the first version of the gate for this passed with the rule sabotaged for exactly that
  reason. Measured on the audit's garden, a day away arrives with 23 new flower cells
  against 3 before.
- The payoff is conditional by design: a seed only comes up in damp ground, so a tended
  garden travels across visits and an abandoned one holds still. Measured on a watered
  bed left overnight, the garden grows into nine columns it did not stand in before.

Idle life:

- Settled scenes keep breathing on the renderer's own clock, cheaply: scattered cold-char
  cells wink a dim orange memory of fire, old damp moss blinks an occasional firefly, and a
  spent seed head gleams on a ripe pip. All three are deterministic (time + cell hash), far
  below source-glow brightness, and sparse by construction — a dead hearth must never read
  as lit, and a carpet must not strobe. The seed-head gleam is one cell per finished plant
  and says the thing brown alone cannot: the head is not merely over, it is FULL.

Visual state polish:

- Wet, rooted, frozen, scorched, and cosmic flags are intentionally visible before a cell changes kind.
- Cosmic flags now tint soil, moss, fungus, and wood even when moonwater is no longer directly adjacent.
- Hard and living materials use stronger renderer-only state cues where subtle contact was getting lost at play zoom: wall and stone show clearer damp rims, frost highlights, scorch cracks, plant staining, and moonwater/cosmic flecks; seeds and flowers show oil smothering separately from wet/cosmic feeding; moss, fungus, and wood show clearer wet, frozen, charred, decomposer, and cosmic colors.

## When To Add A Rule

Add a shape-language rule when a material cannot be identified quickly from color alone. If palette and glow already communicate the material, keep the rule simple.

Good candidates:

- Silhouette or edge treatment.
- Small internal texture marks.
- Neighbor-aware surface highlights.
- Deterministic shimmer or sparkle.

Avoid:

- Randomness that changes every frame without intention.
- Large per-pixel branches that do not affect readability.
- Simulation behavior hidden inside renderer code.

## Visual QA

For every visual batch:

1. Build the app.
2. Paint a controlled scene with the changed materials side by side.
3. Check that the material reads at normal zoom, not only when inspected closely.
4. Run browser smoke tests.

Temporary visual captures should go in `.tmp/` so they stay out of commits.

Useful commands (macOS/Linux; Windows uses the matching `scripts\*.ps1` wrappers):

```sh
npm run build
npm run visual:qa
npm run test:browser
```

## QA Contract

`npm run visual:qa` saves a controlled current-material capture to `.tmp/visual-qa/current-materials.png`, a deterministic material identity showcase to `.tmp/visual-qa/material-identity-showcase.png`, responsive layout metrics to `.tmp/visual-qa/current-layout.json`, and room backdrop captures for every scene environment.

The material showcase is shared by visual, Chrome, and Firefox QA through `scripts/material-showcase.mjs`. It should cover oil-over-water (a plain slick and a sheened one side by side), a one-deep slick resting on a dry soil bed (the petrol film), wet/dry/scorched/frozen sand, damp/frozen/scorched hard materials, wet wood steam, ordinary water/lava and water/meteor shock, water/moonwater contact contrast, oil-smothered plants, distinct fungus life/cosmic/heat clusters, freeze-thaw wall stress up to a near-crumble frost-stressed wall, a grown stalked plant, a spent seed head standing next to an unopened bud of the same species (the arc's two ends, whose only difference is the tip) plus a spent crown still holding its last petals, veined stone and patinated wall, constellation etching, a pouring wellspring basin beside a dormant block, a one-cell attuned/dormant wellspring pair, **the four rune states at the DEFAULT brush** (remembering, sleeping, listening, and learned under ice) (radius 4, sealed by a one-cell ring so the attuned one cannot flood the board) — without which every wellspring exhibit here is one to three cells, and the body wash that carries state above radius 2 would have no picture at all, the glass set (an age-0 vitrify flash clear of the lava pool, a cooled see-through pane, a deeper pane with real interior, and a dewed pane), a rocket charge with a lit grain in flight, **the six mushroom designs** standing whole on a fungus mat on a wall shelf (their shapes written in from the engine's `MUSHROOM_SHAPES` by the builder, so there is no copy to drift; the blue cone on a charged patch), and **the two rocks side by side** — sandstone beside the stone lava cools into, on one wall shelf, nine rows tall because the strata repeat every eight.

Four traps in this scene, all learned the hard way. Display stands must be **Wall**, since stone now falls — and that includes planters: soil is a powder, so a garden bed with nothing under it drops the instant the capture's sim starts and takes the whole plant with it. The garden row also has to sit clear of any column that loose material falls down: its first home in the bottom band was directly under the sand pile, and the capture showed two exhibits buried. A glass bloom placed beside the lava pool cannot evidence anything — it sits inside lava's own halo — so the vitrify exhibit is deliberately somewhere else. And the showcase is a *live* scene: it is loaded into the running app and captured a beat later, so an exhibit painted in a state the sim will immediately leave does not survive to the picture. The garden row's crown energies sit below `CROWN_RESERVE` and above the shed floor for exactly this reason — otherwise the bud exhibit opens into a head before the shutter. The two spent exhibits are the deliberate exception: their crowns sit *under* `POLLEN_RESERVE` because that is what makes them seed heads, and only the crown does. Their petals stay pinned at the shed floor of 45, so the head cannot start dropping petals mid-capture.

The composite that visual QA saves must draw the glow layer *over* the base canvas with the live layer's settings (screen blend, `blur(16px) saturate(1.35)`, alpha 0.9). It once drew glow underneath the opaque base, which silently reviewed every night light as though it did not exist; keep `saveSandboxComposite` in `scripts/visual-qa.mjs` in sync with `.glow-canvas` in `styles.css`.

The room captures are part of the visual QA contract. They should stay calm behind the sandbox and panels: if a photo becomes too busy, literal, or high-contrast, tune the scene metadata in `sceneEnvironments.ts` or replace the asset and update `ASSET_CREDITS.md` in the same change.

This is still procedural pixel art, not photorealism. The target is fast material recognition at normal play zoom: ice should read as clear and fractured, lava should read as hot cracked crust, vapor should feel soft and puffy, and liquids should have connected surfaces. Contact cues are renderer-only: they describe interaction between materials without adding new simulation state. Keep actual chemistry and movement rules in Rust/engine code, and treat realism work as targeted polish rather than a reason to keep widening the renderer surface.
