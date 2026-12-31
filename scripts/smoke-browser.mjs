import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  assert,
  clickSelector as click,
  connectToFirstPage,
  evaluate,
  setRange,
  setText,
  sleep,
  startBrowser,
  startAppTarget,
  statusText,
  waitForStatus,
  waitUntil
} from "./browser-qa-helpers.mjs";
import { compileApp } from "./compile-app.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(root, "app", "dist");

const checks = [];
const protocolErrors = [];

async function main() {
  // startAppTarget owns "what am I testing", including whether a local build is even
  // required — a COZY_QA_URL run tests something already deployed.
  const target = await startAppTarget(distDir);
  const browser = await startBrowser({
    profilePrefix: "cozy-browser-",
    downloadPrefix: "cozy-downloads-",
    extraArgs: ["--autoplay-policy=no-user-gesture-required"]
  });

  try {
    const cdp = await connectToFirstPage(browser.debugPort);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Log.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false
    });

    cdp.on("Runtime.exceptionThrown", ({ exceptionDetails }) => {
      protocolErrors.push(exceptionDetails?.text ?? "Runtime exception");
    });
    cdp.on("Runtime.consoleAPICalled", ({ type, args }) => {
      if (type === "error") protocolErrors.push(args.map((arg) => arg.value ?? arg.description ?? "").join(" "));
    });
    cdp.on("Log.entryAdded", ({ entry }) => {
      if (entry.level === "error") protocolErrors.push(entry.text);
    });

    await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `
      // Frames on demand, for the check that the game runs at one speed on every screen.
      if (location.search.includes("smokeFrames")) {
        let queue = [], id = 0, now = 0;
        window.requestAnimationFrame = (callback) => (queue.push([++id, callback]), id);
        window.cancelAnimationFrame = (gone) => { queue = queue.filter(([each]) => each !== gone); };
        window.__smokeFrame = (ms) => {
          now = (now || performance.now()) + ms;
          const due = queue;
          queue = [];
          for (const [, callback] of due) callback(now + (Math.random() - 0.5) * 0.8);
        };
        window.__smokeTick = () => {
          document.querySelector('[data-testid="save-scene"]').click();
          return JSON.parse(localStorage.getItem("cozy-pixel-sandbox:scene:v1")).tick;
        };
      }
      window.__smokeErrors = [];
      window.addEventListener("error", (event) => {
        window.__smokeErrors.push(event.message || "window error");
      });
      window.addEventListener("unhandledrejection", (event) => {
        window.__smokeErrors.push(String(event.reason || "unhandled rejection"));
      });
      const originalError = console.error;
      console.error = (...args) => {
        window.__smokeErrors.push(args.map(String).join(" "));
        originalError.apply(console, args);
      };
      window.__cozyAudioProbe = { fetches: [], longBuffers: [], sources: [] };
      window.__cozyNativeAmbienceProbe = { starts: [] };
      const originalFetch = window.fetch.bind(window);
      window.fetch = (input, init) => {
        const url = typeof input === "string" ? input : input?.url ?? "";
        const path = new URL(url, window.location.href).pathname;
        if (path.startsWith("/audio/")) window.__cozyAudioProbe.fetches.push(path);
        return originalFetch(input, init);
      };
      const installAudioProbe = () => {
        const baseProto = window.BaseAudioContext?.prototype;
        if (!baseProto || baseProto.__cozyProbeInstalled) return;
        baseProto.__cozyProbeInstalled = true;

        const originalCreateBuffer = baseProto.createBuffer;
        baseProto.createBuffer = function createBuffer(numberOfChannels, length, sampleRate) {
          const buffer = originalCreateBuffer.call(this, numberOfChannels, length, sampleRate);
          if (buffer.duration >= 80) {
            window.__cozyAudioProbe.longBuffers.push({
              duration: buffer.duration,
              numberOfChannels: buffer.numberOfChannels,
              sampleRate: buffer.sampleRate
            });
          }
          return buffer;
        };

        // The context itself, so a check can ask whether silence actually stopped it.
        const contextProto = window.AudioContext?.prototype;
        if (contextProto) {
          const originalResume = contextProto.resume;
          contextProto.resume = function resume(...args) {
            window.__cozyAudioContext = this;
            return originalResume.apply(this, args);
          };
        }

        const originalCreateBufferSource = baseProto.createBufferSource;
        baseProto.createBufferSource = function createBufferSource() {
          const source = originalCreateBufferSource.call(this);
          const record = { started: false, loop: false, duration: 0, startTime: 0 };
          window.__cozyAudioProbe.sources.push(record);
          const originalStart = source.start.bind(source);
          source.start = (...args) => {
            record.started = true;
            record.loop = Boolean(source.loop);
            record.duration = source.buffer?.duration ?? 0;
            record.startTime = args[0] ?? 0;
            return originalStart(...args);
          };
          return source;
        };
      };
      installAudioProbe();
      localStorage.setItem("cozy-pixel-sandbox:audio:v2", JSON.stringify({
        enabled: true,
        muted: false,
        mood: "rain",
        provider: "generated",
        volumes: { master: 0.68, ambience: 0.72 }
      }));
      window.__cozyYouTubeMockMode = "ready";
      window.YT = {
        Player: function Player(element, options) {
          const iframe = document.createElement("iframe");
          const start = options.playerVars?.start ? "?start=" + options.playerVars.start : "";
          iframe.src = options.videoId
            ? "https://www.youtube.com/embed/" + options.videoId + start
            : "https://www.youtube.com/embed/videoseries?list=" + options.playerVars.list;
          iframe.title = "Mock YouTube player";
          element.replaceChildren(iframe);
          setTimeout(() => {
            if (window.__cozyYouTubeMockMode === "blocked") options.events.onError({ data: 150 });
            else options.events.onReady({});
          }, 30);
          this.destroy = () => element.replaceChildren();
          const level = (change) => { window.__cozyYouTubeMockLevel = { ...window.__cozyYouTubeMockLevel, ...change }; };
          this.setVolume = (volume) => level({ volume });
          this.mute = () => level({ muted: true });
          this.unMute = () => level({ muted: false });
        }
      };
    `
    });

    const appUrl = target.url;
    await cdp.send("Page.navigate", { url: appUrl });
    await waitUntil(
      () => evaluate(cdp, `document.readyState === "complete" && Boolean(document.querySelector('[data-testid="sandbox-tray"]'))`),
      "app shell to load"
    );
    await waitUntil(async () => (await statusText(cdp)).includes("online"), "engine to come online");

  await check("app loads the sandbox shell", async () => {
    const state = await evaluate(cdp, `(() => ({
      title: document.title,
      materials: document.querySelectorAll(".material-button").length,
      materialLabels: Array.from(document.querySelectorAll(".material-button")).map((button) => button.textContent.trim()),
      audioInfos: document.querySelectorAll(".audio-info").length,
      audioMoods: document.querySelectorAll(".audio-mood-control button").length,
      audioProviders: document.querySelectorAll(".audio-source-control button").length,
      providerLabels: Array.from(document.querySelectorAll(".audio-source-control button")).map((button) => button.textContent.trim()),
      nativeProviderActive: document.querySelector('[data-testid="audio-provider-native"]')?.classList.contains("active") ?? false,
      storedAudioProvider: JSON.parse(localStorage.getItem("cozy-pixel-sandbox:audio:v2") || "{}").provider,
      shareActions: document.querySelectorAll(".share-actions button").length,
      sceneEnvironments: document.querySelectorAll('[data-testid^="scene-environment-"]').length,
      roomImage: getComputedStyle(document.querySelector(".app-shell")).getPropertyValue("--room-image"),
      status: document.querySelector('[data-testid="status-message"]')?.textContent ?? ""
    }))()`);
    assert(state.title === "Cozy Pixel Sandbox", "unexpected page title");
    assert(state.materials === 19, `expected exactly 19 selectable material buttons, found ${state.materials}: ${state.materialLabels.join(", ")}`);
    for (const generatedOnly of ["Flower", "Smoke", "Steam", "Spark"]) {
      assert(!state.materialLabels.includes(generatedOnly), `generated-only ${generatedOnly} should not be selectable`);
    }
    assert(state.audioInfos === 2, `expected two audio info icons, found ${state.audioInfos}`);
    assert(state.audioMoods === 3, `expected three audio mood buttons, found ${state.audioMoods}`);
    assert(state.audioProviders === 2, `expected two sound source buttons, found ${state.audioProviders}`);
    assert(state.providerLabels.join("|") === "Native|Desk Radio", `unexpected sound providers: ${state.providerLabels.join(", ")}`);
    assert(state.nativeProviderActive, "legacy generated audio provider did not normalize to native");
    assert(state.storedAudioProvider === "native", `legacy generated audio provider was not migrated in prefs: ${state.storedAudioProvider}`);
    assert(state.shareActions === 4, `expected four share actions, found ${state.shareActions}`);
    assert(state.sceneEnvironments === 6, `expected six room buttons, found ${state.sceneEnvironments}`);
    assert(state.roomImage.includes("rain-desk.jpg"), `default room image was not applied: ${state.roomImage}`);
    assert(state.status.includes("online"), `engine did not report online: ${state.status}`);
  });

  await check("painting changes the canvas", async () => {
    const before = await canvasSignature(cdp);
    await click(cdp, '[data-testid="sandbox-tray"]', { xRatio: 0.5, yRatio: 0.32 });
    await sleep(260);
    const after = await canvasSignature(cdp);
    assert(before !== after, "canvas signature did not change after painting");
  });

  await check("a first-time outcome earns a lingering field note", async () => {
    // Wood, then fire on top of it: within seconds the log ignites into ember, a
    // generated kind this profile has never seen, so the journal's first note fires.
    // The note must appear in its own element — never the functional status line —
    // and hold long enough to actually read (the linger is the whole point).
    await evaluate(cdp, `(() => {
      const pick = (title) => [...document.querySelectorAll("button")].find((b) => (b.getAttribute("title") || "").startsWith(title))?.click();
      pick("Wood");
      return true;
    })()`);
    await click(cdp, '[data-testid="sandbox-tray"]', { xRatio: 0.4, yRatio: 0.8 });
    await sleep(150);
    await evaluate(cdp, `(() => {
      const pick = (title) => [...document.querySelectorAll("button")].find((b) => (b.getAttribute("title") || "").startsWith(title))?.click();
      pick("Fire");
      return true;
    })()`);
    await click(cdp, '[data-testid="sandbox-tray"]', { xRatio: 0.4, yRatio: 0.78 });
    await waitUntil(
      async () => ((await evaluate(cdp, `document.querySelector('[data-testid="field-note"]')?.textContent ?? ""`)).trim().length > 0),
      "field note to appear",
      30_000
    );
    const note = (await evaluate(cdp, `document.querySelector('[data-testid="field-note"]').textContent`)).trim();
    const ledger = await evaluate(cdp, `JSON.parse(localStorage.getItem("cozy-pixel-sandbox:fieldnotes:v1") ?? "[]")`);
    assert(ledger.length === 1, `expected exactly one witnessed note, got ${JSON.stringify(ledger)}`);
    // Reset the tray and selection so the checks downstream start from the same
    // state they always did.
    await evaluate(cdp, `(() => {
      const pick = (title) => [...document.querySelectorAll("button")].find((b) => (b.getAttribute("title") || "").startsWith(title))?.click();
      pick("Sand");
      return true;
    })()`);
    await click(cdp, '[data-testid="clear-scene"]');
    await waitForStatus(cdp, "tray cleared");
    console.log(`    field note: "${note}" (${ledger[0]})`);
  });

  await check("native ambience recordings are served and decodable", async () => {
    const assets = await evaluate(
      cdp,
      `(async () => {
        // 400k floor catches a missing or truncated recording without failing on a
        // properly compressed one (the purr is ~0.89 MB since the beds were encoded down).
        const checks = [
          { url: "/audio/cat-purr.mp3", minBytes: 400000, minSeconds: 110 },
          { url: "/audio/rain.mp3", minBytes: 400000, minSeconds: 260 },
          { url: "/audio/fire-crackle.mp3", minBytes: 400000, minSeconds: 110 }
        ];
        return Promise.all(checks.map(async (asset) => {
          const response = await fetch(asset.url, { cache: "no-store" });
          const bytes = await response.arrayBuffer();
          let duration = 0;
          let decodeError = "";
          try {
            const context = new OfflineAudioContext(1, 1, 44100);
            const decoded = await context.decodeAudioData(bytes.slice(0));
            duration = decoded.duration;
          } catch (error) {
            decodeError = String(error);
          }
          return {
            url: asset.url,
            minSeconds: asset.minSeconds,
            ok: response.ok,
            status: response.status,
            bytes: bytes.byteLength,
            minBytes: asset.minBytes,
            duration,
            decodeError
          };
        }));
      })()`
    );
    for (const asset of assets) {
      assert(asset.ok, `${asset.url} was not served: HTTP ${asset.status}`);
      assert(asset.bytes >= asset.minBytes, `${asset.url} was too small: ${asset.bytes} bytes`);
      assert(asset.duration > 0.05, `${asset.url} did not decode as browser audio: ${asset.decodeError}`);
      // Guard the recording itself, not just that bytes decoded: runtime loop extension
      // would happily stretch a one-second clip into a 120s bed, so a truncated or
      // substituted source has to be caught here at its true length.
      assert(
        asset.duration >= asset.minSeconds,
        `${asset.url} decoded to ${asset.duration.toFixed(2)}s, expected at least ${asset.minSeconds}s of source recording`
      );
    }
  });

  await check("clear, save, and load update scene state", async () => {
    await click(cdp, '[data-testid="save-scene"]');
    await waitForStatus(cdp, "saved in browser");
    await click(cdp, '[data-testid="clear-scene"]');
    await waitForStatus(cdp, "tray cleared");
    await click(cdp, '[data-testid="load-scene"]');
    await waitForStatus(cdp, "browser save loaded");
    const savedScene = await evaluate(cdp, `JSON.parse(localStorage.getItem("cozy-pixel-sandbox:scene:v1"))`);
    assert(savedScene.format === "CXS2", `expected CXS2 local scene, got ${savedScene.format}`);
    assert(savedScene.metadata?.app === "cozy-pixel-sandbox", "local scene metadata app marker missing");
    assert(savedScene.metadata?.room === "rain-desk", `local scene room metadata mismatch: ${savedScene.metadata?.room}`);
    assert(savedScene.metadata?.mood === "rain", `local scene mood metadata mismatch: ${savedScene.metadata?.mood}`);
    assert(savedScene.metadata?.musicProvider === "generated", `local scene legacy provider metadata mismatch: ${savedScene.metadata?.musicProvider}`);
  });

  await check("export, metadata import, and invalid import produce clear feedback", async () => {
    try {
      await cdp.send("Browser.setDownloadBehavior", {
        behavior: "allow",
        downloadPath: browser.downloadDir
      });
    } catch {
      // Some Chromium builds only expose download behavior on browser contexts.
    }
    await click(cdp, '[data-testid="export-scene"]');
    await waitForStatus(cdp, "scene JSON exported");
    await evaluate(
      cdp,
      `(() => {
        const saved = JSON.parse(localStorage.getItem("cozy-pixel-sandbox:scene:v1"));
        saved.metadata = {
          app: "cozy-pixel-sandbox",
          title: "Snow Window",
          room: "snow-window",
          mood: "window",
          musicProvider: "generated"
        };
        const input = document.querySelector('[data-testid="scene-file-input"]');
        const file = new File([JSON.stringify(saved)], "snow-window-scene.json", { type: "application/json" });
        const transfer = new DataTransfer();
        transfer.items.add(file);
        Object.defineProperty(input, "files", { value: transfer.files, configurable: true });
        input.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      })()`
    );
    await waitForStatus(cdp, "scene JSON imported");
    const importedMetadata = await evaluate(cdp, `(() => ({
      roomClass: document.querySelector(".app-shell")?.classList.contains("scene-snow-window"),
      roomImage: getComputedStyle(document.querySelector(".app-shell")).getPropertyValue("--room-image"),
      purrMoodActive: document.querySelector('[data-testid="audio-mood-purr"]')?.classList.contains("active")
    }))()`);
    assert(importedMetadata.roomClass, "imported scene metadata did not restore the snow room");
    assert(importedMetadata.roomImage.includes("snow-window.jpg"), `imported scene room image was not applied: ${importedMetadata.roomImage}`);
    assert(importedMetadata.purrMoodActive, "imported legacy window mood metadata did not map to the purr mood");
    await evaluate(
      cdp,
      `(() => {
        const input = document.querySelector('[data-testid="scene-file-input"]');
        const file = new File(["not a cozy scene"], "bad-scene.json", { type: "application/json" });
        const transfer = new DataTransfer();
        transfer.items.add(file);
        Object.defineProperty(input, "files", { value: transfer.files, configurable: true });
        input.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      })()`
    );
    await waitForStatus(cdp, "invalid scene file");
  });

  await check("audio controls start, mute, adjust, and stop", async () => {
    await click(cdp, '[data-testid="scene-environment-rain-desk"]');
    await waitForStatus(cdp, "rain desk backdrop on");
    await click(cdp, '[data-testid="audio-provider-external"]');
    await waitForStatus(cdp, "desk radio needs a YouTube link");
    await waitUntil(() => evaluate(cdp, `Boolean(document.querySelector('[data-testid="desk-radio-input"]'))`), "desk radio input to appear");
    await setText(cdp, '[data-testid="desk-radio-input"]', "https://example.com/radio");
    await click(cdp, '[data-testid="desk-radio-tune"]');
    await waitForStatus(cdp, "invalid YouTube link");
    await evaluate(cdp, `window.__cozyAudioProbe = { fetches: [], longBuffers: [], sources: [] }; window.__cozyNativeAmbienceProbe = { starts: [] }`);
    await click(cdp, '[data-testid="audio-toggle"]');
    await waitForStatus(cdp, "rain on");
    await waitUntil(() => textIncludes(cdp, '[data-testid="audio-toggle"]', "Stop"), "audio start button to become stop");
    await waitUntil(
      () => evaluate(
        cdp,
        `(() => (window.__cozyAudioProbe?.sources ?? []).filter((source) => source.started && source.loop && source.duration >= 80).length >= 3)()`
      ),
      "native ambience loop sources to start"
    );
    const nativeAmbience = await evaluate(cdp, `(() => ({
      fetches: window.__cozyAudioProbe?.fetches ?? [],
      longBuffers: window.__cozyAudioProbe?.longBuffers ?? [],
      loopSources: (window.__cozyAudioProbe?.sources ?? []).filter((source) => source.started && source.loop).map((source) => ({
        duration: source.duration,
        startTime: source.startTime
      })),
      nativeStarts: window.__cozyNativeAmbienceProbe?.starts ?? []
    }))()`);
    for (const path of ["/audio/cat-purr.mp3", "/audio/rain.mp3", "/audio/fire-crackle.mp3"]) {
      assert(nativeAmbience.fetches.includes(path), `native ambience did not fetch ${path}: ${nativeAmbience.fetches.join(", ")}`);
    }
    // A loop is the recording minus its silent lead-in, a quarter second at each end and the
    // crossfade, so a little under the file: 116 s of purr plays as ~115.
    assertLoopSource(nativeAmbience.loopSources, "cat purr", 110);
    assertLoopSource(nativeAmbience.loopSources, "rain", 260);
    assertLoopSource(nativeAmbience.loopSources, "fire crackle", 110);
    assertNativeStart(nativeAmbience.nativeStarts, "catPurr", "/audio/cat-purr.mp3", 110, { minGain: 0.001 });
    assertNativeStart(nativeAmbience.nativeStarts, "rainFall", "/audio/rain.mp3", 260, { minGain: 0.01 });
    assertNativeStart(nativeAmbience.nativeStarts, "fireCrackle", "/audio/fire-crackle.mp3", 110, { minGain: 0.0001 });
    await assertSeamlessLoops(cdp);

    await evaluate(cdp, `window.__cozyNativeAmbienceProbe = { starts: [] }`);
    await click(cdp, '[data-testid="audio-mood-purr"]');
    await waitForStatus(cdp, "cat purr on");
    await waitUntil(
      () => evaluate(
        cdp,
        `(() => (window.__cozyNativeAmbienceProbe?.starts ?? []).some((start) => start.id === "catPurr" && start.gain >= 0.05))()`
      ),
      "featured purr bed to skip the rain room gain bias"
    );
    await click(cdp, '[data-testid="audio-mood-rain"]');
    await waitForStatus(cdp, "rain on");

    await evaluate(cdp, `window.__cozyNativeAmbienceProbe = { starts: [] }`);
    await click(cdp, '[data-testid="scene-environment-stardust-hearth"]');
    await waitForStatus(cdp, "stardust hearth backdrop on");
    await waitUntil(
      () => evaluate(
        cdp,
        `(() => (window.__cozyNativeAmbienceProbe?.starts ?? []).some((start) => start.id === "fireCrackle" && start.url === "/audio/fire-crackle.mp3" && start.duration >= 110 && start.gain >= 0.05))()`
      ),
      "hearth fire crackle native loop to start"
    );
    const hearthAmbience = await evaluate(cdp, `window.__cozyNativeAmbienceProbe?.starts ?? []`);
    assertNativeStart(hearthAmbience, "fireCrackle", "/audio/fire-crackle.mp3", 110, { minGain: 0.05 });
    await click(cdp, '[data-testid="audio-mood-fire"]');
    await waitForStatus(cdp, "fireplace crackle on");
    await click(cdp, '[data-testid="audio-mute"]');
    await waitForStatus(cdp, "audio muted");
    await waitUntil(() => textIncludes(cdp, '[data-testid="audio-mute"]', "Muted"), "mute button to show muted");
    // Muted is silent, and silent should be idle: the three loops stop mixing on the audio
    // thread once the fade is done, rather than playing at zero gain for the life of the tab.
    await waitUntil(() => evaluate(cdp, `window.__cozyAudioContext?.state === "suspended"`), "muted audio context to suspend");
    await setRange(cdp, '[data-testid="audio-volume-ambience"]', "0.52");
    const ambienceVolume = await evaluate(cdp, `document.querySelector('[data-testid="audio-volume-ambience"]')?.value`);
    assert(ambienceVolume === "0.52", `ambience volume did not update, got ${ambienceVolume}`);
    await click(cdp, '[data-testid="audio-mute"]');
    await waitForStatus(cdp, "audio unmuted");
    await waitUntil(() => evaluate(cdp, `window.__cozyAudioContext?.state === "running"`), "unmuted audio context to resume");
    await click(cdp, '[data-testid="audio-toggle"]');
    await waitForStatus(cdp, "Hearth Crackle resting");
    await waitUntil(() => evaluate(cdp, `window.__cozyAudioContext?.state === "suspended"`), "stopped audio context to suspend");
  });

  await check("desk radio handles playable and blocked YouTube embeds", async () => {
    await evaluate(cdp, `window.__cozyYouTubeMockMode = "ready"`);
    await click(cdp, '[data-testid="audio-provider-external"]');
    await waitForStatus(cdp, "desk radio needs a YouTube link");
    await setText(cdp, '[data-testid="desk-radio-input"]', "https://youtu.be/dQw4w9WgXcQ?t=1m12s");
    await click(cdp, '[data-testid="desk-radio-tune"]');
    await waitForStatus(cdp, "desk radio ready");
    const readyState = await evaluate(cdp, `(() => ({
      externalActive: document.querySelector('[data-testid="audio-provider-external"]')?.classList.contains("active"),
      iframeSrc: document.querySelector('[data-testid="desk-radio-frame"] iframe')?.getAttribute("src") ?? "",
      nowPlaying: document.querySelector('[data-testid="desk-radio-now"]')?.textContent ?? "",
      storedSource: JSON.parse(localStorage.getItem("cozy-pixel-sandbox:desk-radio:v1") || "null")
    }))()`);
    assert(readyState.externalActive, "Desk Radio provider was not active after a playable embed");
    assert(readyState.iframeSrc.includes("youtube.com/embed/dQw4w9WgXcQ"), `Desk Radio iframe source was wrong: ${readyState.iframeSrc}`);
    assert(readyState.iframeSrc.includes("start=72"), `Desk Radio iframe start time was missing: ${readyState.iframeSrc}`);
    assert(readyState.nowPlaying.includes("Video"), `Desk Radio ready state was missing: ${readyState.nowPlaying}`);
    assert(readyState.storedSource?.id === "dQw4w9WgXcQ", "Playable Desk Radio source was not saved");
    assert(readyState.storedSource?.startSeconds === 72, "Playable Desk Radio start time was not saved");
    // The app's Master and Mute reach the radio; they used to stop at the Web Audio graph.
    const level = await evaluate(cdp, `window.__cozyYouTubeMockLevel ?? null`);
    assert(level?.volume === 68 && level?.muted === false, `Desk Radio did not take the app's Master and Mute: ${JSON.stringify(level)}`);
    await click(cdp, '[data-testid="audio-mute"]');
    await waitForStatus(cdp, "audio muted");
    await waitUntil(() => evaluate(cdp, `window.__cozyYouTubeMockLevel?.muted === true`), "Desk Radio to mute with the app");
    await click(cdp, '[data-testid="audio-mute"]');
    await waitForStatus(cdp, "audio unmuted");
    await waitUntil(() => evaluate(cdp, `window.__cozyYouTubeMockLevel?.muted === false`), "Desk Radio to unmute with the app");
    // The radio replaces the native beds: a mood change under it starts none, and clearing it
    // brings them back. They used to play on underneath.
    await evaluate(cdp, `window.__cozyNativeAmbienceProbe = { starts: [] }`);
    await click(cdp, '[data-testid="audio-mood-rain"]');
    await waitForStatus(cdp, "Rainfall ready");
    await sleep(500);
    const bedsUnderRadio = await evaluate(cdp, `(window.__cozyNativeAmbienceProbe?.starts ?? []).length`);
    assert(bedsUnderRadio === 0, `${bedsUnderRadio} native beds started under Desk Radio`);
    await click(cdp, '[data-testid="desk-radio-clear"]');
    await waitForStatus(cdp, "native ambience selected");
    await waitUntil(
      () => evaluate(cdp, `(window.__cozyNativeAmbienceProbe?.starts ?? []).some((start) => start.id === "rainFall")`),
      "native beds to return once Desk Radio is cleared"
    );

    await click(cdp, '[data-testid="audio-provider-external"]');
    await waitForStatus(cdp, "desk radio needs a YouTube link");
    await setText(cdp, '[data-testid="desk-radio-input"]', "https://www.youtube.com/watch?v=-rRFxzRCHKI&list=RD-rRFxzRCHKI&start_radio=1");
    await click(cdp, '[data-testid="desk-radio-tune"]');
    await waitForStatus(cdp, "desk radio ready");
    const playlistState = await evaluate(cdp, `(() => ({
      iframeSrc: document.querySelector('[data-testid="desk-radio-frame"] iframe')?.getAttribute("src") ?? "",
      nowPlaying: document.querySelector('[data-testid="desk-radio-now"]')?.textContent ?? "",
      storedSource: JSON.parse(localStorage.getItem("cozy-pixel-sandbox:desk-radio:v1") || "null")
    }))()`);
    assert(playlistState.iframeSrc.includes("youtube.com/embed/videoseries?list=RD-rRFxzRCHKI"), `Desk Radio playlist iframe source was wrong: ${playlistState.iframeSrc}`);
    assert(playlistState.nowPlaying.includes("Playlist"), `Desk Radio playlist ready state was missing: ${playlistState.nowPlaying}`);
    assert(playlistState.storedSource?.kind === "playlist", "Playlist Desk Radio source was not saved as a playlist");
    assert(playlistState.storedSource?.id === "RD-rRFxzRCHKI", `Playlist Desk Radio source ID was wrong: ${playlistState.storedSource?.id}`);
    await click(cdp, '[data-testid="desk-radio-clear"]');
    await waitForStatus(cdp, "native ambience selected");

    await evaluate(cdp, `window.__cozyYouTubeMockMode = "blocked"`);
    await click(cdp, '[data-testid="audio-provider-external"]');
    await waitForStatus(cdp, "desk radio needs a YouTube link");
    await setText(cdp, '[data-testid="desk-radio-input"]', "https://www.youtube.com/watch?v=jfKfPfyJRdk");
    await click(cdp, '[data-testid="desk-radio-tune"]');
    await waitForStatus(cdp, "YouTube blocked embed; native ambience restored");
    const blockedState = await evaluate(cdp, `(() => ({
      nativeActive: document.querySelector('[data-testid="audio-provider-native"]')?.classList.contains("active"),
      message: document.querySelector('[data-testid="desk-radio-message"]')?.textContent ?? "",
      storedSource: localStorage.getItem("cozy-pixel-sandbox:desk-radio:v1"),
      shareSummary: document.querySelector(".share-summary")?.textContent ?? ""
    }))()`);
    assert(blockedState.nativeActive, "Blocked Desk Radio did not return to native ambience");
    assert(blockedState.message.includes("will not embed"), `Blocked embed message was unclear: ${blockedState.message}`);
    assert(
      blockedState.message.includes("Native ambience is selected again"),
      `Blocked embed fallback was unclear: ${blockedState.message}`
    );
    assert(blockedState.storedSource === null, "Blocked Desk Radio source was saved locally");
    assert(blockedState.shareSummary.includes("Native"), "Blocked Desk Radio still appeared in the share summary");
    await click(cdp, '[data-testid="desk-radio-clear"]');
    await waitForStatus(cdp, "native ambience selected");
  });

  await check("room scenes change the backdrop without loading starter worlds", async () => {
    await click(cdp, '[data-testid="scene-environment-moonwater-garden"]');
    await waitForStatus(cdp, "moonlit garden backdrop on");
    const moonClass = await evaluate(cdp, `document.querySelector(".app-shell")?.classList.contains("scene-moonwater-garden")`);
    const moonImage = await evaluate(cdp, `getComputedStyle(document.querySelector(".app-shell")).getPropertyValue("--room-image")`);
    assert(moonClass, "moonwater room class was not applied");
    assert(moonImage.includes("moonwater-garden.jpg"), `moonwater room image was not applied: ${moonImage}`);
    await waitUntil(() => textIncludes(cdp, '[data-testid="audio-mood-purr"]', "Purr"), "purr mood control to stay visible");
    await click(cdp, '[data-testid="scene-environment-stardust-hearth"]');
    await waitForStatus(cdp, "stardust hearth backdrop on");
    const hearthClass = await evaluate(cdp, `document.querySelector(".app-shell")?.classList.contains("scene-stardust-hearth")`);
    const hearthImage = await evaluate(cdp, `getComputedStyle(document.querySelector(".app-shell")).getPropertyValue("--room-image")`);
    assert(hearthClass, "stardust hearth room class was not applied");
    assert(hearthImage.includes("stardust-hearth.jpg"), `hearth room image was not applied: ${hearthImage}`);

    for (const room of [
      { id: "cozy-fireplace", status: "cozy fireplace backdrop on", className: "scene-cozy-fireplace", image: "cozy-fireplace.jpg" },
      { id: "forest-hut", status: "forest hut backdrop on", className: "scene-forest-hut", image: "forest-hut.jpg" },
      { id: "snow-window", status: "snow window backdrop on", className: "scene-snow-window", image: "snow-window.jpg" }
    ]) {
      await click(cdp, `[data-testid="scene-environment-${room.id}"]`);
      await waitForStatus(cdp, room.status);
      const hasClass = await evaluate(cdp, `document.querySelector(".app-shell")?.classList.contains("${room.className}")`);
      const roomImage = await evaluate(cdp, `getComputedStyle(document.querySelector(".app-shell")).getPropertyValue("--room-image")`);
      assert(hasClass, `${room.id} room class was not applied`);
      assert(roomImage.includes(room.image), `${room.id} room image was not applied: ${roomImage}`);
    }
  });

  await check("an open window lets tonight's weather into the tray", async () => {
    // Rain Desk with the window open: within seconds real water cells should drift in
    // and change the (cleared, otherwise static) canvas. Shut the window and the same
    // empty tray must stay byte-still — weather is input, and shut means shut.
    await click(cdp, '[data-testid="scene-environment-rain-desk"]');
    await waitForStatus(cdp, "rain desk backdrop on");
    const windowState = await evaluate(cdp, `document.querySelector('[data-testid="window-toggle"]')?.textContent`);
    assert(windowState?.includes("open"), `window should default open, reads: ${windowState}`);
    await click(cdp, '[data-testid="clear-scene"]');
    await waitForStatus(cdp, "tray cleared");
    const before = await canvasSignature(cdp);

    // The budget is in SIM TICKS, converted to wall-clock using the rate this machine
    // actually achieves. Rain Desk's worst case between drops is 340 ticks divided by the
    // calmest intensity tier (0.55) times the per-drop jitter (1.4) — about 866 ticks.
    //
    // A budget whose unit is ticks cannot be written as a constant number of seconds:
    // 866 ticks is ~43s on a machine sustaining the game's 20 ticks/second,
    // and a loaded CI runner does not. So measure the rate and derive the deadline from it.
    // Saving is the only way to read the engine's tick count from outside, but it
    // overwrites the manual save — and the away-growth check downstream stages exactly
    // that key. Left unrestored, that check silently ended up ageing this cleared tray
    // instead of a real scene, and still passed because its assertion reads a status
    // string. So put the manual save back exactly as it was.
    const manualSave = await evaluate(cdp, `localStorage.getItem("cozy-pixel-sandbox:scene:v1")`);
    const restoreManualSave = () => evaluate(cdp, `(() => {
      const raw = ${JSON.stringify(manualSave)};
      if (raw === null) localStorage.removeItem("cozy-pixel-sandbox:scene:v1");
      else localStorage.setItem("cozy-pixel-sandbox:scene:v1", raw);
      return true;
    })()`);
    const tickCount = async () => {
      await click(cdp, '[data-testid="save-scene"]');
      return evaluate(cdp, `JSON.parse(localStorage.getItem("cozy-pixel-sandbox:scene:v1") || "{}").tick ?? 0`);
    };
    // A clear restarts the weather's schedule and census (`npm run test:weather`), so the
    // opening drop lands within ~153 ticks and the rest follow one interval apart. But a
    // drop is five cells painted at density 22, so it paints NOTHING 0.78^5 = 29% of the
    // time, and the old 2200 never counted that. Played over every day of 2026-27 with
    // the drop schedule this check sees, no visible drop within 2200 ticks came to 0.16%
    // of runs (2.4% on the worst day); within 3500, 0.008% (0.2% on the worst day). 3500
    // ticks is 206s at the 17 ticks/s a loaded runner managed, inside the ceiling below.
    // The 2026-10-08 timeout here is consistent with this plus the clear bug (before the
    // fix, 2.4% that day), but its pre-clear tick count was never logged, so that is a
    // model and not a reproduction.
    //
    // This is a CEILING, not an expected wait: the check returns the moment the canvas
    // moves, so the common case is seconds.
    const TICK_BUDGET = 3500;
    const sampleMs = 2000;
    const firstTick = await tickCount();
    await sleep(sampleMs);
    const ticksPerMs = Math.max((await tickCount() - firstTick) / sampleMs, 0.002);
    await restoreManualSave();
    // The ceiling is sized so it cannot itself become the flake, but past 240s the
    // simulation is not really running, which is a failure worth reporting rather than
    // waiting out.
    const budgetMs = Math.min(240_000, Math.max(30_000, Math.ceil(TICK_BUDGET / ticksPerMs)));
    await waitUntil(
      async () => (await canvasSignature(cdp)) !== before,
      `drizzle to reach the tray (${TICK_BUDGET} sim ticks at ${(ticksPerMs * 1000).toFixed(1)}/s)`,
      budgetMs
    );

    await click(cdp, '[data-testid="window-toggle"]');
    await click(cdp, '[data-testid="clear-scene"]');
    await waitForStatus(cdp, "tray cleared");
    await sleep(1000); // let any mid-air drop land before taking the reference frame
    const shutBefore = await canvasSignature(cdp);
    await sleep(6000);
    const shutAfter = await canvasSignature(cdp);
    assert(shutBefore === shutAfter, "weather leaked into the tray with the window shut");
    await click(cdp, '[data-testid="window-toggle"]'); // leave it open, the default
  });

  await check("a newer window takes over and play reclaims", async () => {
    // A second surface (embed vs new tab) announcing itself must pause THIS one with a
    // plain explanation — two live engines diverging from one autosave was the "why does
    // it look different over there" bug. Unpausing takes the terrarium back.
    const fullscreenButton = await evaluate(cdp, `Boolean(document.querySelector('[data-testid="fullscreen-toggle"]')) === document.fullscreenEnabled`);
    assert(fullscreenButton, "fullscreen button should render exactly when the browser supports it");
    const send = (message) => evaluate(cdp, `new BroadcastChannel("cozy-pixel-sandbox:owner").postMessage(${JSON.stringify(message)})`);

    // A claim OLDER than this window's must be ignored. Without a total order on claims,
    // two windows starting together each demote on the other's claim and NOBODY owns the
    // terrarium or saves it — so this half is what keeps the tiebreak honest.
    await send({ type: "claim", id: "smoke-stale", at: 1 });
    await sleep(400);
    assert(
      !(await evaluate(cdp, `Boolean(document.querySelector(".status-paused"))`)),
      "a claim older than this window's must not take the terrarium away"
    );

    await send({ type: "claim", id: "smoke-foreign", at: Date.now() });
    await waitForStatus(cdp, "another window is tending this terrarium — press play to take over", 10_000);
    const pausedBadge = await evaluate(cdp, `Boolean(document.querySelector(".status-paused"))`);
    assert(pausedBadge, "takeover should pause this window");

    // Pausing the loser is not enough on its own: the dangerous write is the one on the
    // way out. A stale second copy closing LAST used to overwrite the scene the player
    // had just been tending in the other window, because the close handler saved
    // unconditionally. Dispatching pagehide here drives that exact handler.
    const beforeLoserClose = await evaluate(cdp, `localStorage.getItem("cozy-pixel-sandbox:scene:auto:v1")`);
    await evaluate(cdp, `window.dispatchEvent(new Event("pagehide"))`);
    const afterLoserClose = await evaluate(cdp, `localStorage.getItem("cozy-pixel-sandbox:scene:auto:v1")`);
    assert(
      afterLoserClose === beforeLoserClose,
      "a window that lost the terrarium must not write the autosave when it closes"
    );

    // The owner leaving must hand the terrarium back. Without a release, closing the
    // newest window strands this one demoted forever: paused, refusing to save, and
    // advertising a window that no longer exists.
    await send({ type: "release", id: "smoke-foreign" });
    await waitForStatus(cdp, "this window is tending the terrarium now", 5_000);
    await waitUntil(
      async () => !(await evaluate(cdp, `Boolean(document.querySelector(".status-paused"))`)),
      "the released terrarium to resume here",
      5_000
    );

    // Reclaiming by pressing play has to SAY so too. Caught on the live site: the status
    // kept reading "press play to take over" after the player had done exactly that.
    await send({ type: "claim", id: "smoke-foreign-2", at: Date.now() });
    await waitForStatus(cdp, "another window is tending this terrarium — press play to take over", 10_000);
    await click(cdp, '[data-testid="pause-toggle"]');
    await waitUntil(async () => !(await evaluate(cdp, `Boolean(document.querySelector(".status-paused"))`)), "play to reclaim", 5_000);
    await waitForStatus(cdp, "this window is tending the terrarium now", 5_000);

    // ...and the pairing half, so the guard above cannot pass by having broken saving
    // outright: once this window owns the terrarium again, closing DOES record it.
    await evaluate(cdp, `window.dispatchEvent(new Event("pagehide"))`);
    const afterOwnerClose = await evaluate(cdp, `localStorage.getItem("cozy-pixel-sandbox:scene:auto:v1")`);
    assert(
      afterOwnerClose && afterOwnerClose !== beforeLoserClose,
      "the window that owns the terrarium must still record it on close"
    );
  });

  await check("every field note shows whole at phone and computer widths, and the page holds still for it", async () => {
    const { NOTE_RULES } = compileApp("browser-notes-cjs", ["fieldNotes.ts"]).load("fieldNotes");
    const pick = (label) => evaluate(cdp, `[...document.querySelectorAll(".material-button")].find((b) => b.title.startsWith("${label}:")).click()`);
    // The status line keeps the picked material's description until something replaces it, so
    // that is what a note shares the bar with in play. Wellspring's is the longest.
    await pick("Wellspring");
    await waitUntil(async () => (await statusText(cdp)).startsWith("Wellspring:"), "the longest status line");
    // 861 and 1181 are where the layout changes and leaves the status bar at its narrowest.
    for (const width of [320, 360, 390, 430, 860, 861, 960, 1181, 1280]) {
      const mobile = width <= 860;
      await cdp.send("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: mobile ? 2 : 1, mobile });
      await sleep(160);
      const faults = await evaluate(cdp, `(() => {
        const note = document.querySelector('[data-testid="field-note"]');
        const box = (selector) => document.querySelector(selector).getBoundingClientRect();
        const page = () => JSON.stringify([
          ...[".tray", ".status-bar", ".status-meta", ".tool-panel", ".control-panel"].map(box),
          document.documentElement.scrollHeight
        ]);
        const kept = note.textContent;
        note.textContent = "";
        const still = page();
        const faults = [];
        for (const text of ${JSON.stringify(NOTE_RULES.map((rule) => rule.text))}) {
          note.textContent = text;
          const words = document.createRange();
          words.selectNodeContents(note);
          const ink = words.getBoundingClientRect();
          const frame = note.getBoundingClientRect();
          const spill = Math.max(frame.left - ink.left, ink.right - frame.right, frame.top - ink.top, ink.bottom - frame.bottom);
          if (spill > 1) faults.push("cut off by " + Math.round(spill) + "px: " + text);
          const status = box('[data-testid="status-message"]');
          if (ink.top < status.bottom && ink.bottom > status.top && ink.left < status.right) faults.push("lies over the status: " + text);
          if (page() !== still) faults.push("moves the page: " + text);
        }
        note.textContent = kept;
        return faults;
      })()`);
      assert(faults.length === 0, `at ${width}px, ${faults.length} faults:\n      ${faults.join("\n      ")}`);
    }
    await pick("Sand");
  });

  await check("on a phone, every material and the brush are in reach with the whole board in view", async () => {
    // 316x520 is the site's frame on a 390px phone, 350 the narrowest five across; the last two are a phone held sideways
    // and a wide, short frame, where the board cannot stay put but must not cover the controls.
    for (const [width, height, boardStays] of [
      [316, 520, true], [320, 568, true], [350, 520, true], [375, 667, true], [390, 664, true], [430, 932, true], [768, 1024, true],
      [844, 390, false], [700, 620, false]
    ]) {
      await cdp.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: true });
      await sleep(160);
      const faults = await evaluate(cdp, `(() => {
        const faults = [];
        const board = document.querySelector(".tray");
        const brush = document.querySelector(".brush-control input");
        const tiles = [...document.querySelectorAll(".material-button")];
        const rest = [...document.querySelectorAll(".control-panel button, .control-panel input:not([hidden])")];
        const forward = [...tiles, brush, ...rest.filter((element) => element !== brush)];
        window.scrollTo(0, 0);
        // Down the page and back up: a pinned board hides what is above it on the way back.
        for (const target of [...forward, ...forward.toReversed()]) {
          target.scrollIntoView({ block: "nearest" });
          const name = target.textContent.trim() || target.getAttribute("aria-label") || target.type;
          const at = target.getBoundingClientRect();
          const seen = board.getBoundingClientRect();
          const hit = document.elementFromPoint((at.left + at.right) / 2, (at.top + at.bottom) / 2);
          if (!target.contains(hit)) faults.push(name + " is covered or off the screen");
          if (${boardStays} && (seen.top < 0 || seen.bottom > innerHeight)) faults.push("the board is not whole at " + name);
        }
        // Twice: in this machine's font, then in a wide one that a Mac or a Linux box will have.
        for (const font of ["", 'Verdana, "DejaVu Sans"']) {
          document.documentElement.style.fontFamily = font;
          for (const tile of tiles) {
            const words = document.createRange();
            words.selectNodeContents(tile.lastElementChild);
            const ink = words.getBoundingClientRect();
            const edge = tile.getBoundingClientRect();
            if (ink.left < edge.left + 1 || ink.right > edge.right - 1) faults.push(tile.textContent.trim() + " does not fit its tile" + (font && " in a wide font"));
          }
        }
        document.documentElement.style.fontFamily = "";
        window.scrollTo(0, 0);
        const lowest = Math.max(brush.getBoundingClientRect().bottom, ...tiles.map((tile) => tile.getBoundingClientRect().bottom));
        if (${width === 390} && lowest > innerHeight) faults.push("the tiles and brush need a scroll, by " + Math.round(lowest - innerHeight) + "px");
        if (document.documentElement.scrollWidth > innerWidth) faults.push("the page scrolls sideways");
        return [...new Set(faults)];
      })()`);
      assert(faults.length === 0, `at ${width}x${height}, ${faults.length} faults:\n      ${faults.join("\n      ")}`);
    }
    // The width is written twice, in styles.css and useStackedLayout.ts: the brush must change
    // panels exactly where the page changes from one column to two.
    for (const width of [860, 861]) {
      await cdp.send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 1, mobile: false });
      await sleep(160);
      const { oneColumn, underTiles } = await evaluate(cdp, `({
        oneColumn: document.querySelector(".tool-panel").getBoundingClientRect().top >= document.querySelector(".tray").getBoundingClientRect().bottom,
        underTiles: Boolean(document.querySelector(".tool-panel .brush-control"))
      })`);
      assert(oneColumn === (width === 860) && underTiles === oneColumn, `at ${width}px, one column: ${oneColumn}, brush under the tiles: ${underTiles}`);
    }
  });

  await check("narrow desktop layout keeps controls from overlapping the tray", async () => {
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 960,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false
    });
    await sleep(160);
    const layout = await evaluate(cdp, `(() => {
      const tray = document.querySelector(".tray")?.getBoundingClientRect();
      const controls = document.querySelector(".control-panel")?.getBoundingClientRect();
      return {
        viewportWidth: window.innerWidth,
        trayRight: tray?.right ?? 0,
        trayBottom: tray?.bottom ?? 0,
        controlsLeft: controls?.left ?? 0,
        controlsRight: controls?.right ?? 0,
        controlsTop: controls?.top ?? 0
      };
    })()`);
    assert(layout.controlsRight <= layout.viewportWidth + 1, `controls overflow viewport: ${JSON.stringify(layout)}`);
    assert(
      layout.trayRight <= layout.controlsLeft || layout.controlsTop >= layout.trayBottom - 1,
      `controls overlap tray: ${JSON.stringify(layout)}`
    );
  });

  await check("a saved scene changes while the player is away", async () => {
    // The whole "living terrarium" loop: storage timestamp -> boot restore -> slow
    // steps -> chunked catch-up in the render loop.
    //
    // Reloads reset window.__smokeErrors, so bank the pre-reload errors first —
    // otherwise the final error check would silently cover only the last page load.
    const preReloadErrors = await evaluate(cdp, `window.__smokeErrors ?? []`);
    assert(preReloadErrors.length === 0, `page errors before reload: ${preReloadErrors.join("; ")}`);

    await stageAgedAutosave(cdp, appUrl, 2 * 3600);

    // Two hours earns slow steps as well as tick catch-up, so this wording proves the
    // real browser took the slow-world branch at boot and survived it. It does NOT
    // prove a cell changed — the string is chosen from the step COUNT alone. That claim
    // belongs to the bloom check below and to `npm run slow-world:audit`.
    await waitForStatus(cdp, "your terrarium changed while you were away", 20_000);
  });

  await check("a garden planted in the app actually blooms", async () => {
    // The one thing every other gate proves about a DIFFERENT surface. The interaction
    // audit already grows a flower from painted soil/seed/water, but it drives the
    // engine compiled straight out of the repo — it cannot tell you the shipped bundle
    // in a real browser does the same, and with COZY_QA_URL this check runs against
    // production. "No player has ever seen a flower" is a mistake this repo has already
    // made once, and it was invisible to every test that did not start from the brush.
    //
    // Waiting for a bloom from bare seed in real time would take over three minutes at
    // the game's 20 ticks/second. So the scene is planted, aged, and reloaded, and the
    // wake-up catch-up covers most of that growth in seconds — which also makes this the
    // check that proves the absence path GROWS something, where the status-text assertion
    // above deliberately does not. How LONG an absence is staged is load-bearing and is
    // argued at the stageAgedAutosave call below.
    const pickMaterial = async (label) => {
      const picked = await evaluate(cdp, `(() => {
        const button = [...document.querySelectorAll("button.material-button")]
          .find((b) => b.textContent.trim() === ${JSON.stringify(label)});
        if (!button) return false;
        button.click();
        return true;
      })()`);
      assert(picked, `no material button labelled ${label}`);
      // React commits between round trips, so the next paint uses the new material.
      // Selecting and painting inside ONE evaluate silently paints with the PREVIOUS
      // material, which is exactly how a hand-run of this scene came out as sand.
      await sleep(120);
      const active = await evaluate(cdp, `document.querySelector("button.material-button.active")?.textContent.trim()`);
      assert(active === label, `expected ${label} selected, got ${active}`);
    };

    await click(cdp, '[data-testid="clear-scene"]');
    await waitForStatus(cdp, "tray cleared");

    // A BED, not a plot. Painting is a sprinkle — PAINT_DENSITY leaves powders at 55 — so
    // every stroke draws on engine RNG, and how far that RNG has advanced depends on how
    // many ticks ran before the click landed. Identical clicks therefore lay a different
    // bed on a fast local server than on a real host: measured, 138 soil / 26 seed locally
    // against 107 / 35 live. One row of five strokes grew one to three plants, and a lone
    // head is a transient — 14 flower cells at its peak, 1 nine seconds later — so whether
    // this check passed was luck. Twelve strokes over two rows grow a spaced meadow whose
    // plants bloom at staggered times, and a head is open throughout.
    await pickMaterial("Soil");
    for (const yRatio of [0.92, 0.9]) {
      for (const xRatio of [0.25, 0.35, 0.45, 0.55, 0.65, 0.75]) {
        await click(cdp, '[data-testid="sandbox-tray"]', { xRatio, yRatio });
      }
    }
    await pickMaterial("Seed");
    for (const xRatio of [0.3, 0.42, 0.54, 0.66]) {
      await click(cdp, '[data-testid="sandbox-tray"]', { xRatio, yRatio: 0.84 });
    }
    await pickMaterial("Water");
    for (const xRatio of [0.32, 0.44, 0.56, 0.68]) {
      await click(cdp, '[data-testid="sandbox-tray"]', { xRatio, yRatio: 0.45 });
    }

    // Census straight off a scene snapshot, so this counts SIM CELLS rather than
    // guessing at pixels: a green-ish pixel could be moss, and moss is not a bloom.
    const census = async () => {
      await click(cdp, '[data-testid="save-scene"]');
      return evaluate(cdp, `(() => {
        const raw = localStorage.getItem("cozy-pixel-sandbox:scene:v1");
        if (!raw) return null;
        const bytes = atob(JSON.parse(raw).cells);
        const counts = {};
        for (let i = 0; i < bytes.length; i += 8) {
          const kind = bytes.charCodeAt(i);
          if (kind) counts[kind] = (counts[kind] ?? 0) + 1;
        }
        return { flower: counts[19] ?? 0, stem: counts[23] ?? 0, seed: counts[11] ?? 0, soil: counts[5] ?? 0 };
      })()`);
    };

    const planted = await census();
    assert(planted, "planting produced no saveable scene");
    assert(planted.soil > 0 && planted.seed > 0, `expected painted soil and seed, saw ${JSON.stringify(planted)}`);
    assert(planted.flower === 0, `the scene already had ${planted.flower} flower cells before growing anything`);

    // Arrive mid-bloom. catchUpTicks is min(secondsAway, 4000), and a bloom takes roughly
    // 4,000 ticks end to end, so a two-day absence spends the ENTIRE flowering inside the
    // catch-up — and the first 3,400 of those ticks run at 250 per frame, a quarter of a
    // second of wall clock nobody can sample. Measured live at 48h with this same bed: the
    // heads had already opened and shed, peak 3 flower cells, never reaching a real head.
    // Thirty-three minutes lands the wake before the blooming and lets it happen on screen,
    // which is also the more honest claim: a player WATCHES the garden open.
    await stageAgedAutosave(cdp, appUrl, 2000);

    let grown = null;
    await waitUntil(async () => {
      grown = await census();
      // Four is the smallest real head: a crown plus the three-petal poppy silhouette.
      return Boolean(grown && grown.flower >= 4);
      // Poll slowly: every census clicks Save and rewrites localStorage, and the default
      // 80ms cadence would do that hundreds of times to watch one plant grow.
    }, "a bloom to open in the app", 90_000, 750);
    assert(grown.stem > 0, `flowers appeared with no stalk under them: ${JSON.stringify(grown)}`);
  });

  await check("a tab open across a deploy is told a newer build is live", async () => {
    // The problem this covers is invisible to every other check here, because they all open
    // a FRESH browser. Measured against the live deployment: a tab opened at 02:22:45 was
    // still running commit 40f3929 four minutes after 5da8d98 went live, while a fetch made
    // from inside that same tab returned the new bundle at once. The origin withholds
    // nothing; a tab that never asks never learns.
    //
    // Rather than stage a real deploy, this stubs the ONE fetch the watch makes so it comes
    // back naming a different bundle -- which is exactly what a real deploy looks like from
    // the running page's side.
    await cdp.send("Page.navigate", { url: `${appUrl}?cozyNoAutosave=1` });
    await waitUntil(
      () => evaluate(cdp, `document.readyState === "complete" && Boolean(document.querySelector('[data-testid="sandbox-tray"]'))`),
      "app shell for the build-watch check",
    );
    // The watch does not check on mount (see App.tsx), so the stub is in place before the
    // first question it ever asks.
    await evaluate(cdp, `(() => {
      window.fetch = async () => ({ text: async () => '<script src="/assets/index-NOTTHEONE.js"></scr' + 'ipt>' });
      document.dispatchEvent(new Event("visibilitychange"));
      return true;
    })()`);
    await waitUntil(
      () => evaluate(cdp, `Boolean(document.querySelector('[data-testid="newer-build"]'))`),
      "the newer-build notice to appear",
      10_000,
    );
    // It must be an OFFER, never an automatic reload: a cozy sandbox cannot throw away the
    // scene someone is watching. If this ever starts reloading by itself, the navigation
    // would clear the stub and the element would vanish.
    const stillThere = await evaluate(cdp, `Boolean(document.querySelector('[data-testid="newer-build"]'))`);
    assert(stillThere, "the notice reloaded the page by itself instead of offering");
  });

  await check("the game runs at one speed on every screen", async () => {
    // The page asks for frames and this hands them over at made-up refresh rates, so the shipped loop is what is
    // timed. Its times wobble by 0.4ms, as real ones do: three 60 Hz frames are exactly one tick, and without the
    // clock's slack that wobble alone makes the gaps two, three and four frames.
    const open = async () => {
      await cdp.send("Page.navigate", { url: `${appUrl}?cozyNoAutosave=1&smokeFrames=1` });
      await waitUntil(
        () => evaluate(cdp, `document.readyState === "complete" && /online|resumed|away/.test(document.querySelector(".status-bar")?.textContent ?? "")`),
        "app shell for the speed check",
        20_000
      );
    };
    await evaluate(cdp, `localStorage.removeItem("cozy-pixel-sandbox:scene:auto:v1"), localStorage.removeItem("cozy-pixel-sandbox:scene:v1")`);
    await open();
    for (const hz of [30, 60, 75, 120, 144]) {
      const { ticks, gaps } = await evaluate(cdp, `(() => {
        const gaps = [];
        window.__smokeFrame(600000); // a long gap starts the clock afresh, so no run begins between two frames
        const first = window.__smokeTick();
        let last = first, since = 0;
        for (let frame = 0; frame < ${hz * 3}; frame++) {
          window.__smokeFrame(${1000 / hz});
          since++;
          const tick = window.__smokeTick();
          if (tick === last) continue;
          gaps.push(since);
          since = 0;
          last = tick;
        }
        return { ticks: last - first, gaps };
      })()`);
      assert(Math.abs(ticks - 60) <= 2, `at ${hz} Hz, three seconds of play were ${ticks} ticks, not 60`);
      const spread = Math.max(...gaps) - Math.min(...gaps);
      assert(spread <= (hz === 60 ? 0 : 1), `at ${hz} Hz the gaps between ticks run ${Math.min(...gaps)} to ${Math.max(...gaps)} frames`);
    }
    const burst = await evaluate(cdp, `(() => {
      const from = window.__smokeTick();
      window.__smokeFrame(600000);
      for (let frame = 0; frame < 6; frame++) window.__smokeFrame(1000 / 60);
      return window.__smokeTick() - from;
    })()`);
    assert(burst <= 3, `ten minutes in the background came back as a burst of ${burst} ticks`);

    // The end of a catch-up is watched, so it is five seconds on every screen too.
    await evaluate(cdp, `(() => {
      const scene = JSON.parse(localStorage.getItem("cozy-pixel-sandbox:scene:v1"));
      scene.savedAt = new Date(Date.now() - 7_200_000).toISOString();
      localStorage.setItem("cozy-pixel-sandbox:scene:auto:v1", JSON.stringify(scene));
    })()`);
    for (const hz of [30, 120]) {
      await open();
      const { seconds, rush } = await evaluate(cdp, `(() => {
        let last = window.__smokeTick(), left = 600, frames = 0;
        for (let frame = 0; frame < 1500 && left > 0; frame++) {
          window.__smokeFrame(${1000 / hz});
          const tick = window.__smokeTick(), step = tick - last;
          last = tick;
          if (step >= 100) continue;
          left -= step;
          frames++;
        }
        for (let frame = 0; frame < 2; frame++) window.__smokeFrame(${1000 / hz});
        return { seconds: frames / ${hz}, rush: window.__smokeTick() - last };
      })()`);
      assert(Math.abs(seconds - 5) < 0.5, `at ${hz} Hz the end of a catch-up plays for ${seconds.toFixed(1)}s, not 5`);
      assert(rush <= 1, `at ${hz} Hz the two frames after a catch-up took ${rush} ticks`);
    }
  });

  await check("page stayed free of browser errors", async () => {
    const pageErrors = await evaluate(cdp, `window.__smokeErrors ?? []`);
    assert(pageErrors.length === 0, `page errors: ${pageErrors.join("; ")}`);
    assert(protocolErrors.length === 0, `protocol errors: ${protocolErrors.join("; ")}`);
  });

    await cdp.close();
  } finally {
    await browser.close();
    await target.close();
  }

  for (const name of checks) console.log(`OK ${name}`);
  console.log("Browser smoke checks passed");
}

