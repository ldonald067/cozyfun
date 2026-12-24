# 0039. A meteor's landing shakes petals and pollen loose

- **Date:** 2026-12-23
- **Decided by:** the owner, from three moving mocks beside the game as it was, then two mixes of the two they liked
- **Status:** accepted; adds to the shower of [0034](0034-meteor-shower.md) and the dust of [0037](0037-landing-dust.md)

## Decision

Where a rock lands, the open flowers within 26 cells either side let go some petals and pollen. The petals are
thrown away from the rock at once. The pollen lifts off the head as a cloud, hangs a moment, and then the wind takes
it the same way. Before, a landing burned what it touched and the rest of a garden did not stir. It is a sim rule,
`shake_flowers` and `ride_gust`, in both engines.

- **What is shaken loose is extra; the head stays whole.** A head that has finished opening never fills a
  gap: with a third of the petals gone, not one came back in 75 seconds in any of six gardens.
- **A petal is as fresh as the head it left.** It keeps the flower's energy, and is drawn by it; a petal that wilted
  off is drawn spent, as before.
- **Fewer let go farther from the rock.** A frozen flower holds its petals, and a bud has none to lose.
- **Two cells of wall, stone, glass or wood shelter a flower. One does not,** or the first pebble of a shower would
  hide a garden from the rest of it. Soil, sand and moss are ground, and the gust rolls over them.
- **The gust climbs four cells before it spreads.** A rock often falls into a dent in a stone path, and the sides of
  the dent sheltered flowers in plain view.
- **A falling rock burns up a mote under it and falls on.** A rock used to burst on a mote as if it were the ground.
  That was rare, but the cloud its own shower raises made it one rock in ten.

A mote is marked with `FLAG_WINDBORNE`, `FLAG_DRIFT_EAST` and, for pollen, `FLAG_LIFTED`. All three are bits a save
already keeps, so a gust saved in the air goes on blowing.

## Context, measurements and what was dropped

- **Petals fluttering straight down** (mock A). Lost against the head they fell from, and easy to miss in a shower.
- **A burst of pollen that hangs** (mock B) and **petals and pollen blown away together** (mock C). The owner wanted a
  mixture of the two.
- **Pollen hanging round the head while petals fly** (mix 1). The other mix. Pollen is lighter than a petal, so it
  looked odd left behind.

One default dab of meteors on a bed of twelve plants, 40 gardens each:

| | before | with the gust |
|---|---|---|
| Flower cells left after 30 s (median) | 92% | 91% |
| Stalk cells left after 30 s (median) | 93% | 91% |
| Motes in the air at the peak (median) | 24 | 125 |
| Rocks that burst on a mote, of about 1,050 | 25 | 0, or 95 without the last rule above |

Fire and the number of seeds lying about come out as before, within the spread between gardens. The heaviest shower
tried, five of the largest brush at once on a full board in bloom, takes under 1 ms a tick.
