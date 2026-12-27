# 0044. A landing in lava throws glowing blobs off a thick crown, and then one big one

- **Date:** 2026-12-27
- **Decided by:** the owner, from three moving mocks and then two mixes of the first two, beside the game as it was
- **Status:** accepted. [0045](0045-thin-lava.md) amends it: thinner lava splashes too, and no blob clears the bank

## Decision

A sim rule in both engines. A rock that lands in a pool of lava heaves up a crown four cells thick. Its lip lets go of
glowing blobs, which trail strings of drops and cool from yellow to a dull red as they fly. As the crown slumps, one
big blob climbs out of the middle on a neck that thins and breaks. What comes back down in the pool sits there as a
dark lump for a few seconds and melts in. What clears the bank lands as rock with a scorched skin.

- **The pond's machinery, thicker.** Lava is dug out of the pool, thrown by the same rule as water (0043), and draws
  nothing from the RNG. It rises more slowly than water and hangs longer. There is no ring, no jet and no levelling:
  lava is too thick for them (0018).
- **It moves as one body.** All the lava in the air is lifted off the board, moved and set down each tick. Moved a cell
  at a time, as water is, a blob smeared into a streak.
- **Only a pool splashes:** five deep and five across. Thinner lava had not enough in it, and threw bits of blobs; it
  swallows a rock as it always did. Rocks that land close together share one splash, and eight or more make it bigger.
- **The garden is safe.** Lava in the air touches nothing: it lights, boils, dries and melts nothing it passes. Off the
  pool it is rock by the time it is down. In the pool it never heaps up against a bank, where it would light what grows
  there. A landing still lights what it always did, by the fire of the rock itself. Not so in a pool dug in bare soil
  until [0046](0046-lava-melts-stardust.md).
- **The splash fits its pool.** It leans out only as far as the lava goes, all but two small blobs, one to each side,
  which may clear the bank.
- **The pool stays a pool.** What falls inside it is lava, even where the splash has bared the bed. Dust and lone pebbles
  buried by it float up.
- **Nothing in the air is overwritten, and it goes through nothing solid.** It swallows flame and sparks, and trades
  places with smoke, steam and dust.
- **The splash is not saved.** A board loaded in the middle of one lets the lava in the air fall.

## Context, measurements and what was dropped

- **Flying blobs alone** (mock A) and **a thick crown with one big blob** (mock B). The owner asked for a mix.
- **The crust breaking up**, its plates pushed away from a white-hot pool (mock C). Not picked.
- **The blobs fly, and then the big one** (mix 1). Not picked over the crown throwing them (mix 2).

| Most over 6 seeds | before | now | mix 2 |
|---|---|---|---|
| Lava in the air at once, small dab in a wide pool | 0 | 135 | 139 |
| the same, default brush | 0 | 221 | 225 |
| Highest above the pool, small dab, in cells | 0 | 23 | 23 |
| the same, default brush | 0 | 35 | 35 |

| Average of 6 seeds, against a pool left alone | now | mix 2 |
|---|---|---|
| Lava turned to rock: small dab in a pool 106 wide | 1 | 0 |
| small dab in a pool 37 wide | 29 | 17 |
| default brush in a garden pool 45 wide | 51 | 73 |
| Moss burnt beside the garden pool | 0 | 186 |
| Wood burnt beside it | 0 | 134 |

The build departs from the mix in two places. The mix set fire to the garden, which the owner was told would be
stopped. And in a small pool the mix threw only 38 cells, bits of a blob here and there; now a blob goes whole or not
at all, so more goes up there and more of it clears the bank.

Tried and dropped on the way:

- **Landing where it touched.** Cells stacked into spires of rock up to 40 high over a bared bed, and strings stood on
  end on the banks. What lands now tumbles to the lowest ground within two columns, and in the pool goes where there is
  room.
- **Every blob free to clear the bank.** A shower turned a third of a small pool to rock.
- **Floating every pebble up.** New stone is a pebble for its first ten seconds, so a freshly painted bed floated up
  through its own pool. Only a lone one does.