async function canvasSignature(cdp) {
  return evaluate(
    cdp,
    `(() => {
      const canvas = document.querySelector(".base-canvas");
      const context = canvas?.getContext("2d", { willReadFrequently: true });
      if (!canvas || !context || canvas.width === 0 || canvas.height === 0) return 0;
      const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
      let signature = 0;
      // Sample every pixel: a small falling blob can slip entirely between sparser samples.
      for (let i = 0; i < data.length; i += 4) {
        signature = (signature + data[i] + data[i + 1] * 3 + data[i + 2] * 7 + data[i + 3] * 11) % 1000000007;
      }
      return signature;
    })()`
  );
}

async function textIncludes(cdp, selector, expected) {
  return evaluate(cdp, `document.querySelector(${JSON.stringify(selector)})?.textContent?.includes(${JSON.stringify(expected)}) ?? false`);
}

/**
 * Reads the buffers the beds actually loop and checks the wrap is inaudible, the way the
 * old in-memory loop extension's was not: it faded its tail into the START of the recording
 * and then wrapped back to that same start, so the purr jumped by 16x a typical sample step
 * at every wrap, and played the 71 ms of silence it opens on (the fire, 17 ms). It also
 * kept every bed at the context's 48 kHz, ~240 MB of PCM between them.
 */
