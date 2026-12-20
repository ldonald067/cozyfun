# 0025. The fuller garden, and a spent garden stays

- **Date:** 2026-10-29
- **Decided by:** the owner
- **Status:** accepted

## Decision

**The fuller garden** (2026-10-29): A + B from `.tmp/garden/garden-sheet.png`. A stalk is 7
to 10 cells (budget 365 + 55 per variant step, cosmic one more), leafed since 2026-12-16 at
every third segment, alternating sides, the lower two leaves two cells long (the owner's pick
from a mock: a leaf on every segment read as a zipper; with leaves no longer flanking the
base, a meadow grows a plant or two more, 22 to 23-24 per 220-wide bed, so each head has a
little less room); a head holds its petals for `PETAL_SHED_AGE` 3600, so a bed watered once
is in full bloom for about three minutes, where it was one, and bare by four, where it was
two. The same age is when a crown is a spent seed head, so the night sows only from heads
that had gone to seed when the player left: about four minutes after blooming, where it was
two. `slow-world:audit` plays in 4400 ticks for that and asserts the night itself sowed (at
2400 it passed on catch-up dice alone; review). A stalk's budget, up to 585, now survives a
scene load; both loaders cut it to 255, and a stalk saved mid-climb came back five cells.
Measured first, the premise it was offered on was wrong: plants were already 4 to 7 cells
with 1-2 leaves and 10-16% leafless, not mostly 4-cell and over half leafless.

**A spent garden stays as it is** (2026-10-29, from `.tmp/garden/rebloom-sheet.png`).
Watering it again already brings it back: water feeds a flower's energy, so a spent head
opens again, and a bed gone to seed reopened 22 of ~24 heads within 30 s and held them
about 3.5 minutes. The rain room's rain is too light to do it (about 1 head in 5 minutes).
Not picked: any fresh water on a plant waking it (about 3 heads in 5 minutes of rain), and
plants withering after going to seed so their seeds regrow (about 13 heads at its peak, the
seed-head stage mostly gone). Prototypes in `.tmp/garden/rebloom.py`, numbers from
`rearc.mjs`, film from `refilm.mjs`. A re-watering has to be poured above the plants: the
brush writes over whatever it covers.
