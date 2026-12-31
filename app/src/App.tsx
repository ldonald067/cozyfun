import { ChangeEvent, PointerEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Brush, Eraser, FolderOpen, Maximize2, Minimize2, Pause, Play, RotateCcw, Save } from "lucide-react";
import {
  AUDIO_MOODS,
  createAudioController,
  getAudioMoodDef,
  getAudioProviderDef,
  loadAudioPrefs,
  AUDIO_PROVIDERS,
  saveAudioPrefs,
  type AudioChannel,
  type AudioMood,
  type AudioPrefs,
  type AudioProvider
} from "./audio";
import { assetUrl } from "./assetUrl";
import { detectReactionCues } from "./audio/reactions";
import { SegmentedControl, type SegmentOption } from "./components/SegmentedControl";
import { AudioPanel } from "./components/AudioPanel";
import type { DeskRadioPlaybackState } from "./components/DeskRadioPanel";
import { MaterialPanel } from "./components/MaterialPanel";
import { SharePanel } from "./components/SharePanel";
import { useStackedLayout } from "./useStackedLayout";
import {
  loadDeskRadioSource,
  parseDeskRadioUrl,
  saveDeskRadioSource,
  type DeskRadioSource
} from "./deskRadio";
import { createEngine, type SandboxEngine } from "./engine";
import { FieldNoteJournal, NOTE_LINGER_MS, SAMPLE_EVERY_TICKS } from "./fieldNotes";
import { BUILD_CHECK_MIN_INTERVAL_MS, createBuildWatch, runningBundle } from "./buildWatch";
import { RoomWeather } from "./weather";
import { MATERIAL, MATERIALS, type MaterialDef, type MaterialId } from "./materials";
import {
  applySnapshot,
  downloadSnapshot,
  loadAutoLocal,
  loadLocal,
  saveAutoLocal,
  readSnapshotFile,
  saveLocal,
  type SceneSnapshotContext,
  type SceneSnapshotMetadata
} from "./storage";
import { exportClip, exportPostcard, paintWashCanvas, renderSandbox } from "./renderer";
import { forgetLandings } from "./rendering/landingDust";
import { washMarginFor } from "./rendering/nightWash";
import { fitBoard } from "./rendering/pixelFit";
import { BUILD_COMMIT } from "./buildStamp";
import { FrameClock, SIM_TICK_MS } from "./frameClock";
import { WAKE_BLOOM_TAIL_TICKS, WAKE_TAIL_FRAME_MS, catchUpRemaining, nextCatchUpChunk, wakeTerrarium } from "./slowWorld";
import { claimWins, openOwnerChannel, type OwnerChannel } from "./windowOwnership";
import {
  getSceneEnvironment,
  loadSceneEnvironmentId,
  saveSceneEnvironmentId,
  SCENE_ENVIRONMENTS,
  type SceneEnvironmentId
} from "./sceneEnvironments";

const WORLD_WIDTH = 220;
// How much an absence is worth, how it is paced, and where it stops all belong to
// `slowWorld.ts` — see `wakeTerrarium` and `nextCatchUpChunk`. Chunk size is not a free
// presentation choice: the bloom check happens between chunks, so it decides where the
// wake lands, and it used to be duplicated here and in the audit.
const AUTOSAVE_INTERVAL_MS = 30_000;
const WINDOW_OPEN_KEY = "cozy-pixel-sandbox:window:v1";
const WORLD_HEIGHT = 140;
const DEFAULT_SEED = 1107;

// Powders and liquids sprinkle like a real pour; solids and the eraser paint dense.
const PAINT_DENSITY: Partial<Record<MaterialId, number>> = {
  [MATERIAL.Empty]: 100,
  [MATERIAL.Wall]: 100,
  [MATERIAL.Stone]: 100,
  [MATERIAL.Wood]: 100,
  [MATERIAL.Ice]: 100,
  [MATERIAL.Moss]: 100,
  [MATERIAL.Wellspring]: 100
};

