# Harness Engineering

Harness engineering means improving the feedback loops around the sandbox so good changes become easier to make and bad patterns become harder to repeat. For this repo, the harness is the combination of scripts, deterministic scenes, browser captures, docs, and review rules that make agent work legible.

## Current Harnesses

The root npm scripts are the entrypoints. Each has a Windows `.ps1` wrapper in `scripts/` that adds repo-local tool paths; the wrappers run the same underlying steps.

### `npm run build`

Builds Rust/WASM, copies the WASM into `app/public/sim`, and builds the Vite app.

### `npm run check`

The full local gate. Its stages, in order, are the `check` script in `package.json`, and this doc no longer copies them: a copy here silently lost the renderer probe and field notes, and once that was fixed it lost the weather smoke and audio levels. Each stage's entry below says what it proves.

### `cargo build` is not `npm run build:sim`

Parity reads the wasm from
`app/public/sim/`, which `scripts/copy-wasm.mjs` writes — and only `npm run build:sim`
runs it. Building the crate directly leaves a stale binary there, so parity compares your
new JS against the old Rust and reports a divergence in whatever scenario happens to drift
first, nowhere near what you changed. If parity fails somewhere unrelated to your edit,
check that before you read a single line of the rule.

### `npm run test:parity`

Drives its scenarios through the Rust/WASM sim and the JS fallback together and asserts every cell byte matches on every tick. This is the only gate that can see the two engines diverge — the single-engine smokes below can both pass while behaviour has drifted.

Building a scenario is fixture work, and the brush is blunter than it looks. `paint` is a
**disc of the radius you ask for** — 5 cells at radius 1, 13 at 2, 49 at 4, 197 at 8 — and
the harnesses all pass radius 1, which is why "the brush stamps a five-cell plus" was
written here and is **wrong**. **There is no radius 0**: `paint()` opens with
`let radius = radius.max(1)`, so asking for 0 gets you the five-cell plus, not one cell.
That is not a footnote — it has produced two wrong results in one session, both of which
looked like findings. An "erase around the block without touching it" scoop ate part of
the block and reported an entombed spring as permanently dead; a showcase erase clipped
the exhibit it was clearing space for. If a fixture needs single cells, write the bytes
directly the way `scripts/renderer-probe.mjs` does, or account for the plus. The app's own slider runs 1 to 12 and DEFAULTS TO 4, so the
shape a player actually paints is a 49-cell disc, not a plus. At radius 1 nothing can be
placed one cell at a time and paint ORDER is what gives a layout its shape (paint the
target first, let the masonry overwrite it). **Nothing stays where you put it, either** — liquids side-hop up to two
cells (so they jump a one-cell wall), gases rise, powders and stone fall and sink through
liquid, so a scenario that leaves cells floating
diverges for a reason that has nothing to do with the rule under test. Seal enclosures
with Wall. Print the board rather than reasoning about it — the chimney-breast scenario
needed a firebox floor, because lava drains out of an open box inside 30 ticks, and a wall
between the pour and the fire, because water quenches it just as fast. Neither was visible
from the code.

`PARITY_ONLY=<text> npm run test:parity` runs only the scenarios whose name contains the
text. It exists for vacuity testing: the harness stops at the first failing scenario, so
sabotaging a rule that several scenarios reach only ever proves that the FIRST one notices.

A scenario may start from exact bytes with `cells(w, h)`, loaded into both engines through
the same `load_cells` path a player's imported scene takes. It exists for states the brush
cannot place in one stroke — the first user is a wet log with water held one cell above its
steam vent, which no painted scene reached more than once in eight seeds. It is for
reaching a rule DETERMINISTICALLY, not for proving a player can: reachability from painted
materials is still the interaction audit's question.

A scenario may also declare `slowSteps: [{ at, count }]` to take between-session slow steps at the end of a given tick. The slow world draws on the same RNG stream as `tick()`, so an unmirrored roll in it desynchronises the engines exactly as one in a movement rule would, and it has to be gated here for the same reason.

**Byte-equality cannot tell coverage from vacuity.** Delete a rule from *both* engines and every scenario still passes. A scenario may therefore carry `observe`/`expect` callbacks that assert what it actually witnessed, and it fails with `scenario is VACUOUS` when it stops witnessing it. The "germinating garden" scenario is the cautionary tale: it passed for months while its soil bed greened into moss inside 100 ticks, so no seed in it ever germinated and it proved nothing about growth. Prose in a comment claiming a scenario is non-vacuous is not a check — if you verify a scenario by hand, encode what you counted.

### `npm run interaction:audit`

For every documented interaction, paints a plausible scene and asserts the outcome actually appears. **This is the only gate that asks whether a rule is REACHABLE**, as opposed to correct. The two are not the same, and the difference has shipped a broken feature: `rooted_seed_grows_a_stalk_that_blooms` passed for months while no player had ever seen a flower, because the test hand-placed a wet rooted seed on soil — the one state the game could not reach on its own.

