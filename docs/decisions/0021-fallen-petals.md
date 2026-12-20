# 0021. A fallen petal is drawn as a petal

- **Date:** 2026-10-28
- **Decided by:** measurement and review
- **Status:** accepted

## Decision

A petal a flower sheds is drawn in its flower's colour, not as pollen.

## Context, measurements and what was dropped

**Fallen petals** (2026-10-28). A petal that wilts off used to become a Pollen cell
identical to a puff, so every fallen petal was drawn as gold pollen. The sim now marks it
(`FLAG_PETAL`, the rooted bit on pollen; `POLLEN_PETAL` here) and its variant carries the
species, so `shedPetalColor` draws it in its flower's colour at the head's full fade (0.4
toward the spent grey), tumbling between its light and dark face while it falls, browning
as it lies, and with no glow: pollen's gold glow would draw it as pollen again after dark.
Swept through the real renderer over every age a mote reaches (0-140), cell position,
tumble phase, falling and lying, a petal is 146 or more redmean from the night and 64 or
more from a puff of the same variant: the daisy's white against a moonlit cream puff, with
every other species 101 or more (`.tmp/petals/sweep.mjs`). A moonlit petal takes no
starlight tint, because the tint pulled that daisy pair to 48 (review); a petal is rarely
still moonlit when it lets go anyway, since its energy and the flag run out first. A puff
is drawn exactly as before, and the showcase hangs three tulip petals beside its pollen.