export function App() {
  const audio = useMemo(() => createAudioController(), []);
  const previewBadge = usePreviewBadge();
  const [deskRadioSource, setDeskRadioSource] = useState<DeskRadioSource | null>(() => loadDeskRadioSource());
  const [deskRadioInput, setDeskRadioInput] = useState("");
  const [deskRadioOpen, setDeskRadioOpen] = useState(false);
  const [deskRadioPlayback, setDeskRadioPlayback] = useState<DeskRadioPlaybackState>("idle");
  const [audioPrefs, setAudioPrefs] = useState<AudioPrefs>(() => loadAudioPrefs());
  const activeMood = getAudioMoodDef(audioPrefs.mood);
  const activeAudioProvider = getAudioProviderDef(audioPrefs.provider);
  const soundSourceLabel = audioPrefs.provider === "external" && deskRadioSource ? deskRadioSource.label : activeAudioProvider.label;
  const [engine, setEngine] = useState<SandboxEngine | null>(null);
  const [selected, setSelected] = useState<MaterialId>(MATERIAL.Sand);
  const [sceneEnvironment, setSceneEnvironment] = useState<SceneEnvironmentId>(() => loadSceneEnvironmentId());
  const activeSceneEnvironment = getSceneEnvironment(sceneEnvironment);
  const [brushSize, setBrushSize] = useState(4);
  const stacked = useStackedLayout();
  const [paused, setPaused] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  // One window tends the terrarium at a time. The newest surface (embed, tab, whatever)
  // claims it; everyone else pauses with a clear status. Two live engines diverging from
  // the same autosave was the "why does it look different over there" bug. The channel
  // and the arbitration rules live in `windowOwnership.ts`.
  const ownershipRef = useRef<OwnerChannel | null>(null);
  // Crowns already open when the player got back. The wake stops early only for a bloom it
  // can take credit for; without this, leaving while the garden was in flower cut the whole
  // catch-up on the first chunk.
  const crownsAtWakeRef = useRef<ReadonlySet<number>>(new Set());
  // Ownership gates WRITES, not just the tick loop. Pausing a losing window still left it
  // finishing its wake-up catch-up and still let its close handler save, so closing a
  // stale second copy could overwrite the scene the player had just been tending.
  // Defaults to true: a lone window owns the terrarium until told otherwise, or nothing
  // would ever save.
  const ownsTerrariumRef = useRef(true);
  // Whether the pause was imposed by a takeover rather than chosen by the player. Only a
  // takeover pause is lifted automatically when the other window releases the terrarium.
  const pausedByTakeoverRef = useRef(false);
  const [status, setStatus] = useState("warming tray");
  const [fps, setFps] = useState(0);
  const [fieldNote, setFieldNote] = useState<string | null>(null);
  const [newerBuildLive, setNewerBuildLive] = useState(false);
  const [windowOpen, setWindowOpen] = useState(() => localStorage.getItem(WINDOW_OPEN_KEY) !== "shut");
  const windowOpenRef = useRef(windowOpen);
  const sceneEnvironmentRef = useRef<SceneEnvironmentId | null>(null);
  const weatherRef = useRef<RoomWeather | null>(null);
  // A tab left open never re-requests anything, so it can run a build from hours ago while
  // the origin happily serves the current one. Measured against the deployment rather than
  // assumed: see the note at the top of buildWatch.ts. This asks, once the tab is looked at
  // again, and only ever offers -- reloading is the player's call, because a reload throws
  // away whatever the terrarium is in the middle of.
  useEffect(() => {
    const running = runningBundle(document.scripts);
    if (!running) return;
    const check = createBuildWatch(running, {
      fetchHtml: () => fetch("/", { cache: "no-store" }).then((r) => r.text()),
      now: () => Date.now(),
    });
    let cancelled = false;
    const run = () => {
      if (document.visibilityState !== "visible") return;
      void check().then((stale) => { if (stale && !cancelled) setNewerBuildLive(true); });
    };
    // Deliberately NOT checked on mount: the page has this instant been fetched, so it is
    // current by definition, and an eager check would spend the throttle window on a
    // question with a known answer -- leaving the first real "came back to this tab" moment
    // unable to ask.
    document.addEventListener("visibilitychange", run);
    window.addEventListener("focus", run);
    // Events alone are not enough, and this was found by testing against a REAL deploy
    // rather than by review: a tab that stays visible the whole time never fires
    // visibilitychange and may never fire focus -- which is exactly the "left it open on the
    // other monitor, watching it" case this whole thing exists for. The interval covers that;
    // the events just make the switch-back case answer faster. `check` is throttled, so the
    // two paths together still ask at most once per BUILD_CHECK_MIN_INTERVAL_MS.
    const timer = window.setInterval(run, BUILD_CHECK_MIN_INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", run);
      window.removeEventListener("focus", run);
    };
  }, []);

  const fieldNoteJournalRef = useRef<FieldNoteJournal | null>(null);
  const fieldNoteTimerRef = useRef(0);
  const fastForwardRef = useRef(0);
  const snapshotContextRef = useRef<SceneSnapshotContext | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const glowCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const motesCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const washCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const trayRef = useRef<HTMLDivElement | null>(null);
  const pointerDownRef = useRef(false);
  const lastPaintCellRef = useRef<{ x: number; y: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    let createdEngine: SandboxEngine | null = null;
    createEngine(WORLD_WIDTH, WORLD_HEIGHT, DEFAULT_SEED, assetUrl("sim/cozy_sandbox_sim.wasm")).then((created) => {
      if (!active) {
        created.dispose();
        return;
      }
      createdEngine = created;
      setEngine(created);
      // Resume the saved terrarium and wake it: `wakeTerrarium` takes the slow steps
      // the absence earned and hands back the ordinary catch-up still owed, which runs
      // chunked inside the render loop (fastForwardRef) so boot never blocks.
      weatherRef.current = new RoomWeather();
      const auto = loadAutoLocal(created);
      const restored = auto.loaded ? auto : loadLocal(created);
      if (restored.loaded) {
        applySnapshotMetadata(restored.metadata);
        const savedAtMs = restored.savedAt ? Date.parse(restored.savedAt) : Number.NaN;
        const secondsAway = Number.isFinite(savedAtMs) ? Math.floor((Date.now() - savedAtMs) / 1000) : 0;
        const woken = wakeTerrarium(created, secondsAway);
        crownsAtWakeRef.current = woken.crownsAtWake;
        if (woken.catchUpTicks >= 60) {
          fastForwardRef.current = woken.catchUpTicks;
          setStatus(
            woken.slowSteps > 0
              ? "your terrarium changed while you were away"
              : "your terrarium kept growing while you were away"
          );
        } else {
          setStatus("terrarium resumed");
        }
      } else {
        setStatus(created.source === "wasm" ? "wasm sim online" : "js fallback online");
      }
    });
    return () => {
      active = false;
      createdEngine?.dispose();
    };
  }, []);

  useEffect(() => {
    audio.applyPreferences(audioPrefs);
    saveAudioPrefs(audioPrefs);
  }, [audio, audioPrefs]);

  useEffect(() => {
    audio.setRoom(sceneEnvironment);
  }, [audio, sceneEnvironment]);

  useEffect(() => {
    audio.setDeskRadioOn(audioPrefs.provider === "external" && deskRadioPlayback === "ready");
  }, [audio, audioPrefs.provider, deskRadioPlayback]);

  useEffect(() => {
    if (audioPrefs.provider !== "external" || deskRadioSource) return;
    setAudioPrefs((current) => ({ ...current, provider: "native" }));
    audio.setAudioProvider("native");
    setDeskRadioPlayback("idle");
  }, [audio, audioPrefs.provider, deskRadioSource]);

  useEffect(() => {
    saveSceneEnvironmentId(sceneEnvironment);
  }, [sceneEnvironment]);

  useEffect(() => {
    return () => audio.dispose();
  }, [audio]);

  useEffect(() => {
    if (!engine) return;
    let frame = 0;
    let lastFpsAt = performance.now();
    // One tick a frame at most, so a device too slow for 20 a second slows down instead of falling further behind.
    const simClock = new FrameClock(SIM_TICK_MS, 1, lastFpsAt);
    const replayClock = new FrameClock(WAKE_TAIL_FRAME_MS, 2, lastFpsAt);
    let frames = 0;
    // Reused every tick: two fresh grid copies a tick was ~480 KB of garbage, 20 times a second.
    let reactionBefore: Uint8Array | undefined;
    let reactionAfter: Uint8Array | undefined;

    const loop = (time: number) => {
      if (fastForwardRef.current > 0 && ownsTerrariumRef.current) {
        // Catching up on time away. Chunked so even the JS fallback stays responsive,
        // and reaction cues are skipped — 4000 ticks of retroactive pops would be noise.
        // The final stretch keeps to a clock, at ~6x, so the wake-up is watched, not skipped.
        const watched = fastForwardRef.current <= WAKE_BLOOM_TAIL_TICKS;
        let chunk = 0;
        for (let turns = watched ? replayClock.due(time) : 1; turns > 0; turns--) {
          chunk += nextCatchUpChunk(fastForwardRef.current - chunk);
        }
        for (let i = 0; i < chunk; i++) engine.tick();
        // Stop the invisible fast-forward once the garden is actually in flower, leaving
        // only the on-screen tail. `slowWorld.ts` argues why; the short version is that an
        // absence should end on the rising action, and a full budget spends the whole bloom
        // where nobody can see it. Checked once per chunk, so at most ~16 reads per wake.
        fastForwardRef.current = catchUpRemaining(
          engine.getCellBytes(),
          fastForwardRef.current - chunk,
          engine.width(),
          crownsAtWakeRef.current
        );
      } else if (!paused && simClock.due(time)) {
        const listening = audio.canPlayReactionCues();
        if (listening) reactionBefore = engine.readCellBytes(reactionBefore);
        engine.tick();
        if (listening && reactionBefore) {
          reactionAfter = engine.readCellBytes(reactionAfter);
          audio.playReactionCues(detectReactionCues(reactionBefore, reactionAfter));
        }
        // Field notes sample on a slow cadence, never during catch-up: a retroactive
        // discovery is exactly the "wait, what was that?" confusion they exist to avoid.
        if (engine.tickCount() % SAMPLE_EVERY_TICKS === 0) {
          fieldNoteJournalRef.current ??= new FieldNoteJournal();
          const note = fieldNoteJournalRef.current.sample(engine.getCellBytes(), performance.now(), engine.width(), engine.height());
          if (note) {
            setFieldNote(note.text);
            window.clearTimeout(fieldNoteTimerRef.current);
            fieldNoteTimerRef.current = window.setTimeout(() => setFieldNote(null), NOTE_LINGER_MS);
          }
        }
        // Room weather: real cells through the same paint API as the brush. The drop is
        // also registered as "brushwork" with the journal, so tonight's sky can never
        // masquerade as a discovery the player made.
        if (windowOpenRef.current && sceneEnvironmentRef.current) {
          const drop = weatherRef.current?.drop(
            sceneEnvironmentRef.current,
            engine.tickCount(),
            engine.width(),
            engine.height(),
            () => engine.getCellBytes()
          );
          if (drop) {
            engine.paint(drop.x, drop.y, drop.radius, drop.material, drop.density);
            fieldNoteJournalRef.current?.notePaint(drop.material, performance.now());
          }
        }
      }
      const base = baseCanvasRef.current;
      const glow = glowCanvasRef.current;
      const motes = motesCanvasRef.current;
      if (base && glow && motes) renderSandbox(engine, { base, glow, motes, display: displayCanvasRef.current }, time);

      frames++;
      if (time - lastFpsAt > 500) {
        setFps(Math.round((frames * 1000) / (time - lastFpsAt)));
        frames = 0;
        lastFpsAt = time;
      }
      frame = requestAnimationFrame(loop);
    };

    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [audio, engine, paused]);

  // Every cell reaches the screen at one size: see rendering/pixelFit.ts. Refit whenever the
  // tray resizes or the pixel density changes (browser zoom, or a window moved to another screen).
  useEffect(() => {
    const tray = trayRef.current;
    const base = baseCanvasRef.current;
    const glow = glowCanvasRef.current;
    const display = displayCanvasRef.current;
    const wash = washCanvasRef.current;
    if (!engine || !tray || !base || !glow || !display || !wash) return;
    let densityQuery: MediaQueryList | null = null;
    const refit = () => {
      const dpr = window.devicePixelRatio || 1;
      const box = tray.getBoundingClientRect();
      const boxWidth = box.width - tray.clientLeft * 2;
      const boxHeight = box.height - tray.clientTop * 2;
      const fit = fitBoard(boxWidth, boxHeight, engine.width(), engine.height(), dpr);
      if (!fit) return;
      for (const canvas of [base, glow, display]) {
        Object.assign(canvas.style, { inset: "auto", left: `${fit.left}px`, top: `${fit.top}px`, width: `${fit.width}px`, height: `${fit.height}px` });
      }
      // The wash runs past the board on every side, so a snapped board's margin inside the frame
      // is the same sky, continuous with the sky behind the board. It is repainted only when a
      // frame needs more sky than it has.
      const cell = fit.width / engine.width();
      const need = washMarginFor(boxWidth, boxHeight, fit.left, fit.top, fit.width, fit.height, cell);
      if (!(Number(wash.dataset.margin) >= need)) paintWashCanvas(wash, engine.width(), engine.height(), need);
      const margin = Number(wash.dataset.margin);
      Object.assign(wash.style, {
        inset: "auto",
        left: `${fit.left - margin * cell}px`,
        top: `${fit.top - margin * cell}px`,
        width: `${(engine.width() + margin * 2) * cell}px`,
        height: `${(engine.height() + margin * 2) * cell}px`
      });
      const smooth = fit.mode === "smooth";
      display.hidden = !smooth;
      base.style.visibility = smooth ? "hidden" : "";
      if (smooth && (display.width !== engine.width() * fit.scale || display.height !== engine.height() * fit.scale)) {
        display.width = engine.width() * fit.scale;
        display.height = engine.height() * fit.scale;
      }
      tray.dataset.boardFit = fit.mode;
      densityQuery?.removeEventListener("change", refit);
      densityQuery = window.matchMedia(`(resolution: ${dpr}dppx)`);
      densityQuery.addEventListener("change", refit);
    };
    const observer = new ResizeObserver(refit);
    observer.observe(tray);
    refit();
    return () => {
      observer.disconnect();
      densityQuery?.removeEventListener("change", refit);
    };
  }, [engine]);

  const groupedMaterials = useMemo<Record<string, MaterialDef[]>>(
    () => ({
      basic: MATERIALS.filter((material) => material.group === "basic" && material.userSelectable !== false),
      life: MATERIALS.filter((material) => material.group === "life" && material.userSelectable !== false),
      heat: MATERIALS.filter((material) => material.group === "heat" && material.userSelectable !== false),
      cosmic: MATERIALS.filter((material) => material.group === "cosmic" && material.userSelectable !== false)
    }),
    []
  );

  const moodOptions = useMemo<SegmentOption<AudioMood>[]>(
    () =>
      AUDIO_MOODS.map((mood) => ({
        value: mood.id,
        label: mood.label,
        title: mood.title,
        testId: `audio-mood-${mood.id}`
      })),
    []
  );

  const providerOptions = useMemo<SegmentOption<AudioProvider>[]>(
    () =>
      AUDIO_PROVIDERS.map((provider) => ({
        value: provider.id,
        label: provider.label,
        title: provider.title,
        badge: provider.badge,
        testId: `audio-provider-${provider.id}`
      })),
    []
  );

  const selectedMaterial = useMemo(() => MATERIALS.find((material) => material.id === selected) ?? MATERIALS[0], [selected]);

  const sceneShellStyle = useMemo(
    () =>
      ({
        "--room-image": `url("${assetUrl(activeSceneEnvironment.image)}")`,
        "--room-image-position": activeSceneEnvironment.imagePosition,
        "--room-image-opacity": activeSceneEnvironment.imageOpacity,
        "--room-image-filter": activeSceneEnvironment.imageFilter,
        "--selected-material-color": selectedMaterial.color
      }) as React.CSSProperties,
    [activeSceneEnvironment, selectedMaterial.color]
  );

  const sceneOptions = useMemo<SegmentOption<SceneEnvironmentId>[]>(
    () =>
      SCENE_ENVIRONMENTS.map((scene) => ({
        value: scene.id,
        label: scene.label,
        title: scene.title,
        testId: `scene-environment-${scene.id}`
      })),
    []
  );

  const snapshotContext = useMemo<SceneSnapshotContext>(
    () => ({
      title: activeSceneEnvironment.title,
      room: sceneEnvironment,
      mood: audioPrefs.mood,
      audioProvider: audioPrefs.provider,
      deskRadio: deskRadioSource
    }),
    [activeSceneEnvironment.title, audioPrefs.mood, audioPrefs.provider, deskRadioSource, sceneEnvironment]
  );

  const paintAtPointer = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      if (!engine || !baseCanvasRef.current) return;
      const rect = baseCanvasRef.current.getBoundingClientRect();
      const x = Math.floor(((event.clientX - rect.left) / rect.width) * engine.width());
      const y = Math.floor(((event.clientY - rect.top) / rect.height) * engine.height());
      const density = PAINT_DENSITY[selected] ?? 55;
      // Interpolate between pointer events so fast strokes paint continuous lines.
      const last = lastPaintCellRef.current;
      if (last) {
        const steps = Math.max(Math.abs(x - last.x), Math.abs(y - last.y), 1);
        for (let step = 1; step <= steps; step++) {
          engine.paint(
            Math.round(last.x + ((x - last.x) * step) / steps),
            Math.round(last.y + ((y - last.y) * step) / steps),
            brushSize,
            selected,
            density
          );
        }
      } else {
        engine.paint(x, y, brushSize, selected, density);
      }
      lastPaintCellRef.current = { x, y };
      if (paused) setPaused(false);
      claimOwnership();
      fieldNoteJournalRef.current?.notePaint(selected, performance.now());
      audio.playPaintCue(selected);
    },
    [audio, brushSize, engine, paused, selected]
  );

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    pointerDownRef.current = true;
    lastPaintCellRef.current = null;
    event.currentTarget.setPointerCapture(event.pointerId);
    paintAtPointer(event);
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!pointerDownRef.current) return;
    paintAtPointer(event);
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    pointerDownRef.current = false;
    lastPaintCellRef.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
  }

  function handleSelectMaterial(material: MaterialDef) {
    setSelected(material.id);
    // Teach the material's behavior in the status line, so touch and keyboard
    // players (who never see the hover tooltip) learn how each one plays.
    setStatus(`${material.label}: ${material.description}`);
  }

  function applySnapshotMetadata(metadata: SceneSnapshotMetadata | null) {
    if (!metadata) return;
    const deskRadio = metadata.musicProvider === "external" ? (metadata.deskRadio ?? null) : null;
    const audioProvider: AudioProvider = metadata.musicProvider === "external" ? "external" : "native";
    if (deskRadio) {
      setDeskRadioSource(deskRadio);
      setDeskRadioOpen(true);
      setDeskRadioPlayback("loading");
      saveDeskRadioSource(deskRadio);
    } else {
      setDeskRadioPlayback("idle");
      setDeskRadioOpen(false);
      saveDeskRadioSource(null);
    }
    setSceneEnvironment(metadata.room);
    setAudioPrefs((current) => ({ ...current, mood: metadata.mood, provider: audioProvider }));
    audio.setMoodAndRoom(metadata.mood, metadata.room);
    audio.setAudioProvider(audioProvider);
  }

  function handleClear() {
    if (!engine) return;
    engine.clear();
    weatherRef.current?.restart();
    setStatus("tray cleared");
  }

  useEffect(() => {
    snapshotContextRef.current = snapshotContext;
  }, [snapshotContext]);

  useEffect(() => {
    windowOpenRef.current = windowOpen;
    localStorage.setItem(WINDOW_OPEN_KEY, windowOpen ? "open" : "shut");
  }, [windowOpen]);

  useEffect(() => {
    sceneEnvironmentRef.current = sceneEnvironment;
  }, [sceneEnvironment]);

  useEffect(() => {
    const channel = openOwnerChannel((message) => {
      if (message.type === "release") {
        // The window that held it has gone. Take the terrarium back rather than sitting
        // demoted forever, showing a status about a window that no longer exists and
        // refusing to save. Re-claiming broadcasts, so if several windows react at once
        // the claim order settles it and exactly one ends up holding it.
        if (ownsTerrariumRef.current) return;
        // Read this BEFORE claiming: claimOwnership clears the flag, so checking it
        // afterwards always saw false and left the window paused with the terrarium.
        const resumeAfterTakeover = pausedByTakeoverRef.current;
        claimOwnership();
        if (resumeAfterTakeover) setPaused(false);
        return;
      }
      // A claim only wins if it outranks ours. Demoting on ANY claim looks right until
      // two windows start together, each hears the other, and nobody owns the terrarium
      // or saves it.
      if (!claimWins(message, { id: channel.id, at: channel.claimedAt() })) return;
      // Standing up means stopping any catch-up still in flight AND giving up the right
      // to write the save, not merely stopping the clock.
      ownsTerrariumRef.current = false;
      pausedByTakeoverRef.current = true;
      setPaused(true);
      setStatus("another window is tending this terrarium — press play to take over");
    });
    ownershipRef.current = channel;
    channel.claim();
    // Announce departure so the window left behind can pick the terrarium back up.
    // pagehide covers tab closes, which is where this actually matters.
    const announceRelease = () => {
      if (ownsTerrariumRef.current) channel.release();
    };
    window.addEventListener("pagehide", announceRelease);
    return () => {
      window.removeEventListener("pagehide", announceRelease);
      announceRelease();
      channel.close();
      ownershipRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    if (!engine) return;
    // Autosave makes "grow while you were away" real: without it only players who
    // pressed Save ever had a scene to come back to. pagehide catches tab closes.
    // ?cozyNoAutosave=1 is a QA hook: the pagehide save records "last seen" so
    // faithfully that a test can never stage an old timestamp without it.
    if (new URLSearchParams(window.location.search).has("cozyNoAutosave")) return;
    // Only the window tending the terrarium may write it. Two windows run live engines
    // against the same storage key, so any write from the other one is how "my scene
    // looks different over there" happens — and on close it is worse than a diff, it is
    // the stale copy landing last. The visibility check stays on top of ownership: a
    // background tab that still holds the claim has nothing new worth saving either.
    const save = () => {
      if (!ownsTerrariumRef.current) return;
      saveAutoLocal(engine, snapshotContextRef.current ?? undefined);
    };
    const interval = window.setInterval(() => {
      if (!document.hidden) save();
    }, AUTOSAVE_INTERVAL_MS);
    // pagehide is what records "last seen" for the away-time growth, so the owner must
    // still save on close even though it is about to become hidden.
    window.addEventListener("pagehide", save);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("pagehide", save);
    };
  }, [engine]);

  function claimOwnership() {
    // Only say something when this is an actual take-back. claimOwnership also runs on
    // every paint stroke, and announcing ownership there would stamp over the material
    // description the tray is showing.
    const takingBack = !ownsTerrariumRef.current;
    ownsTerrariumRef.current = true;
    pausedByTakeoverRef.current = false;
    ownershipRef.current?.claim();
    // Without this the instruction that got you here — "press play to take over" — stays
    // on screen after you have taken over, reading as though nothing happened.
    if (takingBack) setStatus("this window is tending the terrarium now");
  }

  async function handleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        // Inside the embed iframe this fills the whole screen (allow="fullscreen" is
        // already on the iframe), which makes opening a second copy in a new tab
        // unnecessary — and a second copy is a second, diverging terrarium.
        await document.documentElement.requestFullscreen();
      }
    } catch {
      setStatus("fullscreen unavailable");
    }
  }

  function handleSave() {
    if (!engine) return;
    const saved = saveLocal(engine, snapshotContext);
    setStatus(saved ? "saved in browser" : "browser save failed");
  }

  function handleLoad() {
    if (!engine) return;
    const result = loadLocal(engine);
    if (result.loaded) {
      applySnapshotMetadata(result.metadata);
      fieldNoteJournalRef.current?.rebaseline();
      forgetLandings();
    }
    setStatus(result.loaded ? "browser save loaded" : "no browser save yet");
  }

  function handleExport() {
    if (!engine) return;
    downloadSnapshot(engine, snapshotContext);
    setStatus("scene JSON exported");
  }

  async function handleImport(event: ChangeEvent<HTMLInputElement>) {
    if (!engine || !event.target.files?.[0]) return;
    const snapshot = await readSnapshotFile(event.target.files[0]);
    const result = snapshot ? applySnapshot(engine, snapshot) : { loaded: false, metadata: null };
    if (result.loaded) {
      applySnapshotMetadata(result.metadata);
      fieldNoteJournalRef.current?.rebaseline();
      forgetLandings();
    }
    setStatus(result.loaded ? "scene JSON imported" : "invalid scene file");
    event.target.value = "";
  }

  async function handlePostcard() {
    if (!engine || !baseCanvasRef.current || !glowCanvasRef.current || !washCanvasRef.current) return;
    await exportPostcard(engine, { base: baseCanvasRef.current, glow: glowCanvasRef.current, wash: washCanvasRef.current }, {
      sceneTitle: activeSceneEnvironment.title,
      moodTitle: activeMood.title,
      soundSource: soundSourceLabel
    });
    setStatus("postcard PNG exported");
  }

  async function handleClip() {
    if (!engine || !baseCanvasRef.current || !glowCanvasRef.current || !washCanvasRef.current) return;
    setStatus("recording clip");
    const exported = await exportClip(engine, { base: baseCanvasRef.current, glow: glowCanvasRef.current, wash: washCanvasRef.current }, {
      sceneTitle: activeSceneEnvironment.title,
      moodTitle: activeMood.title,
      soundSource: soundSourceLabel
    });
    setStatus(exported ? "clip WebM exported" : "clip unavailable");
  }

  async function handleToggleSound() {
    if (audioPrefs.enabled) {
      const nextPrefs = { ...audioPrefs, enabled: false };
      setAudioPrefs(nextPrefs);
      audio.setEnabled(false);
      setStatus(`${activeMood.title} resting`);
      return;
    }

    const nextPrefs = { ...audioPrefs, enabled: true, muted: false };
    const ready = await audio.init(nextPrefs, sceneEnvironment);
    if (!ready) {
      setStatus("audio unavailable");
      return;
    }
    setAudioPrefs(nextPrefs);
    setStatus(getAudioMoodDef(nextPrefs.mood).status);
  }

  function handleMuteAudio() {
    const muted = !audioPrefs.muted;
    setAudioPrefs((current) => ({ ...current, muted }));
    audio.setMuted(muted);
    setStatus(muted ? "audio muted" : "audio unmuted");
  }

  function handleAudioVolume(channel: AudioChannel, value: number) {
    setAudioPrefs((current) => ({
      ...current,
      volumes: {
        ...current.volumes,
        [channel]: value
      }
    }));
    audio.setVolume(channel, value);
  }

  function handleAudioMood(mood: AudioMood) {
    const moodDef = getAudioMoodDef(mood);
    setAudioPrefs((current) => ({ ...current, mood }));
    audio.setMood(mood);
    setStatus(audioPrefs.enabled ? moodDef.status : `${moodDef.title} ready`);
  }

  function handleAudioProvider(provider: AudioProvider) {
    const providerDef = getAudioProviderDef(provider);
    if (provider === "external" && !deskRadioSource) {
      setStatus("desk radio needs a YouTube link");
      setDeskRadioOpen(true);
      return;
    }
    if (provider === "external") setDeskRadioPlayback("loading");
    else {
      setDeskRadioOpen(false);
      setDeskRadioPlayback("idle");
    }
    setAudioPrefs((current) => ({ ...current, provider }));
    audio.setAudioProvider(provider);
    setStatus(providerDef.status);
  }

  function handleDeskRadioTune() {
    const source = parseDeskRadioUrl(deskRadioInput);
    if (!source) {
      setStatus("invalid YouTube link");
      return;
    }
    setDeskRadioSource(source);
    setDeskRadioOpen(true);
    setDeskRadioPlayback("loading");
    setAudioPrefs((current) => ({ ...current, provider: "external" }));
    audio.setAudioProvider("external");
    setStatus("checking desk radio");
  }

  function handleDeskRadioClear() {
    setDeskRadioSource(null);
    setDeskRadioInput("");
    setDeskRadioOpen(false);
    setDeskRadioPlayback("idle");
    saveDeskRadioSource(null);
    setAudioPrefs((current) => ({ ...current, provider: "native" }));
    audio.setAudioProvider("native");
    setStatus("native ambience selected");
  }

  function handleDeskRadioReady(source: DeskRadioSource) {
    setDeskRadioPlayback("ready");
    setDeskRadioInput("");
    saveDeskRadioSource(source);
    setStatus("desk radio ready");
  }

  function handleDeskRadioBlocked(code: number) {
    setDeskRadioPlayback("blocked");
    saveDeskRadioSource(null);
    setAudioPrefs((current) => (current.provider === "external" ? { ...current, provider: "native" } : current));
    audio.setAudioProvider("native");
    setStatus(code === 101 || code === 150 ? "YouTube blocked embed; native ambience restored" : "YouTube player unavailable; native ambience restored");
  }

  function handleSceneEnvironment(id: SceneEnvironmentId) {
    const scene = getSceneEnvironment(id);
    setSceneEnvironment(id);
    setAudioPrefs((current) => ({ ...current, mood: scene.mood }));
    audio.setMoodAndRoom(scene.mood, id);
    setStatus(scene.status);
  }

  const brushControl = (
    <label className="brush-control">
      <span>
        <Brush size={16} /> Brush
      </span>
      <input
        type="range"
        min={1}
        max={12}
        value={brushSize}
        onChange={(event) => setBrushSize(Number(event.target.value))}
      />
      <output>{brushSize}</output>
    </label>
  );

  return (
    <main className={`app-shell ${activeSceneEnvironment.className}`} style={sceneShellStyle} data-cozy-commit={BUILD_COMMIT}>
      <canvas ref={motesCanvasRef} className="motes-canvas" aria-hidden="true" />
      {previewBadge && (
        <div className="preview-build-badge" data-testid="preview-build-badge">
          {previewBadge}
        </div>
      )}
      <section className="workspace" aria-label="Cozy pixel sandbox">
        <MaterialPanel groupedMaterials={groupedMaterials} selected={selected} onSelect={handleSelectMaterial}>
          {stacked && brushControl}
        </MaterialPanel>

        <section className="sandbox-stage">
          <div
            ref={trayRef}
            className="tray"
            data-testid="sandbox-tray"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <canvas ref={washCanvasRef} className="sandbox-canvas wash-canvas" aria-hidden="true" />
            <canvas ref={baseCanvasRef} className="sandbox-canvas base-canvas" />
            <canvas ref={displayCanvasRef} className="sandbox-canvas display-canvas" aria-hidden="true" hidden />
            <canvas ref={glowCanvasRef} className="sandbox-canvas glow-canvas" />
            <div className="glass-sheen" aria-hidden="true" />
          </div>
          <div className="status-bar">
            <span data-testid="status-message" role="status" aria-live="polite">{status}</span>
            <span className="field-note" data-testid="field-note" aria-live="polite">
              {fieldNote ?? ""}
            </span>
            <span className="status-meta">
              {newerBuildLive && (
                <button
                  type="button"
                  className="status-refresh"
                  data-testid="newer-build"
                  onClick={() => window.location.reload()}
                  title="This tab has been open since before the last update. Reloading fetches it."
                >
                  a newer terrarium is ready
                </button>
              )}
              {paused && <span className="status-paused">paused</span>}
              {engine?.source ?? "loading"} - {fps} fps
            </span>
          </div>
        </section>

        <aside className="control-panel" aria-label="Controls">
          <div className="control-row">
            <button
              type="button"
              className="icon-button"
              title={paused ? "Play" : "Pause"}
              aria-label={paused ? "Play simulation" : "Pause simulation"}
              data-testid="pause-toggle"
              onClick={() => {
                setPaused((value) => {
                  if (value) claimOwnership();
                  return !value;
                });
              }}
            >
              {paused ? <Play size={18} /> : <Pause size={18} />}
            </button>
            {document.fullscreenEnabled && (
              <button
                type="button"
                title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
                aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
                data-testid="fullscreen-toggle"
                onClick={handleFullscreen}
              >
                {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
              </button>
            )}
            <button type="button" className="icon-button" title="Clear" aria-label="Clear tray" data-testid="clear-scene" onClick={handleClear}>
              <RotateCcw size={18} />
            </button>
            <button
              type="button"
              className="icon-button"
              title="Use eraser"
              aria-label="Use eraser"
              onClick={() => {
                setSelected(MATERIAL.Empty);
                setStatus("Eraser ready");
              }}
            >
              <Eraser size={18} />
            </button>
          </div>

          {!stacked && brushControl}

          <div className="control-stack">
            <div className="environment-control">
              <span>Room</span>
              <SegmentedControl
                ariaLabel="Room backdrop"
                value={sceneEnvironment}
                options={sceneOptions}
                className="scene-environment-control"
                onChange={handleSceneEnvironment}
              />
              <button
                type="button"
                className="window-toggle"
                data-testid="window-toggle"
                title="With the window open, the room's weather drifts into the tray as real material"
                aria-pressed={windowOpen}
                onClick={() => setWindowOpen((open) => !open)}
              >
                {windowOpen ? "window: open" : "window: shut"}
              </button>
            </div>
            <button type="button" title="Save in this browser" data-testid="save-scene" onClick={handleSave}>
              <Save size={16} /> Save
            </button>
            <button type="button" title="Load browser save" data-testid="load-scene" onClick={handleLoad}>
              <FolderOpen size={16} /> Load
            </button>
            <SharePanel
              sceneTitle={activeSceneEnvironment.title}
              moodTitle={activeMood.title}
              soundSource={soundSourceLabel}
              onExportClip={handleClip}
              onExportPostcard={handlePostcard}
              onExportScene={handleExport}
              onImportScene={() => fileInputRef.current?.click()}
            />
          </div>

          <AudioPanel
            activeMoodTitle={activeMood.title}
            audioPrefs={audioPrefs}
            deskRadioInput={deskRadioInput}
            deskRadioOpen={deskRadioOpen}
            deskRadioPlayback={deskRadioPlayback}
            deskRadioSource={deskRadioSource}
            moodOptions={moodOptions}
            providerOptions={providerOptions}
            onAudioMood={handleAudioMood}
            onAudioVolume={handleAudioVolume}
            onDeskRadioBlocked={handleDeskRadioBlocked}
            onDeskRadioClear={handleDeskRadioClear}
            onDeskRadioInputChange={setDeskRadioInput}
            onDeskRadioReady={handleDeskRadioReady}
            onDeskRadioTune={handleDeskRadioTune}
            onAudioProvider={handleAudioProvider}
            onMuteAudio={handleMuteAudio}
            onToggleSound={handleToggleSound}
          />
          <input ref={fileInputRef} type="file" accept="application/json" data-testid="scene-file-input" hidden onChange={handleImport} />
        </aside>
      </section>
    </main>
  );
}

function usePreviewBadge() {
  const [badge, setBadge] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const enabled = ["fresh", "visualQa", "chromeQa", "firefoxQa"].some((key) => params.has(key));
    if (!enabled) return;

    const label = params.get("fresh") ?? params.get("visualQa") ?? params.get("chromeQa") ?? params.get("firefoxQa") ?? "preview";
    const assetName = (value: string | undefined) => (value ? value.split("/").pop() : "missing");
    const script = assetName(Array.from(document.scripts, (item) => item.src).find((src) => src.includes("/assets/index-")));
    const style = assetName(
      Array.from(document.styleSheets, (sheet) => sheet.href ?? "").find((href) => href.includes("/assets/index-"))
    );
    setBadge(`${label} | js ${script} | css ${style}`);
  }, []);

  return badge;
}
