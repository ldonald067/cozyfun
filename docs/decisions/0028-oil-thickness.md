# 0028. Oil's colour follows its thickness

- **Date:** 2026-10-30
- **Decided by:** the owner, from a moving side-by-side
- **Status:** accepted

## Decision

A thin slick shows interference colours and a pool runs amber to near-black under its skin; dark ground and heat take none of it.

## Context, measurements and what was dropped

**Oil's colour follows its thickness** (the owner's "realism but still pixel art", from a moving side-by-side, 2026-10-30). A slick of one or two cells shows the interference order, gold through rose, violet and blue to green, at 0.62 (`OIL_FILM`, `oilFilm`): long lazy swirls from two sine waves drifting against each other, so the colours slide and fold rather than scroll, about 1.4% of frames changing a cell. A pool is too thick to split the light, so its top keeps the same film at 0.3, and under the skin it runs amber, then near-black (`OIL_BODY`), where light stops getting in. Thickness is oil cells down the column from a surface cell, so a hump on a pool reads as the pool under it. Dark ground takes none of this: gold and rose sit too close to soil's browns (the probe's slick-on-soil floors fell to 24 and 53), so the teal petrol film stays there alone. Heat takes none either. The cosmic sheen is still the last thing oil gets. Cost: 6.8 to 7.0 ms in Node on a board two-thirds oil.
