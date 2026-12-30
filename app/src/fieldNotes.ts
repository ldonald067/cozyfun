import { CELL_FLAG, CELL_STRIDE, MATERIAL } from "./materials";

// Mystical field notes: one-line observations that appear the FIRST time the player's
// terrarium produces something, written as if the desk's occupant noticed it too.
//
// The design here answers a specific failure. An earlier attempt at "discovery" fell
// flat for two reasons: things happened too fast to see, and with several reactions
// going at once the player could not tell WHICH one the message meant. So:
//
//   - Only generated outcomes qualify — kinds a brush cannot paint. A note can never
//     be about something the player just did themselves. (The two paintable
//     exceptions, moonwater and stone, are guarded by a recently-painted check.)
//   - One note at a time, and it lingers: the app holds each note on screen for
//     NOTE_LINGER_MS in its own line, never overwritten by functional status text.
//   - A hard cooldown between notes. If steam, embers and smoke all appear in the
//     same chaotic minute, ONE note fires; the others stay unwitnessed and surface
//     the next time their moment comes around, in a calmer scene. Discoveries are
//     deliberately spread across sessions rather than spent in the first minute.
//   - Each note fires once EVER (localStorage ledger). Seeing it is the discovery.
//
// Detection is count-based, not diff-based: a cheap pass every SAMPLE_EVERY_TICKS
// comparing per-kind counts against the previous sample. Count deltas survive any
// sim speed, which per-tick diffing would not, and cost nothing while idle.

export type FieldNote = {
  id: string;
  text: string;
};

type NoteRule = FieldNote & {
  kind: number;
  // The moment only counts with its cause on the board, so the note lands while the
  // player can still see what made it. Empty means the outcome alone is proof enough.
  requires?: readonly number[];
  // Minimum simultaneous cells before the moment is legible at play zoom.
  atLeast?: number;
  // A moment that is a STATE rather than a new kind, so no count rises and the detector
  // above cannot see it. Used for exactly one thing, and reluctantly: re-teaching a
  // wellspring changes a cell's remembered material, which is invisible to a per-kind
  // census. Measured, that interaction is TWO gestures and about six seconds -- ice beside
  // the spring, then the new material on top -- and it is still the least discoverable rule
  // in the game, because nothing in play suggests trying it. This is the one note that
  // teaches rather than observes.
  when?: (cells: Uint8Array, width: number, height: number) => boolean;
  // A count of cells in a STATE rather than of a kind, fed through the same rising-count test
  // as `kind`: the first sample of a session is a baseline, so a restored scene that already
  // holds the state does not announce it. Used where the moment is the state appearing.
  census?: (cells: Uint8Array) => number;
};

// Stone and wall carrying frost. Ice only frosts masonry that holds water, so this is the
// moment a player who wetted a rock and set ice against it sees the cold take hold.
function frostedMasonry(cells: Uint8Array): number {
  let n = 0;
  for (let offset = 0; offset < cells.length; offset += CELL_STRIDE) {
    const kind = cells[offset];
    if (kind !== MATERIAL.Stone && kind !== MATERIAL.Wall) continue;
    if ((cells[offset + 6] | (cells[offset + 7] << 8)) & CELL_FLAG.Frozen) n++;
  }
  return n;
}

// A wellspring with ice against it: the sim stills it and reopens its drinking branch, so
// this is the exact moment the player can re-teach it. Matches the sim's own test -- a
// cardinal Ice neighbour -- rather than approximating it.
function aSpringIsListening(cells: Uint8Array, width: number, height: number): boolean {
  const kindAt = (x: number, y: number) =>
    x < 0 || y < 0 || x >= width || y >= height ? -1 : cells[(y * width + x) * CELL_STRIDE];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (kindAt(x, y) !== MATERIAL.Wellspring) continue;
      if (kindAt(x - 1, y) === MATERIAL.Ice || kindAt(x + 1, y) === MATERIAL.Ice
        || kindAt(x, y - 1) === MATERIAL.Ice || kindAt(x, y + 1) === MATERIAL.Ice) return true;
    }
  }
  return false;
}

// Ordered by wonder: when one sample window produces several first-times, the
// earliest entry in this list wins and the rest wait for their own moment.
export const NOTE_RULES: readonly NoteRule[] = [
  { id: "flower.opens", kind: MATERIAL.Flower, atLeast: 4,
    text: "a bloom has opened — the garden kept its promise" },
  { id: "stem.climbs", kind: MATERIAL.Stem,
    text: "something green is climbing toward the dark" },
  { id: "glass.forms", kind: MATERIAL.Glass, requires: [MATERIAL.Lava, MATERIAL.Fire],
    text: "the heat pressed the sand into glass" },
  { id: "moonwater.charges", kind: MATERIAL.Moonwater, requires: [MATERIAL.Stardust],
    text: "the dust has taught the water to shine" },
  // Deliberately NOT brush-guarded, which is a departure from the rule above it and worth
  // naming. The guard exists so a note is never about the player's own brushwork, and the
  // player did paint this ice. But the note is about what the SPRING did in response, the
  // moment is unambiguous (one block, visibly changed), and guarding it would suppress
  // exactly the teachable instant it exists for.
  { id: "wellspring.listens", kind: MATERIAL.Wellspring, when: aSpringIsListening,
    text: "the cold has hushed the spring — it will drink whatever you offer it next" },
  { id: "stone.born", kind: MATERIAL.Stone, requires: [MATERIAL.Lava],
    text: "the lava grows a skin of new stone" },
  // A dry rock beside ice stays bare, so this is a two-material discovery nothing in the tray
  // mentions. The note rewards finding it and names the cause — the water, not the ice alone.
  { id: "ice.stresses", kind: MATERIAL.Stone, census: frostedMasonry, atLeast: 4,
    text: "the cold found the water hiding in the stone" },
  { id: "ember.glows", kind: MATERIAL.Ember,
    text: "the wood keeps its warmth as embers" },
  { id: "pollen.drifts", kind: MATERIAL.Pollen,
    text: "the blooms are dusting the air" },
  { id: "spark.flies", kind: MATERIAL.Spark,
    text: "fire, briefly, learns to fly" },
  // Heat must be on the board: moving water throws a faint mist of its own (ROADMAP Phase
  // 20), and without this the first mist off a pour or a spring would spend this once-ever
  // note on a scene with no fire in it — telling the player something that did not happen.
  { id: "steam.rises", kind: MATERIAL.Steam, requires: [MATERIAL.Fire, MATERIAL.Lava],
    text: "fire and water argue in whispers of steam" },
  { id: "smoke.rises", kind: MATERIAL.Smoke,
    text: "the wood breathes out its years" },
];

