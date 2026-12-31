# Embedding the sandbox in another site

The sandbox is a static build with no application backend, so it can be dropped onto any
host that serves files. The two things that actually decide whether an embed works are
**where it is served from** and **what path it is served under**.

## How this one is deployed

`pixelfun.littlealbumclub.net` is GitHub Pages, since 2026-12-10. The `deploy` job in
`.github/workflows/ci.yml` runs only after the full gate passes on a push to `main`: it builds
for the domain root with `COZY_COMMIT` set to the commit, so `deploy:verify` can read it back,
and publishes `app/dist`. The domain is a CNAME, `pixelfun` to `ldonald067.github.io`, at
Network Solutions, and the repository's Pages settings hold the custom domain and HTTPS.
GitHub serves `.wasm` as `application/wasm`. A push to `main` redeploys the game and the site
repo is never touched — `ldonald067.github.io/album-club/cozy/` simply iframes it.

### The Railway setup, until 2026-12 (inactive)

Railway hosting ended in 2026-12. Its files are kept because they work for any container host,
and this is how it was run: a Railway service named `cozyfun`, sharing a project with the
`album-club` service, building from this repo on `main`.

Two things that were not obvious while setting this up, recorded so they are not rediscovered
the hard way. Railway only offers the **Custom Domain** button on a service that has deployed
at least once, so a brand-new service appears to be missing the feature entirely — deploy
first, then attach the domain. And attaching it needs **two** DNS records, not one: the CNAME
plus a `_railway-verify.<sub>` TXT record, and the domain stays inactive until both resolve.

The pieces: `Dockerfile` builds both toolchains (cargo compiles the sim to wasm32, then Vite
bundles the app around it) and `scripts/serve-static.mjs` serves the result.
`.railway/railway.ts` pins the Dockerfile builder so Railway does not try to guess, along
with the start command, healthcheck and restart policy. It replaced `railway.json`, which
Railway deprecated with a 2026-12-01 cutoff.

That migration is worth reading before touching the file, because `railway config migrate`
does **not** produce a working translation. It emitted the builder and the dockerfile path
as *comments* and dropped the restart policy — and the service's own builder field still
said `RAILPACK`, because the old `railway.json` had been overriding it at deploy time rather
than changing it. Applying the generated file as-is would have handed this image to a
buildpack, which cannot infer a build that needs cargo, the wasm32 target and Node in one
stage. **Always `railway config plan` and read every line before `railway config apply`.**

The second trap is worse and the plan is what caught it: omitting a top-level block does not
leave it alone, it writes the block's fields to null. A file faithful to the old
`railway.json` — which never carried source settings — planned
`source.repo -> null, source.type -> null, source.checkSuites -> null`, i.e. disconnecting
the GitHub repo and ending push-to-deploy. The source is therefore declared explicitly. Note
this applies to the BLOCK and not to every field: `build.buildEnvironment` is `V3` live, is
not named in the file, and plans clean, because undeclared keys inside a block that *is*
declared are preserved.

One field is a real gain over `railway.json`: `checkSuites: true` is the Settings -> Source
**Wait for CI** toggle, which the old format could not express at all. It is code now.

That server is hand-written for one reason: `.wasm` must be served as `application/wasm` or
`instantiateStreaming` refuses it, and the app does not report that — it quietly falls back
to the JS engine. Several hosts default unknown extensions to `application/octet-stream`, so
the MIME table there is the guarantee. It also caches fingerprinted `/assets/*` immutably
while making everything else revalidate, and deliberately has no SPA catch-all: a missing
asset should 404 loudly rather than return a page of HTML.

Because the service owns its whole hostname, the app sits at that host's root and
`COZY_BASE` stays unset. Set it only to mount the build under a path on a larger site.

### Verified live

Checked against the running host on 2026-07-30: `/embed.html` and `/` return 200; clicking
through reports **wasm sim online** at 60 fps rather than the JS fallback; `.wasm` arrives as
`application/wasm`; `localStorage` inside the frame is readable and writable; fingerprinted
`/assets/*` carry `immutable` while `embed.html`, the wasm, and the audio revalidate; a
missing file returns a real 404 as `text/plain`; TLS valid over HTTP/2.