Checks start from painted materials and never set flags or energy directly; that shortcut is exactly what hid the flower bug. Each check also runs its predicate *before* the first tick and fails as `VACUOUS` if it is already true, because a predicate like `count(Moss) > 3` happily passes by counting the moss you painted. `absent: true` inverts a check for rules that PREVENT something, like oil smothering hydration. Because an absent check passes by not seeing something, it also passes on a scene that never set the rule up; `requires` names the state that must hold on at least one tick, and a check with one fails as never set up without it (added 2026-10-14, when the hearth's absent check passed with its ice and its flame taken out).

**It also asserts a visible footprint**, because firing and being seen are different things — the second half of what went wrong with flowers. A check returns the *cell indices* that are the outcome, and the gate measures three things about them: how many cells the outcome ever occupies, how many ticks it is on screen, and its median colour distance from what it replaced, computed by compiling the **real renderer** and asking it for the pixels. Floors are 4 cells, 30 ticks, and 24 contrast. **A tick is not a frame**: the app ticks 20 times a second, so 30 ticks is 1.5 s of play. This line said "0.5s at 60fps" until 2026-09-29, and the audit printed every duration at that rate, which is how several durations quoted around this repo came to read three times too short. The floor itself was never the problem — every scene was staged against 30 ticks — only what it was said to mean. `TICKS_PER_SECOND` in `interaction-scenes.mjs` derives the rate from `SIM_TICK_MS`, and the audit's printout goes through it. Reimplementing the colour rules in the harness would only prove the harness agrees with itself.

**Coverage is enforced clause by clause, not trusted.** Every role in `docs/MATERIAL_AUDIT.md` carries a stable `[material.slug]` id, and every check names the id it covers. The gate fails on a clause with no check, a check naming an id the matrix no longer has, a check bound to another material's clause, a duplicate id, or a clause with no id at all.

Ids rather than prose on purpose: identity survives rewording, so fixing a typo in a clause does not break the build. The cost is the flip side of the same coin — **a clause reworded into a genuinely different promise while keeping its id will pass**, and only a human reading the diff will catch that. Binding on the clause text instead would catch it, at the price of breaking on every wording tweak.

Two lessons are baked into the metrics. Size is the union over the outcome's whole life, not the peak at one instant, or a gradual rule like a fungus mat reverting to soil scores as invisible while being perfectly obvious. And an outcome that is a *transition* ("was glass, is sand now") must be made sticky, or it scores 2 ticks no matter how permanent its result is.

**A sticky outcome is only honest while the cell still holds the outcome.** `spark.lights`
remembered every cell a lit grain had touched and kept counting it while it held any rocket
grain at all, lit or not. A far pile that caught and burst where it lay left unlit powder in
those cells, so the check scored **1,193 ticks on screen on most seeds** for powder sitting
still; on the seeds where nothing lingered it read 26-34, which was the honest number all
along. Nobody noticed until rockets started flying and the leftover powder stopped being
there. It now counts what is lit or thrown NOW. When you remember cells, filter them on the
outcome, not on the material.

**Its first honest version still had a hole, and adversarial review found it**: it counted
sparks thrown out over the far charges, and the lit charge's own shell reaches that far. With
both far piles removed it still passed one seed of 32, on sparks alone, at exactly the floor.
The sparks now count only once a far charge has been seen lit: 32 of 32 as staged, 0 of 32
with the far piles gone. Credit the aftermath of an outcome only after witnessing the outcome.

**`moss.dries` had the same leftover problem, in a different disguise.** It remembered every
cell ever scorched and counted it while it held moss — and moss the fire did not finish
recovers once standing water re-wets it. Over 32 seeds, 25,546 of 33,543 counted cell-ticks
were moss that was no longer scorched, reported as a median of 744 ticks on screen where the
moving front is really visible for 65-85. Its cell count was honest, which is why nothing
looked wrong. **Every check that remembers cells has now been asked the four questions**
below (actor away, precondition away, brush, leftovers). Fifteen failed one. The last,
`fire.dries`, was a gap in the rule rather than the check: embers lit wet fuel without
drying it, so a burning log never showed it. Embers dry wet fuel now (see its scene).
Many that passed are legitimate for the reason they look it: a grain that fell is still
that grain.

**Stage the gestures in the order a player makes them.** `ice.stresses` painted rock, water
and ice before the first tick, with the ice one cell clear of the rock. It passed on every
seed because the pour froze into a bridge across that gap. Adversarial review delayed the ice
by one second, and it passed on 16 of 32; at the app's water density, on none. Its comment
said the ice was against the rock, and only printing the board showed the gap. Paint each
gesture after the first with `act`, a second or two apart, at the app's `PAINT_DENSITY`. With
the ice actually touching the rock, either order passes 32 of 32.

**Then take the clause's precondition away and run it again.** The re-staged scene still
passed 32 of 32 with the pour left out, because dry stone beside ice frosts too, so it was
never evidence that the stone has to be "damp". A check can be reliable and still not
show the condition its clause names. If the scene passes without the precondition, the clause
or the rule is wrong, and deciding which is the owner's call. Here the owner kept the clause
and changed the rule. The scene now has a twin without the pour, an `absent` check that must
stay bare, so the precondition is part of the gate.

**Take the actor away too.** `wellspring.reattune` passed 32 of 32 with the wellspring
painted as plain Wall: its witness was "sand that appeared", and the scene's own sand dabs
appear. `lava.scorches` counted new scorched stone, and 123 of the 205 cells it counted over
32 seeds were lava that water had quenched into stone, which is `lava.quenched`. Neither
failed, so nobody looked. Both now witness their own clause; see their scenes. If a check still passes with the material it is named after
removed, or credits another clause's product, it is not evidence. `meteor.shocked` is a
third: its witness passed 12 of 32 with the pond left out, on impact stone sooted by smoke.
Its first fix, "count new stone once a shock has happened", still credited stone the meteor
made by landing on itself before any water; it now follows each shock's own stone.

**Never count what the scene's own brush painted.** A gesture painted with `act` lands
after `before` was taken, so a witness of the form "was X last tick, is Y now" credits the
brush. `stem.burns` counted stalks its own flame dabs painted over: without them it passed 7
of 32. It now skips cells under its strokes. The same trap rules out dropping a flame onto a
settled oil pool, which would count the oil it painted over as catching.

**An outcome that undoes something is measured against the something.** Contrast is scored
against the scene as painted, so a rinse read as clean stone against clean stone. That is
partly why `water.rinses` drifted to counting wet stone instead. A check may set
`memo.against` to a grid of its own, and `water.rinses` sets it to the last tick before any
soot washed off: black turning clean scores 196 or more. Its scene was rebuilt too. A
one-cell flame beside a mound sooted ONE stone cell at most. A stone pillar with a log fire
at its foot soots 12 cells up its face on every seed, because smoke rises straight past it.

**The last pass over the remembered-cell checks found three new disguises.** A guard that
latches on the wrong event: `stem.footing`'s `memo.cut` turned true at the first sprout,
not at the cut, so it counted the plant growing and passed 32 of 32 with no cut. A speed
claim witnessed by position: `sand.pours` counted sand that had fallen two rows, which a
one-cell-a-tick fall also does, and with the two-cell drop sabotaged out of the sim it
still passed 32 of 32; its first fix asked for sand ahead of a one-cell fall, and review
showed a lead won in the first three ticks lasts the whole fall, so it now asks for a pace.
A precondition already gone: `ember.quenched` poured on its log 70 seconds after the last
live ember, so it watched cold char get wet and passed with the quench taken out of the
sim. A scene that changes the actor's state: `wellspring.blocks` dropped
sand on a dormant spring, which drinks sand and wakes, so it counted sand on a spring
pouring sand. Then the familiar one: `soil.breathes` counted the sprinkle's own spray and
passed with no soil at all. Each scene says what it witnesses now.

The scenes and the runner that plays them live in `scripts/interaction-scenes.mjs`, shared
with `audit:drift` and `clobber:census` so all three measure the same scenes. Material
ids and flags there are read from `materials.ts`, not typed out. **The audit measures each
check on ONE seed**, which is right for "does it happen" and wrong for "did my change move
it" — use `audit:drift` for that.

### `npm run slow-world:audit`

Plays a scene in — a watered garden, a hearth burned to char, and a sand pile that must not move — then leaves for an hour, half a day, a day, two days and a week, and measures what came back. It is the only gate that asks whether **absence is worth anything**, which cargo tests and parity cannot: both pass happily while the slow world changes four cells nobody would see.

It asserts four things, each a way the feature could be a lie. A day away must visibly change the scene (cell count and colour distance, judged by compiling the real renderer rather than restating its rules). A day must change **more than an hour**, summed over six gardens because the dice of any one can outweigh the night, or the curve has flattened and "come back tomorrow" means nothing. The garden must stand in **new columns** — a scattered seed that never comes up is clutter, not spread. And the inert zone must be untouched, compared **byte for byte** against the board that went in, since a rendered-difference check could never see age, energy or flag changes.

It drives the same `wakeTerrarium` the app does rather than a local copy, so it cannot certify an order or a tick cap that production does not perform. It runs the JS engine; parity is what carries the result across to wasm.

Its baseline is honest rather than perfect: a slow step consumes engine RNG, so the two branches enter catch-up with slightly different trajectories. That noise floor is measured, not assumed — deleting both slow-world writes while keeping every `chance()` roll leaves 5 changed cells and 0 new plant columns, against floors of 20 and 1.

It also runs a **lake of its own** for the sandstone rule — a separate scene rather than a
corner of the main one, because that board is fully claimed and its inert zone promises
nothing at x >= 76 changes, and because every roll the new rule takes would have shifted
the RNG stream under every threshold here. The lake is made the way a player makes one:
a walled pond, then sand **poured** onto it at the default brush. Until grains could sink
it had to be painted underneath the water, so the audit certified a lake bed no player
could build. It asserts that a day compacts more of a flooded bed than an hour (168 cells
against 79), that the rock is visible against the sand
it replaced, that the layer the water rests on stays loose, and that **the bedded flag
survives a save and reload**. That last one is the check nothing else could make: the slow
steps create the flag AFTER the load, so a flag missing from a load mask would pass every
other assertion and be stripped the next time the game opened. It drives the JS engine;
`bedded_sandstone_survives_a_save_and_reload` is the same claim for the wasm one, whose
mask is a separate constant.

It also asserts you arrive **in flower** — a crown ringed by petals, using the app's own
`aHeadIsOpen` rather than a restatement of it. Every other assertion here passed happily
while a player arrived after the bloom: the scene had changed, in new columns, by plenty
of cells; it had just changed into stalks.

Two measurements shaped the rule itself and are worth not rediscovering. Seeds sown onto a mature bed landed on **moss**, which does not root them, so the scatter arm read as inert specks until the landing displaced that one patch of carpet back to soil. And the scene must be watered before the absence: a dry bed cannot sprout anything, which is the intended shape of the rule but understates it to the point of looking broken if the fixture forgets.

### `npm run audit:drift`

Did a change move the interaction audit, or did the dice? It replays
every audit scene over N seeds (default 8) on the working tree and on a git ref (default
`HEAD`; `--base origin/main`, `--seeds 12`, `--only id,id`), and lists a metric only when
the two builds' middle halves do not overlap. The base is built in a worktree under
`.tmp/drift/` and cached by commit, seed count and scene file, so a second comparison
costs one side. It reports and exits 0 — it is a measurement, not a gate.

It exists because a single-seed table reads dice as effects. Adding sinking appeared to
cut a spark hissing over water from contrast 423 to 201, a lava quench from 893 ticks on
screen to 199, and to delay a fairy ring from tick 353 to 1113; over ten seeds the spark
was 394 both ways, the quench 407 against 500, the ring 1001 against 744. Against the
commit before sinking, `audit:drift` finds **5 of 124 checks moved**, where the
single-seed table listed 26. Run it on any change that could move the balance, which is
any change to a sim rule.

**Eight seeds is a screen, not a verdict — confirm a regression at `--seeds 32` before
diagnosing it.** Triaging what 20B moved, 10 of the 17 checks flagged as worse at eight
seeds stopped moving at 32. The worst offender is a first tick on a geometric wait: a
fungus's first bite on wood read 17 -> 30, from per-seed samples {2,4,10,14,17,25,34,78}
against {6,16,27,29,30,32,47,77}. Eight seeds do not pin down the quartiles of a
distribution that wide, so their middle halves can separate by chance. The reverse
happens too: at 32 seeds `ember.quenched` showed a large real gain (on screen 18 ticks ->
the whole scene) that the eight-seed table did not list. `--only` keeps a 32-seed run to a
couple of minutes.

**Every seed also gets the audit's own verdict**, from `auditVerdict` in
`interaction-scenes.mjs` — the one definition of "passes", which `interaction:audit` uses
too, so the two tools cannot disagree about it. A change in how many seeds would pass is
always listed as a move. `--per-seed` prints that verdict for every selected check on both
builds, naming each failing seed and the floor it missed:

```sh
npm run audit:drift -- --per-seed --only water.boils,moss.dries
```

That is the question re-staging a scene keeps asking — "does it pass on 7-8 seeds of 8?" —
and a spread comparison cannot answer it: a middle half can hold still while one seed drops
under a floor. Its first run found exactly that. `water.boils` passes on **6 of 8 seeds** on
`main` (8/8 before 20B, 7/8 after it, 6/8 from the 20E step that stops water deleting fresh
steam), because two seeds show their boiling steam for 10-11 ticks against a floor of 30. The
audit plays seed #0, which passes, so the gate never saw it. The same run confirms the
triage's reading of `ember.quenched`: before 20B it passed on only 3 seeds of 8.

**When a moved metric survives, ask what its cells WERE before asking why they changed.**
Five 20B "regressions" were the audit's own Wall floor: plain moss used to eat it, so
checks counted wall cells, then soil falling through the breach. Classifying every
outcome cell by what the scene painted there, and by whether it sits below the floor,
settled each one in a single run.

### `npm run clobber:census`

What the move clobber deletes, and where. It plays every audit
scene on the JS mirror with a counter on the mover and reports each overwrite by mover,
victim, and the victim's origin (moved in, or created by a reaction). Before Phase 20B
about 36,000 of 4 million moves overwrote something, liquid-on-liquid 82% of them; after
it, 8,544 of 3.2 million, and liquid-on-liquid **zero**. It hooks the engine's private `move` and `react` by name,
and fails loudly if either is renamed or if it counts no moves at all — a census that
quietly counted nothing would report the problem solved.

### `npm run water:budget`

How much water the game keeps, on the shipped wasm build — a
water spring on the real board, a pour into a basin, and sand poured into a pond. Under
the old accidental sink (Phase 20A) a spring held ~280 cells (0.9%), a pour kept 600 of
716, and a pond kept 207 of 392 once sand sank through it. With mist (Phase 20B): a spring
settles at 7.1%, a pour keeps 593 of 721 (82%, against 84% before), and the pond keeps 367 of 392.
Since water finds its level (`docs/decisions/0048-water-finds-its-level.md`) a pour keeps 91% and the pond 98%. What holds
the spring at 7.2% now is `SPRINGS_HOLD`: water that lies level does not move, so it throws no mist.

### `scripts/compile-app.mjs`

The one way a harness loads the app's TypeScript. Eight scripts
carried identical copies of the compile; now each names its files and gets a loader back.
Every call wipes its `.tmp/` folder and compiles fresh, and `root` compiles another
checkout, which is how `audit:drift` builds its base.

### `npm run icons:check`

Fails when the committed site icons no longer match `scripts/make-favicon.mjs`. The generator colours the cornflower from `SPECIES[0]` and the Stem entry — **imported, not copied** — so a renderer or materials palette edit changes the icon, and this is what says so. Regenerate with `npm run icons`. Without it the generator and its committed output are simply two sources of truth wearing one coat.

### `npm run renderer:probe`

Calls the **shipped renderer as a pure function** and asserts the state pairs the design depends on, over the whole range the sim can produce rather than at one sample. `colorForCell` needs no browser, no capture and no sim, so this asks it directly and reports the WORST case over energy, age, species and a full time sweep.
Its moving-water gate is the one part that needs the sim: it plays a painted pour on the JS engine over three seeds and classifies each water cell by where it is, never by the renderer's own reading. Falling water must swing at least 80 redmean over the clock (108 built, 15 without strands), a surface 100 (138, 16 without glints), a body 70 (81, 11 with the bands frozen), neighbouring body cells step at most 55 (34, 75 with the speckle back, 77 on the old look), foam shows under a pour (15 cells), and none on the settled pond or in a sealed bottle with a one-cell neck. Foam is judged as the one bright water that holds still (luminance over 150, swing under 30): a plain brightness bar of 215 sat above the real foam at 185-207, which is how review found it missing. A seed that never shows ten falling cells fails rather than being skipped: left at `Infinity`, the first version could pass having seen no falling water at all. It then holds the realism the owner asked for. On a painted pond, luminance falls at least 40 from near the surface to deep (113 to 60), falls further over the first half than the second, which a straight fade fails (31 then 45), and the deepest water stays 120 from the night (167). On a painted tall stream, the lower half is at least 12 brighter than the upper (15 built, 9 without aeration, 6 when the fall count stops at gaps), no airborne water cell is darker than 85, and the pond under the stream stays within 8 of the pond beside it (-6 built, -12 with no stop at air). Gravity is judged on a laid thread with no gaps, because a real thread's gaps make the count noise and the painted stream already proves the fall is reached: 1.3 times the strands high as low (1.59 built, 1.05 with no gravity), with at most 75% of the low stretch lit at once and some of it lit (27%, 0 when the fall has a limit). Clumps laid near the lip, up to 12 rows tall, hold the navy case, which no painted stream in the gate happened to produce, and a held radius-12 brush painted as the app paints water must leave at most 2% of its airborne mass darker than luminance 70 (1.5% built, 5.7% with depth counted only upward, 5.0% with no stop at air). The stripe check requires at least three real comparisons, for the same reason as the falling check. Nine sabotages each failed their own check, 2026-10-30; `.tmp/water/sab.py` restores the renderer in a `finally` that a hard kill skips, so diff it against `.tmp/water/shapeLanguage.keep.ts` if a run dies. One did.
Its solids gate paints every solid with the brush, plays it, and measures each look by where a cell is on the board, against floors set between the build and the same thing sabotaged (`.tmp/solids/sab.py`, 24 ways): stone's faces and cracks, wood's upright grain and knots, ice's depth and planes, sand's two slopes and glints, soil's topsoil and pebbles, wall's blocks, glass's jog. Two questions are asked of clean full boards because the batch hit both: does a tile show twice, at the worst of eight distances both ways because a review beat a check of one, and can a 16x12 piece land on a blank patch. Its pebble count was rewritten when removing the pebbles moved nothing: it was counting bright soil, so it now counts grey.
Its heat gate plays a painted fire and lava pool, and sweeps embers and vapour as pure functions, against floors set between each measure and the same thing sabotaged: a flame's inside over its tips, flicker, licks running up rather than sideways, lava's crust under its body, its churn, its neighbour step (36 built, 83 as confetti, cap 60), how much crust is lit, both its body and its crust dimming with energy, no jump between frames 16 ms apart (33 built, 248-272 when a vein or crack flashes, cap 90), smoke paling, vapour showing the sky, a hot coal over a warm one, and a log's held cracks. Grain is what stays put once the bed's heat wave averages out over its own period: a first version measured one instant, and review scored it 86 of a floor of 80 with every static mark removed. A check for cold char's texture was written and deleted, because removing that texture did not move it. Sabotages each moved their measure past its floor, 2026-10-30.
Its stardust and streaks gate paints a drift, a meteor shower, a rocket volley and a star shell with the brush: no grain may change visibly between frames (0% built, 38.5% before), 4% or more of the drift is stars (13), no run of stars down a column passes 5 (4 built, 10 when a star is told by the grain alone), 85% of it stands clear of moonwater (94, 5 in violet), a meteor's tail is 200 or more off the night (403), a ray covers the cell its spark just left (98%, judged by where the spark was), shed sparks are hot metal and a shell's are not, and no streak lands on anything but open air. Each was checked against the same thing sabotaged, 12 ways.
Its light gate draws whole frames through `renderSandbox` on stand-in canvases, because calling the light module alone would still pass with the renderer no longer calling it, and sets each cell against `colorForCell`, which knows nothing of the light. Beside a painted campfire a floor moves 90 redmean or more at 10 to 14 cells (136 built), 40 less at 24 to 30, under 10 at 60 to 70, and 40 less again at the same distance behind a wall; a lit floor moves under 4 a tick (1.4, and 7.6 with a pulse in the light), and one burning cell stays under 45 where a fire passes 90. A pond beside lava glints (7%, floor 5) and stays blue (96%, floor 88), moonwater moves its own wall by under 45 (16, 73 as a lamp), no air, lava or moonwater is lit by itself, a board with nothing burning is drawn exactly as without the light, and lava painted or erased while paused shows at once. Every light there is moves a floor five cells under it (moonwater 19, the rest 104 or more) and stops when it goes out. Ten cells over lava, 21 pairs a player tells apart, wet from dry and a dormant spring from an attuned one among them, stay 42 or more apart (wet soil is closest at 48, and 45 with no light on it), a lit log stays 82 off a fresh coal, ice stays bluer than red and moss greener than red. Checked against 36 sabotages. How long the light takes is not gated, because a busy machine moves it more than a bad change would.

Its new-rock gate pours lava into a pond from the brush and sets each scorched stone cell against itself drawn as old stone, sorted by where it is in the mass and never by how hot the renderer says it is. New rock is 150 redmean or more from cold at birth (282 built), 80 or more at the heart two seconds on (114) and 45 more there than at the skin (76), and exactly cold by ten seconds. In the settled heap 3% to 20% of it still glows (7%), 70% of that in upright runs (92%) and under 20% two abreast (0%), a cell moves under 3 between looks (0.8), and the heap stays 53 from soil (59). With the last lava gone the rock alone puts 12 to 70 glints on the pond (28), is lit by its own light by under 20, and has haze on every hot cell and no old one. Then the stones that must not glow: painted into a pond, painted into a campfire's smoke, and, 40 cells at most, painted over a fire beside a pond (24) or on lava (0). A meteor shower over a pond leaves stone that is hot at birth, 90% of it at least (all 39). Checked against 21 sabotages. Each floor needs the scene to have made enough cells to judge: the first run of the sabotages "caught" four they had missed, because that count was set too high and the real renderer failed it as well.

Its ink gate stands a violet wisp in a blue pond: a cell still holding ink is 60 redmean or more from one that has spent it while it sinks (81 built) and 45 while it pools (70), and the blue water under the wisp is within 6 luminance of the water beside it (0.9; 55 when depth starts again beneath violet).

Its pollen gate also sets a petal a meteor shook off a live head beside a spent one: 45 redmean apart in every species (65 built), and the shaken one the stronger colour. Drawn alike, a landing seems to blow dead petals about.

A dry seed head is held 75 redmean from the same petals alive (100 built), by the mean of the head, because two cells of a sunflower's brown disc hardly change as it dries. Each dried petal is held 45 from the night (65), with no outline round it, and so are a flung seed (150) and a scrap of husk (197).

Its ice gate plays a small dab of meteors onto a sheet. A crack is 90 redmean or more from the same ice without it (208 built), has a side in shade, and is within 30 of plain ice as it closes (4). A piece that has not set off yet is drawn as the block it lies in, and a skating one leaves a streak of up to four cells, in open air and straight behind it.

Its pond gate plays both sizes of splash in water and in moonwater. Thrown water is 300 redmean or more from the night at its nearest (500 built), the edge of a sheet is 120 brighter than its body, channels summed (200), the ring's front is 200 from the pond (295), and violet water stays 5 redder than green, where blue water is 9 or more short of it (17). The heights of the sheets are read out of both engines, because the white edge sits by them.

Its lava gate plays both sizes of splash in a wide pool. Thrown lava is 120 redmean or more from the night at its nearest (156 built), a blob loses 120 of brightness on its way, channels summed (284), the big blob is 60 brighter than the crown while both are up (253), and a blob back in the pool loses 60 as it skins over (277). The number of parts is read out of both engines, because each part has a heat of its own.

Its dust gate draws every frame twice, by the renderer that has watched the board all along and by one shown it for the first time, which cannot know of a landing: what differs is dust. A shower on soil raises 60 cells at once (130 built) and none higher than 12 (10). The smallest dab of meteors rolls dust 6 cells further out in a second (5, then 15), lasting 26 to 43 ticks (40), 90 redmean from the night (331), and the dust of six grounds stays 30 apart (wall and moss are closest at 45). It climbs two steps of two, never passes a wall or hangs off a ledge, and is 20 from itself in the dark when lava is beside it (29). On the bottom of an empty board a small dab raises 40 cells (87). Painted stone and stardust, poured sand, a shower on loose sand (which the sim throws up itself; frozen sand raises 40 cells), a shower on ice, lava in a pond, a shower over a pond, meteors into oil and into lava, and a rocket going off raise none, and none is drawn over a cell. It holds through a pause, does not follow the drawing to another board, and is dropped when time is skipped or a scene is loaded; the gate reads `App.tsx` to see that both places that load one say so. A sky full of meteors draws under 9,000 cells of it (4,380, and 18,131 when no two rocks share a roll). Checked against 27 sabotages.

Its smoke gate draws a campfire and takes the frame as it was just before the vapour went over it from the frame after. Under 2% of the smoke drawn may stand alone (0 built, where 47% of its cells do), none of it may cover another cell, and none may move while the game is held on one tick. A steady column, a cell a row, bends across 4 cells or more (6.6), and 40% or more of that bend's change is climbing (80): judged over a log, a bend is lost in which side the smoke left from, and a straight plume passed. None comes through a wall one cell thick, a flue as tall as the board shows it in every row (66% opaque at the faintest, floor 45), and with the board alight it hides at most half the sky (30%). Steam under water is a solid bubble 60 brighter than the water round it, inside a cluster too: drawn as air it was a hole in the pond. The frame's cost is measured by hand (0051), not gated, because a busy machine moves a stopwatch more than a bad change would.

Since the painted night (2026-10-29) open air is not one colour, so every floor "against the night" is held against the wash's darkest, brightest, most violet and most indigo cells, and `colorForCell` takes a `backdrop` to pin which. A head's outline is held against every distinct tone the wash takes, since four picked tones missed its true minimum by 2. It also holds the two wash code paths together: `washAt`, what every harness measures air against, must sit within 2 levels of the cell the bitmap paints. On its first run that check found 3.1 levels between them, where a tide line crossed part of a cell and `washAt` sampled only the centre.

It exists because capture-based measurement misled a review three times in one pass, always the same way — comfortable numbers for things that were invisible, invisible numbers for things that were fine. A 10x10px box around one 4px cell is ~85% night sky, and read a bud and a spent seed head as 5-8 apart when the cells were 52-66. The showcase is a LIVE scene, so its "wet char" row is not reliably wet by the shutter: it measured 6 and then 30 redmean from dry char while the renderer was producing 30 and then 127. A photograph is the wrong instrument for a question about a pure function.

It also closes a gap **four independent reviewers found**: the renderer mirrors `PETAL_SHED_AGE`, `POLLEN_RESERVE` and `COLD_CHAR_ENERGY` so a seed head is drawn under exactly the condition that makes it one, and ash is full exactly when the sim calls an ember out — but parity only compares Rust with `engine.ts`, and neither knew a third copy existed. The probe parses all three sources and fails when they disagree.

Twenty checks are gated as of this writing: cold char against the empty tray and against
its hearth surround, wet against dry char, a bud against the seed head it becomes, a seed
head against its own flower's hue, the wellspring's three rune states against each other at
four brush sizes, a fourth (a lesson learned under ice) against listening and dormant for
every material a spring can learn, again at four sizes, all 28 bloom-species pairs, **BLOOM_SHAPES agreeing across sim and
engine**, **a meteor in flight against fire, its own sparks and stardust**, **soil and wood
wearing different fabrics**, and three for **sandstone** — against the sand it forms from,
against the ground around it, and whether it is actually laid in beds.

**The sandstone checks are a second worked example of measuring a neighbour in the wrong
state.** Its palette was first tuned against DRY sand and scored a comfortable p10 70 — but
sandstone forms directly under a lake's loose sand floor, and that floor always touches the
water, so it is always WET. On a real lake the boundary measured p10 33 and min 27. The
colour check lists the wet floor first for that reason.

**And then the colour check turned out not to measure what it said.** It compared the MEAN
colour of two separate fields and reported the result as a p10 — 86, comfortably over its
70 floor, while no pair of cells a player could see had been measured. Adversarial review
found it. It now scores the p10 of cells that actually TOUCH, in each neighbour's in-play
geometry: the lake's wet floor, grains left loose in the bed, a dune beside it. That reads
73 against a floor of 65, and the engine-driven number on the audit's real lake is 76, so
the fixture is honest. Measuring properly also showed what the mean hid: against lava rock
and wall, touching pairs sit at p10 44 and 47 — their pale lit edges land on sandstone's
buff — so colour does not separate those two on its own, and the strata do. That became a
second check, floored where it stands.

**A reviewer reported 54 for that boundary, and the number was a stale compile.** Rerunning
the reviewer's own script unchanged, after the probe had rebuilt `.tmp/`, gave 76. The
compiled renderers under `.tmp/` are only as fresh as the last gate that wrote them, which
is the same trap that produced stale readings earlier in this work. Rebuild before you
trust a number read out of `.tmp/`, including someone else's.

The texture check exists because the rock's first version, jittered cell by cell like soil,
came out LESS layered than the loose sand it formed from (v/h 1.26 against 1.59); stepping the seam by 8-column runs took
it to 5.65. All three were vacuity-tested, and each regression fails exactly the check it
should: a palette drifting toward sand fails the sand check only (16), per-cell jitter
fails texture only (144), and dropping the bedded branch fails the ground check (16) and
texture (0) — lava rock against itself.

**The fabric check** gates TEXTURE rather than colour, which is a first here and is the
point: soil and wood sit at p10 29 redmean, under the palette floor, so pattern is the only
thing that can separate them — and for a long time the pattern was identical too, both
striped 3.06x and 2.69x along the same diagonal. Two materials can each be beautifully
textured and still be one material on screen, so it scores the weaker of the two
anisotropies and scores ZERO outright when they share an axis. Measure the DIAGONALS if you
extend it: an h-versus-v test is blind to diagonal banding, because a diagonal steps equally
both ways, and it reported both of these as isotropic while a render showed the stripes
plainly. And mirror the sim's own `variant_for` in the fixture — one that assigns its own
variant pattern invents texture the game never draws, which the first version did, flipping
Sand's reading when it was corrected.

**The meteor check** covers a gap whose shape is worth remembering, because the audit's own
numbers hid it. `interaction:audit` scores each outcome's contrast against WHAT IT REPLACED,
so a meteor measured 537 against the night sky and passed everything — while sitting a
median of 53 from FIRE, the material its own impact creates. A gate can be green on the pair
it measures and blind to the pair that matters. When adding a check here, ask what the state
sits next to IN PLAY, and remember that for an effect the thing it sits next to is often the
thing it spawns.

**The BLOOM_SHAPES check** is a mirrored-table check rather than a colour pair, and it
exists for the same reason the constants check does. `BLOOM_SHAPES` lives in the sim and in the
engine, and parity compares only the species its scenarios bloom. A single moved petal fails
the probe by name. The showcase has no copy: `showcaseTables()` writes the engine's table into
the page.

#### Size the fixture to the thing being measured

**This is the single most expensive lesson in this file, and three separate checks have now
taught it.** A floor measured through a convenient fixture is a floor on the fixture, not on
the design — and it reads as headroom while the real thing sits under the bar.

- **Wellspring.** The check built a five-cell plus and sampled two arms, reporting 66. That
  reading was accurate — a whole-block sample at radius 1 measures 68 — it was simply the
  only size ever measured, while the app's brush runs 1 to 12 and defaults to 4. Its
  identity is an EDGE treatment, so edge cells fall from 80% of a five-cell stamp to 41% of
  the default disc and 13% at radius 12: the design gets harder to read the more of it you
  paint. Whole-block, the worst of its three pairs was 68 / 10 / 8 / 4 at radius 1 / 4 / 8 /
  12. Every fix that element ever had was real, correctly measured, and measured at the one
  size where the problem does not exist — including by this gate, which is why it kept
  coming back.
- **Meteor.** The first version pinned the rock at ONE position and ONE variant, so a
  hash-gated glint branch never fired, and swept spark energies from 120 while
  `leave_meteor_trail` spawns at 90. It reported 148; sweeping position and variant gave 55,
  and adding the trail's own energies gave 34. What those exposed was a real regression,
  confirmed against the live engine at 29. This is the worked example of a gate that was
  itself the bug.
- **Soil and wood.** The fabric check ran on the shared 26x14 board and scored 134 against a
  floor of 115 — apparent headroom of 17% over a play-grid value of **114, under its own
  floor**. Soil's bedding repeats every eight rows, so a 14-row fixture sees under two
  cycles. It has its own 72x40 board now, the smallest size where the number converges to
  what the real 220x140 grid reports.

So:

- **Sweep the shape AND the state, on BOTH sides of a pair.** The spark a meteor is
  guaranteed to be beside was the one the gate could not see.
- **Give a check its own board when the thing it measures has a period.**
- **A hash-gated branch needs a fixture that makes the hash fire.** Pinning x, y and variant
  silently excludes every branch keyed on `hashCell`.
- **Vacuity-test every regression the check claims to cover, not just one.** The rebuilt
  meteor gate still PASSED with its hot-nose regression restored, because no fixture placed
  rock above the sampled cell — the only geometry where a leading-face treatment fires. It
  grew a mass-interior case, and all three of its sabotages now fail by name (29 / 34 / 16).

**A pair that nothing checks is a pair that will break.** The ash treatment was measured
against the night sky, passed, shipped — and put a spent bed 29 redmean from Stone, which
is the material a firebox is built from. One pair got a gate, its neighbour did not, and
the ungated one is the one that regressed. When adding a state here, ask what that state
sits NEXT TO in play and gate that too.

Adding a check here means committing to a number in public. That is the point: the floors are the design claims, so a regression fails the gate instead of being rediscovered by eye two phases later.

### `npm run material:contrast`

Fails when any two material palettes fall below the averaged-colour distance floor. It cannot see per-variant, interaction-state, glow, shape or animation differences, so it is a floor and not a verdict.

**Two traps when measuring a rendered capture by hand**, both of which have produced a wrong verdict here. Sample the CELL, not a box around it: a 10x10px box around one 4px cell is mostly night sky, and it reported a bud and a spent seed head as 5-8 redmean apart when the cells themselves were 52-66. And measure a material in the SHAPE IT TAKES: an equal-bodies board is the right way to compare identities, but oil scored 78 from the background as a 10x10 block and 182 as the one-cell film it actually forms in play, so the block reading alone would have sent someone off to fix a material that was fine.

**Neither a mean nor a band can tell a REGULAR field from an irregular one**, and that
flipped a verdict here. A wellspring stamped into stone and into wall scores about the same
on the p10-p90 test, and wall scores slightly worse — yet in a picture the wall case is the
*easier* one to see, because wall's brick grid is regular and a blob breaks the pattern,
while stone's mottle is irregular and a blob joins it. Numbers about noise cannot see
pattern. Look at the crop before concluding anything about a textured neighbour.

**A mean is the wrong statistic when the neighbour is mottled.** Stone's own cells span luminance 45-136, so "the wellspring sits 39 from stone's mean" said nothing: every cell of a dormant spring landed *inside the band stone already occupies*, and it was invisible in a stone wall while scoring a comfortable distance. Ask whether the cell falls outside the neighbour's p10-p90, not how far it is from the middle.

**Mean cell-to-cell step cannot tell a clump from a grain.** It is a mean of absolute differences, so a blocky mat with strong contrast between blocks scores about the same as per-cell confetti — which is how a fungus lattice change that made the mat measurably *less* clumpy first read as an improvement. The instrument that sees it is the share of adjacent cell pairs that repeat their neighbour's value: fine speckle almost never repeats, a genuinely clumped mat repeats about half. Quote that alongside the step, never the step alone.

### `npm run test:audio-reactions`

Asserts the post-tick reaction detector emits the right cues for each material transition, and stays silent when a material only moves (a falling stalk, liquids mixing, a grain sinking, a bubble rising): a move keeps every count, so each cue whose cells can move also needs the census to change. Its sim-driven checks play those moves from painted materials, and fail as never set up if a scene stops making the move.

### `npm run test:subpath`

Builds at a non-root base and asserts no root-absolute asset path survives, so embedding the sandbox under a path on another site cannot silently regress into the JS fallback engine.

### `npm run material:audit`

Validates that every material definition has two concrete identity traits and the right number of documented interaction roles — **4-6 for toolbar materials, 1-3 for generated-only outcomes and the Eraser** — before a new element can pass review. It also asserts the visual review board renders every material and every cell-state flag, and that the board's `material` and `flag` maps carry the same VALUES as `MATERIAL` and `CELL_FLAG`. The showcase runs inside the page, where it cannot import, and it used to keep hand-typed copies of both; the name check alone would let `Bedded: 64` through, setting a bit that means nothing and reviewing every sandstone exhibit as plain lava rock. Its builder runs in Node, so it now writes the real tables into the script it generates, and the audit checks that GENERATED script against its own independent parse of `materials.ts` — a hand-typed map reintroduced with a wrong or missing value fails by name.

### `npm run test:sim`

Validates Rust simulation behavior.

### `npm run test:wasm`

Validates the WASM bridge and key sim outcomes from JavaScript.

### `node scripts/smoke-wasm.mjs` (in the gate after the build, with no npm script of its own)

Runs a handful of rules on the built wasm itself (sand falls, steam, a quench, a rocket burst, an attuned wellspring, a seed blooming, a frozen seed staying dormant, wet moss drying before it burns), and checks that loading cells masks unknown flag bits and clamps energy. Ids and flag bits come from `materials.ts`.

### `npm run test:field-notes`

Drives the real wasm from painted materials into the states field notes report, and asserts each note fires: a chilled wellspring (the note that teaches re-attuning), and ice against a wetted rock. It also asserts the notes stay quiet when they should: with no ice, on mist without fire, against dry stone, for frost already there when sampling began, and for a loaded scene's frost after `rebaseline()`.

### `npm run test:js-fallback`

Validates JS fallback parity for user-visible sim behavior.

### `npm run test:weather`

Plays room weather once per tick the way the app does, clears the tray the way `handleClear` does, and asserts the opening drop lands within 200 ticks, after 500 to 24,000 ticks of play on 28 days, with the window open or shut across the clear. A clear restarts the engine's tick count at 0 and the weather schedules at absolute ticks, so before this a clear left the window dry for as long as the tray had already run. It checks two halves separately: the schedule restarting, and the census restarting (after a tray flooded past the cap).

### `npm run test:browser`

Drives the built app through core UI, local ambience asset decoding, sharing, import/export, and Desk Radio paths. It starts its own static server.

One check puts all twelve field notes on the page at nine widths from 320 to 1280 px with the longest status line up, and fails if any is cut off or moves the page. It sets the text itself. The check that earns a real note with the brush reads only its words, so it passes when nobody could see them.

Another walks every control at seven phone and tablet sizes, down the page and back up, and fails if any is covered or
the board is not whole while it is in reach (0049). A phone held sideways and a wide, short frame are walked too, where
the board must scroll away: pinned there, it would cover the controls for good.
Names must fit their tiles in the machine's own font and in a wide one, because CI's font is wider than a Mac's.

Another hands the shipped page frames at 30, 60, 75, 120 and 144 Hz and counts its ticks and the frames between them, so the game's speed cannot depend on the screen (0050). It also asks for no burst after ten minutes in the background, and five seconds for the end of a catch-up.

One of its checks plants a garden **through the tray, with the brush**, and asserts a real bloom opens. That is deliberately not a duplicate of the interaction audit's `flower.opens`: the audit drives the engine compiled straight out of the repo, and this drives the shipped bundle in a real browser — with `COZY_QA_URL`, the deployed one. "No player has ever seen a flower" is a mistake this repo has already made, and it was invisible to every check that did not start from the brush. It reaches bloom in seconds rather than the ~2.5 real minutes it would take from bare seed, by ageing the scene and reloading, which makes it also the check that proves an absence *grows* something rather than only changing a status line. The absence it stages is 2,000 seconds and that number is load-bearing — see the argument at the `stageAgedAutosave` call, and the sprinkle/nondeterminism section below. It used to stage two days, which is precisely why it failed against the deployment.

It announces WHICH build it is testing, keyed on the commit the app stamps rather than on
the bundle filename. Filenames were the first instrument and they were the wrong one:
Docker and a local Vite run produce different chunk hashes from identical source, so
"the deployment is a DIFFERENT build" fired on every correctly-deployed commit. A warning
that is always on is worse than no warning, because the real case it exists to catch — a
stale deploy quietly passing every check — looked exactly the same as the noise. Comparing
against the local dist was wrong twice over anyway: a local build gets no `COZY_COMMIT` and
stamps `dev`, so it carries no identity to compare against. It now fetches the served
bundle, reads the sha Vite inlined into it, and compares that with git `HEAD`.

**`COZY_QA_URL` points it at a deployment instead**, which is how to answer "does it work in production" rather than "does this build pass":

```sh
COZY_QA_URL=https://pixelfun.littlealbumclub.net npm run test:browser
COZY_QA_URL=https://pixelfun.littlealbumclub.net npm run visual:qa
```

Both scripts drive a real headless Chrome over CDP, so unlike an embedded preview pane they never get `requestAnimationFrame` throttled — the simulation actually runs while a check waits on it. The app has no backend, so a run only touches the throwaway browser profile's own localStorage.

It earned itself on the first run: it caught `/favicon.ico` 404ing in production, which the local path **cannot** see, because `startStaticServer` answers `/favicon.ico` with a 204. That is the classic shape of a verification gap — the QA surface and the user surface differed at exactly the point where the bug lived.

### `npm run deploy:verify`

Asks whether the DEPLOYMENT is the commit you think it is, which
nothing could answer until 2026-08-15. The app carried no build identity — the preview
badge reports asset filenames and only behind a QA query parameter — so a suspicion that
live differed from local could be held for months and never checked. It cost an afternoon:
a browser check failed against production and passed locally, and before the real cause
could be looked for, "is the deployed binary even the same code" had to be answered by
hand, by running a scenario through the downloaded wasm.

Vite stamps `__COZY_COMMIT__` from `COZY_COMMIT`, which CI's Pages build sets to the
commit (the Dockerfile fed it Railway's `RAILWAY_GIT_COMMIT_SHA` via `ARG` while that was the host), and
the app carries it as `data-cozy-commit`. Five assertions, each a way a deploy is wrong
while looking normal: the page boots and reports a commit, that commit is the expected one,
the wasm arrives as `application/wasm`, the app says "wasm sim online" rather than
"js fallback", and **CI passed for the commit that is actually live**. The MIME and engine
checks are separate on purpose — one reads the header, the other the outcome, and they can
disagree. A build with no commit stamps `dev`, which the gate fails on rather than passing
over.

**A green deploy is not a green build.** Since 2026-12 the host is GitHub Pages, deployed by
a CI job that runs only after the gate passes, so the two can no longer disagree by default;
the check stays because a host can change again. The rest of this entry is about Railway,
which was the host until then. Railway builds from `main` on push, on its own
clock and with no knowledge of GitHub Actions, so a commit can be serving happily while its
CI run is still going — or has already failed. Every other assertion here would call that
deployment fine. The CI check is keyed on the SERVED sha rather than local `HEAD`, because
the question is whether the thing users are running was ever verified, and those two differ
exactly when it matters. `in_progress` is a FAILURE, not a pass: a deploy beats CI to the
finish line far more often than it fails outright, and treating "not finished" as "fine"
would make the check worse than nothing. It shells out to `gh`, and says so loudly rather
than skipping quietly if `gh` is missing or unauthenticated.

Detection is the half this repo can own. The other half is not deploying in the first
place: Railway's service **Settings → Source** has a *Wait for CI* toggle that holds the
build until checks pass. It WAS a dashboard setting that `railway.json` could not carry —
it is now `checkSuites: true` in `.railway/railway.ts`, so the repo finally states it. With it on, a push parks the deployment in `WAITING`
while Actions runs, builds only if every workflow succeeds, and marks the deployment
`SKIPPED` if any fails. CI here runs 2-3 minutes, so that is roughly what a deploy waits
before it starts building.

**Verify it by behaviour, not by the switch.** Push, then read the deployment state: it has
to pass through `WAITING`. The first attempt at this looked enabled and was not — the
deployment went to `BUILDING` one second after the push and two seconds BEFORE the CI run
started, which is as clear a negative as exists. That paragraph used to end "nothing in the
repo can tell you whether it is on; the timeline is the only evidence", and the move to
`.railway/railway.ts` is what changed it: `checkSuites` is declared there, and
`railway config plan` reports drift without deploying anything. The timeline is still the
better evidence, because it observes the behaviour rather than the intent.

Confirmed working on 2026-08-26, and this is what a good one looks like: push at 14:32:13,
deployment `WAITING` at 14:32:14, the CI run starting a second later, CI green at 14:34:32,
and the build beginning only then — parked 2m18s. Set beside the failed attempt three
minutes earlier (`BUILDING` at push+1s, before CI had started), the two timelines are the
whole test.

The two halves answer different questions and both are worth having. The toggle stops a
failed commit reaching the host at all; this gate still asks, of whatever IS live, whether
anybody ever checked it — which also covers manual redeploys and rollbacks, neither of
which the toggle gates.

### `npm run config:drift` (inactive since Railway hosting ended in 2026-12)

Asks whether the Railway configuration in this repo is the one
Railway is actually running. It exists because the migration off `railway.json` changed
something that looks like nothing: **the authoring file no longer applies itself.**

Railway's docs are explicit. Config as Code "is still read from your service repository
during deploy"; Infrastructure as Code "is evaluated by the Railway CLI ... and applies
those changes only after confirmation". So the old habit is now a silent no-op — editing
`.railway/railway.ts`, committing, pushing and watching a green deploy used to mean the
config changed, and now means only the FILE changed. `npm run deploy:verify` cannot see it
either: that gate asks whether the running build is the commit you expect, which it is.

`railway config plan --detailed-exit-code` is the oracle (0 agree, 2 pending), verified
both ways here. The check also fails if a `railway.json` reappears beside the IaC file,
since Railway refuses to let both manage one service and reads Config as Code for the last
time on **2026-12-01**.

One trap worth knowing if you touch it: the `railway/iac` SDK works out which CLI is
driving it from **`process.env._`**, the shell's "last command" variable. Typed at a prompt
that is `railway` and everything works by hand; spawned from a script it is the node binary,
and the SDK throws "requires Railway CLI 5.42.1 or newer" while a perfectly new CLI sits on
PATH. The script sets `_` to the resolved binary so it behaves the same from a terminal, an
npm script and CI. It needs the CLI, a login and a linked project, and says so loudly rather
than skipping — a config check that quietly excuses itself is worse than none.

### `npm run qa:live`

`deploy:verify`, then browser and visual QA against `COZY_QA_URL`. This
is the whole "does production work" question in one command; the local gate structurally
cannot answer it.

### `npm run pixels:even`

Paints a grid of one-cell Wall lines and measures them **on
screen, in device pixels**, at nine window sizes and densities (1x at 960, 1024, 1280, 1440
and 1920 wide, 1.5x, 2x at 1280 and 1440, and a 3x phone). Every line must cover the same
width (spread under 0.5 device px), cells must be square to 0.6%, and the board must keep
at least 90% of the tray. The night wash must reach every edge of the frame, so a snapped
board's margin is sky rather than a flat band: at those nine, and at 24 more sizes from a
280 px phone to 2560 wide at 1x and 2x, read off two rects with no screenshot. A fixed
16-cell margin fell 1 px short at 293 wide (review), which the sweep fails. The scan hides the wash, as it hides the glow
and the glass sheen: its grain moved the local floor a line is measured against, and with it
shown, snapped 3 px lines read 3.00-3.60 wide.

It exists because the board was never drawn at a whole number of pixels a cell: 3.14 px at
1024 wide, 3.2 at 1280, 3.93 at 1440. Nearest-neighbour at a fractional scale drew a
one-cell line 3 px wide four times in five and 4 px the fifth, so ten identical flower stems
drew at two widths, and cells were 2% wider than tall besides. Nothing saw it, because
visual QA composites at exactly 4.0 px a cell — the one scale no player gets. On the build
before the fix this gate failed all eight cases with a spread of exactly 1.0.

It reads where the board landed off the pattern itself and never asks how it was sized, so
it holds whichever fit `rendering/pixelFit.ts` picks: a whole number of device pixels a cell
("snap", spread 0.00), or a smoothed scale-down from the next whole multiple ("smooth").
Snapping everywhere below 2x was built first, and this gate's own "board kept" column, with
the browser smoke's garden failing to plant, showed what it cost: 72% of the tray at 960 wide
(2.79 px a cell snapped to 2), inside a 94 px band where painting did nothing, and 78% at
1440. So a snap now has to keep 90% of the board or the fit smooths instead, and from 2x up
it always smooths. Every scan must find exactly the lines painted, so it cannot pass on a
pattern it failed to find.

Review (2026-10-28) found two ways the first version could pass a broken board. Lines every
third cell could all land on one phase of a repeating width error (at 10/3 px a cell widths
run 3, 4, 3, and every third line is 4), so the lines now sit at gaps of 3 or 4 along a
Beatty sequence, which visits every phase of every period. And "lines across match lines
down" allowed 0.35 px, while the 2% stretch it named was 0.06 px a cell; squareness is now
a sub-pixel pitch over the whole pattern. With the old drawing forced back on, the gate fails
all nine cases on both counts: spread 1.00, cells 1.3-2.7% wider than tall.

### `npm run visual:qa`

Captures deterministic material scenes, room backdrops, and responsive layout metrics into `.tmp/visual-qa`.

It asserts the **sandbox fits on screen** at desktop and at 390px, both edges, and reads
those metrics once the layout has stopped moving rather than a fixed delay after the
viewport override. Both halves were added together, and the order they were added in is the
lesson.

`trayRight` was recorded and never asserted for as long as it existed, because it looked
flaky: it came back 430 on a 390px viewport once, then 378 on every rerun. The reasonable-
sounding conclusion — a racy metric cannot be asserted, so leave it recorded — was wrong
twice over. **The flake WAS the bug.** `.sandbox-stage` left its grid column implicit, so
the column sized to the tray's max-content contribution, and the tray has
`aspect-ratio: 11 / 7`: row height transferred into a width, that width sized the column,
and the column overflowed its own container. A feedback loop settles wherever the previous
pass left it, which is why the number moved between runs (378 / 394 / 430) and why it was
stable *within* a run. On a phone that put a 418px board in a 366px stage with no
horizontal scroll — about 7% of the world clipped and unreachable, at the right-hand edge
where a screenshot does not obviously show it.

So: a metric that will not sit still is a bug report about the thing it measures, not a
reason to keep it unasserted. Fix the determinism, then assert — and if the determinism
cannot be fixed, that is the finding.

### `npm run audio:qa`

Writes a native ambience manifest for local audio asset size, target loop length, and mood/room balance review into `.tmp/audio-qa`.

### `npm run audio:levels`

Renders the real mixer, beds and cues offline in headless Chrome, K-weighted, and fails when the default mix leaves -30 to -22 dBFS RMS; full sliders peak above -0.3 dBFS on either channel over a whole loop, with dense cues over the beds' loudest moment; a bed a room scales by 0.5 or more sits over 20 dB under the lead; a paintable material (or the eraser) has no cue; a cue group spans over 7 dB or a cue sits over 10 dB under the rain bed; or a cue peaks 24 dB over its own loudness (a click). The audio before 2026-10-28 failed it on the level, the rooms, the cue spread and level, clicks, and two silent toolbar materials.

### `node scripts/preview-dist.mjs 4181`

Serves the built `app/dist` with bundle badges so stale browser sessions are obvious. Build first. (Windows: `.\scripts\preview-current.ps1 -Port 4181` rebuilds and serves in one step.)

### `npm run test:chrome` / `npm run test:firefox`

**Windows-only** — they shell out to PowerShell. They drive a *visible* browser against a preview server you started yourself, which is how to watch a QA run rather than read its result. Port via `CHROME_QA_APP_PORT` / `FIREFOX_QA_APP_PORT`, default 4173.

### Painting is a sprinkle, so a painted scene is not a fixture

`PAINT_DENSITY` leaves powders at 55, so every brush stroke draws on engine RNG, and how far
that RNG has advanced depends on how many ticks ran before the stroke landed. A check that
paints and then asserts on what GREW is therefore scene-nondeterministic, and it will be
quietly more nondeterministic against a slower host: measured on the same five clicks,
138 soil / 26 seed locally against 107 / 35 on the deployment.

Two rules follow, both learned from "a garden planted in the app actually blooms" passing
locally on every run and failing against production:

- **Paint a bed, not a plot.** One row of five strokes grew one to three plants, and a lone
  bloom is a transient — 14 flower cells at its peak, 1 nine seconds later — so whether the
  check passed was luck. Twelve strokes over two rows bloom in staggered order and hold the
  outcome open for the whole window.
- **Never certify such a check on one local run.** The bar is several consecutive runs
  against BOTH the local build and the deployment. That check was fixed on 5 and 5.

The same file holds a related trap. `catchUpTicks` is `min(secondsAway, 4000)` and a bloom
runs about 4,000 ticks end to end, so staging a two-day absence spends the ENTIRE flowering
inside the catch-up — whose first 3,400 ticks run 250 to a frame, a quarter-second of wall
clock nobody can sample. If a check needs to watch something the wake produces, stage an
absence that lands BEFORE it, not after.

### The move clobber, and what is left of it

`try_move` counts a target as free if it was empty at the START of the tick, so a mover can
overwrite a cell that something else filled earlier in the same tick — a cell a reaction
created, or water that has just flowed there. The game's whole balance was tuned in that
world, and replacing it is a rebalancing project rather than a bug fix: ROADMAP Phase 20.

What it was doing (`npm run clobber:census`, `npm run water:budget`): it was the game's only
water sink. 82% of all overwrites were a liquid deleting a liquid, and only MOVING water was
ever deleted — so ponds kept their water, a pour lost 16%, and a fountain lost nearly all of
it. Nothing drinks standing water (water on soil, sand, wall or stone keeps every cell for
3,000 ticks), so the clobber was also the only thing bounding a wellspring. And it explains
the old "closing it kills the garden" result: without it the surviving water greened fresh
soil into moss, where seeds do not root.

**Where it stands after Phase 20B.** Two cases are closed, and each had to be:

- **A grain never overwrites a liquid** (`try_fall`). Sinking pushes water up into the path of
  the next grain, and the old rule deleted 213 of a 392-cell pond.
- **Water never overwrites water** (`try_move`), with **mist** as the deliberate sink in its
  place: moving water throws low-energy steam at 1 in `MIST_ODDS`. Closing this without mist
  floods the tray (a spring reaches 29% of the board); with it, pours keep 82% (84% before),
  ponds keep every drop, and a spring settles into a ~7% lake. **Oil is left out on
  purpose**: it has no sink, and conserving it flooded an oil spring to 31.9% of the board.
  The general rule this taught is in `sim/CLAUDE.md`: never conserve a liquid without a sink.

**A gas never overwrites a gas** (20D). Gases were the one class that could be conserved
without a new rule, because smoke and steam already expire by age. The census went from
8,544 overwrites to 4,970 with every gas-on-gas class at zero. Measured on the 220x140 board
over eight seeds, an open log pile's smoke peak rises 6% and steam over a lava quench 5%, but
**a fire under a lid roughly doubles its smoke** (peak 146 -> 264), because that is where
gases crowd. It pools as a ceiling layer rather than fogging the box, and the owner kept it
as-is over shortening smoke's lifetime. The water budget is untouched: a spring's mist is too
sparse to meet another gas.

**A gas never overwrites water** (20E). Steam rising into water that had just flowed into its
path was the last leak of the old accidental sink — 615 overwrites after 20B, 1,343 after 20D,
because mist that other gas used to delete then lived to meet water. It is 0 now, and the
census fell from 4,970 overwrites to 3,058. The water budget holds the owner's ~7%: the spring
reads 7.4% at 4,000 ticks and 6.8% at 16,000, one run each against 6.9% and 7.1%, with pour
and pond unchanged; no audit check moves at 32 seeds. Oil stays out of the guard for the same
reason it stays out of water's: it has no sink.

Its witness had to be narrower than it first looked, and the reason is worth keeping. Water
plus steam is NOT conserved in a heat-free chamber, even with every clobber closed: water
sinking into mist (`can_sink_through_gas`) deletes it. That was written here as "by design" and
nothing showed anyone had chosen it; the bubbles below replaced it for every gas hotter than
mist. So the test and the parity scenario assert the water side only — each tick,
water lost must equal the mist born that tick (age 0, `MIST_ENERGY`) — and also that steam and
water actually met, so a scene where they never touch cannot pass.

**Water never overwrites a gas that arrived this tick** (20E): steam a reaction has just
vented into an empty cell, or mist just thrown. Water may still sink through gas that sat there
all tick, so a vent is never a lid — the cargo test and the parity scenario both assert that
second half, because a guard that only blocked would have passed the first. The census falls
to 942 overwrites with no class left between water and gas.

Its effect is not the one the plan predicted, and both halves are measured. Where steam is
BOILED off water, far more of it is seen: `water.boils` contrast 115 -> **423** on 32 seeds of
32, which is its value before 20B (424). The triage recorded that drop as a changed witness
by design; that was only half of it, because the water above the pan had been landing on the
steam it made. Where water is POURED onto lava, less steam exists — peak 144 -> 71 on the
220x140 board over eight seeds — because falling water now waits a tick above a fresh vent
instead of dropping onto the lava, so fewer cells boil away (55 more water cells are left at
the end). Rendered at play zoom the two pours are nearly indistinguishable, since quench steam
is a one-cell-wide thread either way and most of the difference is steam already high above
the pool. The water budget is unchanged (spring 7.2%, pour 82%, pond 94%).

**Nothing overwrites a falling meteor** (`docs/decisions/0034-meteor-shower.md`). It needs no new
sink, because a rock always ends where it lands. Its witness counts rocks: each tick the number may
fall only by the rocks that turned to new stone or stardust in their own cell. That catches a rock
erased by any mover, and by the strike of a rock landing beside it, which is a reaction and not a move.

**Nothing overwrites sand a meteor threw** (`docs/decisions/0041-sand-splash.md`), while it carries `FLAG_THROWN`,
and it moves only into cells that are empty in `next`. The rest of a shower falls through the splash and ate 7 to 70
grains of it. It needs no sink, because every grain comes to rest. Once at rest it is sand like any other, and sand
over sand below still applies to it.

**Nothing overwrites a splinter of ice** (`docs/decisions/0042-ice-cracks.md`), while it carries `FLAG_SPLINTER`, for
the same reason and on the same terms. A sheet under a shower keeps every cell, counted as ice, water or moonwater.

**Nothing overwrites water a landing threw up** (`docs/decisions/0043-pond-crown.md`), while it carries
`FLAG_AIRBORNE`, on the same terms. It moves in a pass of its own after the movers (`throw_splash`), only by trading
places with air or a gas.

**Nor lava a landing threw up** (`docs/decisions/0044-lava-crown.md`), by the rule that nothing overwrites lava. It is
lifted off the board and set down again each tick (`fly_lava`), as many cells down as up. A rock trades places with it,
or the rest of a shower would burst on the crown.

**A mote never overwrites water** (20E, the last step). Pollen and stardust float rather
than sink, so they move with `try_move`, and one landing on water that had just flowed into
its path deleted it — 109 pollen over water and 86 stardust over moonwater. Both are 0 now; the
water budget is identical to the last digit, and at 32 seeds only gains move (stardust charges
38 -> 42 cells of moonwater, a spark hissing over a pond makes 288 -> 435 cells of steam).

**What is left, and why it stays — Phase 20's closing list.** 787 overwrites of 3.6 million
moves, one seed per audit scene. Every class below was decided by the owner on 2026-09-27:
close the water leaks the motes caused, document the rest as intended.

- **A material over itself — 602** (pollen 198, stardust 198, lava 55, soil 55, sand 29,
  oil 26, spark 19, rocket 11, meteor 10, seed 1). Grain-over-grain was proposed earlier in
  Phase 20 and rejected as a cheap fix: it would have been a guard with no problem behind it.
  None of it touches water.
- **Water winning — 94** (moonwater over stardust 41, water over pollen 17, over oil 15, over
  sand 10, over soil 4, over lava 1, moonwater over oil 5, over soil 1). Nothing here loses
  water; a pour landing on a drifting mote or a grain is the water's to win.
- **Firework debris — 58** (smoke over spark 32, rocket over spark 7, rocket over smoke 5,
  rocket over stardust 3, steam over spark 3, spark over smoke 2, and six single cells —
  meteor or spark over fire, smoke over a seed, spark or smoke over stardust, spark over a
  rocket grain). Sparks age out within 60 ticks and smoke within 180; the stardust a burst
  throws does not age out, so those few cells are a burst thinning its own glitter.
- **The last water deletions — 19** (oil over water 17, oil over moonwater 1, lava over water 1).
  Left by decision: the owner closed the two mote leaks and no others, and oil is the one
  liquid with no sink of its own, the reason it stays out of every water guard. At 17
  overwrites across every audit scene it is not a budget.
- **Steam and pollen, singly — 9** (steam over stone 5, pollen over steam 2, steam over oil 1,
  steam over stardust 1), and **made by a reaction — 5** (stardust over smoke 2, sand over
  sand 2, lava over smoke 1). Too rare to name a rule for.

Phase 20 is closed. `npm run clobber:census` is the instrument if any of these is reopened.

**Reopened for lava over lava, 2026-10-21, by the owner.** Measured in a pour rather than
across the audit's scenes, the class was not small: a 408-cell lava pour into the water
budget's basin was 51 cells 10 s later, a film, so lava never pooled. Conserving it alone
flooded a spring (27.9% of the board at 8,000 ticks, rising), so it came with a sink: deep lava
cools too (`LAVA_DEEP_COOLS`), so a pool sets to stone and a lava spring seals itself under the
stone hill it builds. `npm run water:budget` reports the lava spring.

Oil over oil was closed the same day (583 poured, 19 left), and needed more than a guard. Two
sinks tried first on the JS mirror failed: moving oil thinning at 1 in 50 held its spring at
1.5% but emptied every open slick within 30 s, because oil on a floor kept shuffling into any
gap; thinning only crowded oil kept slicks but let the spring climb to 6.5% by 16,000 ticks.
Printing the board showed why oil never settled: it moved on even ticks only, which are always
the left-to-right pass, so its side never flipped and every slick slid right (a pour on an open
floor ended at the board's edge on 32 seeds of 32). Flipping its side alone left a poured heap
shuffling in place, four rows high, for ever. What shipped, measured on the 220x140 board:
oil moves on one tick of each pass direction, keeps flowing the way it is going until blocked
(`FLAG_DRIFT_EAST`), and rests on anything but oil, so a pour spreads into a still sheet one
cell deep; and only oil a spring poured fades, 1 in `OIL_SPRING_FADES` (250) of its moving
ticks, at rest or not. A per-move sink was tried on the settled version too and the spring
reached 24%: a finished layer lies still and never rolls. Pours, dabs and pond slicks keep
every cell; an oil spring holds 7.0-7.2% from 4,000 to 16,000 ticks, the size of a water
spring's lake. Four audit checks witness it from painted materials, each failing on main and
under the sabotage of its own rule.

**Bubbles — gas hotter than mist trades places with whatever sinks into it** (after Phase 20).
This is not a clobber class: the gas sat in the cell all tick, and `can_sink_through_gas`
simply overwrote it. `audit:drift --per-seed` found what that cost on its first run —
`water.boils` passed on **20 seeds of 32**, because steam made at the bottom of a pool was eaten
by the water sinking into it, about seven cells in ten, and on a third of seeds none ever
surfaced. The clause promises the water "bubbles"; it could not.

**Mist is excluded, and that is the measured half of the design.** Bubbling every gas flooded a
water spring from 7.2% of the board to 29.5% — the no-sink flood 20B measured — because mist is
thrown inside a moving pool, and pockets of it left less water moving, so less mist was thrown.
Hot-only bubbles leave the water budget identical to the last digit (7.2%, 82%, 94%) and the
census at 789. On 32 seeds: `water.boils` 20 -> 32 passing, `ice.condenses` 26 -> 32,
`steam.frosts` 26 -> 28, `fire.softens` 32 -> 31 and `lava.scorches` 32 -> 29. That last one is
explained, not noise: steam that survives beside the check's stone mound condenses back into
water (11-38 cells against 6-8 on the seeds that lost it) and the running-water rinse clears the
scorch sooner. It is the dew cycle working, and it stays above the 7-of-8 bar.

`hot_steam_bubbles_up_through_water_but_mist_does_not` and a parity scenario pin both halves;
each fails by name with the swap removed, and with mist let back in. Adversarial review found the one
case where a displaced gas moves twice in a tick — dry sand falling two cells through two
stacked steam cells — and it is accepted and pinned rather than prevented: preventing it means
deleting the gas. `dry_sand_falling_through_two_steam_cells_keeps_both` asserts both survive.

**The phase's adversarial review found five real problems** after every gate was green, and
each is fixed with a test that fails on its sabotage: the oil flood above; two heat checks
(`water.boils`, `fire.softens`) that passed on mist alone with every thermal steam source
turned off, so they now count only steam hotter than mist; a "running water" test that
counted the sky; mist that rained back forever; and parity with no mist witness at all.

**How the wetter world was retuned**, so the reasoning is not lost: every change was found by
a gate, diagnosed to a cause, and measured on eight seeds with `audit:drift`. Fixtures sized
for vanishing water were resized (a spring's lake scales with the board, so the erosion
scenes moved to the real board and a 180-wide one). Four rules learned what "running water"
means (soot rinse, char wash, condensation no longer scrubs soot, moss on walls needs
moonwater). Three audit scenes that leaned on a puddle sitting still forever were re-staged to
what a player does, and accepted only at 7-8 seeds of 8. And two parity scenarios now witness
the rule they are named for instead of a proxy that had been measuring something else.

## Golden Principles

- Keep `CLAUDE.md` a map, not a manual: it is loaded every session, so it earns its length only by preventing mistakes. Deeper source-of-truth detail belongs in `docs/`, reached by reference. `AGENTS.md` stays a pointer to it rather than a second copy.
- Turn repeated review feedback into a script, smoke test, deterministic scene, checklist item, or architecture doc update.
- Prefer deterministic QA scenes over ad hoc visual judgment when a material or interaction changes.
- Treat material identity as a checked contract: a toolbar element should have a clear role before it ships.
- Make stale state visible. Preview and QA pages should expose the served bundle badge or capture path.
- Keep sim behavior mechanically legible: Rust, WASM smoke, and JS fallback checks should agree on user-visible rules.
- Keep renderer rules mechanically separate from sim rules. Renderer tests can judge readability, but not encode behavior.
- Validate data at boundaries. Scene imports, shared metadata, and external playback sources should be parsed before trusted.
- Clean small drifts continuously. Dead exports, stale phase labels, duplicated QA helpers, and speculative abstractions should not wait for a giant cleanup phase.

## When To Add Harness

Add or improve harness when one of these happens:

- A bug required manual browser reproduction.
- The user had to ask whether screenshots or previews were current.
- A sim rule changed in Rust but needed a separate reminder to update the JS fallback.
- A review comment caught the same category of issue twice.
- A visual improvement cannot be checked without staring at a hand-painted scene.
- A native sound change cannot be evaluated from code shape alone.
- A script failure message does not tell the next agent what to fix.
- A docs rule is important enough that violating it should be caught mechanically.

## Harness Shape

A good harness improvement should include:

- Signal: what problem it catches.
- Command: how to run it locally.
- Artifact: screenshot, JSON metrics, console output, or failing assertion.
- Source of truth: the doc or module boundary it enforces.
- Failure message: enough context for the next agent to fix the issue without guessing.
- Closeout rule: where the command belongs in `docs/CODE_REVIEW.md` or phase closeout.

## Material Identity Targets

- Keep `docs/MATERIAL_AUDIT.md` aligned with `app/src/materials.ts` when adding, removing, or specializing a material. A toolbar material documents 4-6 concrete interaction roles; a generated-only outcome documents 1-3. Both bounds are enforced, so a material that outgrows its cap needs a row edit in the same change.
- Extend `scripts/material-showcase.mjs` when renderer changes affect material readability.
- Run `npm run material:audit` before broader checks when editing material definitions.

## Cleanup Targets

- Shared browser QA helpers should keep Chrome, Firefox, smoke, and visual scripts from drifting.
- Material readability changes should extend the deterministic showcase instead of creating one-off scenes.
- `App.tsx` should get lighter over time by moving feature surfaces into focused components or hooks.
- Review passes should scan for stale phase labels, dead helpers, duplicate QA logic, unmirrored sim rules, and stale visual captures.
- If Desk Radio or sharing behavior changes, the browser harness should cover both success and blocked/fallback paths.
