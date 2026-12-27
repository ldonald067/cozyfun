# 0046. Stardust melts in lava

- **Date:** 2026-12-27
- **Decided by:** the owner, on being told that a shower on lava dug in soil could burn the garden down
- **Status:** accepted. Closes the fault left open in [0045](0045-thin-lava.md)

## Decision

A sim rule in both engines. Lava at rest melts a grain of stardust beside it, one chance in 40 a tick for each cell of
lava the grain touches. Lava in the air touches nothing, as before (0044).

## Why

A splash opens a hole to the bed of the pool, and the dust of the shower falls down it. In a pool dug in bare soil the
dust charged the bed, the bed greened to wet moss, the moss ran out through the soil under the garden, and the lava lit
it. Most of it happened after the first twenty seconds, which is as long as the first count had watched.

A default brush of meteors, 60 seconds later. "Burnt" is over 300 cells of soil gone:

| Pool dug in soil | | Before lava splashed | 0044 | 0045 | Now |
|---|---|---|---|---|---|
| 45 wide | burnt | 0 of 48 | 11 of 96 | 27 of 96 | 0 of 96 |
| | its wood lost | 0 of 48 | 11 of 96 | 23 of 96 | 0 of 96 |
| 45 wide, four showers | burnt | | | 9 of 24 | 0 of 24 |
| 17 wide, wood four cells off | burnt | 16 of 36 | | 31 of 36 | 1 of 36 |
| | its wood lost | 17 of 36 | | 32 of 36 | 13 of 36 |

The wood beside the narrow pool goes as often as it did before lava splashed.

**It hardly shows.** The violet over a landing goes out by itself within a few seconds, and only what lingered did the
harm. Grains left on the board after a shower on a wide pool: 41 then and 38 now two seconds after it lands, 25 and 14
after three, 5 and 1 after five.

**The odds have room.** One in 8 and one in 80 saved every garden too. One in 40 leaves the violet more time than one in
8 and the bed less than one in 80.

## Tried and dropped

- **Melting only the dust right under lava,** which is all that a covered bed needs: 10 gardens in 48 still burnt.
- **Keeping moss off soil that touches lava:** 13 in 48. The moss is past the edge of the pool by then.
- **No greening within three cells of lava:** 5 in 48. The bed greens while the hole is open and no lava is near.