Re-checked on 2026-08-15, this time mechanically rather than by hand. `npm run qa:live`
against the host passed end to end: the deployment reports commit `c18fe3f`, matching local
`HEAD`; the wasm is served as `application/wasm` and the app is on it; and all sixteen
browser checks pass against production, including planting a garden through the tray and
watching it bloom.

**Do not verify a deploy by reading the status line by eye any more.** Until this date there
was no build identity in the app at all, so "is production running my code" could be
suspected but not answered — and a whole afternoon went into a browser check that failed
against production and passed locally, where the first thing that had to be established by
hand was whether the deployed binary was even the same code. `npm run deploy:verify` answers
it in one command now, and this section should be re-dated from a real run of it rather than
from reasoning about a push.

## Serve it from your own origin

Host the build on the same origin as the page that embeds it, or on a subdomain of the same
registrable domain. Do not embed it from a third-party host such as itch.io.

A subdomain is enough: Chrome partitions storage by registrable domain and Safari's ITP
treats third-party by registrable domain too, so `pixelfun.example.net` inside a page on
`example.net` is not a third party and keeps its storage. A wholly different domain is.

The sandbox keeps everything in `localStorage`: saved scenes, the chosen room, audio
preferences, Desk Radio settings. In a cross-origin iframe that storage is either blocked
outright (Safari's ITP) or partitioned per embedding site (Chrome), so a visitor's saved
terrarium quietly disappears. Same-origin embedding avoids the problem entirely, and it
also avoids nesting a YouTube iframe (Desk Radio) three levels deep, where `allow`
permissions have to be threaded through every layer.

Publishing to itch.io as a standalone page is still worth doing for reach — it just should
not be the thing your own site iframes. One build serves both.

## Build for the path it will live at

Asset URLs are resolved from Vite's `base`, which comes from `COZY_BASE`:

```bash
COZY_BASE=/pixelfun/ npm run build
```

Leave `COZY_BASE` unset for a domain root. Include both slashes on a subpath.

This matters beyond `index.html`. Room images, ambience audio, and the wasm sim are fetched
by URL string rather than imported, so Vite cannot rewrite them — `assetUrl()` in
`app/src/assetUrl.ts` applies the base at runtime instead. The wasm case is the one to
watch: if that request 404s the app does not error, it silently falls back to the slower JS
engine, so a subpath build with the wrong base looks fine and runs wrong. After deploying,
confirm the status line reads **"wasm sim online"**.

## Server requirements

- Serve `.wasm` as `application/wasm`. Some static hosts default to `application/octet-stream`,
  which makes `instantiateStreaming` fail and drops the app to the JS engine.
- Nothing else is special: no SPA rewrite rules, no backend, no environment variables.

## The embed snippet

`embed.html` ships next to `index.html`. It is a ~80 KB poster that loads nothing until the
visitor clicks, then swaps itself for the app. Point the iframe at it rather than at
`index.html` directly — the full build is about 7 MB, and without the poster every visitor
who scrolls past pays for it.

For the deploy described above, where the game owns its own hostname:

```html
<iframe
  src="https://pixelfun.littlealbumclub.net/embed.html"
  title="Night Desk Terrarium"
  width="100%"
  height="620"
  style="border:0;border-radius:12px;max-width:960px;display:block;margin:0 auto"
  allow="autoplay; fullscreen"
  loading="lazy"
></iframe>
```

If the build is instead mounted under a path on the same site, the only change is a relative
`src` — `src="/pixelfun/embed.html"` — and a matching `COZY_BASE` at build time.

`allow="autoplay; fullscreen"` is load-bearing: without it ambience and Desk Radio fail
silently, with no console error to point at. Do not add a `sandbox` attribute unless you
know what you are re-granting — the default omission is what lets the app keep same-origin
storage access, and `sandbox` without `allow-same-origin` reintroduces exactly the storage
problem described above.

**Width decides whether the controls are reachable, and it is not a judgment call.** The app
only collapses to a single 620px-tall screen once the frame is wide enough for its two-column
desktop layout. Measured against the live build at a 620px height:

| Frame width | App content height | Fits 620? |
| --- | --- | --- |
| 700px | 1767px | no — the brush and every control are below the fold |
| 900px | 1455px | no |
| 1024px | 1534px | no |
| 1200px | 620px | yes |

Under about 900px the layout stacks vertically, so most of the frame is canvas and the tray
runs on well past the fold. Captured at 700x620 against the live build, the first screen still
shows the status line and the first row of materials, and
scrolling inside the frame works normally — so this costs the visitor some scrolling, not
access. Earlier drafts of this section called it "no visible tray"; that was written from the
measurement without looking at the screen, and it is wrong. **Give the frame at least 1200px of width**, or expect to hand it far more height
than 620px. An earlier version of this file guessed "around 620px gives them room" without
measuring; that guess is what put the live embed at 700x620, where the tray starts below the
fold. Measure with `document.documentElement.scrollHeight` at the frame's real size before
choosing.

Even at 1200x620 the last three materials (Wellspring, Rocket, Moonwater) and the sound
controls sit just past the fold — worth knowing when picking a height.

On a phone the board stays put and the rest scrolls under it (0049). The site's frame is 316x520 on a
390px phone: it opens on 16 of the 19 materials, with the brush an 85px scroll below. About 620px tall shows them all.

The `loading="lazy"` attribute defers even the poster until it scrolls into view.

## One window at a time

The game carries a fullscreen button (top control row) that works from inside the iframe —
`allow="fullscreen"` above is what permits it — so the embed can BE the full-size
experience. Prefer that over a "Play in New Tab" link as the primary path: a second open
surface is a second live simulation diverging from the same autosave, which players read
as "the game is different over there". If the site keeps a new-tab link at all, demote it
to a fallback for iOS Safari, which cannot fullscreen an iframe (the game hides its
fullscreen button there).

If two surfaces do end up open, the game itself arbitrates: the newest window claims the
terrarium over a BroadcastChannel and the older one pauses with "another window is tending
this terrarium". Pressing play (or painting) takes it back.

**Ownership gates writes, not just the clock**, and that distinction is the whole point. A
window that has lost the claim stops any wake-up catch-up still in flight and gives up the
right to save at all — including on close. Pausing alone was not enough: the damaging write
is the one on the way out, so a stale second copy closing *last* would overwrite the scene
the player had just been tending in the other window. Hidden tabs skip the interval save on
top of that, so the visible owner is the only writer.

### What the poster draws

A loose, wet watercolour of a rainy night seen from a desk: a wet-into-wet sky between two
window jambs, with backruns and paint runs, and a dry-brushed wooden desk lit from the lower
left. Two jars stand on it. On the right, a corked jar holds the sandbox's own strata (sand,
soil, moss) and a garden: a vine, fern fronds, a sunflower, a moonlit flower, a daisy, a
cornflower and mushrooms. On the left, a tin-lidded bug jar holds a twig, a broad leaf, grass
and a dandelion clock, and its residents: a caterpillar, a beetle, a ladybug, a butterfly, a
snail, a spider and fireflies. Rain falls in three sheets of brushstrokes, condensation beads
the window and the inside of each jar, a few beads run down to the sill, and lightning
strikes three times a cycle: bare paper, as if masked out, with the sky's pigment pooled dark
along its edges and a lavender bleed round it.

