# 0047. A splash keeps to the pool that was struck

- **Date:** 2026-12-28
- **Decided by:** the owner, on being told that a splash takes water from the pond next door over a thin wall
- **Status:** accepted. Extends [0043](0043-pond-crown.md), and corrects [0045](0045-thin-lava.md), which said lava no
  longer did this

## Decision

- **Nothing is dug from the next pool, and nothing rises out of it.** A crown beside a wall stands on the struck side
  only, as it always has beside a bank. What falls over a low wall still lands next door.
- **A wall is two thick or more, upright or leaning.** One cell of bank holds no water in, so it is no wall. Nor is a
  stem, a crust, a wall that ends under the surface, or one that hangs into the pool with water under it.
- **A splash with no wall near it is the same,** cell for cell: 108 landings in open water, moonwater and lava, 2 to 20
  deep.

## Context and measurements

The note that asked for this put it at 4 cells of 280. Cells dug from beyond the wall over sixteen landings, half of them
showers, five and eight columns from it, at the worst lean of each kind:

| Wall | Water, before | Lava, before | Now |
|---|---|---|---|
| two thick | 15 of 3274 | 469 of 3928 | 0 |
| smallest brush, upright | 16 of 3121 | 0 | 0 |
| smallest brush, leaning | 194 of 2281 | 416 of 3897 | 0 |
| default brush | 0 | 0 | 0 |

A crown rose out of the next pond as well: a shower five columns from a wall had up to 31 cells of the neighbour's water
in the air.

Two minutes after a rock lands five columns from a wall, the two ponds together have lost 22 cells of water, against 51.

## Tried and dropped

- **Asking `holds` for water as for lava,** which was the cure in the notes. It does nothing for a wall two thick, which
  was taken for something lying in the pool, nor for one that leans, where there is a pool over or under the wall in
  every column.
- **Comparing the top of the water in each column with the one before.** It took a crust on old lava for a wall, and the
  third shower on a pool threw 147 cells where it had thrown 211. Following every row the pool is in does not.

## Left

A rock that comes down on the next pond, just over a thin wall that leans, can set off the pond under the wall. The
splash is dug from the pond it rises in.
