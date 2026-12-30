# Simulation rules

`sim/src/lib.rs` is the source of truth for behaviour. Every user-visible rule here MUST be
mirrored in `app/src/engine.ts` and behave byte-for-byte identically — see the root
`CLAUDE.md` for the full invariant and the parity workflow.

## Physics gotchas that have already cost time

- **`Universe::new` clamps width and height to ≥16.** Shrinking a test grid below 16 is a
  silent no-op, so a "tiny" fixture is quietly a 16×16 one.
- **Wall is the only immovable scaffold.** Stone falls when unsupported. Test frames, floors,
  ceilings and showcase display stands MUST be Wall, never Stone.
- **Powders need a floor wide enough to hold them.** Soil, sand and seeds slide off a
  one-cell pedestal diagonally, so a planter built on a single Wall cell collapses and takes
  the plant with it.
- **Liquid is not support.** Everything that falls as a grain — sand, soil, seed, stone,
  unlit rocket powder, a cut stalk — moves with `try_fall`, which sinks it through water,
  moonwater and oil. A stone shelf or a seed bed laid over a pond goes to the bottom.
- **A one-cell wall does not hold water.** Liquids side-hop two cells and jump it, and a
  one-cell floor lets them drain out diagonally. Seal a liquid fixture with walls two thick
  and a floor that runs under them — the `shaft` test helper does both.
- **`try_move` can overwrite a cell another mover filled this tick**, because it counts a
  target as free if it was empty in `old`. That clobber is load-bearing and mostly left alone.
  The exceptions (reasons in `docs/HARNESS.md`, "The move clobber, and what is left of it"):
  - a grain never overwrites a liquid (`try_fall`);
  - water never overwrites water;
  - nothing overwrites lava;
  - oil never overwrites oil;
  - a gas never overwrites a gas (no new sink needed: smoke and steam expire by age);
  - a gas never overwrites water;
  - water never overwrites a gas that arrived this tick (it may still sink through gas that
    was already there);
  - a mote (pollen, stardust) never overwrites water;
  - nothing overwrites a falling meteor;
  - nothing overwrites sand a meteor threw, until it lands (`FLAG_THROWN`), nor a splinter of ice until it stops
    (`FLAG_SPLINTER`), nor water a meteor threw up (`FLAG_AIRBORNE`).
- **Never conserve a liquid that has no sink**, or its spring floods the tray (an oil spring
  without one filled a third of the board). Each conserved liquid has its own: moving water
  throws mist (`MIST_ODDS`), and so does a spring's at rest once the springs hold enough (`SPRINGS_HOLD`, marked by
  `FLAG_SPRING_WATER`, which every rule that turns water violet, or to ice and back, has to carry over); deep lava cools
  (`LAVA_DEEP_COOLS`), so a lava spring seals itself
  under its own stone, and only oil a spring poured fades (`OIL_SPRING_FADES`, marked by
  `FLAG_SPRING_OIL`), so a slick is spared. A per-move sink cannot bound a spring once its
  liquid comes to rest: a finished layer lies still. `npm run water:budget` measures all three.
- **A mover that runs on even ticks only always sees the left-to-right pass.** The bottom-up
  pass flips direction every tick, so `tick % 2 == 0` is always the same direction, and
  `side = tick % 2` never flips; the symptom is a slick that slides one way until it meets a
  wall. Moving against the pass also lets a whole run shift in one tick, so even a symmetric
  side choice drifts unless the mover gets one tick of each direction: oil and lava move on
  `tick % 4 < 2`.
- **Hot gas bubbles; mist does not.** A mover sinking into gas that sat there all tick trades
  places with it when the gas is hotter than `MIST_ENERGY`, so steam rises out of a pool
  instead of being eaten. Letting mist bubble too floods a spring across much of the board,
  so keep anything that changes the mist's fate behind a `water:budget` run.
