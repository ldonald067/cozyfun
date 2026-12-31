# 0049. On a phone, small tiles under a board that stays put

- **Date:** 2026-12-30
- **Decided by:** the owner, from a picture of today and three mock-ups on the real game
- **Status:** accepted

## Decision

Where the page is one column (860 px and narrower):

- **All 19 materials are small tiles, five across,** the chip over its name, with the brush size right under them. Four
  across below 350 px, where five cannot hold "Moonwater".
- **The board and its status row stay put** while the rest slides under them, on a screen tall for its width. Held
  sideways the board is taller than the screen, so there it scrolls away as before.
- **The "Night Desk Terrarium" title and the group headings are not shown there.** They cost three rows of tiles.

Computers are unchanged.

## Context and measurements

At 390 by 820, from the top of the page:

| | Before | Now |
|---|---|---|
| Last material ends | 1,095 px | 552 px |
| Brush size ends | 1,267 px | 598 px |
| Board in view while changing either | none of it | all of it |
| Page height | 2,171 px | 1,562 px |

An iPhone's Safari leaves about 660 px, so everything a player paints with fits there with no scrolling.

## Tried and dropped

- **The board stays put over today's big buttons.** No smaller text, but 580 px of scrolling to the brush remains.
- **One row of materials to swipe.** The least room of the three, but it shows 4 of 19, and Moonwater is four swipes
  away. A player finds what two materials do together by seeing that both are there.

## The cost

Names are 12 px, down to 10.4 px in a 350 px frame, where they were 14 px. The size follows the tile's width with
room for a font 5% wider than Apple's: fixed sizes that fitted on a Mac spilled over on Linux.