// Paintable kinds guarded by the brush check: a rise in these only counts as a
// discovery when the player has not painted that material in the last few seconds.
const BRUSH_GUARDED = new Set<number>([MATERIAL.Moonwater, MATERIAL.Stone]);
const BRUSH_GUARD_MS = 5_000;

export const SAMPLE_EVERY_TICKS = 30;
export const NOTE_COOLDOWN_MS = 45_000;
export const NOTE_LINGER_MS = 8_000;

const LEDGER_KEY = "cozy-pixel-sandbox:fieldnotes:v1";

function loadLedger(): Set<string> {
  try {
    const raw = localStorage.getItem(LEDGER_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : []);
  } catch {
    return new Set();
  }
}

export class FieldNoteJournal {
  private witnessed = loadLedger();
  private lastCounts: Map<number, number> | null = null;
  private lastCensus = new Map<string, number>();
  // Negative infinity, not 0: performance.now() is small early in a session, and a
  // zero sentinel silently put every fresh page inside the cooldown for its first
  // 45 seconds — which is exactly when a new player's first discovery happens.
  private lastNoteAt = Number.NEGATIVE_INFINITY;
  private lastPaintAt = new Map<number, number>();

  /** Everything witnessed so far — the seed for a future journal panel. */
  observed(): readonly string[] {
    return [...this.witnessed];
  }

  notePaint(material: number, now: number) {
    this.lastPaintAt.set(material, now);
  }

  /**
   * The scene was replaced wholesale (a load or an import), so the next sample is a baseline
   * again, exactly like the first sample of a session. Without this, whatever the loaded
   * scene already holds reads as a rise against the scene it replaced, and a once-ever note
   * is spent on something the player did not just discover. The witnessed ledger is kept.
   */
  rebaseline() {
    this.lastCounts = null;
    this.lastCensus = new Map();
  }

  /**
   * Feed one snapshot of cell bytes; returns a note the first time a legible moment
   * appears, or null. Callers own the cadence (every SAMPLE_EVERY_TICKS) and must
   * not sample during catch-up fast-forward — retroactive discoveries are exactly
   * the "it already happened, what was it?" confusion this module exists to avoid.
   */
  sample(cells: Uint8Array, now: number, width: number, height: number): FieldNote | null {
    const counts = new Map<number, number>();
    for (let offset = 0; offset < cells.length; offset += CELL_STRIDE) {
      const kind = cells[offset];
      if (kind !== MATERIAL.Empty) counts.set(kind, (counts.get(kind) ?? 0) + 1);
    }
    const census = new Map<string, number>();
    for (const rule of NOTE_RULES) {
      if (rule.census && !this.witnessed.has(rule.id)) census.set(rule.id, rule.census(cells));
    }
    const previous = this.lastCounts;
    const previousCensus = this.lastCensus;
    this.lastCounts = counts;
    this.lastCensus = census;
    // The first sample of a session is baseline only: a restored scene full of glass
    // must not "discover" glass the player made last week.
    if (!previous) return null;
    if (now - this.lastNoteAt < NOTE_COOLDOWN_MS) return null;

    for (const rule of NOTE_RULES) {
      if (this.witnessed.has(rule.id)) continue;
      if (rule.when) {
        if (!rule.when(cells, width, height)) continue;
      } else {
      const have = rule.census ? census.get(rule.id) ?? 0 : counts.get(rule.kind) ?? 0;
      const had = rule.census ? previousCensus.get(rule.id) ?? 0 : previous.get(rule.kind) ?? 0;
      if (have <= had || have < (rule.atLeast ?? 1)) continue;
      if (rule.requires && !rule.requires.some((kind) => (counts.get(kind) ?? 0) > 0)) continue;
      // A census counts a state no brush can paint, so the brush guard has nothing to guard.
      if (!rule.census && BRUSH_GUARDED.has(rule.kind) && now - (this.lastPaintAt.get(rule.kind) ?? -Infinity) < BRUSH_GUARD_MS) continue;
      }

      this.witnessed.add(rule.id);
      this.lastNoteAt = now;
      try {
        localStorage.setItem(LEDGER_KEY, JSON.stringify([...this.witnessed]));
      } catch {
        // Storage may be unavailable; the note still shows, it just may repeat one day.
      }
      return { id: rule.id, text: rule.text };
    }
    return null;
  }
}
