# Handoff — where the work is, and what to do next

*Rewritten at each handoff, never appended to. Shipped work lives in `git log`, whose commit messages
carry each batch's measurements. Written 2026-12-28.*

**Nothing is half done.** The last batch, on the owner's word, keeps a splash to the pool that was struck (0047): it dug
from the pond next door, and a crown rose out of it, over any wall painted with the smallest brush. The cure these notes
gave missed walls two thick and walls that lean: **try a note's cure on walls as a player paints them.**

The batch before made lava melt stardust (0046): the dust of a shower got
down the hole a splash opens, greened the bed of a pool dug in soil, and the moss burnt the garden. The count that
missed it watched twenty seconds: **watch a garden for a minute, and look at the frames, before giving a rate.**

Before that came the end of the lava (0045): a small pool no longer loses lava at each
landing, and thin lava, which used to swallow a meteor, throws a splash of its own size. That was on the
owner's word, after the lava itself (0044), picked as a mix of two moving mocks: a meteor landing in lava
heaves up a thick crown that throws glowing blobs, and then one big blob climbs out of the middle. Before it
came the pond (0043), a crown of water and then a tall jet, by the same machinery; ice (0042), cracked by a
landing, with splinters that skate away; sand (0041), thrown up into a dent; the seeds (0040), flung out of
fuller dry seed heads; and the gust (0039), petals and pollen shaken loose. All six are sim rules in both
engines. Before those came ink in the pond (0038), also a sim rule; landing dust (0037), the one drawing that
remembers the tick before, so a harness must draw every tick to see it; new rock that glows as it cools
(0036); and light that lands on things (0035). A look that must be judged with its light on goes through
`renderSandbox`; `colorForCell` alone does not show it.

**What the cleanup changed about working here:**

- Settled decisions are numbered records in `docs/decisions/`, indexed in its `README.md`. Comments
  link to them instead of retelling them. Read the record before reopening anything it covers. A new
  decision gets a new record.
- Every rule's odds have a name, the same in both engines (`MIST_ODDS`, for example), and
  `test:parity` fails when a name's value or its number of rolls differs between them.
- The scripts share one colour metric and one set of cell-buffer helpers. Use those, not a copy.
- Comments say why, never who or when: the rule is in `CLAUDE.md`, "Working rules".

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

## What to do next

**The owner's direction: "a mix of realism but still pixel art" for every element, one batch at a
time.** They decide from pictures that move. Every batch agreed so far is done, every element has had its
turn, and nothing is chosen next. The Roster board on the design canvas holds one new idea for each element.

**The phone timing stays open on the owner's word (2026-10-31).** It is not done and is not next: leave
it until they bring it up. No phone has ever run the renderer. The one reading pasted back came from the
Claude desktop app on the Mac, so it says nothing about a phone. The timer at
https://claude.ai/artifact/QVEjvASjjeMfFrrygyfQkv (source `.tmp/phoneperf/`) now warns on a computer and
prints `device: phone` or `NOT A PHONE`. Its phone branch has only been run against device strings, not
on a device, and it is built at `f65549b`, before the solids: rebuild and republish before asking. It
must be opened on the phone, signed in to the owner's account, because the page is private. On the Mac,
in a real browser at `f65549b`: 9.2 ms deep water, 6.8 lava, smoke and fire, 7.7 moonwater and oil, 3.5
a played garden. The solids add a one-off 24 ms at load, also unmeasured on a phone.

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

**Only if the owner asks:**

- **Water spreading faster.** It heaps under a pour and levels in about 15 s. That is how it moves, not
  how it is drawn, and changing it would shift many measured interactions.
- **Real plumes.** Smoke from a fire and steam off water are dotted columns because the sim emits them a
  cell at a time; steam's puffs show the kind of sim change it would take.
- **New flower shapes.** The heads are the owner's pick: offer options rather than redraw them. The
  images in `.tmp/flowers-ref/` are stock art to look at, never to ship or commit.

## Open questions, accepted unless the owner says otherwise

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
- Nothing here has been timed on a phone, and neither the landing poster nor the night wash has been
  tested in Safari.
- A dormant wellspring blocks only non-sources.
- A meteor shock's scorch is often brief (26 of 32 seeds).
- The sim runs about 24 ticks a second at 120 Hz, against 20 at 60 Hz.
- The `water.boils` scene is really a quench (fixture debt).
- Lava melting ICE stays out of reach by touch: the melt quenches the lava into a crust between them.
  `lava.scorches` "thaws" is witnessed on frosted masonry instead, and the scene says so.
