# 0019. A burning log glows along cracks in its grain

- **Date:** 2026-10-28
- **Decided by:** the owner
- **Status:** accepted

## Decision

**Burning log** (2026-10-28): glowing cracks along the grain (C). Ember above 90 drains as
before; cells on a crack (`ember_crack`, by position) hold 66-90 one tick in 32, so a log's
cracks glow to ~26 s against ~7 s, then ash over. Heat relights a held crack, as it does
char below 60 (a review fix). Whole-log slowing (A) and scattered specks (B) were shown and
not picked.
