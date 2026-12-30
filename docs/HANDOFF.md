# Handoff — what to fix in the game, and how

*Rewritten at each handoff, never appended to. Shipped work lives in `git log`, whose commit messages
carry each batch's measurements. Written 2026-12-30.*

**Nothing is half done.** The live game is `940a79e` (a splash keeps to the pool that was struck, 0047),
checked on 2026-12-30: `deploy:verify`, `interaction:audit` and `slow-world:audit` all pass.

**The next chat is about fixing the game, on the owner's word (2026-12-30).** The list below is in the
order suggested to them; they have not picked yet. Say in a line or two what each one looks like to a
player, recommend the first, and ask. New looks and new effects wait until they bring them up.

## What to fix

Every item was tried on the current game on 2026-12-30, except where it says otherwise. The numbers for 1
come from `.tmp/fixlist-tools/probe.mjs` (about 20 seconds).

### 1. Water heaps like sand instead of finding its level

The one a player meets in every session. Ten seconds of the app's brush into a tank 136 columns wide, three
seeds, about 1,350 cells. Rows between the top of the heap and its edge:

| After the pour stops | 5 s | 10 s | 15 s | 20 s | 30 s | 40 s | 55 s |
|---|---|---|---|---|---|---|---|
| Rows | 21 | 14 to 16 | 12 | 9 to 10 | 6 | 4 | 2 to 3 |

It was not level within a row in any run after a minute. Earlier notes said "about 15 s", which was wrong.

- **Where:** `update_liquid` in `sim/src/lib.rs` and its mirror in `app/src/engine.ts`.
- **Why, seen in play:** a cell tries `side` before `-side`, and `side` flips every tick, so loose water on a
  flat surface steps out one cell and straight back, for ever. Five cells on a bare floor held the same two
  positions for two seconds on three seeds (`.tmp/fixlist-tools/lone.mjs`). Whether curing that alone levels
  a pour is not tested. The streams' toothed edge may move with it.
- **What it can break:** every move of water rolls for mist (`MIST_ODDS`), and a move can delete water that
  arrived in the same cell a moment earlier (`docs/HARNESS.md`, "The move clobber"). More movement can mean
  drier ponds and longer dice. Run `water:budget` and `clobber:census` before and after, and `audit:drift` on
  the water, lava, ice and moonwater checks. The owner's rulings on water are in 0007 and 0026. Oil and lava
  move by their own rules (0013, 0018): leave those alone.
- **Done when:** the same pour is level in a few seconds, still ponds stay still, no more water is lost than
  now, and the owner has picked it from a moving before and after.

### 2. On a phone, the note for a discovery is cut off

At 390 px wide, "fire and water argue in whispers of steam" shows as "fire and wat...". It is the only thing
that tells a player they found something, and each note shows once ever.

- **Where:** `.field-note` in `app/src/styles.css`. It shares one row with the status and the fps, on one
  line that may not wrap. The comment in that file says it "gets its own centered line", and it does not. The rule is
  also written twice, at the top level and in the 860 px block.
- **Shape of the fix:** a row of its own on a narrow screen, allowed to wrap. There are 12 notes and the
  longest is 73 characters. The space should be there before a note arrives, so the page does not jump.
- **Done when:** `test:browser` shows the longest note at 390 px and nothing is clipped. App layer only, so
  no engine change and no parity work.

### 3. On a phone, the tools are off the screen

On a 390 by 820 screen the board ends at 257 px, the materials run to 1,088, and the brush size starts below
1,100. Nothing stays put while the page scrolls, so changing the brush, or reaching the last materials, means
losing sight of the board. This is layout, not the phone timing below. It needs two or three rendered
options for the owner to pick from, and it touches the interface, which they want kept minimal.

### 4. The game runs at a different speed on different screens

Worked out from the loop in `app/src/App.tsx`, not timed on real screens:

| Screen | 30 Hz | 60 Hz | 75 Hz | 90 Hz | 120 and 144 Hz |
|---|---|---|---|---|---|
| Ticks a second | 15 | 20 | 25 | 22.5 | 24 |

A tick waits for 38 ms and then for the next frame, and what is left over is thrown away
(`lastSimTick = time`). The cure is a 50 ms step that carries the remainder, so 60 Hz keeps today's 20.

- **Without the carry, 50 ms is worse:** three 60 Hz frames are 50.0 ms, and any jitter makes it wait a fourth.
- Cap what is carried, or a tab coming back from the background runs a burst.
- `scripts/interaction-scenes.mjs` reads `SIM_TICK_MS` out of `App.tsx` to turn ticks into seconds. Its
  `TICKS_PER_SECOND` must still say 20.