async function assertSeamlessLoops(cdp) {
  const loops = await evaluate(cdp, `(() => {
    const SILENCE = 1e-4;
    return (window.__cozyNativeAmbienceProbe?.starts ?? []).map((start) => {
      const b = start.buffer;
      if (!b) return { id: start.id, missing: true };
      const d = b.getChannelData(0), n = d.length, edge = Math.floor(b.sampleRate * 0.25);
      const steps = [];
      for (let i = 1; i < n; i += 31) steps.push(Math.abs(d[i] - d[i - 1]));
      steps.sort((x, y) => x - y);
      // Longest digital silence within a quarter second either side of the wrap.
      let run = 0, longest = 0;
      for (let k = -edge; k < edge; k++) {
        const v = d[(k + n) % n];
        run = Math.abs(v) < SILENCE ? run + 1 : 0;
        longest = Math.max(longest, run);
      }
      return {
        id: start.id,
        sampleRate: b.sampleRate,
        mb: (b.length * b.numberOfChannels * 4) / 1e6,
        wrapJump: Math.abs(d[n - 1] - d[0]),
        p99Step: steps[Math.floor(steps.length * 0.99)],
        silentMsAtWrap: (longest / b.sampleRate) * 1000
      };
    });
  })()`);
  const expectedRates = { catPurr: 24000, rainFall: 22050, fireCrackle: 32000 };
  let total = 0;
  for (const id of Object.keys(expectedRates)) {
    const loop = loops.find((candidate) => candidate.id === id);
    assert(loop && !loop.missing, `${id} loop buffer was not reported to the ambience probe`);
    assert(loop.sampleRate === expectedRates[id], `${id} loop is held at ${loop.sampleRate} Hz, expected its storeRate ${expectedRates[id]}`);
    assert(loop.wrapJump <= loop.p99Step, `${id} loop jumps ${loop.wrapJump.toFixed(4)} at its wrap, above a 99th-percentile step of ${loop.p99Step.toFixed(4)}`);
    assert(loop.silentMsAtWrap < 5, `${id} loop goes silent for ${loop.silentMsAtWrap.toFixed(1)} ms at its wrap`);
    total += loop.mb;
  }
  assert(total < 100, `ambience loops hold ${total.toFixed(1)} MB of PCM, budget 100 MB (was ~240 at 48 kHz)`);
}