- `test:browser`'s "a garden planted in the app actually blooms" timed out once in five runs on
  2026-10-28 (90 s wall clock; the brush lands at wall-clock times, so the bed differs run to run). A
  second sighting should make it a harness fix, not a rerun.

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

## Scratch tools (`.tmp/`, untracked)

Most are backed up on the `scratch-tools` branch (scripts only; `git log origin/scratch-tools..scratch-tools`
shows anything committed but not pushed); `docs/RESUMING.md` section 4 says how to
restore them and which are missing. Each script's header gives its purpose and arguments; read the
header, not this list.

- **Lava splashed by a landing:** `.tmp/lavasplash/` — `film.mjs` + `finalreel.py` (the owner's film; mode 0 is the
  game before, 5 the mix they picked, 9 the build), `lanes.sh` (the whole gate, its stages side by side, about five
  minutes), `fair2.mjs` (lava and garden lost to a landing, against a pool left alone), `narrow.mjs` (how much of each
  part goes up, by the size of the pool), `both.mjs` and `fuzz.mjs` (wasm against JS, on a scene and on random boards),
  `pondsame.mjs` (ponds against the game before), `buried.mjs` and `pillar.mjs` (what somebody built inside the pool),
  `sab.py` (82 breaks, on copies), `soils.mjs` and `tally.py` (what a landing does to a garden over a minute, by the kind of
  pool, here and on copies in `var/`), `play.mjs` (one audit check over many seeds). `patch.py` writes the mocks and needs the engine as of `f181fe9`.
- **A landing beside a wall:** `.tmp/pondwall/` — `film.mjs` + `sheet.py` (before and after, the pond next door in plain
  blue so what is taken from it shows), `same.mjs` (a landing with no wall near, cell for cell against an older copy).
- **A pond splashed by a landing:** `.tmp/pondcrown/` — `film.mjs` + `finalreel.py` (the owner's film; mode 0 is the
  game before, 5 the mix they picked, 9 the build), `seeds.mjs` (amounts over many seeds), `many.sh` (water lost over two
  minutes, 32 seeds), `spring.mjs` (a wellspring under steady meteors), `gap.mjs` and `holes.mjs` (what opens a gap under
  the surface), `var.sh` (build a variant of the rule beside the real one), `both.mjs` (wasm against JS on a scene),
  `fuzz.mjs` (the same on random boards, with clears and reloads), `lid.mjs` (a low roof over a pond), `sab.py` (breaks, on
  copies). `patch.py` writes the mocks and needs the engine as of `0b1718d`.
- **Ice cracked by a landing:** `.tmp/icechips/` — `film.mjs` + `finalreel.py` (the owner's film; mode 0 is the game
  before, 5 the mix they picked, 9 the build), `count.mjs` (splinters, dent, ice lost and how much they move, over
  many seeds), `holes.mjs` and `cell.mjs` (gaps under the surface, and what sits round one cell), `star2.mjs` (the
  audit's sheet as text), `storm.mjs` (eight minutes of showers), `sab.py` (breaks, on copies), `lanes.sh` (the whole
  gate in parallel). `patch.py` writes the mocks and needs the engine as of `0021b43`.
- **Sand thrown by a landing:** `.tmp/sandring/` — `film.mjs` + `finalreel.py` (the owner's film; mode 0 is the
  game before, 5 the mix they picked, 9 the build), `count.mjs` (grains in the air, dent, rim, glass and grains lost,
  over many seeds), `one.mjs` and `who.mjs` (what took each lost grain), `storm.mjs` (eight minutes of showers),
  `rollwho.mjs` (what lies under each landing), `onsite.mjs` + `onsite.py` (the live site), `sab.py` (30 breaks, on copies), `lanes.sh` (the whole gate in
  parallel). `patch.py` writes the mocks and needs the engine as of `c91ea03`.
