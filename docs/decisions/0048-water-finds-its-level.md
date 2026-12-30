# 0048. Water finds its level, and a spring's lake keeps its size

- **Date:** 2026-12-30
- **Decided by:** the owner, from a moving before and after
- **Status:** accepted. Extends [0007](0007-water-rebalance.md): its odds stand, and so does a lake of about 7%

## Decision

- **Water runs for the nearest place it could drop, through the water beside it.** So a row of a heap parts in the
  middle and runs both ways, and a heap slumps through its whole depth (`nearest_fall`, 32 columns).
- **Water one deep on the ground stays where it is,** a puddle that dries as before.
- **A spring's lake stops at about 2,150 cells,** 7% of the board. Once the springs hold more than that, what they
  poured mists at rest too (`SPRINGS_HOLD`). It is not a shared limit: a spring that pours more holds more, and each
  spring adds its own. The mark goes with the water through ice, and is lost when it boils. Water poured with the
  brush is never touched by this.

## Context and measurements

Every row of a heap stepped one cell across and one back, for ever, and each step can turn to mist. So a big pour never
levelled. It dried up in a heap. Ten seconds of the brush into a tank 136 wide, three seeds:

| | Before | Now |
|---|---|---|
| Rows from heap to edge, 5 s after the pour | 21 | 2 |
| Level within a row | not in a minute | 5 to 7 s |
| Water left a minute after | 7% | 85 to 90% |
| A pour into a basin 36 wide, kept | 82% | 91% |

A spring was bounded by the same shuffling, but only on open ground. Water after ten minutes, in cells of 30,800:

| Spring | Before | Now |
|---|---|---|
| Brush 1, 2 and 4, open ground | 710, 1230, 2300 | 2150 to 2270 |
| Brush 2 over a basin 40 wide | 9196 | 2143 |
| Brush 4 over a basin 60 wide | 13909 | 2164 |
| Two at brush 4 | 11064 | 4354 |
| Four at brush 4 | 22122 | 8912 |
| Brush 12, the largest tried | 5331 | 5488 |

So a small spring's lake grows larger than it did, in three minutes or so, and a spring over a basin no longer drowns
the board. A basin that holds much more than 2,150 cells is not filled by a spring at brush 4.

**Unchanged:** gardens (12 watered beds, two minutes: 176 stems against 181), a boulder under a stream (316 to 326 cells of
360 left against 324 to 335), a level pond, puddles.

**Changed a little:** a burning log doused with water throws its big cloud of steam in 100 of 120 tries against 112,
because water runs off the log. A sunflower opened whole in 33 of 40 beds against 38, which 40 beds cannot tell from luck.

## Dropped

- **Holding one direction for longer** (8 or 40 ticks): level in 37 to 56 s, and most of the pour still lost.
- **Only the end of each row running for the edge**, at up to 8 cells a tick: 15 to 18 rows proud after 5 s. A heap drained
  down its face like sand.
- **All of a spring's water misting at rest from the first drop:** a small spring kept to a third of its lake, and wore away
  a boulder the lake used to cover.