function assertLoopSource(sources, label, minimumDuration) {
  const tolerance = 1;
  const source = sources.find((candidate) => candidate.duration >= minimumDuration - tolerance);
  assert(source, `${label} native ambience loop did not reach ${minimumDuration}s: ${sources.map((candidate) => candidate.duration.toFixed(2)).join(", ")}`);
}

function assertNativeStart(starts, id, url, minimumDuration, options = {}) {
  const tolerance = 1;
  const start = starts.find((candidate) => candidate.id === id && candidate.url === url && candidate.duration >= minimumDuration - tolerance);
  assert(
    start,
    `${id} did not start from ${url} at ${minimumDuration}s: ${starts.map((candidate) => `${candidate.id}:${candidate.url}:${candidate.duration?.toFixed?.(2) ?? candidate.duration}`).join(", ")}`
  );
  assert(start.loop, `${id} native ambience did not start as a loop`);
  const minGain = options.minGain ?? 0;
  const maxGain = options.maxGain ?? Number.POSITIVE_INFINITY;
  assert(start.gain >= minGain && start.gain <= maxGain, `${id} gain ${start.gain} outside expected range ${minGain}-${maxGain}`);
}

/**
 * Age the manual save into the past, promote it to the autosave slot the boot path
 * restores from, and reload — the only way to exercise the return-from-absence path.
 *
 * The hop through `?cozyNoAutosave=1` is load-bearing: leaving a normal page fires the
 * pagehide autosave, which faithfully overwrites the staged timestamp with "now". That
 * is correct in production and exactly what makes this scenario impossible to set up
 * without the QA hook.
 */
