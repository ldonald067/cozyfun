# 0032. The blue cone rises near a charge, not only on one

- **Date:** 2026-12-21
- **Decided by:** the owner, who asked for the loose end to be closed with a rule change
- **Status:** accepted; narrows one line of 0030 ("a blue cone for a cosmic mat")

## Decision

A mushroom is the blue cone when any charged cell of the mat lies within 4 cells across and 3 up or
down of the mat cell that fruits it (`FRUIT_CHARGE_X`, `FRUIT_CHARGE_Y`). Before, that cell had to carry
the charge itself. The cone and no other design carries the charge on.

## Context, measurements and what was dropped

Moonwater charges only the few surface cells it touches, and a dab of fungus has room for about one
mushroom, so a plain cell often won the race to fruit and a watered mat gave an ordinary mushroom.

| reach | seeds with a cone in three minutes, of 16 |
| --- | --- |
| the fruiting cell only | 13 |
| 2 across | 13 |
| 4 across, 3 up or down | 15 |
| 6 across | 15 |
| 11 across, a mushroom's own spacing | 15 |

Four is the smallest reach that helps, and more adds nothing. On 32 seeds the audit's check went from 27
to 31; the other fungus checks stayed at 32 of 32. On the one seed that still misses, a fly agaric rises
at the far end of the mat with no charge near it, which is the rule working.

Spreading the charge through the mat was the other way to do it. It was not built: every charged cell
can sow a stardust grain (`fungus.fairyring`), so more charge would mean more stardust, and a mat's
colour would change with it.

The scan runs only once the `FRUIT_ODDS` roll is won, and it rolls nothing itself.
