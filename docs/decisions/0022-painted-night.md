# 0022. The painted night

- **Date:** 2026-10-29
- **Decided by:** the owner
- **Status:** accepted

## Decision

**The painted night** (2026-10-29): B2, a still watercolour wash (deep blue, indigo,
violet, dried tide lines, paper grain) behind crisp pixels, matched to the mock's measured
statistics (`rendering/nightWash.ts`). Open air is transparent in the base canvas; lit and
outlined air are overlays. Harnesses measure air against `washAt(x, y)`, held within 2
levels of the painted cell by `renderer:probe`. Head outlines are option B
(`.tmp/nightsky/outline-options.png`): as picked on the dark sky, and on indigo or violet a
ring gives back only as much of its violet push as keeps it 120 from the sky. Option A (the
sky shows through every ring) left the bluebell's outline 75 from the violet wash and was
not picked. Cost, measured: cold char against the tray 296 to 239; outline darker than head
46 to 42 (floor 40). `.tmp/nightsky/night-sky-before-after.png` is the board.
