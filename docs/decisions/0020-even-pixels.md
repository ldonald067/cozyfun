# 0020. Even pixels

- **Date:** 2026-10-28
- **Decided by:** the owner
- **Status:** accepted

## Decision

**Even pixels** (2026-10-28): every cell reaches the screen at one size and square
(`rendering/pixelFit.ts`, gated by `npm run pixels:even`). From 2x up the board smooths down
from the next whole multiple; below 2x it snaps to whole pixels only where that keeps 90% of
the tray, and smooths elsewhere. Snapping everywhere below 2x was shown at 960 wide (72% of
the tray inside a 94 px band where painting did nothing) and not picked; a frame that hugs
the board was shown and not picked.
