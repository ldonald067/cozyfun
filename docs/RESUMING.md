# Resuming after a break

This page is for the first hour after picking the project up again, possibly on a new machine,
possibly with a different assistant or none. It was written for a pause that ran from 2026-11-03 to
2026-12-10 and last checked on 2026-12-21; check each step rather than trusting it.

## 1. Read these, in this order

1. `CLAUDE.md` — the operating guide for any coding agent (Codex reads `AGENTS.md`, which points
   here). The commands, the Rust/JS parity invariant, and the gotchas that have cost time.
2. `docs/HANDOFF.md` — what to do next, and what is deliberately left open. It is rewritten at each
   handoff, so its date says how current it is.
3. This page's section 5, for how the owner likes the work done.

## 2. Set up a machine

What the project last ran on, on macOS (Apple silicon): Node 24.18, npm 11.16, Rust stable 1.97
with the `wasm32-unknown-unknown` target, Codex CLI 0.156 for reviews. CI uses Node 24 and
whatever Rust stable is current, so newer versions should work; if `test:parity` or the sim
tests break after a toolchain jump, suspect the toolchain before the code.

```bash
rustup target add wasm32-unknown-unknown
```

```bash
npm --prefix app ci
```

```bash
source "$HOME/.cargo/env" && npm run check
```

The gate takes 4 to 6 minutes on the owner's Mac, and longer the first time, while cargo builds. If
it passes, the machine is ready. On macOS, git and clang can stop working after an Xcode update until
the licence is accepted again: run `sudo xcodebuild -license accept` yourself, since it needs your
password.

The `.ps1` scripts in `scripts/` are for Windows only; on a Mac or Linux, use the npm scripts.

## 3. If the site is down

Since 2026-12-10 the game is on **GitHub Pages**, which is free for this public repository:
CI deploys it after every green push to `main`, at `pixelfun.littlealbumclub.net`.
`littlealbumclub.net` shows it in an iframe that points to `pixelfun.littlealbumclub.net/embed.html`;
that main site was also on Railway, and whether it is up is that site's own repository's business.

If the game is down, check in this order: `gh run list` (did the deploy job run and pass?),
the repository's Settings → Pages (still on, source "GitHub Actions", custom domain set), and
the domain's DNS at Network Solutions (`pixelfun` must be a CNAME to `ldonald067.github.io`,
and the domain must not have expired). `docs/EMBEDDING.md`, "How this one is deployed", has the
details, and the old Railway setup if a container host is ever wanted again.

Any static host works too, as long as it serves `.wasm` as `application/wasm`
(`scripts/serve-static.mjs` does). The same section explains why the site that embeds the game
should be on the same registrable domain.

Never judge a deploy by eye: a missing wasm silently falls back to the slower JS engine. Run
`npm run deploy:verify` against the live URL, then add `COZY_QA_URL=<url> npm run qa:live`.

## 4. What lived outside this repo, and where it went

- **The scratch tools.** `.tmp/` is untracked. On the pause, the hand-written tools from every
  visual batch (film, sheet, sabotage, perf and measuring scripts) were pushed to the
  `scratch-tools` branch, which is never merged or deployed. Its `README.md` explains how to
  copy them back. The newest batch template is `.tmp/living/`, added on 2026-12-21.
- **The design canvas** "Flowers and Interactions" lives on claude.ai (the handoff has the address).
  Its source, the text of all nine boards, is on the `scratch-tools` branch under `design-canvas/`.
  Its pictures are claude.ai uploads; `.tmp/canvas/` on that branch draws the newer ones again.
- **The phone timer** was a claude.ai page. Its source is `.tmp/phoneperf/` on that branch:
  `node .tmp/phoneperf/build.mjs` builds `phone-timer.html`, which can be opened on a phone from
  any host. The handoff says what it has and has not proven.
- **Assistant memory.** Claude kept notes about how the owner works, outside the repo. What
  still matters is folded into section 5.
- **Reviews.** `/adversarial-review` (in `.claude/skills/`) uses Codex as the reviewer of
  Claude's work. Without Claude, the same discipline still applies: have a different model or a
  person review a diff with `docs/CODE_REVIEW.md` as the bar before landing anything substantial.

## 5. How the owner likes the work done

These come from months of working together. Each was learned the hard way.

- **Decisions come from pictures, not numbers.** Show a rendered before/after, and a moving
  side-by-side for anything that animates, explained plainly. Lead with what a player would see,
  and with what the tray's own copy promises.
- **Measure every claim before making it,** including claims in the handoff. Several confident
  statements ("the seam is invisible", "plants are mostly leafless") were false when measured.
  When a new measurement undercuts a choice already made, stop and ask again with the new number.
- **No cheap fixes.** Go for the change that moves the player's experience, and say what was
  deliberately not done and why. Never lower a gate's floor or tune a fixture until it passes.
- **Keep the interface minimal.** A discovery journal was built and removed the next day as
  "not worth it". Payoffs land in the pixels or in sound, not in new panels. Hidden
  two-material discoveries are welcome, as long as a player can stumble on them in ordinary play.
- **Work in batches:** build, run `npm run check`, commit, push, then check CI with
  `gh run list`. A red CI run deploys nothing; fix it or rerun it before believing the site.
- **The visual direction** since 2026-10-30 is "a mix of realism but still pixel art", one
  batch of materials at a time, keeping what makes each material itself.
- **Usage was always tight.** Keep sessions lean: search long docs with `grep -n` and read only
  the range needed, run the full gate once per batch, do not run long checks side by side, and
  say up front how long a run will take.
- **The sim runs at 20 ticks a second** on every screen (`TICKS_PER_SECOND`), not 60. Divide
  ticks by 20 when talking in seconds.
- **The Claude in Chrome extension never connected on the owner's Mac.** Do not spend time on
  it; `COZY_QA_URL=<url> npm run test:browser` drives a real headless Chrome instead.