Both jars are alive. What grows in them sways very slightly from the soil line, the two out
of step. In the bug jar, fireflies drift and blink, the ladybug works up and down the twig,
the butterfly opens and closes its wings, the snail crosses the loam, and the spider lowers
itself from the lid and climbs back. In the garden jar, a bee works round the sunflower,
pollen drifts up off the heads, and the moonlit flower's glow breathes.

The page's own script paints all of it, once on load and again on resize, into canvases: the
sky behind the weather, the desk and the jars' backs in front of it (so the rain never
crosses a jar), each jar's living layer and its glass, each moving creature, the rain's tiles
and each lightning placement. Washes use Tyler Hobbs' layered-polygon method, then a
paper-grain pass. It is seeded, so every load paints the same picture, and it runs in about
240 ms at 960x620 on a 2x screen in headless Chrome with no GPU, about 180 ms at phone size.
Everything that moves is a CSS transform or opacity, and nothing repaints a canvas after
that one paint; measured over 4 s, it holds 60 fps with no layouts. (That probe counts frames
and layouts, not raster work, so it does not by itself prove there is no repainting.) There are still no image files and no
sub-resource requests; the rain's whole-tile drift is borrowed from a CodePen that reaches a
similar look with about 440 KB of hotlinked PNGs, and the notes in `embed.html` record what
was taken and what was deliberately not. If the script never runs, the poster's own gradient
stands in, the rain falls as plain CSS dots, and the type is legible on it.