- **Seeds flung from dry heads:** `.tmp/seedshake/` — `find2.mjs` (grows and saves gardens with dry heads by a
  landing), `film2.mjs` + `finalreel.py` (the owner's film; mode 0 is the game before, 9 the build), `amount.mjs`
  (seeds a landing), `play.mjs` (one audit check over many seeds), `revive.mjs` and `rainroom.mjs` (what
  watering and the rain room wake), `burn.mjs` (what a landing's fire leaves), `late2.mjs` (long gardens),
  `speed.mjs`, `sab.py` (35 breaks, on copies), `lanes.sh` (the whole gate in about three minutes), `onsite.mjs` + `onsite.py`
  (the live site). `patch.py` writes the mocks and needs the engine as of `f93ab77`.
- **The gust from a landing:** `.tmp/shake/` — `film.mjs` + `finalreel.py` (the owner's film; mode 0 is the game
  before, 9 the build), `amount.mjs` (how much rides the gust, tick by tick), `cost.mjs` (what a shower leaves of a
  garden), `where.mjs` (what each rock landed on), `play.mjs` (one audit check over many seeds), `sab.py` (38 breaks,
  on copies), `onsite.mjs` (the live site). `patch.py` writes the mocks and needs the engine as of `5dbd1d7`.
- **Ink in a pond:** `.tmp/pond/` — `sweep.mjs` (how violet a dab, a pinch or a shower turns a pond, over 12
  seeds, for any setting; start here to change the amount), `show.mjs` + `showreel.py` (the owner's film),
  `effects.mjs` (gardens, springs, lava and boulders, today against the build), `sab.py` (31 breaks, on copies),
  `lanes.sh` (the whole gate in parallel; run it with `zsh`), `onsite.mjs` (the live site).
- **The meteor shower:** `.tmp/shower/` — `fate.mjs` (where each rock of a dab ends up, today against the
  build), `census.mjs <0|1|2>` (showers through every material, counting erased rocks), `who.mjs` (which rule
  took each one, on an instrumented copy of the engine), `weather.mjs` (twenty minutes of the room that rains
  meteors), `fuse.mjs`, `spring.mjs`, `sab.py` (the rule broken five ways, on copies), `film.mjs` + `film.py`,
  `lanes.sh` (the gate in four lanes).
- **Stardust, meteor, rocket and spark:** `.tmp/cosmic/` — `film.mjs` + `sheet.py` (today against the build,
  same dice, glow and streaks included), `reel.py` (the owner's GIFs; its palette is cut from distinct colours,
  or the oranges come out brown), `palette.mjs` (dust palettes against every neighbour in play), `shower.mjs`
  and `impact.mjs` (the shower rules in `mockA` and `mockB`), `sab.py` (the sabotage table, run on copies, never on
  the real renderer), `lanes.sh` (the gate in parallel lanes), `cost.mjs`.
- **The blue cone:** `.tmp/bluecone/` — `sweep.mjs` (the audit's own check, seed by seed, for each reach
  tried), `trace.mjs` (what a mat does tick by tick), `parityseed.mjs` (which seeds of the parity scene
  see everything it asks for).
- **The canvas pictures:** `.tmp/canvas/` (see "The design canvas").
- **The design review:** `.tmp/review-1221/` — `film.mjs` + `sheet.py` (stardust, meteor, rocket and spark
  from the app's brush, glow included), `meteor3.mjs` + `m3.py` (where each rock of a dab ends up, today
  against a mock engine in `mock/`), `noise.mjs` (static or texture, every material), `confuse.mjs` (lone
  dots, pair by pair), `star.mjs`, `scorch.mjs`, `space.mjs` (which parts of the showcase stay empty).
- **The comment audit:** `.tmp/audit/report.md`, with the reasoning behind the comment rule.
- **Living things:** `.tmp/living/` — `film.mjs` + `sheet.py` (today against the build, each side
  its own engine; `base` is a `git archive` copy of `app/src`), `probe.mjs`, `dab.mjs`.
  `.tmp/heads/` — `patch.mjs` (turns a copy of `app/src` into a switchable options mock),
  `sheet.mjs`, `sheet2.mjs`, `label.py`, `confuse.mjs` (a painted seed mound against every loose
  material), `seedpairs.mjs` (dry seed species, pair by pair).
  `.tmp/mushrooms/` — `gen.py` (the designs' art to the BFS shape tables for both engines; edit the
  art in `shapeLanguage.ts` and here together), `try.mjs` (both engines on a dab, agreeing),
  `sweep.mjs` (the audit scene over seeds), `scenario.mjs`, `timing.mjs`, `peek.mjs`.
- **Solids:** `.tmp/solids/` — `film.mjs` + `sheet.py` (today against the build, moving, the template for
  each new batch), `states.mjs` + `states.py` (each solid plain, wet, frozen, scorched, cosmic),
  `board.mjs` (a full board, for tiles), `sab.py` (the sabotage table; it edits the real renderer and
  `solidFields.ts`, and a hard kill leaves them broken, so diff against the two `*.keep.ts`), `perf.mjs`.
- **Heat:** `.tmp/heat2/` — `film.mjs` + `sheet.py` (today against the build, moving, used for heat:
  `base` is a `git archive` copy of `app/src`), `sab.py` (sabotage table; it edits the
  real renderer and a hard kill leaves it broken, so diff against `shapeLanguage.keep.ts`), `perf.mjs`,
  `lavaenergy.mjs` (how lava's energy falls in play).
- **Water:** `.tmp/water/` — `tune.mjs` + `sheet.py` (three looks, moving), `mock.mjs` (the first mock; its streaks
  never drew), `sab.py` (sabotage table; it edits the real renderer and a hard kill leaves it broken,
  so diff against `shapeLanguage.keep.ts`), `airdark.mjs` (airborne water on real pours), `perf.mjs`.
- **Filmstrips:** `.tmp/film/film.mjs <scene> [seed]` draws the base build above the working
  tree through the real engine and renderer (glow approximated) into `.tmp/film/<scene>.png`;
  scenes are in `.tmp/film/scenes.mjs`. Its base is stale (`43d9292`, before the petals); refresh
  it before use: `rm -rf .tmp/film/base && mkdir -p .tmp/film/base && git archive HEAD app/src | tar -x -C .tmp/film/base`.
  `.tmp/bighead/film.mjs [seed]` does the same for a watered bed over seven minutes, with
  `.tmp/bighead/base` (`7937e21`, before the big heads) as its base.
- **Sabotage:** `.tmp/halves/sabotages.mjs` holds find/replace edits on `app/src/engine.ts`,
  one per rule half, both ways where a rule has two sides; keep the dice (leave the `chance()`
  roll). `.tmp/halves/sab.mjs <name> [seeds] [id,id]` plays every check against one sabotage
  and counts only seeds the clean mirror passes. Launch parallel runs about 12 s apart: they
  share the `halves-base` compile.
- **Rates and witnesses:** `.tmp/batch2/` — `candidates.mjs` (checks with a `stat` per run),
  `try.mjs <candidate> <seeds> [sabotage,...]` (distributions and verdicts on the JS mirror,
  live and sabotaged), `board.mjs` (print a candidate's board). How the four 2026-10-28
  thresholds were chosen: measure both sides, then pick a round number between them.
- **Big heads:** `.tmp/bighead/` — `bighead.py` (the designs as grids, and the first mock as a
  copy of `app/src`; it no longer applies to the tree), `gen.py` (writes the shapes into both
  engines), `closeup.mjs` / `states.mjs` (every head, every state, today against the build),
  `film.mjs`, `arc.mjs` (heads over time), `measure.mjs` (outline overlap, tones against the
  sky), `thresh.mjs <sabotage>` (the new checks' raw numbers), `trace.mjs <seed> <x>` (one
  crown tick by tick), `sunmiss.mjs`, `perf.mjs`.
- **The garden:** `.tmp/garden/` — `measure.mjs` (stalk heights, leaves, heads per plant;
  `KIND=brush` for a bed painted with the app's brush), `arc.mjs` (a bed's bloom over time),
  `variants.py` + `film.mjs` + `sheet.py` (the filmstrip the owner picked from), `thresh.mjs`
  (the new checks' raw numbers, live and sabotaged), `moonpuff.mjs` (the moonlit-pollen tally).
- **The night sky:** `.tmp/nightsky/` — `wash.mjs` (paint and time the wash alone),
  `seeds.mjs` (violet and deep coverage per seed), `corr.mjs` (feature size per period),
  `rings.mjs` (each species' outline against every wash cell), `heads.mjs` (every head on
  each tone, the sheet the owner picked B from).
- **Fallen petals:** `.tmp/petals/` — `sweep.mjs` (worst petal-vs-night and petal-vs-puff
  over every reachable state), `where.mjs` (when and where petals fall in a film scene),
  `one.mjs <roleRegex> [seed...]` (one check's raw numbers on the wasm).
- **The burning log:** `.tmp/log/` — `variant.mjs` (candidates patch `main`'s engine; `live`
  and `sab-*` the working tree), `measure.mjs` (seconds lit / glowing / char), `film.mjs`,
  `sheet.py`, `checks.mjs <roleRegex> <seeds> [variant,...]`.
- **Steam's template:** `.tmp/steam/`. `variant.mjs` builds find/replace copies
  of `engine.ts` (`live` is the working tree), `scenes.mjs` has a doused log among its scenes,
  `checks.mjs <roleRegex> <seeds> [variant,...]` runs chosen audit checks against `main`, and
  `film.mjs` with `sheet.py` makes the labelled sheet the owner picks from.
- **Lava:** `.tmp/lavaflow/` (thick lava, 2026-10-28); `.tmp/lava/NOTES.md` has the
  earlier lava and oil numbers.
- **Earlier batches**, each with tools for its own question: `.tmp/flowers-depth/`,
  `.tmp/heat/` (with `NOTES.md`), `.tmp/lavafix/`, `.tmp/review/`, `.tmp/cues/`,
  `.tmp/design/`, `.tmp/poster/`.
