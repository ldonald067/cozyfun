# 0015. Two leaks stay

- **Date:** 2026-10-22
- **Decided by:** the owner
- **Status:** accepted

## Decision

**Two leaks stay** (2026-10-22). Water still deletes a grain that sank into steam that same
tick (`try_move` lets a mover sink through gas that sat in a cell all tick without checking
it is still there), which costs one cell of quench stone or sand on 3 of 32 seeds of the
quench scene; `.tmp/lavafix/instr.mjs 27169 2169 13169` names the move. And a blocked
meteor's impact writes fire into any neighbour that was empty in `old` (`update_meteor`), so
it can replace lava that flowed there that tick.
