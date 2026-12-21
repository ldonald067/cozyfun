# AI-slop audit — Cozy Pixel Sandbox

Audited at `0b4d7ef` (branch `living-heads`), 2026-12-19. Read-only: nothing in the repo was changed.
Raw measurements are next to this file: `density.tsv` (comment density per file), `rs_consts.txt` / `ts_consts.txt`.

## The short version

The code is in better shape than the brief suggested. The Rust compiler reports no warnings,
tests assert real outcomes, there is little defensive code, and the parity discipline matches
published practice for deterministic simulations. The slop is concentrated in **comments and docs that
narrate history**: who picked what on which date, what a review caught, what a value "used to be",
and full measurement stories. Across the nine most-commented files there are **570 comment blocks of
3+ lines (3,456 lines)**. **263 of them (2,044 lines)** contain a history or measurement marker.
Docs are worse: `docs/VISUAL_PIPELINE.md` is **104 KB, 18,907 words, under 8 headings**. Its longest
paragraph runs **2,306 words**.

Not all of that should go. Roughly a third of those blocks carry an irreplaceable *why*: a value that
breaks something if changed, a tempting alternative that was tried and failed, or an invariant. The work
is to keep that third in a few lines and move the rest to git history or a decisions file.

Severity: **High** = misleads a reader, or costs tokens in every session. **Medium** = slows reading
or maintenance. **Low** = hygiene.
Cost: **S** < 1 h · **M** 1–3 h · **L** half a day or more, for one agent session including the gate.

---

## Findings by kind

### 1. Comments that narrate history instead of stating the reason — Medium, M–L overall

This is the dominant pattern. Comment-only blocks of 3+ lines, measured with
`.tmp/audit/density.tsv` and a block counter:

| File | Blocks ≥3 lines | …with history/measurement markers |
| --- | --- | --- |
| `scripts/interaction-scenes.mjs` | 120 (747 lines) | 59 (446 lines) |
| `sim/src/lib.rs` | 121 (736 lines) | 55 (417 lines) |
| `app/src/rendering/shapeLanguage.ts` | 82 (586 lines) | 43 (382 lines) |
| `scripts/renderer-probe.mjs` | 53 (381 lines) | 35 (306 lines) |
| `scripts/smoke-parity.mjs` | 69 (358 lines) | 27 (170 lines) |
| `sim/src/tests.rs` | 57 (269 lines) | 27 (161 lines) |
| `scripts/material-showcase.mjs` | 21 (138 lines) | 9 (82 lines) |
| `app/src/slowWorld.ts` | 11 (101 lines) | 4 (63 lines) |
| `app/src/engine.ts` | 36 (140 lines) | 4 (17 lines) |

`engine.ts` is lean: 0.17 comment lines per code line, with 5 history markers. The reasoning lives in
`lib.rs`, the source of truth, and the mirror stays terse. That convention is good and worth stating explicitly.

Representative examples:

- `app/src/rendering/shapeLanguage.ts:426-459`: 34 lines above `SOIL_BEDS`. The core insight is gold:
  `variant_for` is a linear form, so it is constant along diagonals, so every multi-entry palette gets
  diagonal stripes, so a real hash is the wrong fix. But it is wrapped in "It used to lie on the
  DIAGONAL", a run of measurements (98 vs 32 redmean, 3.06x, 1.63x, 2.69x, p10 29), and "hand-copied
  here once". A 13-line rewrite that keeps every reason is in the appendix.
- `app/src/rendering/shapeLanguage.ts:92-100`: "Slots 0, 6 and 7 used to be three shades of blue",
  followed by the measured pair distances. The code shows what the palette is. The history
  belongs in the commit.
- `app/src/rendering/shapeLanguage.ts:170-172, 523, 552, 631, 893, 952, 985, 1003, 1042`: "the owner's
  pick from the design canvas, 2026-10-22", "realism pass, 2026-12-17", "(review: … used to turn…)".
