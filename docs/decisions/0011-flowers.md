# 0011. Flowers: life stages, petals by place, weather as what it is

- **Date:** 2026-10-19 and 2026-10-22
- **Decided by:** the owner, from the design canvas
- **Status:** accepted

## Decision

**Flowers** (2026-10-19, 10-22): weather drawn as what it is, readable life stages;
moonlight keeps each species. Seed heads stay dry and speciesless except the poppy's capsule
and the sunflower's disc. Depth comes from an own-hue outline round each head, not lighting
from above or petals drawn inside a cell. The tulip is a cup and the bluebell nods. The big
heads (2026-10-29, above) superseded the small heads' per-species marks and the rule against
a dark rim inside the head: each big head's design has its own rim, and the outline ring
sits outside it.

## Context, measurements and what was dropped

Pollen/Stem/Flower: bobbing motes the colour of their own flower's pollen (since 2026-12-17: lilac off a poppy, orange off a sunflower, gold off a daisy; 23 of 28 species pairs read apart, against 9 when every puff was gold), a grain now and then catching the light; climbing stalks whose leaves are real cells; since the realism pass of 2026-12-16 the stalk is the cooler, bluer green, woody olive at its foot and darkening into a collar under the head, and a leaf is told by age, a fresh yellow-green near the head and a deeper green low on the plant, lit on the side facing the light, with a long leaf's tip lit brightest (`renderer:probe` holds a leaf 24 from its stalk and the youngest leaf 100 from the oldest; before it they measured 4 and 0); and blooms built from a cluster of Flower cells. Since 2026-12-17 an open head is sculpted: lit as a dome from the top left in four tones of its own colour (`HEAD_RAMPS`, stopping short of black and white, which pulled the species together), its rim giving way to petal on the lit side, its heart stippled into florets, and its crown left flat because the crown is the cell that becomes the seed head (shaded, it came within 45 of the husk; flat, 101). Moonlight weighs a cell's paleness without the sculpt's lift, or the highlights drew two pinks to 33. `renderer:probe` holds a head's lit half 120 from its shaded half (162; flat, 0). A bloom cell's role is read off state the sim already keeps, not off new cell data: a rooted crown past `PETAL_SHED_AGE` with its budget under `POLLEN_RESERVE` is a dry seed head, a rooted crown with no Flower neighbours is an unopened bud, the rooted crown with petals around it is the golden disc, and everything else is a petal. **Spent is the sim's own three-term test, not "has no petals left"** — the same three terms `slow_step` reads before it sows, so what looks like a seed head is exactly what sows while you are away. A bare-crown test would draw one essentially never: measured on a real garden, a crown runs its budget to zero by ~1200 ticks but the head almost always keeps a stubborn petal, which is the identical trap that left the sow rule dead on arrival. The seed head stays **dry and speciesless** — it reads as an ending, never as a ninth flower colour, and `renderer:probe` holds every one at least 60 from its own bloom (168 at the worst species) — but the two whose seed heads everyone knows keep their own dry form: a poppy's green capsule dries to a pale tan one, and a sunflower's olive middle ripens into a dark disc of grey seeds. The other six are husk. The crown is the cell that changes stage, so `renderer:probe` also holds each living centre at least 45 from the seed head it becomes, with its last petals still on (52 at the worst species); review caught a first pass at 25 for the poppy and 12 for the sunflower, which the check against the petal colour could not see. Before it had a branch of its own, a bud and a spent crown of the same species rendered **52-66 redmean apart** at the cell, barely over the distance the contrast gate demands between two different *materials*, so the two ends of a plant's life were one picture; they now sit **70 apart at the worst species, phase and age** the sim can produce (`npm run renderer:probe` sweeps it; 118-216 was a sample presented as a range), and a spent crown renders identically whether or not petals are still hanging on it, because the test is the sim's, not a petal count. Petal hue comes from the cell's `variant` alone — one flat garden hue per plant — because deriving it from a per-cell hash turned a multi-cell head into confetti. Counting neighbours cannot find the disc on its own: the stem takes one of the crown's four cardinal sides, so no cell in a real head ever has four Flower neighbours.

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
