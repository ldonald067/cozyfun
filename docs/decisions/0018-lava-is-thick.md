# 0018. Lava is thick

- **Date:** 2026-10-28
- **Decided by:** the owner
- **Status:** accepted

## Decision

**Lava is thick** (2026-10-28, the owner: "lava should flow like lava, so not even"). It
falls like any liquid; lava with lava on top is pushed aside one cell; surface lava creeps
one roll in 8 (`LAVA_CREEPS`); it moves on `tick % 4 < 2`. A pour heaps into a dome that
slumps as it crusts, centred within a cell (was 15-25 cells left), a slope pour creeps down
as a tongue, and a lava spring builds a volcano cone, 13% of the board (was 24%).
`.tmp/lavaflow/lava-sheet.png` is the before/after; `.tmp/lavaflow/` has the variants tried
(`measure.mjs`, `pool.mjs`, `film.mjs`, `check.mjs`).