The type is checked against the painting, not assumed: with the text hidden, the 95th
percentile of the background behind each line, across five moments including two strikes,
gives the paragraph 7.0:1 at 960x620 and 6.3:1 at a 375x700 phone (the rain-and-gradient
poster before it: 9.3:1 and 4.5:1 at its worst strike). A phone needs its own scrim for that;
see the note at `.scrim`.

Under `prefers-reduced-motion` the storm and the running drips are removed outright — the
lightning and its sky flashes go to zero opacity rather than merely stilling, since a frozen
bolt reads as a graphic artifact. The rain and the beads stay as static texture, and the
jars hold still with every creature where it was painted.

## What the gate covers

`npm run test:subpath` (part of `npm run check`) builds at a test base into its own output
directory and fails if any root-absolute `/audio`, `/rooms`, or `/sim` path survives in the
bundle, if the base was never applied, if it was applied twice, or if `embed.html` stops
being relative. It exists because the rest of the gate only ever builds and serves at `/`,
so a subpath regression — especially the silent wasm one — would otherwise ship green.

## Checking a deploy

Start with the gate, which covers steps 2 and the wasm half of the hosting question outright:

```sh
COZY_QA_URL=https://pixelfun.littlealbumclub.net npm run deploy:verify
```

It fails if the deployment is not the commit you expect, if the wasm arrives as the wrong
type, or if the app fell back to the JS engine. Then, by hand, for the things it cannot see:

1. Open the embed page. The poster should appear without any large network requests.
2. Click through. The status line should say **"wasm sim online"**, not "js fallback".
3. Paint something, reload the page, and confirm the scene comes back on its own (the
   status line says "terrarium resumed") — that proves storage is not being blocked or
   partitioned. Until 2026-08 this step was aspirational: nothing auto-loaded, so a
   reload silently discarded unsaved scenes and this check could never have passed.
4. Turn on sound and confirm ambience plays.

### When a push does not deploy

**Check CI before `deploy:verify`.** Run `gh run list` after any push. The `deploy` job runs
only when the gate passes, so a red run deploys nothing. Rerunning a failed run with
`gh run rerun <id>` redeploys that commit once it goes green.
If the deploy job itself failed, `gh run view <id> --log-failed` names the step; a Pages
deploy fails when Pages is switched off in the repository settings or its source is not
"GitHub Actions".

The rest of this section is from the Railway setup. There, a red run made Railway skip that
commit for good: a rerun that went green did not bring it back, so a good commit that failed
on a flake needed a rerun to confirm the flake and then a new push. If the flake is Chrome failing to launch, read its
stderr first: `launchBrowserOnce` in `scripts/browser-qa-helpers.mjs` waits 30 s and appends
Chrome's stderr to the error.

**If a push made no Railway deployment at all**, check https://status.railway.com first: during
Railway's outage on 2026-10-21 builds stopped, and the service caught up on its own once they
resumed. If the commit still
has no deployment, deploy it from the service's GitHub source:

