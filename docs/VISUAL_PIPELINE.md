# Visual Pipeline

The sandbox renders as a grid of cells, but the grid does not need to look flat. Neighbor-aware color rules make materials recognizable by texture and silhouette, with facets, puffs, heat seams, liquid surfaces, and subtle local light layered on the same renderer boundary.

## Layers

- Wash canvas: the painted night behind the board (`rendering/nightWash.ts`, the owner's B2, 2026-10-29), a still watercolour of deep blue, indigo and violet with dried tide lines and paper grain, painted at 4 px a cell with at least 16 cells of sky past each edge, and more when the frame leaves a wider margin (`washMarginFor`), so a snapped board's margin is sky too. Postcard, clip and visual QA draw the board's part of it under the base. Harnesses measure air against `washAt(x, y)`, the same pixels averaged per cell.
- Base canvas: crisp pixel data for the simulation, always one pixel a cell (220x140), which every export, capture and audit reads. Open air is transparent in it; a lit or outlined air cell (ember sparks, a meteor's halo, stardust's twinkle, a head's outline) is a colour laid over the wash at an opacity.
- Display canvas: what is shown instead of the base under the "smooth" fit — the base blown up nearest-neighbour to the next whole multiple, which the browser scales down to fill the tray. Where the board sits, and which of the two is shown, is `rendering/pixelFit.ts`: every cell must reach the screen at one size, and `npm run pixels:even` measures that on screen. Below 2x, where it keeps at least 90% of the board, the base is shown instead at a whole number of device pixels a cell, centred ("snap"); everywhere else the fit smooths.
- Glow canvas: blurred additive-feeling light for fire, lava, ember, stardust, meteor, moonwater, pollen, flowers, cosmic moss, and firework sparks. Four materials reach it only in a particular state — an attuned wellspring, a lit rocket grain, glass while the vitrify flash is still cooling (`age < 70`), and constellation-etched stone — so `hasGlow` is a predicate over `(kind, flags, energy, age)`, not a set membership test. New rock reaches it too, by `crustHeat`, which has to look at what is near the cell and so is asked apart.
- Motes canvas: full-screen room dust, separate from the simulation.

Smoke and steam are not on the glow layer: they are lit *by* sources rather than being one, and an earlier shared floor had a kettle out-glowing the fire boiling it.

## Cell Rendering

Each frame, `renderer.ts` asks `materialColor.ts` for a color per cell. That color is built in three stages:

1. Palette lookup from `materials.ts`.
2. Broad animation and state treatment, such as fire pulse, water shimmer, or seed sprout tint.
3. Shape-language treatment in `shapeLanguage.ts`, such as ice facets or stone cracks.

## Shape Language

Shape language is intentionally procedural. One entry per material: how it looks, the function in
`rendering/shapeLanguage.ts` that draws it, and the gate that holds it. Why each look is what it is,
and what was measured, tried and dropped on the way, is in the numbered records in
`docs/decisions/` that each entry links. Read the record before changing a look it covers.

### Sand

Grain speckles, warmer exposed surfaces, a sunny and a shaded slope, quartz glints on the dry surface, and damp/heat contact tint. `sandColor`. Why: [0029](decisions/0029-solids-break.md).

### Soil

Horizontal **beds** in soil's own palette (read from `materials.ts`, never copied), with roots, organic pockets, damp contact and moss/moonwater-adjacent green; pebbles come from a tile in `solidFields.ts`. Soaked soil goes dark, with a glisten on its surface row. `soilColor`. `renderer:probe` gate 9 keeps soil and wood on different axes of texture, since by colour they are the closest pair in the group, and gate 12 keeps an oil slick visible on it. Why: [0005](decisions/0005-soil-beds.md), [0029](decisions/0029-solids-break.md).

### Seed

Drawn as the seed of the flower it will grow into (`SEED_LOOKS`: a sunflower's striped black, a poppy's slate, a daisy's buff, a bluebell's glossy blue-black), one grain a cell, lit on its top left, with a seam only where it sits on another seed. A painted patch is a mix, because each cell takes its species when painted. Green only once fed (wet, rooted or moonlit), then the sprout climbs; a dry seed on dry soil keeps its colour. `seedColor`. `renderer:probe` holds the species apart as patches and as single grains, a dry seed apart from the same seed watered, and a mound apart from the nearest other loose material. Why: [0031](decisions/0031-sculpted-heads-seeds-pollen.md).

### Ice

Pale at a thin rim and bluer through a thick block, long white fracture planes, and trapped bubbles. A crack from a landing is stronger than those planes, with a shaded side, and fades as it closes; a splinter that has set off is a bright glint. The sim marks both cells and their ages carry the timing, so the crack races and nothing here remembers. `iceColor`. `renderer:probe` "ice where a meteor lands". Why: [0029](decisions/0029-solids-break.md), [0042](decisions/0042-ice-cracks.md).

### Wall

Brick-like structure with one tone to a block, mortar lines, lit exposed edges, chips, and heat/wet/plant staining. `wallColor`. Its joints are redrawn over damp, frost and cosmic weather (`renderer:probe`, solids). Why: [0029](decisions/0029-solids-break.md).

### Stone

Broken faces, each a plane tilted to the light, cracks that run and show through weather, damp edge staining, lichen flecks, and warm heat contact. **Sandstone** — stone carrying `CELL_FLAG.Bedded`, laid down as sediment rather than cooled from lava — is drawn in two-row strata with a dark bedding plane between layers, a pale grey-buff, and none of the igneous block and crack structure. **New rock**, stone that water has just made of lava, starts orange and cools from the outside in, its upright splits last, over about nine seconds: `crustHeat` in `freshCrust.ts`, which its light and haze ask too. See the slow world below for where sandstone comes from and `SANDSTONE_BEDS` in `shapeLanguage.ts` for why every colour in it is where it is. `stoneColor`. `renderer:probe` gate 10 holds sandstone apart from sand, lava rock and wall, and "new rock, still hot" plays a pour into a pond. Why: [0005](decisions/0005-soil-beds.md), [0029](decisions/0029-solids-break.md), [0036](decisions/0036-new-rock-cools.md).

### Smoke and steam

Drawn as air, not as cells, once every cell is down (`rendering/plume.ts`). Each cell of vapour is a soft puff that widens, thins and leans as it climbs; the lean is the breeze at the tick it was born, so a curl rises whole. Puffs add up into the open air round them in seven steps of opacity, are lit from the upper left and by the cast light, and stop at anything solid. Smoke starts dense and sooty and pales as it climbs, steam starts white and only thins. Over 4% of the board in vapour, all of it thins, so a great fire leaves the night showing. Smoke carries dry soot cues, steam wet condensation and frost cues, and hot steam still billows into bodies in the sim (`billow`, `FLAG_PUFF`). `colorForCell` answers for one cell of vapour on its own, which is what the audits ask. Why: [0051](decisions/0051-curling-smoke.md), [0017](decisions/0017-steam-billows.md), [0027](decisions/0027-heat-one-scale.md).

### Water and moonwater

Connected surface highlights, lower shadow, heat-contact brightness, ordinary water earth/oil/life contact ripples, and moonwater hard-surface/oil/life shimmer. Plain water moves as a body (`waterCurrent`): its speckle is calmed toward a tone set by depth, depth is drawn as absorption toward navy (red goes first, then green, blue last), slanted bands drift through it, glints travel the surface, foam marks where water lands, and a falling thread whitens and stretches as it falls. Moonwater takes the same absorption toward indigo (`moonwaterCurrent`), with slower bands running the other way, and keeps its crescents and pulse. Hot and sooty water skip the current. Water and moonwater count as one body for depth, so a violet wisp does not start the depth again beneath it, and moonwater with ink still to spread is a stronger violet. Water a landing threw up is drawn by its place in the splash, which the sim carries in its age: white at the torn edge of each sheet and pale in its body, with one cell in four glinting, and a bright front to the ring (`sprayColor`, [0043](decisions/0043-pond-crown.md)). All of it is drawn from neighbours and the clock. `liquidColor`. `renderer:probe` plays a painted pour on the real engine ("water that moves", "moonwater's depth"). Why: [0026](decisions/0026-water-moves.md).

### Oil

A dark slick whose colour follows its thickness: a film one or two cells deep shows interference colours in slow swirls (`oilFilm`), and a pool keeps a fainter film on top over amber and then near-black. A one-deep sheet on soil or char takes a teal petrol film instead. A **sheened** slick (stardust's cosmic flag) is drawn last of all, in drifting two-cell rainbow bands with glints, and its flame leans toward the firework hues. `liquidColor`. `renderer:probe` gate 12 (a slick on soil), the sheen sweep, and "moonwater's depth, oil's film". Why: [0009](decisions/0009-oil-sheen.md), [0013](decisions/0013-oil-sheet.md), [0028](decisions/0028-oil-thickness.md).

### Stardust

A calm amethyst drift with pinpoints of starlight: a grain keeps its shade as it falls (told by `variant`, which rides with it), its stars shine and fade along the fall, slow clouds of rose pass through the heap, and a grain falling alone is all sparkle. Paler near moonwater. `stardustColor`. `renderer:probe` plays a painted drift (no static, stars but no stripes, clear of moonwater). Why: [0033](decisions/0033-fast-lights-leave-streaks.md).

### Fire, lava and embers

Heat cores, exposed flame tips, cooling crust, glowing seams, and ember-dark edges. Colour is temperature on one scale shared by fire, lava and embers, black-red through orange and yellow to white, and each keeps what makes it itself. Fire is hottest inside and coolest at its tips, its licks running up the flame. Lava is a calm, mostly dark body that churns over seconds, with shifting hot veins, a crust of dark plates and cracks showing the heat, all dimming as it cools. Lava a landing threw up is drawn by its part of the splash and how long it has been up, which the sim carries in its age: the crown an even orange, each blob near white as it leaves and dull red as it lands, darker at its rim and underneath, and one back in the pool skins over nearly black before it melts in (`moltenColor`, [0044](decisions/0044-lava-crown.md)). `fireColor`, `lavaColor`, `emberColor`. `renderer:probe` "heat, as heat behaves". Why: [0012](decisions/0012-water-is-temperature.md), [0014](decisions/0014-lava-is-never-overwritten.md), [0018](decisions/0018-lava-is-thick.md), [0027](decisions/0027-heat-one-scale.md).

### Ember and char

Pulsing heat cores that dim into cold char, with spark flecks above hot beds and glowing cracks along a log's grain. A bed that has gone out wears pale, matte, glowless ash where it meets air, full by the moment the sim calls the ember out; a soaked bed grows none. `emberColor`. `renderer:probe` gates 1, 2 and 2b hold char against the tray, wet against dry, and against its hearth. Why: [0002](decisions/0002-ember-ash.md), [0019](decisions/0019-burning-log.md).

### Meteor

A dark, cold rock inside a warm halo: the heat lives on the glow layer (`#ff7a30`), never in the rock, which has no hot nose and no glint in flight, and in the burning tail behind it (see Streaks). `airborne` mirrors the sim's own movement test, so a rock falling through smoke or steam, or inside a falling mass, is drawn in flight. `meteorColor`. `renderer:probe` gate 8 holds it apart from fire, sparks and stardust. Why: [0006](decisions/0006-meteor-cold-core.md).

**Where it lands** a low roll of dust spreads out both ways along the ground, in a pale version of whatever was hit. Not on loose sand: the sim throws the sand itself ([0041](decisions/0041-sand-splash.md)), and dust hid it. Nor on ice, which has none in it ([0042](decisions/0042-ice-cracks.md)), nor in a pond or a pool of lava, which go up instead ([0043](decisions/0043-pond-crown.md), [0044](decisions/0044-lava-crown.md)). `rendering/landingDust.ts`, drawn before the streaks. `noteLandings` sets each tick beside the one before to find the landings, so a harness has to draw every tick through `renderSandbox`: a single frame of a finished board has no dust in it. `renderer:probe` "dust where a meteor lands". Why: [0037](decisions/0037-landing-dust.md).

### Moss, fungus, mushrooms and wood

**Moss** is drawn by depth under more mat (`coverAbove`): a lit crown shaped into cushions (`MOSS_CUSHION`), a shaded flank, and dead moss beneath. **The fungus mat is mycelium**: a lit skin in the colour of what it eats, over dark matter threaded with pale hyphae (`MYCELIUM`); spores fleck only the skin. **Mushrooms are sim cells** (`update_mushroom`), drawn by offset from the base out of `MUSHROOM_ART`: six original designs, rotting when their base is gone, browning past `MUSHROOM_LIFE`, darker when wet. **Wood** has upright grain round knots from a tile, end-grain, and char, damp, oil, heat and cosmic contact cues. `growthColor`, `mushroomColor`, `woodColor`. `renderer:probe` holds the art to `MUSHROOM_SHAPES` in both engines, and wood's grain off soil's axis (gate 9). Why: [0029](decisions/0029-solids-break.md), [0030](decisions/0030-moss-fungus-mushrooms.md).

### Glass

A mostly see-through pane: the interior starts from the night sky under a whisper of mint, so the rims and a drifting diagonal sheen band carry the identity. Fresh panes flash warm as they vitrify. Condensation is a thin haze of beads streaked by clear vertical runs, which read darker than the fog because a drop has wiped the pane. `glassColor`. Why: [0001](decisions/0001-glass.md).

### Pollen, stem and flower

Pollen bobs in the colour of its own flower's pollen. A stalk is a cooler, bluer green than its leaves, woody olive at its foot and darkening into a collar under the head; a leaf is told by age, fresh near the head and deeper low on the plant, lit on the side facing the light. A bloom is a cluster of Flower cells whose roles are read off state the sim already keeps: a dry seed head (the sim's own spent test), an unopened bud, the disc, or a petal drawn by where it sits in its head. An open head is sculpted as a lit dome in four tones of its own colour (`HEAD_RAMPS`) on its `HEAD_ART` grid and outlined on open air in a deep shade of its own colour (`headRing`). Weather is drawn as what it is: dew beads, frost in from the rims, char with an ember line, moonlight silvering the plant's own colours. Seed heads are dry and speciesless except the poppy's capsule and the sunflower's disc. A shed petal is drawn as its flower's petal, tumbling, then browning. `pollenColor`, `stemColor`, `flowerColor`, `headColour`, `seedHeadColour`, `shedPetalColor`. `renderer:probe` gates 3, 4, 6, 6b and 13, leaves, and sculpted heads, seeds and pollen. Why: [0011](decisions/0011-flowers.md), [0016](decisions/0016-head-outline.md), [0021](decisions/0021-fallen-petals.md), [0024](decisions/0024-big-heads.md), [0025](decisions/0025-garden-pacing.md), [0031](decisions/0031-sculpted-heads-seeds-pollen.md).

### Rocket

Crimson grains with paper flecks when inert, a bright white-gold firework head when lit, with exhaust under it (see Streaks). `rocketColor`.

### Spark

White-hot birth, a firework hue that reads apart from cool stardust, glitter blinks, and an ember-red fade. A spark a rock or a climbing rocket sheds is hot metal instead, and cools down the heat scale (`trailHeat`). The hue rides on `variant`, the spark's birth direction, so a spark keeps its colour as it flies and opposite arms of a shell match: four hues (gold, rose, mint, sky) make a four-fold starburst. A star shell (a rocket a meteor lit, its sparks carrying the cosmic flag) is violet starlight in `STAR_HUES`, fading toward stardust's violet. `sparkColor`, `starSparkColor`. `renderer:probe` gate 11. Why: [0004](decisions/0004-spark-hues.md).

### Streaks

What a fast light leaves behind it in open air: a meteor's tail, a lit rocket's exhaust, a shell spark's ray along the way it was thrown, and a splinter of ice while it is quick. `rendering/wakes.ts`, called by `renderer.ts` once every cell is down, so a streak never hides a cell. `renderer:probe` judges a ray by where its spark was a tick ago. Why: [0033](decisions/0033-fast-lights-leave-streaks.md).

### Wellspring

A dark basalt, rune-carved block with a chiselled rim whose lit and shadowed faces are exclusive on a thin section, so even a small stamp reads as a bright ring with a dark eye. Its states are told by brightness, not hue, because attunement borrows every material's colour: dormant shimmers pewter, attuned runes glow with the remembered material lifted toward light, listening (held under ice) goes dark under frost pips, and learned is lit with what it learned under a light rime. Each state also washes the block's body weakly, so it survives a large brush; chill is drawn only on the cells the sim stills. Attunement is per cell, so a large block is an attuned shell round a dormant heart, and that look stays. `wellspringColor`. `renderer:probe` gate 5, swept over brush radius. Why: [0003](decisions/0003-wellspring-states.md).

### Nearby light

Three things, from closest to furthest. **Contact:** a cell touching heat or cosmic matter changes its own drawing, in `shapeLanguage.ts` (`HOT_LIGHT_KINDS`). **Cast light:** `rendering/castLight.ts` works out how much light reaches every cell and lays it on the surface there; it crosses air and clear things, fades, and stops at solids, so walls cast shadows. **Haze:** the blurred glow canvas over everything, which fogs the air and passes through walls.

Cast light runs once in `renderer.ts`, after every cell is coloured and before the streaks, so `colorForCell` alone does not show it: a harness that wants the picture a player sees must go through `renderSandbox`, as gate "light that lands on things" in `renderer:probe` does. `burns` says how bright a material is, `takes` how much of the light shows on it, `clarity` what lets it through. New rock is a light by its own heat, `CRUST_BURNS`. A new glowing material needs a line in `burns`, and one told by its hue needs a share in `takes`. Why: [0035](decisions/0035-light-lands-on-things.md).

### Interaction cues

Water near heat brightens toward steam, ordinary water picks up earth/plant/oil contact, oil warms at hot edges, lava near cool liquids darkens into crust, moonwater near life or hard surfaces becomes pearly blue-violet, and newly cooled stone picks up a faint wet edge.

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
- A bloom arrives as a closed bud and opens petal by petal into a head around the rooted crown, dusts pollen from the head's open faces, then sheds its outer petals as drifting motes while the ones nearest the crown dry on the stalk as a seed head ([0040](decisions/0040-seeds-flung.md)). The bud wears the colour it is about to open; the seed head is dry husk in every species. That contrast is the garden's clock, and it is the one a returning player reads first — an absence ends on a bed of buds or a bed of husks, and those must not be the same picture.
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

  **BLOOM_SHAPES exists in two places** — `sim/src/lib.rs` and `app/src/engine.ts` — and parity compares only the species its scenarios bloom. `npm run renderer:probe` parses both and fails when any of the eight disagree. The showcase reads the engine's table rather than keeping its own, because a hand-kept copy goes stale and exhibits heads the sim cannot grow.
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
    nowhere to go never moves. A pour loses about 9% on the way in, and lies level in seconds
    ([0048](decisions/0048-water-finds-its-level.md)).
  - **A puddle on open ground dries** as a faint mist: a small one in 350-1,650 ticks, one
    poured at the default brush in 1,400-2,550 — roughly twenty seconds to two minutes of
    play. This was first written "15-30 seconds", which is those ticks read at 60 a second;
    the app runs about 20 (see `TICKS_PER_SECOND` in `scripts/interaction-scenes.mjs`). Its cells never
    settle — they hop sideways forever — so it evaporates, where a pond that fills its
    basin does not.
  - **Lakes are a feature.** A default spring settles at ~7% of the board (`SPRINGS_HOLD`), a real
    pond that stops growing.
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

- A meteor's landing shakes petals and pollen loose from the open flowers near it (`shake_flowers`, [0039](decisions/0039-landing-shakes-flowers.md)): petals fly off away from the rock, and pollen lifts, hangs and then blows after them (`ride_gust`). The head stays whole. A shaken petal is drawn by the energy it kept from its flower, so it is as fresh as the head; a wilted one is drawn spent. Two cells of anything solid shelter a flower.
- From a dry seed head the same landing flings seeds (`shake_seed_head`, [0040](decisions/0040-seeds-flung.md)), away from the rock and from the outside of the head in, with scraps of husk that fade as they fly. A flung seed is drawn on its lit side, or the dark ones are lost against the night.
- Stardust touching ordinary water charges it into moonwater, and the violet sinks through the pond in wisps like ink (`sink_ink`, [0038](decisions/0038-ink-in-the-pond.md)). Each cell it turns costs one ink, the ink comes out of the grain, and painted moonwater has none.
- Moonwater can clean oil into stardust instead of being blocked like ordinary water.
- Meteor contact with moonwater produces a stardust burst, giving cosmic materials a visible special-case outcome.
- A falling meteor sheds sparks in its wake, flung straight down or down and out to either side, so a shower's tail fans into a glittering cone — and those sparks can light rocket fuses and oil it passes, or hiss into steam over water. Shed sparks cool down the heat scale (0033). A dab strings out as it falls, each rock hanging over the sparks and rocks below it, so most of it comes down as a shower (0034).
- **Sparks light oil**, and only oil: oil asks whether a spark touches it, while Spark stays out of `is_hot`, so a spark beside a plank or a block of ice does nothing. Fireworks raining onto a slick set it alight.
- **Stardust gives oil a firework sheen.** Stardust settling on a slick sets the cosmic flag on the oil it touches, and the sheen spreads cell to cell through the slick (1 in `SHEEN_SPREAD` a tick beside a sheened cell), so a dusted pool turns rainbow within a few seconds. Lit, a sheened cell burns as cosmic fire, drawn in the firework hues with a glow that steps through them, and throws one spark up or up-diagonally. Painted oil sits at energy 0, and `age_and_decay` drops the cosmic flag from any cell at 0, so the sheen lifts the oil to 36 as stardust's stone etch does.
- A cosmic-charged fungus sows a stardust grain instead of spreading as it digests, spending the charge: the fairy ring.
- A fungus mat that is still feeding pushes up mushrooms into open air above it (2026-12-16): a mat cell at least `FRUIT_AGE` (60 ticks) old, touching food, with its column clear, wins a 1-in-`FRUIT_ODDS` (12) roll, and only then is the whole design checked for room and for another mushroom within `MUSHROOM_REACH` (11 across, 12 up). The base opens its design a cell at a time, about a cell every other tick; it rots to soil after `MUSHROOM_LIFE` (1,800 ticks, about 90 s) and any cell whose base is gone crumbles to soil. A mushroom rising within four cells across and three up or down of a charged mat cell is the blue cone, whatever its own cell's design (`FRUIT_CHARGE_X`, decision 0032). Mushrooms are fungus cells carrying `FLAG_FRUIT` (the windborne bit), the base `FLAG_FRUIT_BASE` (the rooted bit); the design is the cell's variant. A checks-only-the-column version left a stalk foot unopened whenever a dab's leftover bump sat beside the base: the interaction audit passed 10 of 16 seeds on it, 16 of 16 now.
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
  260 cells. Now it is deliberate: once the springs hold 2,150 cells (`SPRINGS_HOLD`), about
  **7% of the 220x140 board**, all they poured mists at rest as well as on the move
  ([0048](decisions/0048-water-finds-its-level.md)). `npm run water:budget` measures it.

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
  open head is an ADJACENCY question, not a count: a spent crown is still a Flower cell, as are
  the dried petals round it, which are not counted, and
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
