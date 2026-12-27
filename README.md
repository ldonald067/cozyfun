# Scratch tools, kept

This branch is a backup, never merged and never deployed (only `main` is). It holds what
lived only in the untracked `.tmp/` folder and on claude.ai on 2026-11-03, when the owner paused the
project.

- `.tmp/<batch>/` — the hand-written tools from each visual batch, at the paths `docs/HANDOFF.md`
  names them by. Only the scripts: the copies of `app/src` each batch compared against (`base/`,
  variant folders), captures, films and logs are left out, because git history can rebuild the copies
  and the pictures are outputs. Three one-off scripts that hard-coded a home folder were left out too.
- Added 2026-12-21: `.tmp/living/`, `.tmp/heads/`, `.tmp/mushrooms/`, `.tmp/solids/walls*`, the comment
  audit's report and the design review's tools (`.tmp/review-1221/`).
- `design-canvas/` — the source of the "Flowers and Interactions" design canvas on claude.ai, as of
  2026-12-24: every board and the index. Its pictures are claude.ai uploads and are not here; the
  newer ones can be drawn again with `.tmp/canvas/` (`flowers.mjs`, `elements.mjs`).
- Added 2026-12-22: `.tmp/cosmic/` (the stardust, meteor, rocket and spark look, with the two shower mocks as
  diffs of `app/src/engine.ts` at `bdd3f1f`) and `.tmp/shower/` (the meteor shower rule, decision 0034). Run
  them from the repo root.
- `.tmp/bluecone/` — the sweep behind decision 0032 (how far a charge reaches for the blue cone).

To use the tools again, copy them back into a checkout of `main`:

```bash
git fetch origin scratch-tools
git archive origin/scratch-tools .tmp | tar -x
```

Then refresh a batch's base before filming against it, as the handoff says, for example:
`rm -rf .tmp/solids/base && mkdir -p .tmp/solids/base && git archive HEAD app/src | tar -x -C .tmp/solids/base`.

## `.tmp/light/` — light that lands on things (decision 0035)

`lib.mjs` needs `.tmp/light/base`: `git archive 635407c app/src | tar -x -C .tmp/light/base`. Scripts that
write a path use `<repo>` where the checkout's own path goes. `light.mjs` and `film.mjs` are the three mocks
the owner chose from; `final.mjs` with `finalreel.py` films the built light over today's. `gate.mjs` runs only
the light part of `renderer:probe`, and `sab.py` breaks the light 36 ways against it. `states.mjs`,
`embers.mjs`, `swatch.mjs` and `steady.mjs` measure states, coals, the roster and flicker; `fps.mjs` and
`real.mjs` time it. `lanes.sh` is the gate in four lanes, after `build` and the quick stages.

## `.tmp/shake/` — a landing shakes petals and pollen loose (decision 0039)

`shake.ts` and `patch.py` are the five mocks the owner chose from; `patch.py` needs the engine as of `5dbd1d7`.
`film.mjs` takes a mode: 0 is the game before, 1 to 5 the mocks, 9 the built rule. The rest is listed in the handoff.

## `.tmp/seedshake/` — a landing flings seeds out of dry seed heads (decision 0040)

`seedshake.ts` and `patch.py` are the three mocks the owner chose from; `patch.py` needs the engine as of
`f93ab77`, and so does `base/` (`git archive f93ab77 app/src`). `find2.mjs` grows the gardens the films start
from. `film2.mjs` takes modes: 0 is the game before, 1 to 3 the mocks, 9 the built rule. The rest is listed in
the handoff.

## `.tmp/sandring/` — a landing on sand throws it up and digs a dent (decision 0041)

`sandring.ts` and `patch.py` are the three mocks and the two mixes the owner chose from; `patch.py` needs the
engine as of `c91ea03`, and so does `base/` (`git archive c91ea03 app/src`). `film.mjs` takes modes: 0 is the game
before, 1 to 5 the mocks (5 was picked), 9 the built rule. The rest is listed in the handoff.

## `.tmp/icechips/` — a landing on ice cracks it and splinters skate away (decision 0042)

`icechips.ts` and `patch.py` are the three mocks and the two mixes the owner chose from; `patch.py` needs the
engine as of `0021b43`, and so does `base/` (`git archive 0021b43 app/src`). `film.mjs` takes modes: 0 is the game
before, 1 to 5 the mocks (5 was picked), 9 the built rule. `sab.py` breaks the rule 49 ways. The rest is listed in
the handoff.

## `.tmp/pondcrown/` — a landing in a pond throws up a crown and then a jet (decision 0043)

`pondcrown.ts` and `patch.py` are the three mocks and the two mixes the owner chose from; `patch.py` needs the
engine as of `0b1718d`, and so does `base/` (`git archive 0b1718d app/src sim`, with its wasm as `base/today.wasm`).
`film.mjs` takes modes: 0 is the game before, 1 to 5 the mocks (5 was picked), 9 the built rule. `sab.py` breaks the
rule 51 ways. The rest is listed in the handoff.

## `.tmp/lavasplash/` — a landing in lava throws glowing blobs off a thick crown, and then a big one (decision 0044)

`lavasplash.ts` and `patch.py` are the three mocks and the two mixes the owner chose from; `patch.py` needs the
engine as of `f181fe9`, and so does `base/` (`git archive f181fe9 app/src`). `film.mjs` takes modes: 0 is the game
before, 1 to 5 the mocks (5 was picked), 8 the copy in `live/` (`git archive` of whatever is live), 9 the working tree.
`thin.mjs` measures a splash by the size of its pool (0045). `soils.mjs` and `tally.py` count the gardens a landing burns
in a minute (0046), on copies in `var/`. `sab.py` breaks the rules 82 ways. The rest is listed in the handoff.