### 5. Smoke and steam rise as dotted columns

Plain to see over any fire. The sim lets them out one cell at a time, so this is a sim change, as steam's
puffs were (0017). It needs a moving mock first, by the recipe below.

### Looked at, and not worth a batch

- **A rock near a thin wall setting off the pond next door** (0047, "Left"). 32 single rocks, 3 to 12 columns
  from an upright and a leaning wall: at most 2 cells of the other pond went up. A shower was not tried.
- **Hot things on a grown garden.** One dab each of meteor, stardust, rocket, fire and lava, six gardens, a
  minute: the worst lost 9% of its living cells, to lava (`.tmp/fixlist-tools/garden.mjs`).
- **Two columns of materials on a phone** looks like a mistake beside the three-column rule. It is deliberate, and
  the reason is in `styles.css`.
- **`test:browser`'s "a garden planted in the app actually blooms"** timed out once, on 2026-10-28. No CI run on
  `main` has failed since August. A second sighting should make it a harness fix, not a rerun.

### Not checked by anyone

The landing poster and the night wash (0022) have never been opened in Safari.

**The phone timing stays open on the owner's word (2026-10-31):** leave it until they bring it up. No phone has
ever run the renderer. The timer page is https://claude.ai/artifact/QVEjvASjjeMfFrrygyfQkv (source
`.tmp/phoneperf/`); it was built at `f65549b`, before the solids, so rebuild and republish it before asking.

## How to land a fix

1. **See it first.** Reproduce the fault from painted materials with the app's brush (density 55,
   `PAINT_DENSITY`) and write the number down. Two of these notes' own claims were wrong once measured:
   the 15 seconds above, and the cure for the pond next door.
2. **Add the check that fails**, then fix it. A sim rule goes in both engines with a cargo test, a parity
   scenario and an `interaction:audit` check (`CLAUDE.md`, "The invariant").
3. **Watch a garden for a minute, and look at the frames,** before giving a rate. A count that watched
   twenty seconds missed a fire (0046). Try walls as a player paints them, thin and leaning (0047).
4. **Show the owner before and after,** moving if it moves. If a claim turns out false, say so plainly.
5. Full gate once, `/adversarial-review`, a decision record if the owner chose something, push on their word.

**What the cleanup changed about working here:**

- Settled decisions are numbered records in `docs/decisions/`, indexed in its `README.md`. Comments
  link to them instead of retelling them. Read the record before reopening anything it covers.
- Every rule's odds have a name, the same in both engines (`MIST_ODDS`, for example), and
  `test:parity` fails when a name's value or its number of rolls differs between them.
- The scripts share one colour metric and one set of cell-buffer helpers. Use those, not a copy.
- `compileApp(name, ...)` empties `.tmp/<name>` first. Never give it the name of a folder you keep things in.

## Keep chats lean

The owner hits usage limits early.

- **Read deep docs in ranges.** `grep -n` for the section, then read only those lines. `HARNESS.md`,
  `VISUAL_PIPELINE.md`, `MATERIAL_AUDIT.md` and `ROADMAP.md` are 45 to 75 KB each. The first two have
  one heading per gate and per material, so `grep -n "^###"` finds the entry.
- **Run the full gate (`npm run check`) once per batch**, not after every edit. It takes 4 to 6
  minutes on the owner's Mac; run it in the background, into a file.
- **Measure narrowly.** `npm run audit:drift -- --seeds 32 --per-seed --only <ids>` takes a couple of
  minutes; all checks at 8 seeds takes about five. Pass `--base origin/main`: the local `main` is often
  behind. Keep `--only` to about six ids: the cache file is named after the list, and 17 ids made the
  name too long for macOS.
- **Do not fan out long runs.** A 32-seed `.tmp/halves/sab.mjs` pass over `flower.opens` plays every
  seed twice; six at once ran for well over half an hour. Run two at most. Anything importing
  `scripts/interaction-scenes.mjs` recompiles `.tmp/audit-renderer` on load, so two started together
  can crash each other.

## How to work

- **Branch from `origin/main`**, not the local `main`, which is often behind. Work on the branch until
  the gate is green, and push only on the owner's word: they say "push it" each time.