- `sim/src/lib.rs:1156-1175` (hearth conduction) is a mixed case, typical of the repo. Lines 1171-1174
  ("THAWING deliberately keeps strict contact… four unrelated frost interactions went too faint") are a
  model *why* comment. Lines 1165-1169 ("This was first written as a 5x5 proximity scan, which an
  adversarial review correctly called out…") are review narration.
- `sim/src/lib.rs:110, 131, 181, 251, 372`: doc comments on constants that record "the owner's pick
  (2026-10-29)". Who picked it and when is history. What the value must achieve is the reason.
- `scripts/renderer-probe.mjs:1-21`: a 21-line header. Lines 16-18 hold the real reason (call the
  renderer as a pure function, sweep the state space, report the worst case). Lines 4-14 are three
  anecdotes from one review.
- `scripts/interaction-scenes.mjs:3-8, 276, 396, 613, 683, 713-762, 788-792`: "Review (2026-10-14):…",
  "Until 2026-10-20 steam froze for nothing…", "The mound is what this used to be…".
- `scripts/smoke-parity.mjs:182, 221, 259-262, 290-296, 335, 363, 452, 946`: almost every scenario
  opens with a date in parentheses.
- `sim/src/tests.rs:104, 183, 421, 1316-1318, 1557, 1602, 1640, 1670`: "(Found by adversarial
  review.)", "The owner's pick (2026-10-29)", "Review (2026-10-29):".

**Judge it honestly: keep these kinds of lines.**
- The single number that justifies a threshold, e.g. "floor 105, set from the converged 114" in
  `renderer-probe.mjs:893-897`. That is rationale for a magic number, not history.
- Rejected alternatives someone would plausibly try again, e.g. the "no output cap" reasoning in
  `lib.rs:1107-1110`. One line each.
- Hazards the code cannot show: "thawing keeps strict contact", "a puff is not water".