```sh
railway api 'mutation($s: String!, $e: String!, $c: String) { serviceInstanceDeployV2(serviceId: $s, environmentId: $e, commitSha: $c) }' --var s=b0acc433-99f7-4db1-9ec0-8fc94d813955 --var e=374411d2-6a14-448d-9e1f-1ccea6180158 --var c="\"$(git rev-parse HEAD)\""
```

This needs the CLI signed in (`railway whoami`); if it says Unauthorized, the owner runs
`railway login`. Do not use `railway up` instead: it uploads the working tree with no build
commit, so `deploy:verify` fails. Nor the Railway MCP's `redeploy`, which re-runs the old
build, or its `create-deployment`, which makes a new service.

## A tab left open does not know the game moved on

**This is not a caching problem, and no server header can fix it.** The origin already sends
`cache-control: public, max-age=0, must-revalidate` for `index.html`, `embed.html` and the
wasm, immutable only for the fingerprinted `/assets/*` whose names change every build, and it
answers a stale `If-None-Match` with a 200 rather than a 304. All of that was verified against
the live host. There is no service worker and no CDN cache layer in front.

The measurement that settles it: a tab opened at 02:22:45 was still running commit `40f3929`
four minutes after `5da8d98` went live — and a `fetch("/")` made **from inside that same tab**
returned the new bundle immediately. The origin withholds nothing. `must-revalidate` simply
has no effect on a tab that never makes a request, and this is a game people leave open.
"Clearing the cache" appears to fix it only because it forces the request a plain reload would
have forced anyway.

Every automated check is blind to this by construction: `deploy:verify` and `qa:live` open a
FRESH browser every run, so they can never reproduce a stale tab.

So the running page asks. `app/src/buildWatch.ts` compares the hashed bundle this page is
actually running against the one the origin serves now, on visibility and focus, throttled to
once every five minutes, silent on failure, and once only. It deliberately does **not** check
on mount — the page has just been fetched, so it is current by definition, and an eager check
would spend the throttle window on a question with a known answer. When a newer build is live
the status bar offers *"a newer terrarium is ready"*, and reloading is the player's choice:
a cozy sandbox must never throw away the scene someone is watching.

`npm run test:browser` covers it by stubbing the one fetch the watch makes so it names a
different bundle, which is exactly what a real deploy looks like from the running page's side.

**Testing it against a real deploy found a gap the stubbed check could not.** The first
version listened only for `visibilitychange` and `focus`, which covers a player who switches
away and comes back — and misses the one this feature exists for: a tab left open and VISIBLE
the whole time fires neither event, so it would never ask. A `setInterval` at the same
throttle interval covers that, with the events left in so the switch-back case answers
faster. Confirmed against the live host: a page running `index-Bbcojey5.js` fetched the
origin and got `index-CttUpIOq.js` back, so the comparison the notice rests on is real.

One limit worth knowing before trying to reproduce this by hand: an automated browser pane
reports `document.visibilityState === "hidden"` even when fronted, so the visibility guard
correctly refuses to check and the notice never appears there. That is the harness, not the
feature — drive the comparison directly if you need to see it work.

## Triage from the embedding site's side

Every one of these is diagnosable without touching the game's repo.

- **Empty box instead of the game.** Open the embed URL directly in a tab. If it loads
  there, the problem is in the iframe attributes, not the game.
- **Runs but feels sluggish.** Open it standalone and read the status line. "js fallback"
  means the host is not serving `application/wasm` — a hosting problem, not a site one.
- **Saved scenes vanish on reload.** Storage is being blocked. Check for a `sandbox`
  attribute first; failing that, confirm the game's hostname really does share a
  registrable domain with the page embedding it.

The contract between the two sides is one URL in one iframe. The game is not a dependency,
submodule, or build step of the site that embeds it, and the site never builds or deploys
it — pushing this repo's `main` is what ships a change.