- **A push to `main` deploys.** Fast-forward it after the full gate, check `gh run list`, then
  `npm run deploy:verify`; add `COZY_QA_URL=https://pixelfun.littlealbumclub.net npm run qa:live` when
  players can see the change. When a push does not deploy, `docs/EMBEDDING.md` ("When a push does not
  deploy") has the recovery. `deploy:verify` checks the game page, not `embed.html`: for a poster change,
  capture the live poster too (`.tmp/poster/shot.mjs`, `motion.mjs`).
- **Seconds are ticks over ~20**, never 60 (`TICKS_PER_SECOND` in
  `scripts/interaction-scenes.mjs`).
- **The brush clamps radius 0 to 1**: `p(x, y, 0, ...)` paints a plus of five cells, so a wall
  drawn cell by cell is three thick, and ice painted down to a floor eats into it.
- **Print the board before believing a fixture.** A fixture that hand-places a state play
  cannot reach passes for the wrong reason.
- **Sweep, do not pin, a visual gate.** Set floors from the swept worst, and gate a cue as what
  it is: dew is points, so its gate is the brightest bead, not a mean.
- **Run sim tests the way the gate does** (`npm run test:sim`, a debug build).
- **For a design choice, show the owner a rendered picture** (a filmstrip or the canvas) and
  explain it plainly. They decide from the picture, not from seed counts, and ask for a
  filmstrip before anything ships.
- **Close each batch with `/adversarial-review`** (Codex). It has caught a real problem in every visual
  batch. Pick lenses by what the diff touches: Parity for an engine change, Perceptual for the renderer,
  Drift for a new rule. Codex has its own usage limit and can stop mid-review: check each reviewer's
  output exists, and rerun the missing ones. Keep review files in the session scratchpad (it is wiped
  when the app restarts), build the prompts with a Python script, and close `codex exec`'s stdin with
  `< /dev/null`.

## Known, and accepted unless the owner says otherwise

Each material's known edges are in its record: water 0026, heat 0027, solids 0029, moss and mushrooms
0030. These are not in a record:

- **Two review findings, measured and left (2026-12-21).** Falling water under six cells deep ignores
  the air below it: fixing that moves 2 to 8% of airborne cells by about 20 redmean, below what shows.
  Lava's plates do not dim as it cools: they are near black, and dimming them moves 24.
- **Water:** bands and glints always drift the same way, because the renderer cannot tell which way a
  cell moved. Streams keep a toothed edge, because cells hop columns in the sim.
- **A scorched flower head** is not on the showcase, on purpose: only a wet head scorches, and it burns
  within 8 ticks. The frosted tulip is there, beside a plain one.
- **Solids:** the showcase has no big stone or wood face; `.tmp/solids/full-board.png` is where those
  were judged.
- **Big heads taking turns** (0024): a bud waits for a neighbour of another species until its last petal
  has gone, but for one of its own species only until the petals round that crown have gone, because two
  heads of one species cannot be told apart cell by cell. So a second-wave head beside a same-species
  neighbour can open a few cells short. Leftover outer petals round a dry seed head are drawn in
  the plain species colour.
- **Fallen petals** (0021): the bluebell's and cornflower's read dim at night, as their heads do. The
  fade is in `shedPetalColor`; tune it only on the owner's word.
- **The night wash** (0022) is one fixed painting (seeds 14/2/3 in `nightWash.ts`), the same in every
  room. It paints once at mount, 30-40 ms in Node.
- A dormant wellspring blocks only non-sources.
- A meteor shock's scorch is often brief (26 of 32 seeds).
- The `water.boils` scene is really a quench (fixture debt).
- Lava melting ICE stays out of reach by touch: the melt quenches the lava into a crust between them.
  `lava.scorches` "thaws" is witnessed on frosted masonry instead, and the scene says so.

## Where the checks stand

`npm run interaction:audit` passes 200 checks, bound to all 119 role ids, on the audit's seed. The last
32-seed retake was 2026-10-29, on big heads. These passed on fewer than 32, so a low number here is not
news:

- **31:** `seed.germinates` grows taller fed cosmic (its bar is 11 cells now, the height only a
  moonlit plant reaches), `fire.thaws`, `lava.quenched` "water never deletes the lava it meets", `ember.quenched`'s
  doused-log cloud, both `oil.ignites` checks, and `stem.footing`'s stalk check (was 27).
- **30:** `ice.condenses` "takes the steam's heat", `flower.opens` "opens a tulip into a cup"
  and "opens a sunflower whole" (on each one's two misses no plant of that species grew).
- **27:** `fire.dries`'s ember check.
- **26:** `meteor.trail`'s fanned trail. A shower is wider now, so on the other six a rock lands on the ledge
  before a spark reaches the fuse.

The other meteor checks pass 32 of 32 since the shower, taken 2026-12-22.
Of the two ice checks, the cracks pass 16 of 16 and the skating splinters 14 of 16 (all 16 reach it), taken 2026-12-26.
Both pond checks, the crown and jet and the ring, pass 16 of 16, taken the same day.
Both lava checks, the blobs and the splash in one thin pour, pass 16 of 16, taken 2026-12-27.

The mushroom checks pass 32 of 32 (a feeding mat pushes them up) and 31 of 32 (the blue cone; on its one
miss a fly agaric rises at the far end of the mat, with no charge near it), taken 2026-12-21. Each batch re-measures only the checks it moves, so
a number that differs from this list may be old rather than new.

## How a witness gets checked

`docs/HARNESS.md` has the long form; these five steps are the ones that caught real bugs:

1. **Take the actor away** (paint it as Wall, or leave it out). The check must fail on every
   seed.
2. **Take the precondition away**, or check it is not already gone. For an absent check,
   declare it as `requires`.
3. **Does it credit the brush?** A gesture painted with `act` lands after `prev` and `before`
   are taken, so a dab of flame can melt ice that last tick's view shows untouched. Look for
   the actor touching the cell NOW.
4. **Does it credit another clause, or a leftover?** Classify what every counted cell is now,
   and filter on the outcome, not the material. Frost from boiling steam brings heat to ice
   too, so the warm-melt check skips any cell steam has touched.
5. **Sabotage the rule in the sim**, both ways where it has two sides (never fires, always
   fires). This catches a witness of the wrong kind: a position standing in for a speed.

## Hosting

**GitHub Pages**, free while the repo stays public. `docs/EMBEDDING.md` has the setup, and
`docs/RESUMING.md` section 3 the order to troubleshoot in.

- **How it deploys:** the `deploy` job in `.github/workflows/ci.yml` runs only after the full gate
  passes on a push to `main`. CI takes about 5 minutes.
- **The main site is a separate problem.** `littlealbumclub.net` answered 404 on 2026-12-21, so the Cozy
  Vibes iframe that embeds this game shows nothing. It lives in a separate repo and is not this
  project's job unless the owner asks.
- **Not done, recommended:** verify the domain in the owner's GitHub account (Settings → Pages → Add a
  domain, plus one TXT record) so nobody else can claim `pixelfun` if Pages is ever off.
- **If `deploy:verify` fails only on the wasm check with a JSON 404**, suspect the machine's
  DNS cache before the deploy. Node uses the system resolver and the browser does not, so a
  stale cache can show a half-pass. Compare `dig +short` with
  `curl --resolve <host>:443:185.199.108.153`, or flush the cache (macOS:
  `sudo dscacheutil -flushcache; sudo killall -HUP mDNSResponder`).

## If the owner asks for a new look instead

Their direction is "a mix of realism but still pixel art", one batch at a time, decided from pictures that move.
Every element has had its turn. The Roster board on the design canvas holds one new idea for each. New flower
shapes are theirs to pick: offer options rather than redraw them. The images in `.tmp/flowers-ref/` are
stock art to look at, never to ship or commit.

**The recipe for a visual batch:**

1. Pick the one or two things that make the real material look real. Draw only those, in the cells
   the sim already makes, reading neighbours and the clock. No sim change without asking: mushrooms
   were the one so far, asked with a mock at game scale (`.tmp/mushrooms-ref/mushroom-mock.png`).
2. Keep what makes it itself. Fire's flicker, lava's crust and oil's sheen were lost by an earlier
   painted pass, which was ruled out. A new look that reads as a neighbour has failed, as the first
   lava did by reading as a heater and as fire.
3. Branch, build for real rather than in a mock, and film it: refresh the base with
   `rm -rf .tmp/living/base && mkdir -p .tmp/living/base && git archive HEAD app/src | tar -x -C .tmp/living/base`,
   give `.tmp/living/film.mjs` a scene for the batch, and run `sheet.py`. Look at crops: stream and fire
   flaws only showed up close. Test the app's real gesture, a brush at density 55 (`PAINT_DENSITY`), as
   well as a neat scene: a held big brush found a fifth of falling water drawn as a lake floor.
4. Gate it in `renderer:probe` from painted materials, and require a minimum of cells seen, because
   every batch had a check that passed on nothing (`Infinity` passes a floor). Then sabotage each half
   with `.tmp/solids/sab.py` and set each floor between the two numbers. A check a sabotage does not
   move gets rewritten or deleted. The script edits the real renderer and a hard kill leaves it broken,
   as one did: diff against `shapeLanguage.keep.ts` afterwards.
5. Compare frames close together too. Two gates that rewarded change over seconds counted a one-frame
   flash as motion.
6. Keep table colours whole numbers: fractional ones slowed every `mixRgb` by about 2 ms.
   A shape wider than a cell's neighbours goes in a tile in `app/src/rendering/solidFields.ts`,
   looked up per cell. Check it at the full 220x140 board and on a 16x12 dab: a film scene of neat medium blocks
   hid both a tile showing four times and a small mound landing on a blank patch.
7. Show the owner the moving side-by-side. If a claim about it turns out false, say so plainly: the
   water mock's streaks never drew. Then the gate once, `/adversarial-review`, ship on their word.

## The design canvas

**"Flowers and Interactions"** (https://claude.ai/artifact/9DB9Smb5oY65EfpdKJkXkS, private to the owner)
is up to date as of 2026-12-27. It has the eight species, a poppy's life and its weather, October beside
now; the elements since 29 October, before and after; the interaction roster with what shipped under each
material; the closed October shortlist; stardust, meteor, rocket and spark, before and after; light that lands on
things; new rock cooling; meteor dust; ink in a pond; the gust from a landing; seeds flung out of dry
flowers; sand thrown by a landing; ice cracked by one; a pond thrown up in a crown and a jet; and glowing blobs thrown
out of lava, with the small pool and thin lava of 0045 and the garden of 0046. Every plant and scene on it was played by the engine, not drawn.

To edit it, follow the Design type's own `SKILL.md`, read the canvas first and publish to the same
address: a publish against a stale version is refused. `.tmp/canvas/` makes the pictures (`flowers.mjs`,
`elements.mjs`; one PNG pixel is one cell; `light.py`, `lava.py`, `dust.py`, `ink.py`, `gust.py`, `seeds.py`, `sand.py`, `ice.py`, `pond.py` and `lavasplash.py` cut theirs from films) and
`boards.py`, `lightboard.py`, `lavaboard.py`, `dustboard.py`, `inkboard.py`, `gustboard.py`, `seedsboard.py`, `sandboard.py`, `iceboard.py`, `pondboard.py`, `lavasplashboard.py`, `lavasplashfix.py` and `lavagarden.py` write the boards. Each edits the canvas as it was before its own
update, so start a new one from the live files rather than rerun it. The live files are backed up on
`scratch-tools` under `design-canvas/`; compare their hashes with the canvas's before working from them.

## Scratch tools (`.tmp/`, untracked)

Most are backed up on the `scratch-tools` branch (scripts only); `docs/RESUMING.md` section 4 says how to restore
them. Each script's header gives its purpose and arguments. The long list, script by script, is in
`git show 940a79e:docs/HANDOFF.md`. The ones a fix is likely to need:

- **This list:** `.tmp/fixlist-tools/` — `probe.mjs` (water levelling, and a rock beside a wall), `lone.mjs` (a few
  cells of water on a bare floor), `garden.mjs` (what a dab does to a grown garden). Not backed up yet.
- **Water:** `.tmp/water/` — `level.mjs` (surface height column by column after a pour), `tune.mjs` + `sheet.py` (looks, moving),
  `perf.mjs`.
- **Before and after, moving:** `.tmp/pondwall/film.mjs` + `sheet.py` (an old copy of the game against the working tree), and
  `.tmp/living/film.mjs` + `sheet.py`, the template for a new scene.
- **Same game, cell for cell:** `.tmp/pondwall/same.mjs` (against an older copy); `.tmp/lavasplash/both.mjs` and
  `fuzz.mjs` (wasm against JS, on a scene and on random boards).
- **The whole gate in parallel, about five minutes:** `.tmp/lavasplash/lanes.sh`.
- **Breaking a rule on purpose:** `.tmp/halves/sab.mjs <name> [seeds] [id,id]`. Any `sab.py` that edits the real renderer
  leaves it broken after a hard kill: diff against the `*.keep.ts` beside it.
- **Steam and smoke:** `.tmp/steam/` — `variant.mjs`, `scenes.mjs`, `film.mjs` + `sheet.py`, from the batch that made the puffs.
- **Phone and desktop captures:** `npm run visual:qa` (15 seconds, needs a build) writes to `.tmp/visual-qa/`.