Sources: Google's review guide says comments should "explain why some code exists, and should not be
explaining what some code is doing"
([eng-practices](https://google.github.io/eng-practices/review/reviewer/looking-for.html)).
Henney, [*Comment Only What the Code Cannot Say*](https://accu.org/journals/overload/28/157/henney_2796/).
Authorship, dates and change history belong in version control, and the commit message is where the
*why* of a change lives ([Eric Sink](https://ericsink.com/vcbe/html/good_log_messages.html),
[ezyang](https://blog.ezyang.com/2010/02/history-as-documentation/)). The fair counterpoint: code
outlives its history, so durable reasons must stay in the code
([Big Nerd Ranch](https://bignerdranch.com/?p=2932)). This repo's commit bodies are already rich
(16–60 lines each for the last five commits), so the history is not lost by trimming.

### 2. Stale comments and size claims — High (they mislead), S

- **`sim/src/lib.rs:1107-1116` is now false.** It says the move clobber is what bounds a water spring
  ("about 280 cells"), and that "ROADMAP Phase 20 replaces that accident with a deliberate sink; until
  it does, the clobber cannot be closed on its own." Phase 20 shipped: `ROADMAP.md:7-10` says water no
  longer deletes water, and `MIST_ODDS` (`lib.rs:349`, used at `lib.rs:1984`) is the sink. This is the
  standard way narrated comments fail. A "measured before this" paragraph stays true only until the
  next batch.
- `app/src/rendering/CLAUDE.md:44` calls `VISUAL_PIPELINE.md` "about 87 KB". It is 104 KB.
  `CLAUDE.md` says the eight reference docs "came to about 230 KB". Those eight now come to over 270 KB.
  Size claims in prose rot. Drop the numbers, or keep only "large, grep it".
- `scripts/renderer-probe.mjs:20` says "a gap four reviewers found independently". It cannot be checked and does no work. Low.

(I first flagged ~20 "ROADMAP Phase 20" references as dangling. That was a shell-glob error on my side:
`ROADMAP.md` exists at the repo root. Those references are fine.)

### 3. The same explanation written in several places — Medium, S–M

- **Soil/wood diagonal stripes** are explained in full three times: `shapeLanguage.ts:426-449`,
  `renderer-probe.mjs:873-905`, and `docs/VISUAL_PIPELINE.md` (all three contain "LINEAR FORM").
  Give it one home (the renderer code) and have the probe say "see `SOIL_BEDS`".
- **The skill-shadowing story** (two copies drifted 175 lines apart) is told in both `AGENTS.md:12-17` and
  `CLAUDE.md` ("Keep exactly one copy"). `AGENTS.md` exists to be a pointer. Its own text says "two
  guides drift", and then it repeats the story anyway.
- **The move-clobber exceptions** are listed in a 240-word bullet in `sim/CLAUDE.md:22-36` (the
  `try_move` bullet) and again in `docs/HARNESS.md:598` ("The move clobber, and what
  is left of it"). `sim/CLAUDE.md` loads into every chat that opens a sim file, so the duplicate is paid
  for every time.

### 4. Duplicated helpers — Low–Medium, S

- **`redmean` exists five times**, the same formula in each, though the probe's copy rounds its result: `shapeLanguage.ts:162`,
  `scripts/interaction-scenes.mjs:103` (already `export`ed and still re-copied),
  `scripts/material-contrast.mjs:59`, `scripts/slow-world-audit.mjs:54`, `scripts/renderer-probe.mjs:126`.
  Every visual gate measures in this unit. If one copy changes, two gates disagree without saying so.
- **Cell-buffer helpers** `setCell` / `writeU16` / `kindAt` are copied across `scripts/smoke-wasm.mjs:34-47`,
  `scripts/smoke-js-fallback.mjs:30-48` and `scripts/smoke-audio-reactions.mjs:18-23`.
- **`loadMaterialShowcase`** appears in `scripts/chrome-qa.mjs:113` and `scripts/visual-qa.mjs:90`. Both use
  CDP, so they could share one. The Firefox copy (`firefox-qa.mjs:131`) uses BiDi and can stay.
- *Not* a finding: the in-page copy in `material-showcase.mjs:35-39` is deliberate. It runs inside the
  page and cannot import, as `material-showcase.mjs:6` says.

### 5. Dead code and unused parameters — Low, S

- `app/src/rendering/shapeLanguage.ts:36`: `coverAbove(cells, width, height, …)`. `height` is never read.
- `app/src/rendering/shapeLanguage.ts:929`: `vaporColor({ kind, color, … })`. `color` is never read.
- These are the only two. `tsc --noUnusedLocals --noUnusedParameters` finds nothing else in `app/src`.
  Neither flag is on in `app/tsconfig.json`, which is why they slipped in. Turning both on makes the
  existing `tsc` step in `npm run build` keep it that way.
- Rust: `cargo check --all-targets` is clean. Clippy is not installed for this toolchain
  (`rustup component add clippy` would fix that; it is a download, so it is your call).
- By the repo's own account, `Dockerfile`, `.railway/railway.ts`, `scripts/serve-static.mjs` and
  `npm run config:drift` have had nothing running them since the move to GitHub Pages. They are kept on
  purpose (`docs/EMBEDDING.md`), so deleting them is a product decision, not cleanup.

### 6. Defensive code — Low, S

There is very little of it (`engine.ts` has zero `??`). One case contradicts itself:
`shapeLanguage.ts:460-464` falls back to a hand-typed `"#765238"` when soil's palette is missing, right
under a comment (`:455-459`) explaining that hand-copied soil browns were a bug. Soil cannot be
missing from `MATERIAL_BY_ID`. Throw instead of guessing.

### 7. Magic numbers — Medium, M, parity-sensitive

- **58 literal `chance(N)` odds on each engine** against 14–15 named ones, e.g. `lib.rs:1220`
  `chance(6)`, `:1222` `chance(10)`, `:1244` `chance(2)`, `:1254` `chance(7)`, `:1276` `chance(3)`,
  `:1286` `chance(4)`. The counts match on both sides, which is reassuring. Naming them
  (`FROST_THAW_ODDS`, …) in **both** engines would make each rule grep-able across the mirror and turn
  a typo'd odd into a name mismatch. It is a pure rename with no change to the order of random draws, so
  `test:parity` proves it. It still touches both engines, so it is its own batch.
- `shapeLanguage.ts` has 306 inline RGB triples in `mixRgb(...)` calls. **Not worth naming.** In a
  palette painter, a literal colour next to its use is the clearest form. Name only triples that are
  reused, or that a probe asserts against.

### 8. Inconsistent naming — Low, S

- In `engine.ts:2137-2142`, the TypeScript side calls flags `PUFF`, `BILLOWED`, `SPRING_OIL`, while Rust
  calls them `FLAG_PUFF`, `FLAG_BILLOWED`, `FLAG_SPRING_OIL`. A grep for the Rust name misses the TS mirror.
  `HOT_MATERIALS` (`engine.ts:2065`) has no Rust counterpart of that name. TS-only rename, no parity risk.
- `redmean` (`shapeLanguage.ts`, `renderer-probe.mjs`) versus `redmeanDistance` (three scripts). This goes away with finding 4.

### 9. Checks whose names overclaim — mostly not found

I looked for this specifically and the repo comes out well. Test names with absolutes are backed by
their bodies: `every_grain_sinks_through_a_pond_and_lifts_it` (`tests.rs:122`) loops over all five
grains. Gates say what they cannot see: `material:contrast` is called "a floor and not a verdict" in
CLAUDE.md. `sim/CLAUDE.md` makes pairing each "X happens" test with an "X does not happen" test a rule.
No action needed.

### 10. Docs: giant paragraphs, flat structure, history mixed with reference — High (token cost), L

| Doc | Size | Headings | Paragraphs ≥250 words | Longest | History markers |
| --- | --- | --- | --- | --- | --- |
| `docs/VISUAL_PIPELINE.md` | 104 KB | 8 | 16 | 2,306 words @ L95 | 88 |
| `docs/HARNESS.md` | 75 KB | 9 | 7 | 895 words @ L252 | 46 |
| `docs/HANDOFF.md` | 39 KB | 11 | 7 | 816 words @ L271 | 92 |
| `docs/MATERIAL_AUDIT.md` | 46 KB | 12 | 3* | (a table) | 13 |
| `sim/CLAUDE.md` (auto-loaded) | 7 KB | 4 | 1† | 875 words @ L9† | 4 |

\*`MATERIAL_AUDIT.md`'s 2,577-word "paragraph" is its interaction table. That is fine.
†`sim/CLAUDE.md`'s 875 words are its whole gotchas list (L9-63, bullets with no blank lines between them). The longest single bullet is `try_move` at about 240 words.

- `VISUAL_PIPELINE.md`'s "Shape Language" section runs from L23 to L320 under **one heading**. Each
  material is a bullet that runs for a page and mixes four kinds of text: what it looks like
  (reference), why (explanation), "the owner's pick, 2026-10-30" (decision record), and "Three cheaper
  versions were measured and dropped" (rejected alternatives).
- `HARNESS.md`'s "Current Harnesses" runs from L5 to L574 under one heading.
- `HANDOFF.md` "Decisions already made — do not relitigate" (L167-332, 165 lines) is a decision log
  inside a file that CLAUDE.md says is *rewritten at each handoff*. Durable decisions should not live in
  a file that gets rewritten.

Sources: [Diátaxis](https://diataxis.fr/) separates *reference* (what is), *explanation* (why), and
*how-to*. Mixing them is the classic cause of docs nobody can scan
([start here](https://www.diataxis.fr/start-here/)). Architecture Decision Records
([Nygard via Fowler](https://www.martinfowler.com/bliki/ArchitectureDecisionRecord.html),
[Microsoft playbook](https://playbook.microsoft.com/code-with-engineering/design/design-reviews/decision-log/doc/adr/0001-record-architecture-decisions/))
are short, numbered, immutable files: context, decision, consequences, alternatives. They are the right
home for "the owner's pick" and "measured and dropped, worth not redoing". A changelog is "for
humans", grouped by version, and "don't dump git logs into changelogs"
([Keep a Changelog](https://keepachangelog.com/en/1.1.0/)). The dated paragraphs in these docs are
exactly that: a git log dumped into reference docs.

### 11. Organization compared with other falling-sand games — informational, no batch proposed

- `Universe::apply_reactions` (`lib.rs:1047`) is **726 lines** (196 of them comments). Its mirror
  `react` (`engine.ts:538`) is about 290. In Sandspiel, the closest public relative (Rust + wasm +
  WebGL), each element has its own update function
  ([Making Sandspiel](https://maxbittker.com/making-sandspiel),
  [README](https://raw.githubusercontent.com/MaxBittker/sandspiel/master/README.md)). Splitting per
  material would read better, but it is a large refactor of both engines. CLAUDE.md rules out drive-by
  refactors, so I am recording it, not proposing it.
- `shapeLanguage.ts` is already one function per material (`stemColor` 234 lines at `:1028`,
  `growthColor` 204). Moving material families into separate files would help navigation. Optional.
- Noita's engine splits the world into 64×64 chunks with dirty rects
  ([GDC 2019](https://gdcvault.com/play/1025695/Exploring-the-Tech-and-Design),
  [80.lv summary](https://80.lv/articles/noita-a-game-based-on-falling-sand-simulation/)). Irrelevant at
  220×140, so I mention it only so nobody adds it reflexively.

### What the repo already does right (keep it)

- **Parity with one ordered RNG stream** matches the standard advice for deterministic simulations.
  The usual desync bug is random draws made in a different order on each side
  ([Fiedler, Deterministic Lockstep](https://gafferongames.com/post/deterministic_lockstep/);
  [GDC 2024, cross-platform determinism](https://media.gdcvault.com/gdc2024/Slides/GDC+slide+presentations/Pollard_Bradley_CrossPlatformDeterminism+2024-03-26+09.34.19.pdf)).
- **Cosmetic randomness is separate from sim randomness.** The renderer uses `hashCell`, never the sim's
  RNG, which is the separation those sources recommend.
- **Doc comments on Rust items** (`///`) follow the rustdoc convention of a one-line summary first
  ([API guidelines](https://rust-lang.github.io/api-guidelines/documentation.html),
  [RFC 1574](https://rust-lang.github.io/rfcs/1574-more-api-documentation-conventions.html)). The
  problem is what follows the summary, not the form.
- In TypeScript, Google's guide puts reader-facing docs in `/** */` and implementation notes in `//`
  ([TS style guide](https://google.github.io/styleguide/tsguide.html)). The repo mostly uses `//` for
  both. That is harmless, so I am not proposing a batch.

---

## The keep/cut rule for any comment pass

For each comment block, ask:
1. **Does it say why the code is this way, or what breaks if it changes?** Keep it, short.
2. **Does it name an alternative someone would plausibly try again?** Keep one line ("A real hash
   is not the fix: …").
3. **Does it justify a number?** Keep the one number, next to a named constant.
4. **Is it who, when, which review, "used to", or a measurement story?** Cut it. It is already in
   the commit message. If it is a product decision ("the owner chose 3 s over 2 s"), move it to
   `docs/decisions/`.

---

## Ranked batches

Each batch stands alone: one commit, `npm run check`, then your yes before any push.

| # | Batch | Touches | Risk | Cost | Why this rank |
| --- | --- | --- | --- | --- | --- |
| **1** | **Mechanical cleanup.** Remove the two unused params (`shapeLanguage.ts:36, :929`). Turn on `noUnusedLocals`/`noUnusedParameters` in `app/tsconfig.json`. Fix the stale spring comment (`lib.rs:1107-1116`). Replace the `"#765238"` fallback with a throw (`shapeLanguage.ts:460-464`). Drop the KB counts from `rendering/CLAUDE.md` and `CLAUDE.md`. | renderer, one sim comment, config | None. The comment-only lib.rs edit cannot move parity. | S | Zero behaviour change, and it removes the one comment that is actually false. |
| **2** | **Trim the auto-loaded files.** Shorten `sim/CLAUDE.md`'s 240-word clobber bullet (`:22-36`) to a list plus a pointer to `HARNESS.md:598`. Cut the retold story from `AGENTS.md`. Apply the keep/cut rule to `CLAUDE.md` and `sim/CLAUDE.md`. | docs only | None | S | These load in every chat. Every KB cut is saved every session, which goes straight at the usage limits. |
| **3** | **One colour metric, shared cell helpers.** One `scripts/` module for `redmean`, used by the four scripts. Shared `setCell`/`writeU16`/`kindAt` for the three smoke scripts. One CDP `loadMaterialShowcase`. | scripts | Low. Gates must print identical numbers before and after. | S | Removes the chance of two gates silently measuring different things. |
| **4** | **Comment pass on the renderer.** `shapeLanguage.ts` (382 lines in history-bearing blocks), then `renderer-probe.mjs` (306). Give the soil/wood story a single home. | renderer, probe | None. Comments only, so the `visual:qa` capture is unchanged. | M | The file the brief named first, and the second-densest. |
| **5** | **Comment pass on the sim.** `lib.rs` (417 lines) and `tests.rs` (161). Owner-pick notes move to `docs/decisions/`. | sim | None. Comments only. | M | Source of truth, so worth doing carefully and alone. |
| **6** | **Comment pass on the harness scripts.** `interaction-scenes.mjs` (446 lines), `smoke-parity.mjs` (170), `material-showcase.mjs` (82). | scripts | None | M | The most history-dense code, but only maintainers read it. |
| **7** | **Docs restructure.** Create `docs/decisions/` (ADR-lite) and move `HANDOFF.md` L167-332 there. Turn `VISUAL_PIPELINE.md`'s "Shape Language" into a per-material reference (one short entry each: look, function, gate), with decisions and rejected alternatives moved to `docs/decisions/`. Give `HARNESS.md`'s "Current Harnesses" one heading per gate. | docs | Low. Knowledge must move, not vanish. Check by grepping each "worth not redoing" line into its new home. | L (could split into 7a/7b/7c, one doc each) | The biggest win in size, and the biggest job. Doing it after 4–6 means the docs restructure lands on code that already says the same thing. |
| 8 *(optional)* | **Name the literal odds.** Give the 58 literal `chance(N)` values names in both engines, plus the TS flag renames (`PUFF` → `FLAG_PUFF`, …). | both engines | Medium. A pure rename, but on the parity surface; `test:parity` and `audit:drift` prove it. | M | Real value for keeping the mirror in step, but it touches the engines, so it goes last. |

Not proposed: splitting `apply_reactions` per material, or deleting the Railway files. Both are your
call, and neither is slop.

---

## Appendix: what a trimmed comment looks like

`shapeLanguage.ts:426-459` today is 34 lines. The same reasons in 13:

```ts
// Soil lies in horizontal beds instead of keying its colour on `variant`.
//
// The sim's `variant_for` is a linear form mod 8, so it is constant along diagonals: any
// material coloured by `palette[variant % n]` gets diagonal stripes. Soil and wood had them
// on the same axis in overlapping browns, so a wooden trough of soil read as one mass.
// Making `variant_for` a real hash is not the fix: it changes every material, has to be
// mirrored for parity, and leaves soil and wood as the same flat noise. Wood got upright
// grain instead (`solidFields.ts`), and soil beds. Keep the two on different axes;
// renderer-probe gate 9 enforces it.
//
// The bed colours come from soil's palette in `materials.ts`, never copied here, so
// `material:contrast` measures what is drawn. One bit of the cell hash jitters the bed
// index so the seams wander.
```

What left: "used to lie on the DIAGONAL", the six measurements, and "hand-copied here once". All three
are in the commit that made the change (`git log -S SOIL_BEDS`).