- **A puff is not water.** Hot steam billows into up to 12 puffs (`billow`, `FLAG_PUFF`) the
  first time it meets open air. Every rule that turns steam into water or ice skips a puff,
  and skips its roll, or a stone pot would make water out of nothing; a new one must too. A
  puff wets nothing either: heat vents a wet wall as ordinary steam, which condenses.
  A puff that meets ice simply vanishes, so puffs never crowd wisps off an ice face.
- **A gap or a bump in a pond's surface empties it.** Loose surface water with nowhere to drop (`nearest_fall`) only shuffles to and fro, and
  each move can throw mist, so one gap under the surface takes the whole row above it. A rule that tears a surface open has to
  leave it level (`find_level`); measure over two minutes, because after two seconds nothing shows.
- **Lava in the air is not lava yet.** What a meteor throws up carries `FLAG_AIRBORNE` and must touch nothing, or a
  splash lights the garden round the pool. A rule that looks for lava beside it asks `is_hot(cell)` or checks
  `is_airborne`, never the kind alone.
- **The bedded bit means two things on lava:** in the air, a whole shower's splash (`FLAG_BIG_SPLASH`); at rest, a blob
  not melted in yet (`FLAG_LUMP`). Whatever moves lava from one to the other clears it first, or the cell flies off with
  the wrong splash.
- **Stone is a pebble for its first ten seconds** (`is_pebble`), a painted floor too. A rule that moves pebbles asks
  `is_lone` as well, or it carries off a bed somebody has just built.
- **"Running water" has to be written as running water.** The soot rinse and the char wash
  gate on `liquid_can_flow` — somewhere the water could actually move. Not touching water,
  and not erosion's `water_can_move` (any empty neighbour), which counts the open sky above a
  still pond as flow; erosion keeps that looser test on purpose, so a pond's waterline wears.
  If a rule says flow, test flow — and a sealed test fixture will not tell you whether it does.
- **Order matters inside a tick.** `age_and_decay` runs, then `apply_reactions`, then the
  bottom-up pass, then the top-down pass, then `throw_splash`, then `sink_ink`, then `share_heat`. Rules read `old` and write `next`;
  reading `next` means you see whatever earlier cells in the same tick already did.
- **A rule that MOVES a quantity between cells cannot share a pass with rules that spend it.**
  Conduction computed from `old` and debited from `next` gave away heat a vent or the chill had
  already spent there, and the clamp at zero kept it. That is why heat
  spreads in `share_heat`, after everything else, from the tick's final energies.

## Adding a rule

1. Write it here, guarding on `old` state so it cannot depend on iteration order by accident.
2. Mirror it in `app/src/engine.ts`, matching **`chance()` call order exactly** — a roll on
   one side but not the other desynchronises both engines permanently. Give its odds a named
   constant on both sides; `npm run test:parity` fails if a name's value or use count differs.
3. Add a `#[test]` in `sim/src/tests.rs`, and pair any "X happens" test with an "X does not
   happen when it shouldn't" one. A single-sided test cannot tell a working rule from one
   that always fires.
4. Add a parity scenario, and a check in `scripts/interaction-scenes.mjs` (run by
   `npm run interaction:audit`) if a player is meant to see the outcome.

## `slow_step` is not a slow `tick`

`Universe::slow_step` runs only when the player returns, on a clock derived from how long
they were away. It is a separate entry point on purpose; the argument for why ticks cannot
express an absence lives in `app/src/slowWorld.ts`, which owns that policy for both the app
and the harness.

Rules belong there only if they are too slow or too consequential to fire while watched,
and only if they **never rearrange something the player built**: a week away does not edit
your construction. "Living" is not the line. A lake bed is not alive and nobody built it, so
submerged sand may turn to rock; a dry dune on a shelf may not, because somebody made it.
`slow_steps_leave_an_unliving_scene_byte_identical` holds a dry scene of walls and sand to
byte-identical, and `a_dry_dune_is_never_turned_to_stone` guards the buried case, which the
first test cannot see because its sand is never covered.
Everything else about it is ordinary: same RNG stream, same parity obligation, same
mirroring in `engine.ts`.