async function stageAgedAutosave(cdp, appUrl, secondsAway) {
  await cdp.send("Page.navigate", { url: `${appUrl}?cozyNoAutosave=1` });
  await waitUntil(async () => (await statusText(cdp)).length > 0, "no-autosave page", 20_000);
  const staged = await evaluate(cdp, `(() => {
    const raw = localStorage.getItem("cozy-pixel-sandbox:scene:v1");
    if (!raw) return false;
    const snapshot = JSON.parse(raw);
    snapshot.savedAt = new Date(Date.now() - ${secondsAway} * 1000).toISOString();
    localStorage.setItem("cozy-pixel-sandbox:scene:auto:v1", JSON.stringify(snapshot));
    return true;
  })()`);
  assert(staged, "no manual save found to stage an absence from");
  await cdp.send("Page.navigate", { url: appUrl });
  await waitUntil(
    () => evaluate(cdp, `Boolean(document.querySelector('[data-testid="sandbox-tray"]'))`),
    "app to come back after the absence"
  );
}

async function check(name, task) {
  // One outer deadline per check. Individual waits have their own budgets, but an
  // awaited CDP evaluate that never settles has none — and that hangs the whole CI job
  // instead of failing it.
  const CHECK_TIMEOUT_MS = 300_000;
  let timer;
  try {
    await Promise.race([
      task(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`check "${name}" exceeded ${CHECK_TIMEOUT_MS / 1000}s`)), CHECK_TIMEOUT_MS);
      })
    ]);
  } finally {
    clearTimeout(timer);
  }
  checks.push(name);
}

await main();
