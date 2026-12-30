import { CELL_FLAG, CELL_FLAG_MASK, CELL_STRIDE, MATERIAL, MOONWATER_INK, FLOWER_HUSK, ICE_CRACKED, ICE_SPLINTER, MUSHROOM_BASE, MUSHROOM_FRUIT, POLLEN_HUSK, POLLEN_LIFTED, POLLEN_PETAL, SAND_THROWN, SEED_FLYING, AIRBORNE, BIG_SPLASH, LAVA_LUMP, WELLSPRING_TAUGHT } from "./materials";

export type SandboxEngine = {
  source: "wasm" | "js";
  width(): number;
  height(): number;
  tickCount(): number;
  tick(): void;
  /** One step of the between-sessions slow world. Never called during play. */
  slowStep(): void;
  clear(): void;
  paint(x: number, y: number, radius: number, material: number, density?: number): void;
  getCellBytes(): Uint8Array;
  /** getCellBytes into `target` when it is the right size, so a per-tick reader allocates nothing. */
  readCellBytes(target?: Uint8Array): Uint8Array;
  loadCellBytes(bytes: Uint8Array): boolean;
  dispose(): void;
};

type WasmModule = {
  memory: WebAssembly.Memory;
  universe_new(width: number, height: number, seed: number): number;
  universe_free(ptr: number): void;
  universe_width(ptr: number): number;
  universe_height(ptr: number): number;
  universe_tick_count(ptr: number): number;
  universe_tick(ptr: number): void;
  universe_slow_step(ptr: number): void;
  universe_clear(ptr: number): void;
  universe_paint(ptr: number, x: number, y: number, radius: number, material: number, density: number): void;
  universe_cells_ptr(ptr: number): number;
  universe_cells_byte_len(ptr: number): number;
  universe_load_cells(ptr: number, dataPtr: number, dataLen: number): number;
  alloc(len: number): number;
  dealloc(ptr: number, len: number): void;
};

// wasmUrl is passed in rather than derived here: this module is compiled to CommonJS by the
// parity harness, where `import.meta.env.BASE_URL` is a compile error, so the app layer
// resolves the deploy base and hands the URL down. It is required on purpose — defaulting it
// to the domain root would fail OPEN under a subpath deploy, and this particular failure is
// invisible: a 404 here does not throw, it quietly drops the sandbox to the JS engine.
export async function createEngine(
  width: number,
  height: number,
  seed: number,
  wasmUrl: string
): Promise<SandboxEngine> {
  const wasm = await loadRawWasm(wasmUrl);
  if (wasm) {
    return new WasmSandboxEngine(wasm, width, height, seed);
  }
  return new JsSandboxEngine(width, height, seed);
}

export function createFallbackEngine(width: number, height: number, seed: number): SandboxEngine {
  return new JsSandboxEngine(width, height, seed);
}

async function loadRawWasm(wasmUrl: string): Promise<WasmModule | null> {
  try {
    const response = await fetch(wasmUrl);
    if (!response.ok) return null;
    const { instance } = await WebAssembly.instantiateStreaming(response, {});
    return instance.exports as unknown as WasmModule;
  } catch {
    return null;
  }
}

class WasmSandboxEngine implements SandboxEngine {
  readonly source = "wasm" as const;
  private ptr: number;

  constructor(private readonly wasm: WasmModule, width: number, height: number, seed: number) {
    this.ptr = wasm.universe_new(width, height, seed);
  }

  width() {
    return this.wasm.universe_width(this.ptr);
  }

  height() {
    return this.wasm.universe_height(this.ptr);
  }

  tickCount() {
    return this.wasm.universe_tick_count(this.ptr);
  }

  tick() {
    this.wasm.universe_tick(this.ptr);
  }

  slowStep() {
    this.wasm.universe_slow_step(this.ptr);
  }

  clear() {
    this.wasm.universe_clear(this.ptr);
  }

  paint(x: number, y: number, radius: number, material: number, density = 100) {
    this.wasm.universe_paint(this.ptr, x, y, radius, material, density);
  }

  getCellBytes() {
    const ptr = this.wasm.universe_cells_ptr(this.ptr);
    const len = this.wasm.universe_cells_byte_len(this.ptr);
    return new Uint8Array(this.wasm.memory.buffer, ptr, len).slice();
  }

  readCellBytes(target?: Uint8Array) {
    const ptr = this.wasm.universe_cells_ptr(this.ptr);
    const len = this.wasm.universe_cells_byte_len(this.ptr);
    const view = new Uint8Array(this.wasm.memory.buffer, ptr, len);
    if (target?.byteLength !== len) return view.slice();
    target.set(view);
    return target;
  }

  loadCellBytes(bytes: Uint8Array) {
    const ptr = this.wasm.alloc(bytes.byteLength);
    new Uint8Array(this.wasm.memory.buffer, ptr, bytes.byteLength).set(bytes);
    const loaded = this.wasm.universe_load_cells(this.ptr, ptr, bytes.byteLength) === 1;
    this.wasm.dealloc(ptr, bytes.byteLength);
    return loaded;
  }

  dispose() {
    if (this.ptr === 0) return;
    this.wasm.universe_free(this.ptr);
    this.ptr = 0;
  }
}

class JsSandboxEngine implements SandboxEngine {
  readonly source = "js" as const;
  private readonly cells: Uint8Array;
  private ticks = 0;
  private rng: number;
  // Splashes under way. A saved board does not keep them: what is in the air then just comes down.
  private splashes: Splash[] = [];
  private springsFull = false;

  constructor(
    private readonly w: number,
    private readonly h: number,
    seed: number
  ) {
    this.cells = new Uint8Array(w * h * CELL_STRIDE);
    this.rng = seed || 1;
  }

  width() {
    return this.w;
  }

  height() {
    return this.h;
  }

  tickCount() {
    return this.ticks;
  }

  clear() {
    this.cells.fill(0);
    this.ticks = 0;
    this.splashes = [];
  }

  paint(x: number, y: number, radius: number, material: number, density = 100) {
    const r = Math.max(1, radius | 0);
    const clamped = Math.min(100, Math.max(1, density | 0));
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r) continue;
        const px = x + dx;
        const py = y + dy;
        if (!this.inBounds(px, py)) continue;
        if (clamped < 100 && this.rand() % 100 >= clamped) continue;
        const kind = Math.min(material, MATERIAL.Spark);
        // The eraser leaves a bare cell, as Universe::paint does: it used to stamp a variant on
        // the empty cell, which no rule reads but a save and the parity harness both see.
        this.writeCell(this.index(px, py), kind, kind === MATERIAL.Empty ? 0 : this.variant(px, py, kind), startEnergy(kind), 0);
      }
    }
  }

  tick() {
    this.ticks++;
    // Match the Rust sim's per-tick RNG perturbation so identical seeds stay in lockstep.
    this.rng = (this.rng + 0x9e3779b9) | 0;
    const old = this.cells.slice();
    let poured = 0;
    for (let i = 0; i < old.length; i += CELL_STRIDE) if (waterLike(old[i]) && readU16(old, i + 6) & FLAG_SPRING_WATER) poured++;
    this.springsFull = poured > SPRINGS_HOLD;
    const next = this.cells.slice();
    this.ageAndDecay(next);
    this.react(old, next);

    for (let y = this.h - 1; y >= 0; y--) {
      const xs = this.ticks % 2 === 0 ? range(0, this.w) : range(this.w - 1, -1);
      for (const x of xs) {
        const idx = this.index(x, y);
        const kind = old[idx];
        const cell = old.slice(idx, idx + CELL_STRIDE);
        if (kind === MATERIAL.Sand) this.sand(idx, x, y, cell, old, next);
        if (kind === MATERIAL.Ice && readU16(cell, 6) & ICE_SPLINTER) this.skateSplinter(idx, x, y, cell, old, next);
        if (kind === MATERIAL.Soil) this.soil(idx, x, y, cell, old, next);
        if (kind === MATERIAL.Stone) this.stone(idx, x, y, cell, old, next);
        if (kind === MATERIAL.Water || kind === MATERIAL.Moonwater) this.liquid(idx, x, y, cell, old, next);
        if (kind === MATERIAL.Oil) this.oil(idx, x, y, cell, old, next);
        if (kind === MATERIAL.Lava) this.lava(idx, x, y, cell, old, next);
        if (kind === MATERIAL.Stardust) this.stardust(idx, x, y, cell, old, next);
        if (kind === MATERIAL.Pollen) this.pollen(idx, x, y, cell, old, next);
        if (kind === MATERIAL.Meteor) this.meteor(idx, x, y, cell, old, next);
        if (kind === MATERIAL.Rocket && readU16(cell, 4) === 0) this.powder(idx, x, y, cell, old, next);
      }
    }

    for (let y = 0; y < this.h; y++) {
      const xs = this.ticks % 2 === 0 ? range(this.w - 1, -1) : range(0, this.w);
      for (const x of xs) {
        const idx = this.index(x, y);
        const kind = old[idx];
        const cell = old.slice(idx, idx + CELL_STRIDE);
        if (kind === MATERIAL.Smoke || kind === MATERIAL.Steam) this.gas(idx, x, y, cell, old, next);
        if (kind === MATERIAL.Fire) this.fire(idx, x, y, cell, old, next);
        if (kind === MATERIAL.Rocket && readU16(cell, 4) > 0) this.rocket(idx, x, y, cell, old, next);
        if (kind === MATERIAL.Spark) this.spark(idx, x, y, cell, old, next);
        if (kind === MATERIAL.Seed) this.seed(idx, x, y, cell, old, next);
        if (kind === MATERIAL.Stem) this.stem(idx, x, y, cell, old, next);
        if (kind === MATERIAL.Flower) this.flower(idx, x, y, cell, old, next);
        if (kind === MATERIAL.Moss) this.moss(idx, x, y, cell, old, next);
        if (kind === MATERIAL.Fungus) this.fungus(x, y, old, next);
      }
    }

    this.throwSplash(next);
    this.sinkInk(next);
    this.shareHeat(next);
    this.cells.set(next);
  }

  // Mirrors Universe::strike_pond: a rock strikes a pond, or a pool of lava, at column x, at or near row y.
  private strikePond(x: number, near: number, lava: boolean, next: Uint8Array) {
    const y = this.pondTop(x, near, lava, next);
    if (y < 0 || this.isSplashing(x, y) || this.pondTop(x - 2, y, lava, next) < 0 || this.pondTop(x + 2, y, lava, next) < 0) return;
    let rocks = 0;
    for (let cy = y - 34; cy <= y; cy += 1) {
      for (let cx = x - 12; cx <= x + 12; cx += 1) if (this.kindOrWall(cx, cy, next) === MATERIAL.Meteor) rocks += 1;
    }
    let sprung = false;
    for (let idx = 0; idx < next.length; idx += CELL_STRIDE) if (next[idx] === MATERIAL.Wellspring) sprung = true;
    const reach = [-1, 1].map((way) => this.poolReach(x, y, way, lava, next));
    const splash: Splash = { x, y, beat: 0, lava, size: 0, reach, big: rocks >= SPLASH_SHOWER, dug: 0, sprung, waiting: [] };
    if (lava) {
      this.fillLava(splash, next);
    } else {
      for (let sheet = 0; sheet < SPRAY_RING; sheet += 1) {
        for (let row = 0; row < sheetTall(sheet, splash.big); row += 1) {
          for (const way of [1, -1]) {
            const spray = newSpray(sheet, row, splash.big, way);
            const from = x + spray.foot;
            if ((spray.foot !== 0 || way === 1) && holds(splash, from, y) && this.pondTop(from, y, lava, next) >= 0) splash.waiting.push(spray);
          }
        }
      }
      splash.waiting.sort((a, b) => b.up - a.up);
    }
    this.splashes.push(splash);
  }

  // Mirrors Universe::pool_reach: how many columns the pool a rock struck goes on to one side, up to a wall.
  private poolReach(x: number, y: number, way: number, lava: boolean, next: Uint8Array) {
    const top = y - POOL_OVER;
    const solid = (cx: number, cy: number) => !this.inBounds(cx, cy) || !givesWay(next, this.index(cx, cy), lava);
    const wet = (cx: number) => {
      let rows = 0;
      for (let row = 0; row < POOL_ROWS; row += 1) if (!solid(cx, top + row) && !this.isOpen(cx, top + row, next)) rows |= 1 << row;
      return rows;
    };
    const fill = (from: number, rows: number) => {
      let pool = from;
      for (;;) {
        const more = (pool | (pool << 1) | (pool >> 1)) & rows;
        if (more === pool) return pool;
        pool = more;
      }
    };
    const row = this.stillAt(x, y + 1, lava, next) ? y : y - 1;
    let pool = fill(1 << POOL_OVER, wet(x));
    let reach = 0;
    let gap = 0;
    let wall = 0;
    for (let off = 1; off < SPLASH_CALMS; off += 1) {
      const cx = x + way * off;
      const here = wet(cx);
      const ours = fill(pool & here, here);
      if (ours === 0) {
        gap += 1;
        if (here !== 0 || (solid(cx, row) && solid(cx, row + 1))) wall += 1;
        if (wall > 1 || gap >= POOL_GAP) break;
        continue;
      }
      pool = ours;
      gap = 0;
      wall = 0;
      const at = this.pondTop(cx, y, lava, next);
      if (at >= 0 && (ours >> (at - top)) & 1) reach = off;
    }
    return reach;
  }

  // Mirrors Universe::fill_lava: as big a splash as a pool of lava is deep, and has lava for.
  private fillLava(splash: Splash, next: Uint8Array) {
    splash.size = Math.min(this.lavaDeep(splash.x, splash.y, next), splash.big ? LAVA_SHOWER : LAVA_ROCK);
    for (;;) {
      splash.big = splash.size === LAVA_SHOWER;
      const goes = moltenGroups(splash.size)
        .map((group) => group.map((spray) => fit(splash, spray)))
        .filter(([spray]) => holds(splash, splash.x + spray.root, splash.y) && this.pondTop(splash.x + spray.root, splash.y, true, next) >= 0);
      let left = this.lavaToThrow(splash, next);
      if (splash.size > 1 && goes.filter(([spray]) => isLump(spray)).reduce((sum, group) => sum + group.length, 0) > left) {
        splash.size -= 1;
        continue;
      }
      for (const group of goes) {
        if (isLump(group[0])) {
          if (group.length > left) continue;
          left -= group.length;
        }
        splash.waiting.push(...group);
      }
      return;
    }
  }

  // Mirrors Universe::lava_to_throw: how much lava a splash can still dig, leaving the bed covered.
  private lavaToThrow(splash: Splash, next: Uint8Array) {
    const wide = bowlOf(splash)[0];
    let can = 0;
    for (let off = Math.max(-wide, -splash.reach[0]); off <= Math.min(wide, splash.reach[1]); off += 1) can += Math.max(0, this.lavaDeep(splash.x + off, splash.y, next) - (splash.size > 1 ? 1 : 0));
    return can;
  }

  // Mirrors Universe::lava_deep: how deep the lava lies in a column, as far down as a splash digs.
  private lavaDeep(x: number, y: number, next: Uint8Array) {
    const top = this.pondTop(x, y, true, next);
    let deep = 0;
    while (top >= 0 && deep < LAVA_DUG && this.stillAt(x, top + deep, true, next)) deep += 1;
    return deep;
  }

  private isSplashing(x: number, y: number) {
    return this.splashes.some((s) => {
      const shared = s.big || s.lava ? SPLASH_SHARED_BIG : SPLASH_SHARED;
      return s.beat < SPLASH_FRESH && Math.abs(s.x - x) <= shared && Math.abs(s.y - y) <= shared;
    });
  }

  private isCalmed(x: number) {
    return this.splashes.some((splash) => !splash.lava && !splash.sprung && Math.abs(splash.x - x) <= SPLASH_CALMS);
  }

  // Mirrors Universe::is_lone: whether a stone has no more than one other beside it.
  private isLone(idx: number, next: Uint8Array) {
    const x = (idx / CELL_STRIDE) % this.w;
    return this.neighbors(x, Math.floor(idx / CELL_STRIDE / this.w)).filter((nidx) => next[nidx] === MATERIAL.Stone).length < 2;
  }

  // Mirrors Universe::is_heaving: whether column x is part of a pool of lava a rock has just struck.
  private isHeaving(x: number) {
    return this.splashes.some((splash) => splash.lava && Math.abs(splash.x - x) <= SPLASH_CALMS);
  }

  // Mirrors Universe::pond_top: the row of a pond's surface in a column, if it is two deep there, or -1.
  private pondTop(x: number, near: number, lava: boolean, cells: Uint8Array) {
    for (let y = near - 5; y <= near + 6; y += 1) if (this.stillAt(x, y, lava, cells)) return lava || this.stillAt(x, y + 1, lava, cells) ? y : -1;
    return -1;
  }

  private stillWaterAt(x: number, y: number, cells: Uint8Array) {
    return this.stillAt(x, y, false, cells);
  }

  // Lava, or else water, that is not in the air.
  private stillAt(x: number, y: number, lava: boolean, cells: Uint8Array) {
    return this.inBounds(x, y) && isStill(cells, this.index(x, y), lava);
  }

  private isOpen(x: number, y: number, cells: Uint8Array) {
    const kind = this.kindOrWall(x, y, cells);
    return kind === MATERIAL.Empty || isGas(kind);
  }

  private lowestOpen(x: number, y: number, cells: Uint8Array) {
    let row = y;
    while (row > 0 && !this.isOpen(x, row, cells)) row -= 1;
    while (row < y + 6 && this.isOpen(x, row + 1, cells)) row += 1;
    return row;
  }

  private swapCells(a: number, b: number, next: Uint8Array) {
    if (a === b) return;
    const held = next.slice(a, a + CELL_STRIDE);
    next.copyWithin(a, b, b + CELL_STRIDE);
    next.set(held, b);
  }

  // Mirrors Universe::throw_splash: all a splash has in the air moves on, and what is due goes up.
  private throwSplash(next: Uint8Array) {
    if (!this.splashes.length) return;
    const falling: number[] = [];
    const rising: number[] = [];
    const ring: number[] = [];
    this.flyLava(next);
    for (let idx = 0; idx < next.length; idx += CELL_STRIDE) {
      if (!waterLike(next[idx]) || !isAirborne(next, idx)) continue;
      const age = readU16(next, idx + 2);
      if (age >= SPRAY_RING * SPRAY_ROWS * SPRAY_TICKS) {
        ring.push(idx);
        continue;
      }
      const spray = sprayOf(next, idx);
      const t = age % SPRAY_TICKS;
      (sprayUp(spray, t) < sprayUp(spray, t - 1) ? falling : rising).push(idx);
    }
    for (const idx of falling.reverse()) this.flySpray(idx, next);
    for (const idx of rising) this.flySpray(idx, next);
    const order = (idx: number) => {
      const x = (idx / CELL_STRIDE) % this.w;
      return { idx, row: Math.floor(readU16(next, idx + 2) / SPRAY_TICKS), x: readU16(next, idx + 6) & CELL_FLAG.DriftEast ? -x : x };
    };
    for (const { idx } of ring.map(order).sort((a, b) => a.row - b.row || a.x - b.x)) this.runRing(idx, next);
    // Dust that fell in the hole floats up again, or it fades into a gap under the surface, but not in the tick it
    // is made. See throw_splash.
    const row = this.w * CELL_STRIDE;
    for (let idx = row; idx < next.length; idx += CELL_STRIDE) {
      if (readU16(next, idx + 2) === 0 || !(isMote(next[idx]) || isPebble(next, idx))) continue;
      const x = (idx / CELL_STRIDE) % this.w;
      const lone = isMote(next[idx]) || this.isLone(idx, next);
      if ((isMote(next[idx]) && isStill(next, idx - row, false) && this.isCalmed(x)) || (lone && isStill(next, idx - row, true) && this.isHeaving(x))) this.swapCells(idx, idx - row, next);
    }
    // Then the pond finds its level, an eighth of it a tick. See throw_splash.
    const level = this.splashes.filter((s) => !s.lava && !s.sprung && s.beat >= SPLASH_LEVELS);
    if (level.length) {
      for (let idx = 0; idx < next.length; idx += CELL_STRIDE) {
        const x = (idx / CELL_STRIDE) % this.w;
        const y = Math.floor(idx / CELL_STRIDE / this.w);
        if (this.stillWaterAt(x, y, next) && this.isOpen(x, y - 1, next) && level.some((s) => Math.abs(s.x - x) <= SPLASH_CALMS && (x + s.beat) % 8 === 0)) this.findLevel(idx, next);
      }
    }
    for (const splash of this.splashes) {
      this.raiseSplash(splash, next);
      splash.beat += 1;
    }
    this.splashes = this.splashes.filter((splash) => splash.beat < SPLASH_LASTS);
  }

  // Mirrors Universe::raise_splash: what is due to go up this tick leaves the pond.
  private raiseSplash(splash: Splash, next: Uint8Array) {
    const { x, y, beat, lava, big } = splash;
    const base = AIRBORNE | (big ? BIG_SPLASH : 0);
    let dug = lava ? splash.dug : beat * 11;
    const row = beat - RING_LATE;
    if (!lava && row >= 0 && row < RING_LASTS.length) {
      for (let off = 0; off < RING_SHAPE.length; off += 1) {
        for (const way of [1, -1]) {
          if (row >= RING_SHAPE[off] + (big ? 1 : 0)) continue;
          const cx = x + way * (off + (big ? 8 : 5));
          const cy = this.lowestOpen(cx, y, next);
          dug += 1;
          if (holds(splash, cx, y) && waterLike(this.kindOrWall(cx, cy + 1, next))) {
            const mark = (SPRAY_RING * SPRAY_ROWS + row) * SPRAY_TICKS + row;
            this.liftSplash(splash, dug, cx, cy, mark, base | (way > 0 ? CELL_FLAG.DriftEast : 0), next);
          }
        }
      }
    }
    const waiting: Spray[] = [];
    // The crown and the strings leave enough for the blobs still to come.
    let spare = lava ? this.lavaToThrow(splash, next) - splash.waiting.filter(isLump).length : 0;
    for (const spray of splash.waiting) {
      const t = beat - spray.late;
      if (t >= 1 && spray.up <= 2 * spray.fall * t) continue; // It would be coming down by now.
      const up = sprayUp(spray, t);
      const cx = x + spray.foot + sprayOut(spray, t);
      const mark = spray.mark + t;
      const flags = base | (spray.way > 0 ? CELL_FLAG.DriftEast : 0);
      const due = lava && isLump(spray);
      // The crown lets go of its blobs: where it is in a blob's place, that much of it is the blob.
      const there = due && t >= 1 && up >= 1 && this.inBounds(cx, y - up) ? this.index(cx, y - up) : -1;
      if (there >= 0 && next[there] === MATERIAL.Lava && isAirborne(next, there) && !isLump(sprayOf(next, there))) {
        writeU16(next, there + 2, mark);
        writeU16(next, there + 6, (readU16(next, there + 6) & ~(BIG_SPLASH | CELL_FLAG.DriftEast)) | flags);
        continue;
      }
      // Another cell of the lava can be there already. It steers itself, so it goes up beside it. See raise_splash.
      const at = (lava ? SPRAY_BESIDE : [[0, 0]]).map(([dx, dy]) => [cx + dx, y - up + dy]).find(([nx, ny]) => this.isOpen(nx, ny, next));
      if (t < 1 || up < 1 || !at || (lava && !due && spare <= 0)) {
        waiting.push(spray);
        continue;
      }
      if (!this.isClear(x + (lava ? spray.root : spray.foot), y, at[0], at[1], lava, next)) continue;
      if (!due) spare -= 1;
      dug += 1;
      if (!this.liftSplash(splash, dug, at[0], at[1], mark, flags, next)) waiting.push(spray);
    }
    splash.waiting = waiting;
    splash.dug = dug;
  }

  // Mirrors Universe::is_clear: whether nothing solid stands between two cells.
  private isClear(x: number, y: number, toX: number, toY: number, lava: boolean, next: Uint8Array) {
    const dx = toX - x;
    const dy = toY - y;
    const steps = Math.max(Math.abs(dx), Math.abs(dy));
    for (let step = 1; step <= steps; step += 1) {
      const nx = x + Math.floor((2 * dx * step + steps) / (2 * steps));
      const ny = y + Math.floor((2 * dy * step + steps) / (2 * steps));
      if (!this.inBounds(nx, ny) || !givesWay(next, this.index(nx, ny), lava)) return false;
    }
    return true;
  }

  // Mirrors Universe::lift_splash: one cell of water or lava out of the bowl round a strike, up into the air.
  private liftSplash(splash: Splash, dug: number, toX: number, toY: number, mark: number, flags: number, next: Uint8Array) {
    if (!this.isOpen(toX, toY, next)) return false;
    const { x, y, lava, size } = splash;
    const bowl = bowlOf(splash);
    for (let tries = 0; tries < (lava ? 24 : 12); tries += 1) {
      const cx = x + bowlColumn(bowl, dug + tries);
      if (!holds(splash, cx, y)) continue;
      for (let cy = y - 2; cy < y + (lava ? 11 : 8); cy += 1) {
        if (this.stillAt(cx, cy, lava, next) && ((lava && size === 1) || this.stillAt(cx, cy + 1, lava, next))) {
          const to = this.index(toX, toY);
          this.swapCells(this.index(cx, cy), to, next);
          writeU16(next, to + 2, mark);
          writeU16(next, to + 6, (readU16(next, to + 6) & ~BIG_SPLASH) | flags);
          return true;
        }
        if (!this.inBounds(cx, cy) || !givesWay(next, this.index(cx, cy), lava)) break;
      }
    }
    return false;
  }

  // Mirrors Universe::fly_spray: one cell of a splash on its way up or down.
  private flySpray(idx: number, next: Uint8Array) {
    const x = (idx / CELL_STRIDE) % this.w;
    const y = Math.floor(idx / CELL_STRIDE / this.w);
    const t = readU16(next, idx + 2) % SPRAY_TICKS;
    const spray = sprayOf(next, idx);
    const dx = sprayOut(spray, t) - sprayOut(spray, t - 1);
    const dy = sprayUp(spray, t - 1) - sprayUp(spray, t);
    const steps = Math.max(Math.abs(dx), Math.abs(dy));
    let to = idx;
    let lands = t >= SPRAY_TICKS - 2;
    for (let step = 1; step <= steps; step += 1) {
      const nx = x + Math.floor((2 * dx * step + steps) / (2 * steps));
      const ny = y + Math.floor((2 * dy * step + steps) / (2 * steps));
      const at = this.inBounds(nx, ny) ? this.index(nx, ny) : -1;
      if (this.isOpen(nx, ny, next)) to = at;
      else if (at < 0 || !(isAirborne(next, at) || next[at] === MATERIAL.Meteor || (liesLoose(next, at) && (dy < 0 || !isPebble(next, at))))) {
        lands = true;
        break;
      }
    }
    this.swapCells(idx, to, next);
    if (lands) this.landWater(to, next);
  }

  // Mirrors Universe::fly_lava: all the lava in the air is lifted off the board, moved and set down again.
  private flyLava(next: Uint8Array) {
    const lifted: { idx: number; cell: Uint8Array }[] = [];
    for (let idx = next.length - CELL_STRIDE; idx >= 0; idx -= CELL_STRIDE) {
      if (next[idx] === MATERIAL.Lava && isAirborne(next, idx)) lifted.push({ idx, cell: next.slice(idx, idx + CELL_STRIDE) });
    }
    for (const { idx } of lifted) next.fill(0, idx, idx + CELL_STRIDE);
    for (const { idx, cell } of lifted) {
      const x = (idx / CELL_STRIDE) % this.w;
      const y = Math.floor(idx / CELL_STRIDE / this.w);
      const t = readU16(cell, 2) % SPRAY_TICKS;
      const spray = sprayOf(cell, 0);
      let from: { splash: Splash; dx: number; dy: number } | null = null;
      for (const splash of this.splashes) {
        if (!splash.lava || splash.beat !== t + spray.late) continue;
        const flies = fit(splash, spray);
        const dx = splash.x + flies.foot + sprayOut(flies, t) - x;
        if (!from || Math.abs(dx) < Math.abs(from.dx)) from = { splash, dx, dy: splash.y - sprayUp(flies, t) - y };
      }
      const { dx, dy } = from ?? { dx: 0, dy: 0 };
      const steps = Math.max(Math.abs(dx), Math.abs(dy));
      let to = this.hasRoom(x, y, idx, next) ? idx : -1;
      let lands = !from || t >= SPRAY_TICKS - 2;
      for (let step = 1; step <= steps; step += 1) {
        const nx = x + Math.floor((2 * dx * step + steps) / (2 * steps));
        const ny = y + Math.floor((2 * dy * step + steps) / (2 * steps));
        const at = this.inBounds(nx, ny) ? this.index(nx, ny) : -1;
        if (this.hasRoom(nx, ny, idx, next)) to = at;
        else if (at < 0 || !(isAirborne(next, at) || next[at] === MATERIAL.Meteor || (liesLoose(next, at) && (dy < 0 || !isPebble(next, at))))) {
          lands = true;
          break;
        }
      }
      // Another cell of the splash can be there already, and where it was: the nearest place they left. See fly_lava.
      if (to < 0) {
        const far = (at: number) => Math.abs(((at / CELL_STRIDE) % this.w) - x) + Math.abs(Math.floor(at / CELL_STRIDE / this.w) - y);
        for (const left of lifted) if (next[left.idx] === MATERIAL.Empty && (to < 0 || far(left.idx) < far(to))) to = left.idx;
        if (to < 0) to = idx;
      }
      if (isMote(next[to]) || isGas(next[to])) next.copyWithin(idx, to, to + CELL_STRIDE);
      next.set(cell, to);
      if (lands) this.landLava(to, from?.splash ?? null, next);
    }
  }

  // Mirrors Universe::has_room: whether thrown lava can be set down in a cell.
  private hasRoom(x: number, y: number, from: number, next: Uint8Array) {
    const kind = this.kindOrWall(x, y, next);
    const swallows = kind === MATERIAL.Empty || kind === MATERIAL.Fire || kind === MATERIAL.Spark;
    return swallows || ((isMote(kind) || isGas(kind)) && next[from] === MATERIAL.Empty);
  }

  // Mirrors Universe::land_lava: in the pool it is lava again, and anywhere else a skin of rock closes over it.
  private landLava(idx: number, from: Splash | null, next: Uint8Array) {
    const x = (idx / CELL_STRIDE) % this.w;
    const top = Math.floor(idx / CELL_STRIDE / this.w);
    let y = top;
    for (let row = top + 1; ; row += 1) {
      const at = this.inBounds(x, row) ? this.index(x, row) : -1;
      if (this.isOpen(x, row, next)) y = row;
      else if (at < 0 || isStill(next, at, true) || !(liesLoose(next, at) || isAirborne(next, at) || next[at] === MATERIAL.Meteor)) break;
    }
    const to = this.index(x, y);
    this.swapCells(idx, to, next);
    const under = this.inBounds(x, y + 1) ? this.index(x, y + 1) : -1;
    const rubble = under >= 0 && (liesLoose(next, under) || next[under] === MATERIAL.Lava) ? LAVA_HEAP : 0;
    const pool = from && holds(from, x, y + 1 + rubble) ? from : null;
    if (!pool && !this.stillAt(x, y + 1, true, next)) {
      writeCellBytes(next, to, MATERIAL.Stone, next[to + 1], 0, 0, CELL_FLAG.Scorched);
      return;
    }
    const place = Math.floor(readU16(next, to + 2) / SPRAY_TICKS);
    writeU16(next, to + 2, 0);
    const flags = readU16(next, to + 6) & ~(AIRBORNE | BIG_SPLASH | CELL_FLAG.DriftEast);
    // The head of a blob, not its string.
    const blob = LAVA_BLOBS[Math.floor(place / SPRAY_ROWS) - LAVA_CROWN];
    writeU16(next, to + 6, flags | (blob && lumpCell(blob[3], place % SPRAY_ROWS) ? LAVA_LUMP : 0));
    if (!pool) return;
    // It heaps up only so high: then it goes to the nearest column with room, or the lowest.
    const above = (cx: number, cy: number) => pool.y - heap(pool, cx) - cy;
    const best = { over: Math.max(0, above(x, y)), at: to };
    for (let off = 1; off < pool.reach[0] + pool.reach[1] + 1; off += 1) {
      for (const cx of [x + off, x - off]) {
        const cy = this.lowestOpen(cx, pool.y, next);
        if (best.over > 0 && holds(pool, cx, pool.y) && this.isOpen(cx, cy, next) && above(cx, cy) < best.over) {
          best.over = above(cx, cy);
          best.at = this.index(cx, cy);
        }
      }
    }
    this.swapCells(to, best.at, next);
  }

  // Mirrors Universe::run_ring: one cell of the ring, running out over the pond to the bank.
  private runRing(idx: number, next: Uint8Array) {
    const x = (idx / CELL_STRIDE) % this.w;
    const y = Math.floor(idx / CELL_STRIDE / this.w);
    const age = readU16(next, idx + 2);
    const t = age % SPRAY_TICKS;
    const row = Math.min(RING_LASTS.length - 1, Math.max(0, Math.floor(age / SPRAY_TICKS) - SPRAY_RING * SPRAY_ROWS));
    const nx = x + (readU16(next, idx + 6) & CELL_FLAG.DriftEast ? 1 : -1) * (t % 3 === 0 ? 1 : 2);
    const ny = this.lowestOpen(nx, y, next);
    const afloat = this.isOpen(nx, ny, next) && y - ny <= 3 && waterLike(this.kindOrWall(nx, ny + 1, next));
    const to = afloat ? this.index(nx, ny) : idx;
    this.swapCells(idx, to, next);
    if (!afloat || t > RING_LASTS[row]) this.landWater(to, next);
  }

  // Mirrors Universe::land_water: thrown water is down.
  private landWater(idx: number, next: Uint8Array) {
    writeU16(next, idx + 2, 0);
    writeU16(next, idx + 6, readU16(next, idx + 6) & ~(AIRBORNE | BIG_SPLASH | CELL_FLAG.DriftEast));
    this.findLevel(idx, next);
  }

  // Mirrors Universe::find_level: water lying on a pond goes to the nearest dip in the surface below it.
  private findLevel(idx: number, next: Uint8Array) {
    const x = (idx / CELL_STRIDE) % this.w;
    const y = Math.floor(idx / CELL_STRIDE / this.w);
    if (!this.stillWaterAt(x, y + 1, next)) return;
    let water = y;
    while (water < y + 9 && this.kindOrWall(x, water, next) === MATERIAL.Moonwater) water += 1;
    if (water === y + 9 || this.kindOrWall(x, water, next) !== MATERIAL.Water || isAirborne(next, this.index(x, water))) water = y;
    const shut = [0, 0];
    for (let off = 1; off < this.w && (shut[0] < 2 || shut[1] < 2); off += 1) {
      for (let side = 0; side < 2; side += 1) {
        const cx = side ? x - off : x + off;
        if (shut[side] > 1) continue;
        if (!this.isOpen(cx, y + 1, next)) {
          shut[side] = waterLike(this.kindOrWall(cx, y + 1, next)) ? 0 : shut[side] + 1;
          continue;
        }
        shut[side] = 0;
        const cy = this.lowestOpen(cx, y + 1, next);
        if (!this.isOpen(cx, cy + 1, next)) {
          this.swapCells(idx, this.index(x, water), next);
          this.swapCells(idx, this.index(cx, cy), next);
          return;
        }
      }
    }
  }

  private inkFor(x: number, variant: number, energy: number) {
    const wisp = x % INK_APART === ((Math.floor(x / INK_APART) + Math.floor(this.ticks / 64)) * 2) % INK_APART;
    return Math.min(energy, wisp ? INK_WISP - INK_VARIES * (variant & 7) : INK_FILM);
  }

  // Violet sinks through a pond in wisps, like ink dropped in water. See sink_ink.
  private sinkInk(next: Uint8Array) {
    const inked: number[] = [];
    for (let idx = 0; idx < next.length; idx += CELL_STRIDE) if (inkIn(next, idx) > 0 && !isAirborne(next, idx)) inked.push(idx);
    for (const idx of inked) {
      const ink = inkIn(next, idx);
      const x = (idx / CELL_STRIDE) % this.w;
      const y = Math.floor(idx / CELL_STRIDE / this.w);
      const sinking = ink > INK_POOLS;
      let dx = 0;
      let dy = 1;
      if (sinking) {
        if (!this.chance(INK_SINKS)) continue;
        if (this.chance(INK_BENDS)) {
          dx = (Math.floor(ink / INK_CURL) + Math.floor(x / 40)) % 2 === 0 ? 1 : -1;
          dy = this.chance(INK_DRIFTS_LEVEL) ? 0 : 1;
        }
      } else {
        if (!this.chance(INK_SPREADS)) continue;
        const way = this.chance(2) ? 1 : -1;
        const level = this.chance(2);
        dx = level ? way : 0;
        dy = level ? 0 : way;
      }
      const to = this.inBounds(x + dx, y + dy) ? this.index(x + dx, y + dy) : -1;
      if (to >= 0 && isAirborne(next, to)) continue; // Water in the air takes no ink until it is down.
      if (next[to] === MATERIAL.Water) {
        const passed = sinking ? ink - 1 - INK_TRAIL : Math.floor((ink - 1) / 2);
        writeCellBytes(next, to, MATERIAL.Moonwater, next[to + 1], MOONWATER_CHARGED + passed, 0, CELL_FLAG.Cosmic | MOONWATER_INK | (readU16(next, to + 6) & FLAG_SPRING_WATER));
        writeU16(next, idx + 4, readU16(next, idx + 4) - passed - 1);
      } else if (next[to] === MATERIAL.Moonwater) {
        const held = inkIn(next, to);
        const passed = !sinking ? Math.floor(Math.max(0, ink - held) / 2) : held <= INK_POOLS ? Math.min(ink - INK_TRAIL, INK_HOLDS - held) : 0;
        if (passed > 0) {
          writeU16(next, to + 4, MOONWATER_CHARGED + held + passed);
          writeU16(next, to + 6, readU16(next, to + 6) | MOONWATER_INK);
          writeU16(next, idx + 4, readU16(next, idx + 4) - passed);
        }
      } else if (sinking && this.chance(INK_STOPS)) {
        writeU16(next, idx + 4, MOONWATER_CHARGED + INK_POOLS);
      }
    }
  }

  // Heat spreads through water as the tick's last step, from its final energies. See share_heat.
  private shareHeat(next: Uint8Array) {
    const energy = new Uint16Array(this.w * this.h);
    for (let c = 0; c < energy.length; c++) energy[c] = readU16(next, c * CELL_STRIDE + 4);
    for (let c = 0; c < energy.length; c++) {
      if (next[c * CELL_STRIDE] !== MATERIAL.Water) continue;
      const x = c % this.w;
      const y = Math.floor(c / this.w);
      let flow = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if ((!dx && !dy) || !this.inBounds(x + dx, y + dy)) continue;
          const n = (y + dy) * this.w + x + dx;
          if (next[n * CELL_STRIDE] === MATERIAL.Water) flow += Math.trunc((energy[n] - energy[c]) / HEAT_SHARE);
        }
      }
      if (flow) writeU16(next, c * CELL_STRIDE + 4, Math.max(0, Math.min(255, energy[c] + flow)));
    }
  }

  /**
   * One step of the slow world — the changes a terrarium makes while nobody is
   * watching. Mirrors `Universe::slow_step` in `sim/src/lib.rs`, which carries the
   * design rationale; the ORDER of the `chance()` rolls here has to match it cell
   * for cell or the two engines desynchronise permanently.
   */
  slowStep() {
    const old = this.cells.slice();
    const next = this.cells.slice();

    for (let cellIndex = 0; cellIndex < this.w * this.h; cellIndex++) {
      const idx = cellIndex * CELL_STRIDE;
      const kind = old[idx];
      const flags = readU16(old, idx + 6);

      // The hearth goes back to the ground: cold char that is not under water
      // crumbles into soil.
      if (kind === MATERIAL.Ember) {
        if (
          readU16(old, idx + 4) < COLD_CHAR_ENERGY &&
          !(flags & CELL_FLAG.Wet) &&
          this.chance(SLOW_CHAR_SETTLES)
        ) {
          writeCellBytes(next, idx, MATERIAL.Soil, old[idx + 1], 0, 0, 0);
        }
        continue;
      }

      // Sediment turns to rock: sand under its own deposit at the bottom of standing
      // water compacts into bedded sandstone. See the sim for why the test is the
      // deposit's position under the water rather than the sand's own wet flag — water
      // does not soak down through a bed, so a wetness test was either dead or wrong.
      if (kind === MATERIAL.Sand) {
        if (this.underStandingWater(cellIndex, old) && this.chance(SLOW_SAND_COMPACTS)) {
          writeCellBytes(
            next,
            idx,
            MATERIAL.Stone,
            old[idx + 1],
            readU16(old, idx + 4),
            0,
            (flags & CELL_FLAG.Wet) | CELL_FLAG.Bedded
          );
        }
        continue;
      }

      // A spent seed head sows itself clear of its own shadow. "Spent" is age plus an
      // empty budget, not the absence of petals — see the sim for the measurement
      // that ruled out a bare-crown check.
      if (
        kind === MATERIAL.Flower &&
        flags & CELL_FLAG.Rooted &&
        isSpent(old, idx) &&
        this.chance(SLOW_SEED_SCATTERS)
      ) {
        const site = this.scatterSite(
          cellIndex % this.w,
          Math.floor(cellIndex / this.w),
          old[idx + 1],
          old,
          next
        );
        if (site >= 0) {
          const below = site + this.w * CELL_STRIDE;
          const groundFlags = readU16(old, below + 6);
          const groundEnergy = readU16(old, below + 4);
          const damp = Boolean(groundFlags & CELL_FLAG.Wet) || groundEnergy > SOIL_DAMP_ENERGY;
          // The seed works its way down to ground: a watered bed is solid moss within
          // seconds and moss does not root a seed, so the landing displaces that one
          // patch of carpet back to the soil under it, moisture and all.
          if (old[below] === MATERIAL.Moss) {
            writeCellBytes(
              next,
              below,
              MATERIAL.Soil,
              old[below + 1],
              groundEnergy,
              0,
              groundFlags & (CELL_FLAG.Wet | CELL_FLAG.Cosmic)
            );
          }
          writeCellBytes(
            next,
            site,
            MATERIAL.Seed,
            old[idx + 1],
            0,
            0,
            (flags & CELL_FLAG.Cosmic) | (damp ? CELL_FLAG.Wet : 0)
          );
        }
      }
    }

    this.cells.set(next);
  }

  // Mirrors Universe::under_standing_water: sand covered by at least one layer of its own
  // deposit (sand, or sandstone already compacted above it), in a deposit whose top is under
  // standing water. Reads `old` only.
  private underStandingWater(cellIndex: number, old: Uint8Array) {
    const x = cellIndex % this.w;
    let y = Math.floor(cellIndex / this.w) - 1;
    let cover = 0;
    while (y >= 0) {
      // Plain stone ends the scan: a painted lid is construction, not the lake's deposit.
      // See the sim for the review that found water on a stone lid petrifying dry sand.
      const above = (y * this.w + x) * CELL_STRIDE;
      const kind = old[above];
      if (
        kind === MATERIAL.Sand ||
        (kind === MATERIAL.Stone && readU16(old, above + 6) & CELL_FLAG.Bedded)
      ) {
        cover++;
        y--;
        continue;
      }
      return cover > 0 && (kind === MATERIAL.Water || kind === MATERIAL.Moonwater);
    }
    return false;
  }

  /** Open air resting on soil or moss, searched outward past PLANT_SPACING. */
  private scatterSite(x: number, y: number, variant: number, old: Uint8Array, next: Uint8Array) {
    const start = variant % SCATTER_OFFSETS.length;
    for (let step = 0; step < SCATTER_OFFSETS.length; step++) {
      const nx = x + SCATTER_OFFSETS[(start + step) % SCATTER_OFFSETS.length];
      if (!this.inBounds(nx, y)) continue;
      const limit = Math.min(y + SCATTER_REACH, this.h - 1);
      for (let ny = y; ny < limit; ny++) {
        if (ny < 0) continue;
        const site = this.index(nx, ny);
        const ground = old[this.index(nx, ny + 1)];
        if (
          old[site] === MATERIAL.Empty &&
          next[site] === MATERIAL.Empty &&
          (ground === MATERIAL.Soil || ground === MATERIAL.Moss)
        ) {
          return site;
        }
      }
    }
    return -1;
  }

  getCellBytes() {
    return this.cells.slice();
  }

  readCellBytes(target?: Uint8Array) {
    if (target?.byteLength !== this.cells.byteLength) return this.cells.slice();
    target.set(this.cells);
    return target;
  }

  loadCellBytes(bytes: Uint8Array) {
    if (bytes.byteLength !== this.cells.byteLength) return false;
    const sanitized = bytes.slice();
    for (let idx = 0; idx < sanitized.byteLength; idx += CELL_STRIDE) {
      const kind = Math.min(sanitized[idx], MATERIAL.Spark);
      if (kind === MATERIAL.Empty) {
        sanitized.fill(0, idx, idx + CELL_STRIDE);
        continue;
      }
      sanitized[idx] = kind;
      sanitized[idx + 1] &= 7;
      // Every energy is held to 255 but a stalk's growth budget. See lib.rs.
      writeU16(sanitized, idx + 4, Math.min(readU16(sanitized, idx + 4), kind === MATERIAL.Stem ? STEM_BUDGET_MAX : 255));
      writeU16(sanitized, idx + 6, readU16(sanitized, idx + 6) & CELL_FLAG_MASK);
      // Water or lava saved in the air is only that: its splash was not saved. See lib.rs.
      if (isAirborne(sanitized, idx)) writeU16(sanitized, idx + 6, readU16(sanitized, idx + 6) & ~(AIRBORNE | BIG_SPLASH | CELL_FLAG.DriftEast));
    }
    this.cells.set(sanitized);
    this.splashes = [];
    return true;
  }

  dispose() {}

  private index(x: number, y: number) {
    return (y * this.w + x) * CELL_STRIDE;
  }

  private inBounds(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  private variant(x: number, y: number, material: number) {
    // Mirror the Rust variant_for hash exactly (wrapping u32 math) so both engines
    // assign the same visual variant, which also feeds behavior via `variant & 3`.
    const mix = (Math.imul(x, 73856093) + Math.imul(y, 19349663) + Math.imul(material, 83492791) + this.rng) >>> 0;
    return mix % 8;
  }

  private rand() {
    let x = this.rng | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rng = x || 1;
    return this.rng >>> 0;
  }

  private chance(n: number) {
    return this.rand() % n === 0;
  }

  private writeCell(idx: number, kind: number, variant = 0, energy = 0, age = 0, flags = 0) {
    this.cells[idx] = kind;
    this.cells[idx + 1] = variant;
    writeU16(this.cells, idx + 2, age);
    writeU16(this.cells, idx + 4, energy);
    writeU16(this.cells, idx + 6, flags);
  }

  private ageAndDecay(next: Uint8Array) {
    for (let idx = 0; idx < next.length; idx += CELL_STRIDE) {
      const kind = next[idx];
      if (!kind) continue;
      const age = readU16(next, idx + 2) + 1;
      const drain =
        kind === MATERIAL.Fire
          ? 3
          : kind === MATERIAL.Ember || kind === MATERIAL.Steam || kind === MATERIAL.Pollen || kind === MATERIAL.Water
            ? 2
            : kind === MATERIAL.Smoke ||
                kind === MATERIAL.Stardust ||
                kind === MATERIAL.Soil ||
                kind === MATERIAL.Seed ||
                kind === MATERIAL.Moss ||
                kind === MATERIAL.Fungus ||
                kind === MATERIAL.Flower
              ? 1
              : 0;
      const flags = readU16(next, idx + 6);
      // A bloom's whole arc ticks down on BLOOM_CLOCK, so its budget can stay a small
      // number the save format already accepts while still lasting long enough to
      // watch it open, dust the air with pollen, and finally wilt.
      // The phase comes from the cell's OWN age, not the global tick count. Cell age is
      // saved with the scene; the tick count is not restored on load, so a global phase
      // would silently shift a loaded bloom's arc. The environmental drains ride the same
      // slow clock deliberately — see the note in sim/src/lib.rs.
      // Water holds its heat: it cools on the global clock, one tick in WATER_CHILL. See lib.rs.
      // A burnt log smoulders in glowing cracks: a crack cell holds between EMBER_CRACK_FLOOR
      // and 90 on the global clock. See lib.rs.
      const cellIndex = idx / CELL_STRIDE;
      const slowed =
        (kind === MATERIAL.Flower && (age % BLOOM_CLOCK !== 0 || this.isWaitingBud(idx, next))) ||
        (kind === MATERIAL.Water && this.ticks % WATER_CHILL !== 0) ||
        (kind === MATERIAL.Ember &&
          readU16(next, idx + 4) >= EMBER_CRACK_FLOOR &&
          readU16(next, idx + 4) <= 90 &&
          this.ticks % EMBER_CRACK_CLOCK !== 0 &&
          emberCrack(cellIndex % this.w, Math.floor(cellIndex / this.w)));
      const energy = slowed
        ? readU16(next, idx + 4)
        : Math.max(0, readU16(next, idx + 4) - drain - (flags & CELL_FLAG.Frozen ? 1 : 0) - (flags & CELL_FLAG.Wet && absorbent(kind) ? 1 : 0));
      writeU16(next, idx + 2, age);
      writeU16(next, idx + 4, energy);
      if (energy === 0) {
        writeU16(next, idx + 6, flags & CELL_FLAG.Frozen ? thawedFlags(kind, flags) : flags & ~(CELL_FLAG.Wet | CELL_FLAG.Cosmic));
      }
      if (kind === MATERIAL.Steam && flags & FLAG_PUFF && energy === 0) {
        // A puff fades without a trace; see the sim.
        next.fill(0, idx, idx + CELL_STRIDE);
      } else if (kind === MATERIAL.Steam && age > 150) {
        if ((next[idx + 1] & 3) === 0) {
          writeCellBytes(next, idx, MATERIAL.Water, next[idx + 1], 26);
        } else {
          next.fill(0, idx, idx + CELL_STRIDE);
        }
      } else if (
        (kind === MATERIAL.Smoke && age > 180) ||
        (kind === MATERIAL.Pollen && age > 140) ||
        (kind === MATERIAL.Spark && age > 60) ||
        (kind === MATERIAL.Fire && age > 90 && energy < 24)
      ) {
        next.fill(0, idx, idx + CELL_STRIDE);
      }
    }
  }

  private react(old: Uint8Array, next: Uint8Array) {
    for (let idx = 0; idx < old.length; idx += CELL_STRIDE) {
      const kind = old[idx];
      if (!kind) continue;
      const x = (idx / CELL_STRIDE) % this.w;
      const y = Math.floor(idx / CELL_STRIDE / this.w);
      if (kind === MATERIAL.Wellspring) {
        this.wellspring(idx, x, y, old, next);
        continue;
      }
      if (kind === MATERIAL.Ice) {
        this.ice(idx, x, y, old, next);
        continue;
      }
      if (kind === MATERIAL.Oil) {
        this.oilReact(idx, x, y, old, next);
        continue;
      }
      if (kind === MATERIAL.Steam) {
        this.steamReact(idx, x, y, old, next);
        continue;
      }
      if (kind === MATERIAL.Wall) {
        this.wallReact(idx, x, y, old, next);
        continue;
      }
      if (kind === MATERIAL.Lava && isAirborne(old, idx)) continue; // In the air it touches nothing.
      // Simmering water vents a wisp before reacting with neighbors, matching the Rust arm order.
      if (kind === MATERIAL.Water && readU16(old, idx + 4) > 150 && this.chance(HOT_WATER_STEAMS)) {
        this.emitVaporFrom(idx, old, next, MATERIAL.Steam, old[idx + 1], 120);
        writeU16(next, idx + 4, Math.max(0, readU16(next, idx + 4) - 40));
      }
      let fireDampened = false;
      let lavaCooling = 0;
      // Mirrors `water_can_move` in sim/src/lib.rs: erosion needs flow, and water with an
      // open neighbour is the cheapest honest proxy for it the reaction pass has. Computed
      // once per cell, before the loop, exactly as the Rust arm does.
      const waterCanMove =
        (kind === MATERIAL.Water || kind === MATERIAL.Moonwater) &&
        this.neighbors(x, y).some((nidx) => old[nidx] === MATERIAL.Empty);
      // Mirrors `water_can_flow`: somewhere this water could actually move. Rinse and char
      // wash need running water; erosion keeps the looser test above.
      const waterCanFlow = (kind === MATERIAL.Water || kind === MATERIAL.Moonwater) && this.liquidCanFlow(x, y, old);
      for (const nidx of this.neighbors(x, y)) {
        const other = old[nidx];
        if (kind === MATERIAL.Fire) {
          if (other === MATERIAL.Water) {
            fireDampened = true;
            if (next[nidx] === MATERIAL.Water) {
              const heated = Math.min(255, readU16(next, nidx + 4) + 30);
              writeU16(next, nidx + 4, heated);
              if (heated > 200) {
                writeCellBytes(next, nidx, MATERIAL.Steam, old[nidx + 1], 180);
              }
            }
          }
          if (other === MATERIAL.Moonwater) {
            fireDampened = true;
            if (this.chance(FIRE_BOILS_MOONWATER)) {
              writeCellBytes(next, nidx, MATERIAL.Steam, old[nidx + 1], 180);
            }
          }
          if (heatSoftens(next, nidx, old, 42)) {
            if (readU16(old, nidx + 6) & CELL_FLAG.Wet) {
              this.emitVaporFrom(nidx, old, next, MATERIAL.Steam, old[nidx + 1], 150);
            }
            continue;
          }
          if (other === MATERIAL.Sand && readU16(old, idx + 4) > 190 && this.chance(FIRE_GLASSES_SAND)) {
            writeCellBytes(next, nidx, MATERIAL.Glass, old[nidx + 1]);
            continue;
          }
          if (flammable(other) && this.chance(burnChance(other))) {
            writeIgnitedCell(next, nidx, other, old[nidx + 1], 220, readU16(old, nidx + 6));
          }
        }
        if (kind === MATERIAL.Lava) {
          if (other === MATERIAL.Water || other === MATERIAL.Moonwater) {
            lavaCooling += other === MATERIAL.Moonwater ? 50 : 72;
            if (other === MATERIAL.Water || this.chance(LAVA_BOILS_MOONWATER)) {
              writeCellBytes(next, nidx, MATERIAL.Steam, old[nidx + 1], 220);
            }
          }
          if (heatSoftens(next, nidx, old, 72)) {
            if (readU16(old, nidx + 6) & CELL_FLAG.Wet) {
              this.emitVaporFrom(nidx, old, next, MATERIAL.Steam, old[nidx + 1], 180);
            }
            continue;
          }
          if (other === MATERIAL.Sand && this.chance(LAVA_GLASSES_SAND)) {
            writeCellBytes(next, nidx, MATERIAL.Glass, old[nidx + 1]);
            continue;
          }
          // Or it greens the bed of the pool, and the moss burns the garden — see Universe::apply_reactions.
          if (other === MATERIAL.Stardust && next[nidx] === MATERIAL.Stardust && this.chance(LAVA_MELTS_STARDUST)) {
            writeCellBytes(next, nidx, MATERIAL.Empty, 0);
            continue;
          }
          if (flammable(other) && this.chance(LAVA_IGNITES)) {
            writeIgnitedCell(next, nidx, other, old[nidx + 1], 240, readU16(old, nidx + 6));
          }
        }
        if (kind === MATERIAL.Stardust && (other === MATERIAL.Seed || other === MATERIAL.Moss || other === MATERIAL.Flower) && this.chance(STARDUST_CHARGES_LIFE)) {
          writeU16(next, nidx + 4, Math.min(255, readU16(next, nidx + 4) + 24));
          writeU16(next, nidx + 6, readU16(next, nidx + 6) | CELL_FLAG.Cosmic);
        }
        if (kind === MATERIAL.Stardust && other === MATERIAL.Water && !isAirborne(old, nidx)) {
          const grain = next[idx] === kind ? readU16(next, idx + 4) : 0;
          const ink = this.inkFor((nidx / CELL_STRIDE) % this.w, old[nidx + 1], grain);
          writeCellBytes(next, nidx, MATERIAL.Moonwater, old[nidx + 1], MOONWATER_CHARGED + ink, 0, CELL_FLAG.Cosmic | MOONWATER_INK | (readU16(old, nidx + 6) & FLAG_SPRING_WATER));
          if (ink) writeU16(next, idx + 4, grain - ink);
        }
        if (kind === MATERIAL.Stardust && (other === MATERIAL.Soil || other === MATERIAL.Fungus) && this.chance(STARDUST_CHARGES_SOIL)) {
          writeU16(next, nidx + 4, Math.min(255, readU16(next, nidx + 4) + 18));
          writeU16(next, nidx + 6, readU16(next, nidx + 6) | CELL_FLAG.Cosmic);
        }
        if (kind === MATERIAL.Stardust && other === MATERIAL.Fire && this.chance(STARDUST_SPARKLES_FIRE)) {
          writeCellBytes(next, nidx, MATERIAL.Stardust, old[nidx + 1], 140, 0, CELL_FLAG.Cosmic);
        }
        if (kind === MATERIAL.Stardust && (other === MATERIAL.Stone || other === MATERIAL.Wall) && this.chance(STARDUST_ETCHES_STONE)) {
          writeU16(next, nidx + 4, Math.max(36, readU16(next, nidx + 4)));
          writeU16(next, nidx + 6, readU16(next, nidx + 6) | CELL_FLAG.Cosmic);
        }
        // Stardust on a slick: a rainbow sheen that burns like a firework. See lib.rs.
        if (kind === MATERIAL.Stardust && other === MATERIAL.Oil && this.chance(STARDUST_SHEENS_OIL)) {
          writeU16(next, nidx + 4, Math.max(36, readU16(next, nidx + 4)));
          writeU16(next, nidx + 6, readU16(next, nidx + 6) | CELL_FLAG.Cosmic);
        }
        if (kind === MATERIAL.Water || kind === MATERIAL.Moonwater) {
          const vigor = kind === MATERIAL.Moonwater ? 96 : 56;
          // Water warmer than ice gives the ice its heat. See ICE_TEMP in lib.rs.
          if (kind === MATERIAL.Water && other === MATERIAL.Ice && readU16(old, idx + 4) > ICE_TEMP) {
            const given = Math.trunc((readU16(old, idx + 4) - ICE_TEMP) / MELT_SHARE);
            if (next[nidx] === MATERIAL.Ice) writeU16(next, nidx + 4, Math.min(255, readU16(next, nidx + 4) + given));
            writeU16(next, idx + 4, Math.max(0, readU16(next, idx + 4) - given));
            continue;
          }
          if (kind === MATERIAL.Moonwater && other === MATERIAL.Oil && this.chance(MOONWATER_STARS_OIL)) {
            writeCellBytes(next, nidx, MATERIAL.Stardust, old[nidx + 1], 150);
            continue;
          }
          if (kind !== MATERIAL.Moonwater && other === MATERIAL.Lava && !isAirborne(old, nidx)) {
            writeCellBytes(next, idx, MATERIAL.Steam, old[idx + 1], 220);
            const lavaEnergy = Math.max(0, readU16(next, nidx + 4) - 72);
            writeU16(next, nidx + 4, lavaEnergy);
            writeU16(next, nidx + 6, readU16(next, nidx + 6) | CELL_FLAG.Scorched);
            if (lavaEnergy < 120) {
              writeCellBytes(next, nidx, MATERIAL.Stone, old[nidx + 1], 0, 0, CELL_FLAG.Scorched);
            }
            continue;
          }
          if (kind !== MATERIAL.Moonwater && other === MATERIAL.Meteor) {
            // One wisp of steam to a rock, none out of water in the air, and only from the first of a shower. See
            // apply_reactions.
            if (isAirborne(old, idx) || next[nidx] !== MATERIAL.Meteor) continue;
            const rockX = (nidx / CELL_STRIDE) % this.w;
            if (!this.isSplashing(rockX, y)) {
              if (Math.floor(nidx / CELL_STRIDE / this.w) < y) this.strikePond(rockX, y, false, next);
              writeCellBytes(next, idx, MATERIAL.Steam, old[idx + 1], 230);
            }
            writeCellBytes(next, nidx, MATERIAL.Stone, old[nidx + 1], 0, 0, CELL_FLAG.Scorched);
            continue;
          }
          // Only RUNNING water washes cold char away — see the sim.
          if (other === MATERIAL.Ember && readU16(old, nidx + 4) < COLD_CHAR_ENERGY && waterCanFlow && this.chance(CHAR_WASHES)) {
            next.fill(0, nidx, nidx + CELL_STRIDE);
            continue;
          }
          if (kind !== MATERIAL.Moonwater && hydratable(other) && this.neighborHasKind(old, nidx, MATERIAL.Oil)) {
            // The oil arm strips the wet flag itself; see the note in lib.rs.
            writeU16(next, nidx + 4, Math.max(0, readU16(next, nidx + 4) - 16));
            continue;
          }
          if (other === MATERIAL.Seed) {
            const seedVigor = kind === MATERIAL.Moonwater ? 130 : 90;
            const energy = Math.min(255, readU16(next, nidx + 4) + seedVigor);
            writeU16(next, nidx + 4, energy);
            writeU16(next, nidx + 6, (readU16(next, nidx + 6) | CELL_FLAG.Wet | (kind === MATERIAL.Moonwater ? CELL_FLAG.Cosmic : 0)) & ~CELL_FLAG.Scorched);
          }
          if (other === MATERIAL.Moss || other === MATERIAL.Fungus || other === MATERIAL.Flower) {
            const fed = this.drinksFor(nidx, old, next);
            writeU16(next, fed + 4, Math.min(255, readU16(next, fed + 4) + Math.floor(vigor / 2)));
            writeU16(next, fed + 6, (readU16(next, fed + 6) | CELL_FLAG.Wet | (kind === MATERIAL.Moonwater ? CELL_FLAG.Cosmic : 0)) & ~CELL_FLAG.Scorched);
          }
          if (other === MATERIAL.Soil) {
            if (readU16(old, nidx + 4) === 0 && readU16(old, nidx + 2) > 40) {
              // Vents from any open face, not straight up: venting upward only meant the mist
        // could never appear when a player waters from above, which is the only gesture
        // anybody makes. Mirrors sim/src/lib.rs.
        const ncell = Math.floor(nidx / CELL_STRIDE);
        const vent = this.openFace(ncell % this.w, Math.floor(ncell / this.w), 0, old, next);
        if (vent >= 0) writeCellBytes(next, vent, MATERIAL.Steam, old[nidx + 1], 90);
            }
            writeU16(next, nidx + 4, Math.min(255, readU16(next, nidx + 4) + vigor * 2));
            writeU16(next, nidx + 6, (readU16(next, nidx + 6) | CELL_FLAG.Wet | (kind === MATERIAL.Moonwater ? CELL_FLAG.Cosmic : 0)) & ~CELL_FLAG.Scorched);
          }
          if (other === MATERIAL.Sand) {
            writeU16(next, nidx + 4, Math.min(255, readU16(next, nidx + 4) + vigor));
            writeU16(next, nidx + 6, readU16(next, nidx + 6) | CELL_FLAG.Wet);
          }
          if (other === MATERIAL.Wood) {
            writeU16(next, nidx + 4, Math.min(255, readU16(next, nidx + 4) + vigor));
            const nextFlags = readU16(next, nidx + 6) | CELL_FLAG.Wet | (kind === MATERIAL.Moonwater ? CELL_FLAG.Cosmic : 0);
            writeU16(next, nidx + 6, kind === MATERIAL.Moonwater ? nextFlags & ~CELL_FLAG.Scorched : nextFlags);
          }
          if (other === MATERIAL.Stone) {
            writeU16(next, nidx + 4, Math.min(255, readU16(next, nidx + 4) + Math.floor(vigor / 2)));
            writeU16(next, nidx + 6, readU16(next, nidx + 6) | CELL_FLAG.Wet | (kind === MATERIAL.Moonwater ? CELL_FLAG.Cosmic : 0));
            if (readU16(next, nidx + 6) & CELL_FLAG.Scorched && waterCanFlow && this.chance(SOOT_RINSES)) {
              writeU16(next, nidx + 6, readU16(next, nidx + 6) & ~CELL_FLAG.Scorched);
            }
            // `next[idx] === kind` is the ownership check mirrored from sim/src/lib.rs: an
            // earlier neighbour may already have consumed this water cell (quenching lava
            // writes steam into it and continues), and erosion must not overwrite that.
            if (next[nidx] === MATERIAL.Stone && next[idx] === kind && readU16(next, nidx + 4) >= 250 && waterCanMove && this.chance(SOAKED_STONE_ERODES)) {
              // Mirrors the erosion arm in sim/src/lib.rs: the water TAKES the grain, so the
              // grain lands where the water was and the water advances into the rock. Leaving
              // it in place built a sand skin that shielded the stone and stopped erosion for
              // good. The `break` is load-bearing for parity as much as for correctness — this
              // cell is sand now and must not go on hydrating its remaining neighbours, and the
              // rolls that would make are rolls the Rust side does not make either.
              writeCellBytes(next, nidx, kind, old[idx + 1], readU16(old, idx + 4), 0, readU16(old, idx + 6) & ~MOONWATER_INK);
              writeCellBytes(next, idx, MATERIAL.Sand, old[nidx + 1], 60, 0,
                CELL_FLAG.Wet | (kind === MATERIAL.Moonwater ? CELL_FLAG.Cosmic : 0));
              break;
            }
          }
          if (other === MATERIAL.Wall) {
            const wallVigor = Math.max(8, Math.floor(vigor / (kind === MATERIAL.Moonwater ? 3 : 5)));
            writeU16(next, nidx + 4, Math.min(255, readU16(next, nidx + 4) + wallVigor));
            writeU16(next, nidx + 6, readU16(next, nidx + 6) | CELL_FLAG.Wet | (kind === MATERIAL.Moonwater ? CELL_FLAG.Cosmic : 0));
            if (readU16(next, nidx + 6) & CELL_FLAG.Scorched && waterCanFlow && this.chance(SOOT_RINSES)) {
              writeU16(next, nidx + 6, readU16(next, nidx + 6) & ~CELL_FLAG.Scorched);
            }
          }
        }
        if (kind === MATERIAL.Ember) {
          if (other === MATERIAL.Water || other === MATERIAL.Moonwater) {
            writeU16(next, idx + 4, Math.max(0, readU16(next, idx + 4) - 120));
            writeU16(next, idx + 6, readU16(next, idx + 6) | CELL_FLAG.Wet);
            // A hot ember hisses on 1 roll in 2; see the ember arm in lib.rs.
            if (readU16(old, idx + 4) > 40 && this.chance(DOUSED_EMBER_STEAMS)) {
              writeCellBytes(next, nidx, MATERIAL.Steam, old[nidx + 1], 170);
            }
            continue;
          }
          const emberEnergy = readU16(old, idx + 4);
          // Heat relights spent ember, and a crack anywhere in the band it holds; see lib.rs.
          const relights = emberEnergy < 60 || (emberEnergy <= 90 && emberCrack((idx / CELL_STRIDE) % this.w, Math.floor(idx / CELL_STRIDE / this.w)));
          if (relights && isHot(old, nidx) && next[idx] === MATERIAL.Ember) {
            writeU16(next, idx + 4, 210);
            writeU16(next, idx + 6, readU16(next, idx + 6) & ~CELL_FLAG.Wet);
            continue;
          }
          if (emberEnergy > 90 && flammable(other) && this.chance(Math.floor((burnChance(other) * 3) / 2))) {
            // Dries before ignition, as a flame does: the same roll dries a wet neighbour
            // instead of lighting it. See the ember arm in lib.rs for the measurement.
            const otherFlags = readU16(old, nidx + 6);
            if (scorchable(other) && otherFlags & CELL_FLAG.Wet && !(otherFlags & CELL_FLAG.Frozen)) {
              writeU16(next, nidx + 6, (readU16(next, nidx + 6) & ~CELL_FLAG.Wet) | CELL_FLAG.Scorched);
              writeU16(next, nidx + 4, Math.max(0, readU16(next, nidx + 4) - 42));
              continue;
            }
            writeIgnitedCell(next, nidx, other, old[nidx + 1], 210, readU16(old, nidx + 6));
          }
        }
        if (kind === MATERIAL.Smoke && sootable(other)) {
          const otherFlags = readU16(old, nidx + 6);
          const smokeEnergy = readU16(old, idx + 4);
          const smokeAge = readU16(old, idx + 2);
          if (!(otherFlags & (CELL_FLAG.Wet | CELL_FLAG.Frozen)) && (smokeEnergy > 70 || smokeAge > 16)) {
            writeU16(next, nidx + 6, readU16(next, nidx + 6) | CELL_FLAG.Scorched);
          }
        }
      }
      if (kind === MATERIAL.Ember && readU16(old, idx + 4) > 90 && this.chance(EMBER_SMOKES)) {
        this.emitVaporFrom(idx, old, next, MATERIAL.Smoke, old[idx + 1], 80);
      }
      if (kind === MATERIAL.Fire && fireDampened) {
        const energy = Math.max(0, readU16(next, idx + 4) - 32);
        writeU16(next, idx + 4, energy);
        if (energy < 18 && readU16(old, idx + 2) > 8) {
          writeCellBytes(next, idx, MATERIAL.Steam, old[idx + 1], 130);
        }
      }
      if (kind === MATERIAL.Lava && lavaCooling > 0 && next[idx] === MATERIAL.Lava) {
        const energy = Math.max(0, readU16(next, idx + 4) - lavaCooling);
        writeU16(next, idx + 4, energy);
        if (energy < 90 && this.chance(QUENCHED_LAVA_SETS)) {
          writeCellBytes(next, idx, MATERIAL.Stone, old[idx + 1]);
        }
      } else if (kind === MATERIAL.Lava && next[idx] === MATERIAL.Lava) {
        const hotNeighbors = this.neighbors(x, y).filter((nidx) => isHot(old, nidx)).length;
        if (this.chance(hotNeighbors < 3 ? LAVA_EDGE_COOLS : LAVA_DEEP_COOLS)) {
          const energy = Math.max(0, readU16(next, idx + 4) - 4);
          writeU16(next, idx + 4, energy);
          if (energy < 60 && this.chance(COOLED_LAVA_SETS)) {
            writeCellBytes(next, idx, MATERIAL.Stone, old[idx + 1]);
          }
        }
      }
    }
  }

  private sand(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    if (readU16(cell, 6) & SAND_THROWN) {
      this.flySand(idx, x, y, cell, old, next);
      return;
    }
    const wet = Boolean(readU16(old, idx + 6) & CELL_FLAG.Wet) || readU16(old, idx + 4) > 35;
    // Gate only wet-sand movement on odd ticks (sluggishness 2); the WET-flag
    // reapplication below still runs every tick, matching Rust's update_sand.
    if (wet) {
      if (this.ticks % 2 === 0) this.powder(idx, x, y, cell, old, next);
    } else {
      // Two cells a tick through air, but a grain settles through liquid like anything else.
      const sinking = this.inBounds(x, y + 1) && freeLiquid(next[this.index(x, y + 1)]);
      if (this.fall(idx, x, y + 1, cell, old, next)) {
        if (!sinking) this.fall(this.index(x, y + 1), x, y + 2, cell, old, next);
      } else {
        for (const [dx, dy] of this.ticks % 2 === 0 ? [[-1, 1], [1, 1]] : [[1, 1], [-1, 1]]) {
          if (this.fall(idx, x + dx, y + dy, cell, old, next)) break;
        }
      }
    }
    const energy = readU16(next, idx + 4);
    if (wet && next[idx] === MATERIAL.Sand && energy > 0) writeU16(next, idx + 6, readU16(next, idx + 6) | CELL_FLAG.Wet);
    else if (next[idx] === MATERIAL.Sand && energy === 0) writeU16(next, idx + 6, readU16(next, idx + 6) & ~CELL_FLAG.Wet);
  }

  private powder(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    for (const [dx, dy] of this.ticks % 2 === 0 ? [[0, 1], [-1, 1], [1, 1]] : [[0, 1], [1, 1], [-1, 1]]) {
      if (this.fall(idx, x + dx, y + dy, cell, old, next)) return;
    }
  }

  // Unsupported stone drops straight down one cell per tick — no diagonal slip, so
  // pillars, floors, and shelves hold and only true overhangs fall. Liquid is not support:
  // stone settles through it like any other grain. Wall never moves.
  private stone(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    this.fall(idx, x, y + 1, cell, old, next);
  }

  private soil(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    if (this.ticks % 2 === 0) this.powder(idx, x, y, cell, old, next);
    const flags = readU16(next, idx + 6);
    if (flags & CELL_FLAG.Frozen) return;
    // Soil that a rooted seed is standing on is spoken for. Without this a watered bed
    // greens over long before anything can germinate — the seed needs Soil directly
    // beneath it, and moss was reliably winning that race, which is why a watered garden
    // used to end as a moss carpet and never as a flower.
    const claimed = this.soilIsClaimed(x, y, old);
    // Only soil at rest greens — see Universe::update_soil.
    const atRest = !this.inBounds(x, y + 1) || (old[this.index(x, y + 1)] !== MATERIAL.Empty && !freeLiquid(old[this.index(x, y + 1)]));
    if (!claimed && atRest && next[idx] === MATERIAL.Soil && readU16(next, idx + 4) > 140 && readU16(cell, 2) > 10 && this.chance(flags & CELL_FLAG.Cosmic ? SOIL_GREENS_COSMIC : SOIL_GREENS)) {
      writeCellBytes(next, idx, MATERIAL.Moss, cell[1], 90, 0, CELL_FLAG.Wet);
    }
  }

  // Ground a living seed is standing on, which moss may not take — neither by the soil
  // greening on its own nor by moss spreading in from a neighbour. The claim is held only
  // while the seed is still viable: a seed that dries out releases the ground, so the
  // soil -> moss -> fungus -> soil loop still closes on an abandoned bed.
  private soilIsClaimed(x: number, y: number, old: Uint8Array) {
    if (y <= 0) return false;
    const above = this.index(x, y - 1);
    if (old[above] !== MATERIAL.Seed) return false;
    const aboveFlags = readU16(old, above + 6);
    return Boolean(aboveFlags & CELL_FLAG.Rooted) && (Boolean(aboveFlags & CELL_FLAG.Wet) || readU16(old, above + 4) > 40);
  }

  private liquid(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    // throwSplash moves what is in the air.
    if (isAirborne(cell, 0) || isAirborne(next, idx)) return;
    const calm = this.isCalmed(x);
    const side = this.ticks % 2 === 0 ? 1 : -1;
    let landed = this.firstMove(idx, x, y, [[0, 1], [side, 1], [-side, 1]], cell, old, next);
    if (landed < 0) {
      const fall = this.nearestFall(x, y, side, old, next);
      // Only that way, and water that cannot get there yet waits — see the sim.
      landed = this.firstMove(idx, x, y, fall === 0
        ? [[side, 0], [-side, 0], [side * 2, 0], [-side * 2, 0]]
        : [[Math.max(-2, Math.min(2, fall)), 0], [Math.sign(fall), 0]], cell, old, next);
    }
    // Moving water throws spray, and at rest what a full spring poured — mirrors update_liquid, roll after the move.
    const resting = landed < 0;
    if (resting && !(this.springsFull && next[idx] === cell[0] && readU16(next, idx + 6) & FLAG_SPRING_WATER)) return;
    if (!calm && this.chance(MIST_ODDS)) {
      const at = resting ? idx : landed;
      if (resting && y > 0 && next[this.index(x, y - 1)] !== MATERIAL.Empty) next.fill(0, at, at + CELL_STRIDE);
      // Odd variant: mist disperses and never condenses back — see the sim.
      else writeCellBytes(next, at, MATERIAL.Steam, cell[1] | 1, MIST_ENERGY);
    }
  }

  // Mirrors Universe::first_move: where the cell landed, or -1.
  private firstMove(idx: number, x: number, y: number, moves: number[][], cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    for (const [dx, dy] of moves) if (this.move(idx, x + dx, y + dy, cell, old, next)) return this.index(x + dx, y + dy);
    return -1;
  }

  // Mirrors Universe::nearest_fall: columns to the nearest place water in this row could drop off it, looking
  // through the water beside it, so a heap slumps through its full depth.
  private nearestFall(x: number, y: number, side: number, old: Uint8Array, next: Uint8Array) {
    const free = (cx: number, cy: number, cells: Uint8Array) => this.inBounds(cx, cy) && cells[this.index(cx, cy)] === MATERIAL.Empty;
    const wet = (cx: number, cy: number) => this.inBounds(cx, cy) && waterLike(old[this.index(cx, cy)]);
    if (!wet(x, y + 1) || !(free(x - 2, y, next) || free(x - 1, y, next) || free(x + 1, y, next) || free(x + 2, y, next))) return 0;
    const shut = [false, false];
    for (let off = 1; off <= WATER_SEEKS; off++) {
      for (let s = 0; s < 2; s++) {
        if (shut[s]) continue;
        const cx = x + (s ? -side : side) * off;
        if (free(cx, y, old)) {
          if (free(cx, y + 1, old)) return cx - x;
        } else if (!wet(cx, y)) shut[s] = true;
      }
    }
    return 0;
  }

  // Thick: lava under lava is pushed aside, surface lava creeps one roll in LAVA_CREEPS, and it
  // moves two ticks in four, one of each pass direction — see Universe::update_lava.
  private lava(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    // throwSplash moves what is in the air.
    if (this.ticks % 4 >= 2 || isAirborne(cell, 0) || isAirborne(next, idx)) return;
    if (readU16(cell, 6) & LAVA_LUMP && next[idx] === MATERIAL.Lava) {
      if (readU16(cell, 2) < LUMP_HOLDS + LUMP_VARIES * cell[1]) {
        this.move(idx, x, y + 1, cell, old, next);
        return;
      }
      writeU16(next, idx + 6, readU16(next, idx + 6) & ~LAVA_LUMP);
    }
    const side = this.ticks % 2 === 0 ? 1 : -1;
    for (const [dx, dy] of [[0, 1], [side, 1], [-side, 1]]) {
      if (this.move(idx, x + dx, y + dy, cell, old, next)) return;
    }
    const pressed = y > 0 && old[this.index(x, y - 1)] === MATERIAL.Lava;
    // The roll is made only for surface lava that could not fall.
    if (!pressed && !this.chance(LAVA_CREEPS)) return;
    for (const dx of [side, -side]) {
      if (this.move(idx, x + dx, y, cell, old, next)) return;
    }
  }

  private oil(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    // Two ticks in four, one of each pass direction — see Universe::update_oil.
    if (this.ticks % 4 >= 2) return;
    // Spring oil fades; the roll is made for a spring's oil only.
    if (next[idx] === MATERIAL.Oil && readU16(next, idx + 6) & FLAG_SPRING_OIL && this.chance(OIL_SPRING_FADES)) {
      next.fill(0, idx, idx + CELL_STRIDE);
      return;
    }
    if (y > 0) {
      const above = this.index(x, y - 1);
      if (waterLike(old[above]) && next[above] === old[above] && next[idx] === MATERIAL.Oil) {
        const oilCell = next.slice(idx, idx + CELL_STRIDE);
        const waterCell = next.slice(above, above + CELL_STRIDE);
        next.set(oilCell, above);
        next.set(waterCell, idx);
        return;
      }
    }

    const below = this.inBounds(x, y + 1) ? old[this.index(x, y + 1)] : MATERIAL.Wall;
    const supported = below !== MATERIAL.Empty && below !== MATERIAL.Smoke && below !== MATERIAL.Steam;
    // It keeps flowing the way it is going until blocked, then turns; resting on anything but
    // oil it does not skate — see Universe::update_oil.
    const east = Boolean(readU16(cell, 6) & CELL_FLAG.DriftEast) !== Boolean(cell[1] & 1);
    const side = east ? 1 : -1;
    const onOil = below === MATERIAL.Oil;
    const sheeting = [[side, 0], [side * 2, 0], [0, 1], [side, 1], [-side, 1]];
    const dirs = !supported
      ? [[0, 1], [side, 1], [-side, 1], [side, 0], [-side, 0], [side * 2, 0], [-side * 2, 0]]
      : onOil ? sheeting : sheeting.slice(2);
    for (const [dx, dy] of dirs) {
      if (this.move(idx, x + dx, y + dy, cell, old, next)) return;
    }
    if (onOil && next[idx] === MATERIAL.Oil) writeU16(next, idx + 6, readU16(next, idx + 6) ^ CELL_FLAG.DriftEast);
  }

  private gas(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    const side = this.ticks % 2 === 0 ? 1 : -1;
    let at = idx;
    for (const [dx, dy] of [[0, -1], [side, -1], [-side, -1], [side, 0], [-side, 0]]) {
      if (this.move(idx, x + dx, y + dy, cell, old, next, false)) {
        at = this.index(x + dx, y + dy);
        break;
      }
    }
    if (cell[0] === MATERIAL.Steam) this.billow(idx, at, cell, old, next);
  }

  // Mirrors Universe::billow: a hot wisp's first open air puffs it into PUFF_SHAPE, each puff
  // only where air joins it to the wisp or an earlier puff. No RNG.
  private billow(idx: number, at: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    if (readU16(cell, 4) <= MIST_ENERGY || readU16(cell, 6) & (FLAG_PUFF | FLAG_BILLOWED)) return;
    // Only the wisp itself puffs, not the cell a bubble swapped it out of; see the sim.
    if (next[at] !== MATERIAL.Steam || readU16(next, at + 6) & FLAG_PUFF) return;
    const cellNumber = at / CELL_STRIDE;
    const px = cellNumber % this.w;
    const py = Math.floor(cellNumber / this.w);
    const placed = [at];
    for (const [ox, oy] of PUFF_SHAPE) {
      const tx = px + ox;
      const ty = py + oy;
      if (!this.inBounds(tx, ty)) continue;
      const target = this.index(tx, ty);
      const joined = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => this.inBounds(tx + dx, ty + dy) && placed.includes(this.index(tx + dx, ty + dy)));
      if (joined && next[target] === MATERIAL.Empty && (old[target] === MATERIAL.Empty || target === idx)) {
        writeCellBytes(next, target, MATERIAL.Steam, cell[1] | 1, PUFF_ENERGY, readU16(next, at + 2), FLAG_PUFF);
        placed.push(target);
      }
    }
    if (placed.length > 1) writeU16(next, at + 6, readU16(next, at + 6) | FLAG_BILLOWED);
  }

  private fire(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    if (next[idx] !== MATERIAL.Fire) return;
    if (this.chance(FIRE_SMOKES) && y > 0) {
      const target = this.index(x, y - 1);
      if (old[target] === MATERIAL.Empty && next[target] === MATERIAL.Empty) {
        writeCellBytes(next, target, MATERIAL.Smoke, cell[1], 80);
      }
    }
    if (this.chance(FIRE_BURNS_OUT)) {
      writeCellBytes(next, idx, MATERIAL.Smoke, cell[1], 70);
    }
  }

  private pollen(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    if (next[idx] !== MATERIAL.Pollen) return;
    const flags = readU16(cell, 6);
    const scrap = (flags & POLLEN_HUSK) === POLLEN_HUSK;
    if (scrap && readU16(cell, 2) < SEED_FALLS) {
      for (const [dx, dy] of this.rideFling(cell)) {
        if (this.move(idx, x + dx, y + dy, cell, old, next)) return;
      }
      return;
    }
    if (!scrap && flags & CELL_FLAG.Windborne && readU16(cell, 2) < (flags & POLLEN_LIFTED ? POLLEN_SETTLES : PETAL_SETTLES)) {
      for (const [dx, dy] of this.rideGust(cell)) {
        if (this.move(idx, x + dx, y + dy, cell, old, next)) return;
      }
      return;
    }
    // Pollination: a mote brushing the side of a flower of its own kind is taken in, and the
    // flower sets a seed that glides off on the breeze, away from it. See update_pollen in lib.rs.
    if (readU16(cell, 2) > POLLINATE_AGE && !scrap) {
      for (const dx of [-1, 1]) {
        if (!this.inBounds(x + dx, y) || !this.inBounds(x - dx, y + 1)) continue;
        const flower = this.index(x + dx, y);
        if (old[flower] !== MATERIAL.Flower || (old[flower + 1] & 7) !== (cell[1] & 7) || readU16(old, flower + 6) & FLOWER_HUSK) continue;
        if (old[this.index(x - dx, y + 1)] !== MATERIAL.Empty) continue;
        if (this.chance(POLLINATE_ODDS)) {
          writeCellBytes(next, idx, MATERIAL.Seed, old[flower + 1], SET_SEED_ENERGY, 0,
            ((readU16(cell, 6) | readU16(old, flower + 6)) & CELL_FLAG.Cosmic) | CELL_FLAG.Windborne | (dx < 0 ? CELL_FLAG.DriftEast : 0));
          return;
        }
        break;
      }
    }
    if (this.ticks % 3 !== 0) return;
    const supported = !this.inBounds(x, y + 1) || old[this.index(x, y + 1)] !== MATERIAL.Empty;
    if (supported && !this.chance(SETTLED_MOTE_STIRS)) return;
    const side = this.chance(2) ? 1 : -1;
    for (const [dx, dy] of [[0, 1], [side, 0], [side, 1], [-side, 0]]) {
      if (this.move(idx, x + dx, y + dy, cell, old, next)) return;
    }
  }

  // Mirrors Universe::ride_gust: where a mote riding a gust tries to go this tick, best first. Nothing when
  // it holds still.
  private rideGust(cell: Uint8Array): [number, number][] {
    const flags = readU16(cell, 6);
    const age = readU16(cell, 2);
    const away = flags & CELL_FLAG.DriftEast ? 1 : -1;
    const odd = this.ticks % 2 === 1;
    if (flags & POLLEN_LIFTED) {
      if (age < POLLEN_RISES) {
        if (!odd) return [];
        const dx = this.chance(3) ? 0 : this.chance(2) ? 1 : -1;
        return [[dx, this.chance(6) ? 0 : -1], [0, -1]];
      }
      if (age < POLLEN_HANGS) return [];
      if (age < POLLEN_BLOWS) {
        if (this.chance(3)) return [];
        return [[away, this.chance(8) ? 1 : 0], [away, -1], [0, -1]];
      }
    } else {
      if (age < PETAL_THROWN) return [[away, this.chance(3) ? 0 : -1], [away, 0], [0, -1]];
      if (age < PETAL_SAILS) return odd ? [[away, this.chance(3) ? 1 : 0], [away, 0], [0, 1]] : [];
    }
    return this.ticks % 3 === 0 ? [[this.chance(2) ? away : 0, 1], [0, 1]] : [];
  }

  private stardust(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    if (this.ticks % 2 === 0) return;
    const side = this.chance(2) ? 1 : -1;
    for (const [dx, dy] of [[0, 1], [side, 1], [-side, 0], [side, -1]]) {
      if (this.move(idx, x + dx, y + dy, cell, old, next)) return;
    }
  }

  // Mirrors Universe::shake_flowers: a landing shakes extra petals and pollen off the open flowers near it.
  private shakeFlowers(x: number, y: number, old: Uint8Array, next: Uint8Array) {
    let top = y;
    while (top > 0 && top > y - GUST_CLIMBS && !stopsGust(old[this.index(x, top - 1)])) top -= 1;
    for (let fy = Math.max(0, y - GUST_ABOVE); fy <= Math.min(this.h - 1, y + GUST_BELOW); fy += 1) {
      for (let fx = Math.max(0, x - GUST_REACH); fx <= Math.min(this.w - 1, x + GUST_REACH); fx += 1) {
        const idx = this.index(fx, fy);
        const flags = readU16(old, idx + 6);
        if (old[idx] !== MATERIAL.Flower || next[idx] !== MATERIAL.Flower || flags & (FLOWER_HUSK | CELL_FLAG.Frozen)) continue;
        if (flags & CELL_FLAG.Rooted) {
          this.shakeSeedHead(x, top, fx, fy, old[idx + 1], old, next);
          continue;
        }
        const faces: number[] = [];
        for (const [dx, dy] of GUST_FACES) {
          if (!this.inBounds(fx + dx, fy + dy)) continue;
          const face = this.index(fx + dx, fy + dy);
          if (old[face] === MATERIAL.Empty && next[face] === MATERIAL.Empty) faces.push(face);
        }
        if (!faces.length || this.isSheltered(x, top, fx, fy, old)) continue;
        const far = Math.abs(fx - x);
        const petal = this.chance(PETAL_SHAKES + Math.floor(far / PETAL_SHAKES_FADE));
        if (!petal && !this.chance(POLLEN_SHAKES + Math.floor(far / POLLEN_SHAKES_FADE))) continue;
        const face = faces[this.rand() % faces.length];
        writeCellBytes(next, face, MATERIAL.Pollen, old[idx + 1], petal ? readU16(old, idx + 4) : 150, 0,
          (flags & CELL_FLAG.Cosmic) | CELL_FLAG.Windborne | (petal ? POLLEN_PETAL : POLLEN_LIFTED) | (fx >= x ? CELL_FLAG.DriftEast : 0));
      }
    }
  }

  // Mirrors Universe::shake_seed_head: a landing flings the seeds out of a dry head, from the outside in.
  private shakeSeedHead(x: number, top: number, cx: number, cy: number, variant: number, old: Uint8Array, next: Uint8Array) {
    const shape = BLOOM_SHAPES[variant & 7];
    const east = cx >= x ? CELL_FLAG.DriftEast : 0;
    const stops = Math.max(SEED_STOPS_LEAST, SEED_STOPS - Math.floor(Math.abs(cx - x) / SEED_STOPS_FADE));
    let reached = false;
    for (let i = SEED_HEADS[variant & 7] - 1; i >= 0; i -= 1) {
      const hx = cx + shape[i][0];
      const hy = cy + shape[i][1];
      if (!this.inBounds(hx, hy)) continue;
      const at = this.index(hx, hy);
      if (!isHusk(old, at, variant) || !isHusk(next, at, variant)) continue;
      if (!reached && this.isSheltered(x, top, cx, cy, old)) return;
      reached = true;
      if (readU16(old, at + 6) & CELL_FLAG.Frozen || this.chance(stops)) return;
      let husks = SEED_HUSKS;
      for (const [sx, sy] of HUSK_FACES) {
        if (husks === 0 || !this.inBounds(hx + sx, hy + sy) || this.chance(3)) continue;
        const face = this.index(hx + sx, hy + sy);
        if (old[face] !== MATERIAL.Empty || next[face] !== MATERIAL.Empty) continue;
        writeCellBytes(next, face, MATERIAL.Pollen, variant, 150, 0, CELL_FLAG.Windborne | POLLEN_HUSK | east);
        husks -= 1;
      }
      writeCellBytes(next, at, MATERIAL.Seed, variant, SET_SEED_ENERGY, 0, (readU16(old, at + 6) & CELL_FLAG.Cosmic) | SEED_FLYING | east);
    }
  }

  // Mirrors Universe::is_sheltered.
  private isSheltered(x: number, y: number, fx: number, fy: number, old: Uint8Array) {
    const dx = fx - x;
    const dy = fy - y;
    const steps = Math.max(Math.abs(dx), Math.abs(dy));
    let thick = 0;
    for (let step = 1; step < steps; step += 1) {
      if (stopsGust(old[this.index(x + Math.trunc((dx * step) / steps), y + Math.trunc((dy * step) / steps))])) thick += 1;
    }
    return thick >= GUST_SHELTER;
  }

  private meteor(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    if (next[idx] !== MATERIAL.Meteor) return;
    if (this.move(idx, x, y + 1, cell, old, next)) return this.leaveMeteorTrail(idx, next);
    if (this.move(idx, x + (this.ticks % 2 === 0 ? 1 : -1), y + 1, cell, old, next)) return this.leaveMeteorTrail(idx, next);
    // Its own shower is not the ground: over a spark or another rock it hangs a tick, then follows. Nor is
    // a mote, which it burns up.
    // See update_meteor.
    if (this.inBounds(x, y + 1)) {
      const below = this.index(x, y + 1);
      if (next[below] === MATERIAL.Spark || next[below] === MATERIAL.Meteor) return;
      if (next[below] === MATERIAL.Pollen) {
        next.fill(0, below, below + CELL_STRIDE);
        return;
      }
      // Nor is a splash: the rock falls through it. Moonwater it lands on. See update_meteor.
      if (isAirborne(next, below)) return this.swapCells(idx, below, next);
      if (waterLike(next[below]) || next[below] === MATERIAL.Lava) this.strikePond(x, y + 1, next[below] === MATERIAL.Lava, next);
    }
    if (this.chance(METEOR_LEAVES_STARDUST)) writeCellBytes(next, idx, MATERIAL.Stardust, cell[1], 180);
    else writeCellBytes(next, idx, MATERIAL.Stone, cell[1]);
    this.shakeFlowers(x, y, old, next);
    const struck = this.sandUnder(x, y, old, next);
    const cracked = this.iceUnder(x, y, next);
    for (const nidx of this.neighbors(x, y)) {
      if (next[nidx] === MATERIAL.Meteor || isAirborne(next, nidx)) continue; // The strike spares the rest of its shower.
      // Ice it lands on breaks, and gives fire no hold. See update_meteor.
      const ice = next[nidx] === MATERIAL.Ice;
      if ((ice || old[nidx] === MATERIAL.Ice) && (cracked >= 0 || !ice || readU16(next, nidx + 6) & ICE_SPLINTER)) continue;
      if (cracked >= 0 && old[nidx] === MATERIAL.Empty) continue;
      // Nor does it burn or fuse sand it throws, or sand flying past. See update_meteor.
      if (next[nidx] === MATERIAL.Sand && old[nidx] !== MATERIAL.Glass && !(readU16(old, nidx + 6) & CELL_FLAG.Frozen) && (struck >= 0 || readU16(next, nidx + 6) & SAND_THROWN)) continue;
      if (old[nidx] === MATERIAL.Moonwater) {
        writeCellBytes(next, nidx, MATERIAL.Stardust, old[nidx + 1], 190);
      } else if (old[nidx] === MATERIAL.Empty && this.chance(METEOR_SPLASHES_FIRE)) {
        writeCellBytes(next, nidx, MATERIAL.Fire, cell[1], 190);
      } else if (heatSoftens(next, nidx, old, 72)) continue;
      else if (old[nidx] === MATERIAL.Sand && next[nidx] === MATERIAL.Sand && this.chance(METEOR_GLASSES_SAND)) {
        writeCellBytes(next, nidx, MATERIAL.Glass, old[nidx + 1]);
      } else if (old[nidx] === MATERIAL.Glass) {
        // The crack runs one pane-width further than the strike. Converting only the cells
        // the meteor physically touched turned a smashed pane into a two-cell chip.
        writeCellBytes(next, nidx, MATERIAL.Sand, old[nidx + 1]);
        const ncell = Math.floor(nidx / CELL_STRIDE);
        for (const cracked of this.neighbors(ncell % this.w, Math.floor(ncell / this.w))) {
          if (old[cracked] === MATERIAL.Glass) writeCellBytes(next, cracked, MATERIAL.Sand, old[cracked + 1]);
        }
      } else if (old[nidx] === MATERIAL.Rocket) {
        // A meteor lights the powder it lands on as a star rocket. See update_meteor.
        writeCellBytes(next, nidx, MATERIAL.Rocket, old[nidx + 1], 220, 0, CELL_FLAG.Cosmic);
      } else if (flammable(old[nidx])) {
        writeIgnitedCell(next, nidx, old[nidx], old[nidx + 1], 230, readU16(old, nidx + 6));
      }
    }
    if (struck >= 0) this.throwSand(x, struck, old, next);
    if (cracked >= 0) {
      this.crackIce(x, cracked, next);
      this.breakIce(x, cracked, next);
    }
  }

  // Mirrors Universe::sand_under: the row of the sand a landing strikes, or -1.
  private sandUnder(x: number, y: number, old: Uint8Array, next: Uint8Array) {
    for (let ground = y + 1; ground <= y + 4; ground += 1) {
      if (!this.inBounds(x, ground)) return -1;
      const at = this.index(x, ground);
      if (isPebble(next, at) || next[at] === MATERIAL.Stardust) continue;
      const strikes =
        (next[at] === MATERIAL.Sand && !(readU16(old, at + 6) & CELL_FLAG.Frozen)) ||
        (next[at] === MATERIAL.Glass && this.inBounds(x, ground + 1) && next[this.index(x, ground + 1)] === MATERIAL.Sand);
      return strikes ? ground : -1;
    }
    return -1;
  }

  // Mirrors Universe::throw_sand: a landing on sand digs a dent and throws up what was in it.
  private throwSand(x: number, ground: number, old: Uint8Array, next: Uint8Array) {
    const side = this.ticks % 2 === 0 ? 1 : -1;
    const last = SAND_DUG.length - 1;
    for (let step = 0; step <= last * 2; step += 1) {
      const off = Math.floor((step + 1) / 2);
      if (off === last && this.chance(2)) continue;
      const dx = step % 2 === 1 ? side * off : -side * off;
      let left = SAND_DUG[off];
      for (let cy = ground - 3; cy <= ground + 4; cy += 1) {
        if (!this.inBounds(x + dx, cy)) continue;
        const at = this.index(x + dx, cy);
        if (next[at] !== MATERIAL.Sand) {
          if (left === SAND_DUG[off] && liesLoose(next, at)) continue;
          break;
        }
        if (readU16(old, at + 6) & CELL_FLAG.Frozen) break;
        const flags = readU16(next, at + 6);
        if (flags & SAND_THROWN) continue;
        if (left === 0) {
          if (off < 2 && !this.chance(PIT_STAYS_SAND)) writeCellBytes(next, at, MATERIAL.Glass, next[at + 1]);
          break;
        }
        const east = dx === 0 ? this.chance(2) : dx > 0;
        writeU16(next, at + 2, this.rand() % SAND_STARTS);
        writeU16(next, at + 6, (flags & ~CELL_FLAG.DriftEast) | SAND_THROWN | (east ? CELL_FLAG.DriftEast : 0));
        left -= 1;
      }
    }
  }

  // Mirrors Universe::fly_sand: sand a meteor threw, until it lies still.
  private flySand(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    if (next[idx] !== MATERIAL.Sand) return;
    const age = readU16(cell, 2);
    const away = readU16(cell, 6) & CELL_FLAG.DriftEast ? 1 : -1;
    if (
      age < SAND_CLIMBS &&
      this.inBounds(x, y - 1) && next[this.index(x, y - 1)] === MATERIAL.Sand &&
      !(this.inBounds(x + away, y) && next[this.index(x + away, y)] === MATERIAL.Empty)
    ) {
      writeU16(next, idx + 2, this.chance(BURIED_SAND_LATE) ? SAND_CLIMBS : age % SAND_STARTS);
      return;
    }
    if ((age >= SAND_FALLS && age < SAND_HOPS) || age >= HOP_FALLS) writeU16(next, idx + 2, HOP_FALLS);
    for (const [dx, dy] of this.rideThrow(age, away)) {
      const open = this.inBounds(x + dx, y + dy) && next[this.index(x + dx, y + dy)] === MATERIAL.Empty;
      if (open && this.move(idx, x + dx, y + dy, cell, old, next)) return;
    }
    if (age < SAND_TOPS || (age >= SAND_HOPS && age < HOP_RUNS)) return;
    const under = this.inBounds(x, y + 1) ? this.index(x, y + 1) : -1;
    const onSand = under >= 0 && next[under] === MATERIAL.Sand && !(readU16(next, under + 6) & SAND_THROWN);
    if (age < SAND_FALLS && onSand && !this.chance(THROWN_SAND_LANDS)) {
      writeU16(next, idx + 2, SAND_HOPS + (this.rand() % SAND_STARTS));
      return;
    }
    writeU16(next, idx + 6, readU16(next, idx + 6) & ~(SAND_THROWN | CELL_FLAG.DriftEast));
  }

  // Mirrors Universe::ride_throw: where thrown sand tries to go this tick, best first.
  private rideThrow(age: number, away: number): [number, number][] {
    const settle: [number, number][] = [[0, 1], [away, 1], [-away, 1]];
    if (age < SAND_CLIMBS) return [[this.chance(3) ? away : 0, -1], [0, -1], [away, -1], [away, 0]];
    if (age < SAND_TOPS) return [[this.chance(2) ? away : 0, this.chance(2) ? -1 : 0], [away, 0]];
    if (age < SAND_FALLS) return [[this.chance(3) ? away : 0, 1], [0, 1], [away, 1]];
    if (age < SAND_HOPS) return settle;
    if (age < HOP_CLIMBS) return [[away, -1], [0, -1], [away, 0]];
    if (age < HOP_RUNS) return [[away, this.chance(3) ? -1 : 0], [away, 0]];
    if (age < HOP_FALLS) return [[this.chance(4) ? 0 : away, 1], [away, 1], [0, 1]];
    return settle;
  }

  // Mirrors Universe::ice_under: the row of the ice a landing strikes, or -1.
  private iceUnder(x: number, y: number, next: Uint8Array) {
    for (let ground = y + 1; ground <= y + 4; ground += 1) {
      if (!this.inBounds(x, ground)) return -1;
      const at = this.index(x, ground);
      const ice = next[at] === MATERIAL.Ice;
      const skating = ice && readU16(next, at + 6) & ICE_SPLINTER && readU16(next, at + 2) >= SPLINTER_GOES;
      if (isPebble(next, at) || next[at] === MATERIAL.Stardust || skating) continue;
      return ice ? ground : -1;
    }
    return -1;
  }

  // Mirrors Universe::crack_ice: a star of cracks, one for all the rocks that land together.
  private crackIce(x: number, ground: number, next: Uint8Array) {
    for (let cy = ground - 2; cy < ground + 9; cy += 1) {
      for (let cx = x - CRACK_SHARED; cx <= x + CRACK_SHARED; cx += 1) {
        if (!this.inBounds(cx, cy)) continue;
        const at = this.index(cx, cy);
        if (next[at] === MATERIAL.Ice && readU16(next, at + 6) & ICE_CRACKED && readU16(next, at + 2) < CRACK_FRESH) return;
      }
    }
    for (const [ax, ay, steps] of CRACK_ARMS) this.crackArm(x, ground, ax, ay, steps - 6 + (this.rand() % 12), 0, true, next);
  }

  // Mirrors Universe::crack_arm, in hundredths of a cell so both engines round alike.
  private crackArm(x: number, y: number, ax: number, ay: number, steps: number, late: number, forks: boolean, next: Uint8Array) {
    let px = x * 100;
    let py = y * 100;
    let kx = ax;
    let ky = ay;
    const fork = 5 + (this.rand() % 8);
    for (let step = 0; step < steps; step += 1) {
      if (step % 4 === 0) {
        kx = ax + ((this.rand() % 7) - 3) * 13;
        ky = ay + ((this.rand() % 7) - 3) * 13;
      }
      px += kx;
      py += ky;
      const cx = Math.floor((px + 50) / 100);
      const cy = Math.floor((py + 50) / 100);
      if (cy < y) {
        py = y * 100;
        continue;
      }
      let row = cy;
      while (row <= cy + CRACK_BENDS && this.kindOrWall(cx, row, next) !== MATERIAL.Ice) row += 1;
      if (row > cy + CRACK_BENDS) {
        const highest = ay < CRACK_SHALLOW ? cy - CRACK_BENDS : cy;
        row = cy - 1;
        while (row >= highest && this.kindOrWall(cx, row, next) !== MATERIAL.Ice) row -= 1;
        if (row < highest) {
          if (step < 5) continue; // The strike itself may have opened the first few.
          return;
        }
        ky = -Math.abs(ky);
      }
      if (row !== cy) py = row * 100;
      const at = this.index(cx, row);
      if (readU16(next, at + 6) & ICE_SPLINTER) continue;
      const wait = Math.floor((late + step) / CRACK_STEPS_A_TICK);
      writeU16(next, at + 2, CRACK_SHOWS - wait);
      writeU16(next, at + 6, readU16(next, at + 6) | ICE_CRACKED);
      if (forks && ay < CRACK_SHALLOW && step > 4 && this.chance(CRACK_LOOSENS)) this.loosenIce(cx, y, ax > 0, wait, next);
      if (forks && step === fork) {
        const slant = ay > CRACK_SHALLOW ? Math.trunc((ay * 4) / 10) : ay + 60;
        this.crackArm(cx, row, Math.trunc((ax * 7) / 10), slant, Math.trunc((steps * 45) / 100), late + step, false, next);
      }
    }
  }

  // Mirrors Universe::loosen_ice: the surface over a crack comes away just after it has gone by.
  private loosenIce(x: number, ground: number, east: boolean, wait: number, next: Uint8Array) {
    for (let cy = ground - 2; cy <= ground + 2; cy += 1) {
      if (!this.inBounds(x, cy)) continue;
      const at = this.index(x, cy);
      if (next[at] !== MATERIAL.Ice) continue;
      const bare = !this.inBounds(x, cy - 1) || liesLoose(next, this.index(x, cy - 1));
      const flags = readU16(next, at + 6);
      if (bare && !(flags & ICE_SPLINTER)) {
        writeU16(next, at + 2, SPLINTER_GOES - 3 - wait - (this.rand() % 3));
        writeU16(next, at + 6, splinterFlags(flags, east));
      }
      return;
    }
  }

  // Mirrors Universe::break_ice: the pieces the strike itself breaks off, marked where they lie.
  private breakIce(x: number, ground: number, next: Uint8Array) {
    const side = this.ticks % 2 === 0 ? 1 : -1;
    const last = ICE_BROKEN.length - 1;
    for (let step = 0; step <= last * 2; step += 1) {
      const off = Math.floor((step + 1) / 2);
      if (off === last && this.chance(2)) continue;
      const dx = step % 2 === 1 ? side * off : -side * off;
      let left = ICE_BROKEN[off];
      for (let cy = ground - 3; cy <= ground + 5; cy += 1) {
        if (!this.inBounds(x + dx, cy)) continue;
        const at = this.index(x + dx, cy);
        if (next[at] !== MATERIAL.Ice) {
          if (left === ICE_BROKEN[off] && liesLoose(next, at)) continue;
          break;
        }
        const flags = readU16(next, at + 6);
        if (flags & ICE_SPLINTER) continue;
        if (left === 0) break;
        const east = dx === 0 ? this.chance(2) : dx > 0;
        writeU16(next, at + 2, SPLINTER_GOES - 7 - off - (this.rand() % 4));
        writeU16(next, at + 6, splinterFlags(flags, east));
        left -= 1;
      }
    }
  }

  private kindOrWall(x: number, y: number, cells: Uint8Array) {
    return this.inBounds(x, y) ? cells[this.index(x, y)] : MATERIAL.Wall;
  }

  // Mirrors Universe::skate_splinter: a splinter of ice, from where it broke to where it stops.
  private skateSplinter(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    const age = readU16(cell, 2);
    if (next[idx] !== MATERIAL.Ice || age < SPLINTER_GOES) return;
    if (age === SPLINTER_GOES) {
      writeU16(next, idx + 2, SPLINTER_GOES + 1 + (this.rand() % SPLINTER_STARTS));
      return;
    }
    const away = readU16(cell, 6) & CELL_FLAG.DriftEast ? 1 : -1;
    const open = (cx: number, cy: number) => this.kindOrWall(cx, cy, next) === MATERIAL.Empty;
    const comesToRest = () => writeU16(next, idx + 6, readU16(next, idx + 6) & ~(ICE_SPLINTER | CELL_FLAG.DriftEast));
    const below = this.kindOrWall(x, y + 1, next);
    const settled = below !== MATERIAL.Empty && !(below === MATERIAL.Ice && readU16(next, this.index(x, y + 1) + 6) & ICE_SPLINTER);
    if (this.kindOrWall(x, y - 1, next) === MATERIAL.Ice && !open(x + away, y) && below !== MATERIAL.Empty) {
      writeU16(next, idx + 2, age);
      if (settled && this.chance(BURIED_SPLINTER_STAYS)) comesToRest();
      return;
    }
    if (age >= SPLINTER_SLOWS && waterLike(below)) {
      writeCellBytes(next, idx, MATERIAL.Water, cell[1], ICE_TEMP, 0, readU16(cell, 6) & FLAG_SPRING_WATER);
      return;
    }
    let pace = age & 1;
    if (below === MATERIAL.Empty || age < SPLINTER_SLOWS) pace = 2;
    else if (age < SPLINTER_DRAGS) pace = 1;
    else if (age >= SPLINTER_STOPS) {
      if (below === MATERIAL.Ice && settled) comesToRest();
      else if (settled && this.chance(SPLINTER_MELTS)) writeCellBytes(next, idx, MATERIAL.Water, cell[1], ICE_TEMP, 0, readU16(cell, 6) & FLAG_SPRING_WATER);
      return;
    }
    let cx = x;
    let cy = y;
    for (let step = 0; step < pace; step += 1) {
      if (open(cx, cy + 1)) {
        if (open(cx + away, cy + 1) && (age < SPLINTER_DRAGS || this.chance(SPLINTER_FALLS_OUT))) cx += away;
        cy += 1;
      } else if (open(cx + away, cy)) {
        cx += away;
      } else if (open(cx, cy - 1) && open(cx + away, cy - 1)) {
        cx += away;
        cy -= 1;
      } else if (open(cx, cy - 1) && age < SPLINTER_CLIMBS) {
        cy -= 1;
      } else {
        writeU16(next, idx + 2, Math.max(readU16(next, idx + 2), SPLINTER_DRAGS));
        break;
      }
    }
    const under = this.kindOrWall(cx, cy + 1, next);
    if (under !== MATERIAL.Ice && under !== MATERIAL.Empty) writeU16(next, idx + 2, age + SPLINTER_GRATES);
    if (cx !== x || cy !== y) this.move(idx, cx, cy, cell, old, next);
  }

  // A meteor occasionally sheds a spark from the cell it just left, flung straight down or
  // down and out to either side, so a shower's tail fans into a glittering cone that can
  // reach a fuse or a slick the meteor only passes. Mirrors leave_meteor_trail in lib.rs.
  private leaveMeteorTrail(vacated: number, next: Uint8Array) {
    if (next[vacated] === MATERIAL.Empty && this.chance(METEOR_TRAIL_SPARKS)) {
      writeCellBytes(next, vacated, MATERIAL.Spark, SPARK_DOWN - 1 + (this.rand() % 3), 90);
    }
  }

  private wellspring(idx: number, x: number, y: number, old: Uint8Array, next: Uint8Array) {
    const neighbors = this.neighbors(x, y);
    const chilled = neighbors.some((nidx) => old[nidx] === MATERIAL.Ice);
    const energy = readU16(old, idx + 4);
    const remembered = energy;
    const taught = (readU16(old, idx + 6) & WELLSPRING_TAUGHT) !== 0;
    if (remembered === 0) {
      // An unattuned wellspring drinks the identity of the first source material
      // that touches it, consuming that cell.
      for (const nidx of neighbors) {
        const other = old[nidx];
        if (wellspringSource(other) && next[idx] === MATERIAL.Wellspring) {
          writeU16(next, idx + 4, other);
          if (next[nidx] === other) next.fill(0, nidx, nidx + CELL_STRIDE);
          break;
        }
      }
    } else if (!taught && this.learnOrAdopt(idx, remembered, chilled, neighbors, old, next)) {
      // Learned or took up a lesson this tick; it holds still while it does.
    } else if (chilled) {
      // Stilled by the ice. A taught cell holds its lesson and restarts its hold; an untaught
      // one is still listening.
      if (taught && next[idx] === MATERIAL.Wellspring) writeU16(next, idx + 2, 0);
    } else if (wellspringSource(remembered)) {
      // A taught cell pours its lesson once free but keeps the latch for LESSON_HOLD ticks;
      // see the sim for the relapse this prevents.
      if (taught && readU16(old, idx + 2) >= LESSON_HOLD && next[idx] === MATERIAL.Wellspring) {
        writeU16(next, idx + 6, readU16(next, idx + 6) & ~WELLSPRING_TAUGHT);
      }
      // Attuned: pour the remembered material, feeding THROUGH its own body rather than
      // only into a bare face. See `apply_reactions` in sim/src/lib.rs for the
      // measurement behind this and for why there is no output cap.
      const source = remembered;
      for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) {
        let target = -1;
        for (let step = 1; step <= WELLSPRING_REACH; step++) {
          const nx = x + dx * step;
          const ny = y + dy * step;
          if (!this.inBounds(nx, ny)) break;
          const nidx = this.index(nx, ny);
          if (old[nidx] === MATERIAL.Empty && next[nidx] === MATERIAL.Empty) { target = nidx; break; }
          if (old[nidx] !== source) break;
        }
        // The roll happens only once a target exists, matching the sim, or the two RNG
        // streams part company.
        if (target >= 0 && this.chance(WELLSPRING_POUR)) {
          writeCellBytes(next, target, source, this.rand() & 3, startEnergy(source), 0, source === MATERIAL.Oil ? FLAG_SPRING_OIL : waterLike(source) ? FLAG_SPRING_WATER : 0);
        }
      }
    }
  }

  // Re-teaching a wellspring, for an attuned cell not already holding a lesson. Chilled,
  // it drinks the first touching source that is NOT what it already pours; chilled or not,
  // it takes up a different lesson a taught neighbour holds. Mirrors `learn_or_adopt` in
  // sim/src/lib.rs, which has the measurement behind it.
  private learnOrAdopt(idx: number, remembered: number, chilled: boolean, neighbors: number[], old: Uint8Array, next: Uint8Array) {
    if (next[idx] !== MATERIAL.Wellspring) return false;
    // Drinking is only for a cell with no lesson beside it; see `learn_or_adopt` for the relapse.
    const lessonBeside = neighbors.some((nidx) => old[nidx] === MATERIAL.Wellspring && (readU16(old, nidx + 6) & WELLSPRING_TAUGHT) !== 0);
    if (chilled && !lessonBeside) {
      for (const nidx of neighbors) {
        const other = old[nidx];
        if (wellspringSource(other) && other !== remembered) {
          writeU16(next, idx + 4, other);
          writeU16(next, idx + 6, readU16(next, idx + 6) | WELLSPRING_TAUGHT);
          writeU16(next, idx + 2, 0);
          if (next[nidx] === other) next.fill(0, nidx, nidx + CELL_STRIDE);
          return true;
        }
      }
    }
    // Taking up a lesson relays it, even for a cell that already remembers that material; only
    // a FRESH lesson is taken up (see `learn_or_adopt` in the sim for both reasons).
    for (const nidx of neighbors) {
      const lesson = readU16(old, nidx + 4);
      if (old[nidx] === MATERIAL.Wellspring && (readU16(old, nidx + 6) & WELLSPRING_TAUGHT) !== 0 && readU16(old, nidx + 2) <= 1) {
        writeU16(next, idx + 4, lesson);
        writeU16(next, idx + 6, readU16(next, idx + 6) | WELLSPRING_TAUGHT);
        writeU16(next, idx + 2, 0);
        return true;
      }
    }
    return false;
  }

  // Hearth masonry: a wall beside a live flame radiates gentle warmth, thawing
  // and drying its nook. It only clears flags — a hearth never ignites anything
  // or creates cells.
  private wallReact(idx: number, x: number, y: number, old: Uint8Array, next: Uint8Array) {
    if (readU16(old, idx + 6) & CELL_FLAG.Frozen) return;
    const neighbors = this.neighbors(x, y);
    // Warmth CONDUCTS along the masonry: a brick is warm if it touches the flame, or if it
    // touches a brick that does. Mirrors sim/src/lib.rs exactly, including that thawing
    // still needs strict contact, and including the manual loops — this runs for every wall
    // cell every tick and a scene can be mostly wall. It was a 5x5 proximity scan until an
    // adversarial review pointed out that a lone brick across an air gap warmed its
    // neighbour exactly like a chimney breast.
    const isFlame = (nidx: number) => {
      const other = old[nidx];
      return (
        isHot(old, nidx) ||
        (other === MATERIAL.Ember && readU16(old, nidx + 4) > 90)
      );
    };
    const touchingFlame = neighbors.some(isFlame);
    let hearth = touchingFlame;
    if (!hearth) {
      conduct: for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const bx = x + dx;
          const by = y + dy;
          if (!this.inBounds(bx, by)) continue;
          if (old[this.index(bx, by)] !== MATERIAL.Wall) continue;
          for (let fy = -1; fy <= 1; fy++) {
            for (let fx = -1; fx <= 1; fx++) {
              const nx = bx + fx;
              const ny = by + fy;
              if (!this.inBounds(nx, ny)) continue;
              if (isFlame(this.index(nx, ny))) {
                hearth = true;
                break conduct;
              }
            }
          }
        }
      }
    }
    if (!hearth) return;
    for (const nidx of neighbors) {
      const otherFlags = readU16(old, nidx + 6);
      if (otherFlags & CELL_FLAG.Frozen && touchingFlame && this.chance(WALL_THAWS_BY_FLAME)) {
        writeU16(next, nidx + 6, thawedFlags(old[nidx], readU16(next, nidx + 6)));
      } else if (otherFlags & CELL_FLAG.Wet && this.chance(WALL_DRIES_BY_FLAME)) {
        writeU16(next, nidx + 6, readU16(next, nidx + 6) & ~CELL_FLAG.Wet);
      }
    }
  }

  private steamReact(idx: number, x: number, y: number, old: Uint8Array, next: Uint8Array) {
    const neighbors = this.neighbors(x, y);
    const iceNearby = neighbors.some((nidx) => old[nidx] === MATERIAL.Ice);
    // A puff never turns back into water or ice and wets nothing, skipping those rolls, and is
    // gone when it meets ice; see the steam arm in lib.rs.
    if (readU16(old, idx + 6) & FLAG_PUFF) {
      if (iceNearby && next[idx] === MATERIAL.Steam) next.fill(0, idx, idx + CELL_STRIDE);
      return;
    }
    // One freeze roll for the whole cell, matching Rust (not one per ice neighbor).
    if (iceNearby && this.chance(STEAM_FREEZES_BY_ICE)) {
      writeCellBytes(next, idx, MATERIAL.Ice, old[idx + 1], 70);
    }
    const hotNearby = neighbors.some((nidx) => isHot(old, nidx));
    if (!iceNearby && !hotNearby) {
      for (const nidx of neighbors) {
        const other = old[nidx];
        if (other === MATERIAL.Stone || other === MATERIAL.Wall) {
          const condensation = other === MATERIAL.Stone ? 58 : 26;
          writeU16(next, nidx + 4, Math.min(255, readU16(next, nidx + 4) + condensation));
          // Condensation wets; only running water rinses soot — see the sim.
          writeU16(next, nidx + 6, readU16(next, nidx + 6) | CELL_FLAG.Wet);
          if (other === MATERIAL.Stone && this.chance(STEAM_CONDENSES_ON_STONE)) {
            writeCellBytes(next, idx, MATERIAL.Water, old[idx + 1], 50);
          }
        } else if (other === MATERIAL.Glass) {
          // Glass dew: steam fogs the pane and beads back into water, so a
          // sealed glass terrarium keeps its moisture cycling.
          writeU16(next, nidx + 4, Math.min(255, readU16(next, nidx + 4) + 46));
          writeU16(next, nidx + 6, readU16(next, nidx + 6) | CELL_FLAG.Wet);
          if (this.chance(STEAM_CONDENSES_ON_GLASS)) {
            writeCellBytes(next, idx, MATERIAL.Water, old[idx + 1], 50);
          }
        }
      }
    }
  }

  private oilReact(idx: number, x: number, y: number, old: Uint8Array, next: Uint8Array) {
    const neighbors = this.neighbors(x, y);
    // Whole-arm ignition: any hot neighbor, or any spark, sets the whole slick alight before it
    // dehydrates anything. Sparks stay out of isHot itself; see the oil arm in lib.rs.
    if (neighbors.some((nidx) => isHot(old, nidx) || old[nidx] === MATERIAL.Spark)) {
      writeCellBytes(next, idx, MATERIAL.Fire, old[idx + 1], 240);
      if (readU16(old, idx + 6) & CELL_FLAG.Cosmic) {
        // A sheened slick burns like a firework: a cosmic flame, and one spark thrown upward per cell.
        writeU16(next, idx + 6, CELL_FLAG.Cosmic);
        const dir = SHEEN_SPARK_DIRS[this.rand() % 3];
        const [dx, dy] = SPARK_DIRS[dir];
        if (this.inBounds(x + dx, y + dy)) {
          const sidx = this.index(x + dx, y + dy);
          if (old[sidx] === MATERIAL.Empty && next[sidx] === MATERIAL.Empty) writeCellBytes(next, sidx, MATERIAL.Spark, dir, 235);
        }
      }
      return;
    }
    // A sheen spreads through its slick; see the oil arm in lib.rs.
    if (
      !(readU16(old, idx + 6) & CELL_FLAG.Cosmic) &&
      neighbors.some((nidx) => old[nidx] === MATERIAL.Oil && readU16(old, nidx + 6) & CELL_FLAG.Cosmic) &&
      this.chance(SHEEN_SPREAD)
    ) {
      writeU16(next, idx + 6, readU16(next, idx + 6) | CELL_FLAG.Cosmic);
      writeU16(next, idx + 4, Math.max(36, readU16(next, idx + 4)));
    }
    for (const nidx of neighbors) {
      if (hydratable(old[nidx])) {
        writeU16(next, nidx + 4, Math.max(0, readU16(next, nidx + 4) - 28));
        writeU16(next, nidx + 6, readU16(next, nidx + 6) & ~CELL_FLAG.Wet);
      }
    }
  }

  private ice(idx: number, x: number, y: number, old: Uint8Array, next: Uint8Array) {
    const neighbors = this.neighbors(x, y);
    // Whole-arm melt: any hot neighbor thaws the ice before it can freeze anything, except a rock falling past.
    if (neighbors.some((nidx) => old[nidx] !== MATERIAL.Meteor && isHot(old, nidx))) {
      writeCellBytes(next, idx, MATERIAL.Water, old[idx + 1], 70, 0, readU16(old, idx + 6) & FLAG_SPRING_WATER);
      return;
    }
    // Ice's energy is its warmth: enough and it melts; a little, and it re-chills. See ICE_MELT.
    const warmth = readU16(old, idx + 4);
    if (warmth >= ICE_MELT) {
      writeCellBytes(next, idx, MATERIAL.Water, old[idx + 1], 60, 0, readU16(old, idx + 6) & FLAG_SPRING_WATER);
      return;
    }
    if (warmth > ICE_COLD) writeU16(next, idx + 4, Math.max(0, readU16(next, idx + 4) - 1));
    const flags = readU16(old, idx + 6);
    if (flags & ICE_SPLINTER) return; // Too small and too quick to freeze what it passes.
    if (flags & ICE_CRACKED && readU16(old, idx + 2) >= CRACK_HEALS) writeU16(next, idx + 6, readU16(next, idx + 6) & ~ICE_CRACKED);
    for (const nidx of neighbors) {
      const other = old[nidx];
      if (other === MATERIAL.Water && readU16(old, nidx + 4) <= ICE_TEMP && this.chance(ICE_FREEZES_WATER)) {
        writeCellBytes(next, nidx, MATERIAL.Ice, old[nidx + 1], 90, 0, readU16(old, nidx + 6) & FLAG_SPRING_WATER);
      } else if (other === MATERIAL.Moonwater && this.chance(ICE_FREEZES_MOONWATER)) {
        writeCellBytes(next, nidx, MATERIAL.Ice, old[nidx + 1], 110, 0, CELL_FLAG.Cosmic | (readU16(old, nidx + 6) & FLAG_SPRING_WATER));
      } else if (other === MATERIAL.Steam) {
        // A puff never frosts, and does not roll. See the ice arm in lib.rs.
        if (readU16(old, nidx + 6) & FLAG_PUFF || !this.chance(ICE_FROSTS_STEAM)) continue;
        // Frost from steam brings the steam's heat into the ice. See the ice arm in lib.rs.
        if (next[nidx] === MATERIAL.Steam) writeU16(next, idx + 4, Math.min(255, readU16(next, idx + 4) + Math.max(0, readU16(old, nidx + 4) - ICE_TEMP)));
        writeCellBytes(next, nidx, MATERIAL.Ice, old[nidx + 1], 70);
      } else if (other === MATERIAL.Stone || other === MATERIAL.Wall) {
        // Frost gets into masonry only through the water it holds; dry masonry must not fall
        // through to the generic freeze (and its roll) below. Mirrors `lib.rs`.
        if ((readU16(old, nidx + 6) & CELL_FLAG.Wet) || readU16(old, nidx + 4) > 40) {
          writeU16(next, nidx + 4, Math.max(88, readU16(next, nidx + 4)));
          writeU16(next, nidx + 6, (readU16(next, nidx + 6) | CELL_FLAG.Frozen) & ~CELL_FLAG.Scorched);
        }
      } else if (freezable(other) && this.chance(ICE_FROSTS_FREEZABLE)) {
        writeU16(next, nidx + 4, Math.max(72, readU16(next, nidx + 4)));
        writeU16(next, nidx + 6, readU16(next, nidx + 6) | CELL_FLAG.Frozen);
      }
    }
  }

  private rocket(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    if (next[idx] !== MATERIAL.Rocket || readU16(next, idx + 4) === 0) return;
    writeU16(next, idx + 4, Math.max(0, readU16(next, idx + 4) - 10));
    if (readU16(next, idx + 4) <= 96 || y === 0) {
      this.burstRocket(idx, x, y, cell, old, next);
      return;
    }
    this.lightTouchingPowder(x, y, old, next, (readU16(cell, 6) & CELL_FLAG.Cosmic) !== 0);
    const sway = this.chance(ROCKET_SWAYS) ? (this.ticks % 2 === 0 ? 1 : -1) : 0;
    let moved = false;
    let nx = x;
    for (const [dx, dy] of [[sway, -1], [0, -1], [-sway, -1]]) {
      if (this.move(idx, x + dx, y + dy, cell, old, next)) {
        moved = true;
        nx = x + dx;
        break;
      }
    }
    if (!moved && this.thrust(idx, x, y - 1, cell, old, next)) moved = true;
    if (!moved) {
      this.burstRocket(idx, x, y, cell, old, next);
      return;
    }
    // A second straight-up step per tick gives the ascent a real whoosh.
    const climbed = this.index(nx, y - 1);
    this.move(climbed, nx, y - 2, cell, old, next);
    if ((next[idx] as number) === MATERIAL.Empty) {
      if (this.chance(ROCKET_SHEDS_SPARK)) writeCellBytes(next, idx, MATERIAL.Spark, SPARK_DOWN, 110);
      else if (this.chance(ROCKET_SHEDS_SMOKE)) writeCellBytes(next, idx, MATERIAL.Smoke, cell[1], 70);
    }
  }

  // Mirrors Universe::light_touching_powder: a lit grain lights the unlit powder it touches,
  // and a star rocket passes its star to every grain it touches, lit or not, so the star runs
  // through the whole volley rather than racing the meteor's own fire ring for it.
  private lightTouchingPowder(x: number, y: number, old: Uint8Array, next: Uint8Array, star: boolean) {
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      if (!this.inBounds(x + dx, y + dy)) continue;
      const n = this.index(x + dx, y + dy);
      const unlit = (cells: Uint8Array) => cells[n] === MATERIAL.Rocket && readU16(cells, n + 4) === 0;
      if (unlit(old) && unlit(next)) writeU16(next, n + 4, 220);
      if (star && next[n] === MATERIAL.Rocket && readU16(next, n + 4) > 0) writeU16(next, n + 6, readU16(next, n + 6) | CELL_FLAG.Cosmic);
    }
  }

  // Mirrors Universe::try_thrust: a lit grain trades places with its own charge rather than
  // bursting under it, when the cell is part of the charge at both ends of the tick.
  private thrust(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    if (!this.inBounds(x, y) || next[idx] !== cell[0]) return false;
    const target = this.index(x, y);
    if (!rocketCharge(old[target]) || !rocketCharge(next[target])) return false;
    const moving = next.slice(idx, idx + CELL_STRIDE);
    next.copyWithin(idx, target, target + CELL_STRIDE);
    next.set(moving, target);
    return true;
  }

  private burstRocket(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    // The star as the rocket stands now; see burst_rocket.
    const star = readU16(next, idx + 6) & CELL_FLAG.Cosmic;
    writeCellBytes(next, idx, MATERIAL.Stardust, cell[1], 200);
    for (let dir = 0; dir < SPARK_DIRS.length; dir++) {
      const [dx, dy] = SPARK_DIRS[dir];
      for (let dist = 1; dist <= 2; dist++) {
        const nx = x + dx * dist;
        const ny = y + dy * dist;
        if (!this.inBounds(nx, ny)) continue;
        const nidx = this.index(nx, ny);
        const other = old[nidx];
        if (other === MATERIAL.Empty && next[nidx] === MATERIAL.Empty) {
          writeCellBytes(next, nidx, MATERIAL.Spark, dir, dist === 1 ? 235 : 215, 0, star);
        } else if (dist === 1 && flammable(other) && this.chance(BURST_IGNITES)) {
          writeIgnitedCell(next, nidx, other, old[nidx + 1], 200, readU16(old, nidx + 6));
        }
      }
    }
  }

  private spark(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    if (next[idx] !== MATERIAL.Spark) return;
    writeU16(next, idx + 4, Math.max(0, readU16(next, idx + 4) - 10));
    if (readU16(next, idx + 4) < 30) {
      // A star shell's sparks all burn out into stardust, so it rains glitter. See update_spark.
      if (readU16(cell, 6) & CELL_FLAG.Cosmic || this.chance(SPARK_LEAVES_STARDUST)) writeCellBytes(next, idx, MATERIAL.Stardust, cell[1], 120);
      else next.fill(0, idx, idx + CELL_STRIDE);
      return;
    }
    // A spark meeting water hisses out into a wisp of steam — fireworks sizzle
    // over a pond instead of raining fire on it.
    if (this.neighbors(x, y).some((nidx) => waterLike(old[nidx]) && !isAirborne(old, nidx))) {
      writeCellBytes(next, idx, MATERIAL.Steam, cell[1], 60);
      return;
    }
    const age = readU16(cell, 2);
    // A star shell's sparks fly out longer, so it blooms half as wide again. See update_spark.
    if (age < (readU16(cell, 6) & CELL_FLAG.Cosmic ? STAR_SHELL_FLIGHT : SHELL_FLIGHT)) {
      // Shell expansion: the spark keeps flying along its birth direction.
      const [dx, dy] = SPARK_DIRS[cell[1] & 7];
      if (!this.move(idx, x + dx, y + dy, cell, old, next)) {
        const nx = x + dx;
        const ny = y + dy;
        if (this.inBounds(nx, ny)) {
          const nidx = this.index(nx, ny);
          // Sparks landing on rocket powder light its fuse.
          if (old[nidx] === MATERIAL.Rocket && readU16(old, nidx + 4) === 0 && next[nidx] === MATERIAL.Rocket) {
            writeU16(next, nidx + 4, 220);
          }
        }
        writeU16(next, idx + 4, Math.max(0, readU16(next, idx + 4) - 30));
      }
    } else if (this.ticks % 2 === 0) {
      // Droop: spent sparks drift down, wobbling as they fade.
      const side = this.chance(2) ? 1 : -1;
      for (const [dx, dy] of [[0, 1], [side, 1]]) {
        if (this.move(idx, x + dx, y + dy, cell, old, next)) break;
      }
    }
  }

  // Emits a vapor cell above the source when that cell is open, returning the
  // emitted index (or -1) so callers can stamp extra state (e.g. cosmic pollen).
  private emitVaporFrom(sourceIdx: number, old: Uint8Array, next: Uint8Array, vaporKind: number, variant: number, energy: number) {
    const cellNumber = sourceIdx / CELL_STRIDE;
    const x = cellNumber % this.w;
    const y = Math.floor(cellNumber / this.w);
    if (y <= 0) return -1;
    // Mirrors emit_vapor_from in sim/src/lib.rs: straight up first, then the two diagonals,
    // because vapour that has nowhere directly overhead was silently dropped. No RNG here.
    for (const dx of [0, -1, 1]) {
      const nx = x + dx;
      if (!this.inBounds(nx, y - 1)) continue;
      const above = this.index(nx, y - 1);
      if (old[above] === MATERIAL.Empty && next[above] === MATERIAL.Empty) {
        writeCellBytes(next, above, vaporKind, variant, energy);
        return above;
      }
    }
    return -1;
  }

  private seed(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    // A frozen seed stops gliding and falls like any other until it thaws. See update_seed.
    if (readU16(cell, 6) & CELL_FLAG.Windborne && !(readU16(next, idx + 6) & CELL_FLAG.Frozen)) {
      if (readU16(cell, 6) & CELL_FLAG.Bedded) this.flingSeed(idx, x, y, cell, old, next);
      else this.glideSeed(idx, x, y, cell, old, next);
      return;
    }
    if (!this.inBounds(x, y + 1)) return;
    const below = old[this.index(x, y + 1)];
    // Over open air or a liquid a seed is still falling, and does nothing else until it lands.
    if (below === MATERIAL.Empty || freeLiquid(below)) {
      this.powder(idx, x, y, cell, old, next);
      return;
    }
    // Frozen is read from next (this tick's freezing counts); everything else reads
    // the old cell state so same-tick hydration does not root or germinate early.
    if (readU16(next, idx + 6) & CELL_FLAG.Frozen) return;
    const neighborKinds = this.neighbors(x, y).map((nidx) => old[nidx]);
    const flags = readU16(cell, 6);
    const age = readU16(cell, 2);
    const energy = readU16(cell, 4);
    const wet = Boolean(flags & CELL_FLAG.Wet) || energy > 70;
    const cosmic = Boolean(flags & CELL_FLAG.Cosmic) || neighborKinds.includes(MATERIAL.Moonwater) || neighborKinds.includes(MATERIAL.Stardust);

    if (wet && energy > 80 && neighborKinds.includes(MATERIAL.Fungus) && this.chance(SEED_ROTS_BY_FUNGUS)) {
      writeCellBytes(next, idx, MATERIAL.Fungus, cell[1], 90, 0, CELL_FLAG.Wet);
      return;
    }

    // Water soaks down through a seed bed. Without this a painted bed never germinates
    // at all: the seeds touching soil are buried at the bottom and never meet the water,
    // while the seeds the water does reach are sitting on other seeds. Measured on a
    // hand-painted planter, that combination produced zero rooted seeds in 3600 ticks.
    const aboveIdx = y > 0 ? this.index(x, y - 1) : -1;
    if (aboveIdx >= 0 && old[aboveIdx] === MATERIAL.Seed) {
      const aboveEnergy = readU16(old, aboveIdx + 4);
      if (aboveEnergy > SEED_SOAK_LOSS) {
        const soaked = aboveEnergy - SEED_SOAK_LOSS;
        if (soaked > readU16(next, idx + 4)) writeU16(next, idx + 4, soaked);
      }
    }

    // A wet seed is grounded either by soil directly under it or by another grounded
    // seed, so a bed is rooted as a whole and sprouts from its surface.
    const grounded =
      below === MATERIAL.Soil ||
      below === MATERIAL.Moss ||
      (below === MATERIAL.Seed && Boolean(readU16(old, this.index(x, y + 1) + 6) & CELL_FLAG.Rooted));
    if (grounded && wet) {
      writeU16(next, idx + 6, readU16(next, idx + 6) | CELL_FLAG.Rooted);
      // Only a seed with open sky above sprouts — a buried one would germinate into a
      // stalk that can never climb, wasting the bed's whole surface.
      const openAbove = aboveIdx >= 0 && isGrowable(old[aboveIdx]);
      if (openAbove && age > 30 && energy > 70 && !this.plantNearby(x, y, old, next) && this.chance(cosmic ? SEED_SPROUTS_COSMIC : SEED_SPROUTS)) {
        // Each segment costs 55, so this is a 7-to-10 cell stalk. See lib.rs.
        writeCellBytes(next, idx, MATERIAL.Stem, cell[1], STEM_BUDGET + (cell[1] & 3) * 55 + (cosmic ? 55 : 0), 0, CELL_FLAG.Rooted | (cosmic ? CELL_FLAG.Cosmic : 0));
        return;
      }
    }

    if (below === MATERIAL.Moss && wet && energy > 110 && this.chance(MOSS_SMOTHERS_SEED)) {
      writeCellBytes(next, idx, MATERIAL.Moss, cell[1], 100, 0, CELL_FLAG.Wet);
    }
  }

  // A seed a flower set glides down and away from it, rolling off the head it was set on, and
  // lands on the first ground it meets. Only the flight bits are written. See glide_seed.
  private glideSeed(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    if (this.ticks % 2 !== 0) return;
    let dir = readU16(cell, 6) & CELL_FLAG.DriftEast ? 1 : -1;
    const onPlant = this.inBounds(x, y + 1) && isPlant(old[this.index(x, y + 1)]);
    if (onPlant) {
      if (this.glideInto(idx, x + dir, y + 1, cell, old, next) || this.glideInto(idx, x + dir, y, cell, old, next)) return;
      writeU16(next, idx + 6, readU16(next, idx + 6) ^ CELL_FLAG.DriftEast);
      return;
    }
    // Every other step sails level, so a seed travels twice as far as it drops.
    const dy = (this.ticks >> 1) % 2 === 0 ? 0 : 1;
    if (this.inBounds(x + dir, y + dy) && isPlant(old[this.index(x + dir, y + dy)])) {
      dir = -dir;
      writeU16(next, idx + 6, readU16(next, idx + 6) ^ CELL_FLAG.DriftEast);
    }
    if (this.glideInto(idx, x + dir, y + dy, cell, old, next) || this.glideInto(idx, x, y + 1, cell, old, next)) return;
    writeU16(next, idx + 6, readU16(next, idx + 6) & ~(CELL_FLAG.Windborne | CELL_FLAG.DriftEast));
  }

  // Mirrors Universe::fling_seed: a seed a meteor flung out of its head.
  private flingSeed(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    const age = readU16(cell, 2);
    const below = this.inBounds(x, y + 1) ? old[this.index(x, y + 1)] : MATERIAL.Wall;
    const clear = below === MATERIAL.Empty || isGas(below) || below === MATERIAL.Pollen;
    if (age < SEED_FALLS && (clear || age < SEED_FLUNG)) {
      for (const [dx, dy] of this.rideFling(cell)) {
        if (this.glideInto(idx, x + dx, y + dy, cell, old, next)) return;
      }
      if (clear) return;
    }
    writeU16(next, idx + 6, readU16(next, idx + 6) & ~CELL_FLAG.Bedded);
  }

  // Mirrors Universe::ride_fling: where a flung seed, or the husk flying with it, tries to go, best first.
  private rideFling(cell: Uint8Array): [number, number][] {
    const age = readU16(cell, 2);
    const away = readU16(cell, 6) & CELL_FLAG.DriftEast ? 1 : -1;
    if (age < SEED_FLUNG) return [[away, this.chance(3) ? 0 : -1], [away, 0], [0, -1]];
    if (age < SEED_ARCS) return [[away, this.chance(4) ? 1 : 0], [away, 1], [0, 1]];
    return [[this.chance(3) ? 0 : away, 1], [0, 1], [away, 1]];
  }

  // Mirrors glide_into: only into open air (empty or gas at both ends of the tick), so a
  // gliding seed never deletes water that flowed in first.
  private glideInto(idx: number, nx: number, ny: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    if (!this.inBounds(nx, ny)) return false;
    const target = this.index(nx, ny);
    const open = (kind: number) => kind === MATERIAL.Empty || isGas(kind);
    return open(old[target]) && open(next[target]) && this.move(idx, nx, ny, cell, old, next);
  }

  // Another head open within reach of a crown at (x, y), last tick or already this one: a
  // rooted crown with a petal beside it, or one of another species with any petal of its head
  // still on. See head_in_reach in lib.rs.
  private headInReach(x: number, y: number, variant: number, old: Uint8Array, next: Uint8Array) {
    for (let cy = Math.max(0, y - HEAD_REACH_Y); cy <= Math.min(this.h - 1, y + HEAD_REACH_Y); cy++) {
      for (let cx = Math.max(0, x - HEAD_REACH_X); cx <= Math.min(this.w - 1, x + HEAD_REACH_X); cx++) {
        if (cx === x && cy === y) continue;
        const at = this.index(cx, cy);
        for (const cells of [old, next]) {
          if (cells[at] !== MATERIAL.Flower || !(readU16(cells, at + 6) & CELL_FLAG.Rooted)) continue;
          if (this.ownPetalBeside(cx, cy, cells[at + 1], cells) || (cells[at + 1] !== variant && this.headStillOn(cx, cy, cells[at + 1], cells))) return true;
        }
      }
    }
    return false;
  }

  // Whether any petal of the head on the crown at (x, y) is still on.
  private headStillOn(x: number, y: number, variant: number, cells: Uint8Array) {
    return BLOOM_SHAPES[variant & 7].some(([dx, dy]) => {
      if (!this.inBounds(x + dx, y + dy)) return false;
      const petal = this.index(x + dx, y + dy);
      return cells[petal] === MATERIAL.Flower && cells[petal + 1] === variant && !(readU16(cells, petal + 6) & FLOWER_HUSK);
    });
  }

  // Whether the crown at (x, y) has a petal of its own beside it: one of its species, on a face
  // its head opens. See own_petal_beside in lib.rs.
  private ownPetalBeside(x: number, y: number, variant: number, cells: Uint8Array) {
    const shape = BLOOM_SHAPES[variant & 7];
    for (const [dx, dy] of CROWN_FACES) {
      if (!this.inBounds(x + dx, y + dy) || !shape.some(([sx, sy]) => sx === dx && sy === dy)) continue;
      const petal = this.index(x + dx, y + dy);
      if (cells[petal] === MATERIAL.Flower && cells[petal + 1] === variant && !(readU16(cells, petal + 6) & FLOWER_HUSK)) return true;
    }
    return false;
  }

  // Mirrors Universe::seed_head_crown: the crown whose seed head the petal at (x, y) is part of, or -1.
  private seedHeadCrown(x: number, y: number, cells: Uint8Array) {
    const variant = cells[this.index(x, y) + 1];
    for (let i = 0; i < SEED_HEADS[variant & 7]; i += 1) {
      const [dx, dy] = BLOOM_SHAPES[variant & 7][i];
      if (!this.inBounds(x - dx, y - dy)) continue;
      const crown = this.index(x - dx, y - dy);
      if (cells[crown] === MATERIAL.Flower && readU16(cells, crown + 6) & CELL_FLAG.Rooted && cells[crown + 1] === variant) return crown;
    }
    return -1;
  }

  // Mirrors Universe::drinks_for: the middle of a dry seed head passes water down to its crown.
  private drinksFor(idx: number, old: Uint8Array, next: Uint8Array) {
    if (old[idx] !== MATERIAL.Flower || !(readU16(old, idx + 6) & FLOWER_HUSK)) return idx;
    const cell = idx / CELL_STRIDE;
    const crown = this.seedHeadCrown(cell % this.w, Math.floor(cell / this.w), old);
    const middle = crown >= 0 && (crown / CELL_STRIDE) % this.w === cell % this.w;
    return middle && next[crown] === MATERIAL.Flower ? crown : idx;
  }

  // Mirrors Universe::shed_seed_head: a crown about to open again sheds what is left of its seed head.
  private shedSeedHead(x: number, y: number, variant: number, old: Uint8Array, next: Uint8Array) {
    let shed = false;
    for (let i = 0; i < SEED_HEADS[variant & 7]; i += 1) {
      const [dx, dy] = BLOOM_SHAPES[variant & 7][i];
      if (!this.inBounds(x + dx, y + dy)) continue;
      const at = this.index(x + dx, y + dy);
      if (!isHusk(old, at, variant) || !isHusk(next, at, variant) || readU16(next, at + 6) & CELL_FLAG.Frozen) continue;
      writeCellBytes(next, at, MATERIAL.Pollen, variant, 150, 0, (readU16(old, at + 6) & CELL_FLAG.Cosmic) | POLLEN_PETAL);
      shed = true;
    }
    return shed;
  }

  // A bud waiting its turn: a rooted crown with no petal open yet and the budget to open.
  // Not a frozen one, or its frost would never lift. See is_waiting_bud in lib.rs.
  private isWaitingBud(idx: number, cells: Uint8Array) {
    const flags = readU16(cells, idx + 6);
    if (cells[idx] !== MATERIAL.Flower || !(flags & CELL_FLAG.Rooted) || flags & CELL_FLAG.Frozen || readU16(cells, idx + 4) <= CROWN_RESERVE) return false;
    const cell = idx / CELL_STRIDE;
    return !this.ownPetalBeside(cell % this.w, Math.floor(cell / this.w), cells[idx + 1], cells);
  }

  private stem(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    if (next[idx] !== MATERIAL.Stem || readU16(next, idx + 6) & CELL_FLAG.Frozen) return;
    if (!this.stemHasFooting(x, y, old)) {
      this.powder(idx, x, y, cell, old, next);
      return;
    }
    const energy = readU16(old, idx + 4);
    if (energy <= 20 || y === 0) return;
    const above = this.index(x, y - 1);
    if (!isGrowable(old[above]) || !isGrowable(next[above]) || !this.chance(STEM_GROWS)) return;
    const cosmic = Boolean(readU16(old, idx + 6) & CELL_FLAG.Cosmic);
    if (energy > 75) {
      writeCellBytes(next, above, MATERIAL.Stem, cell[1], energy - 55, 0, cosmic ? CELL_FLAG.Cosmic : 0);
      this.unfurlLeaf(x, y, cell, old, next);
    } else {
      writeCellBytes(
        next,
        above,
        MATERIAL.Flower,
        cell[1],
        cosmic ? BLOOM_ENERGY_COSMIC : BLOOM_ENERGY,
        0,
        CELL_FLAG.Rooted | (cosmic ? CELL_FLAG.Cosmic : 0)
      );
    }
    writeU16(next, idx + 4, 20);
  }

  // A stalk stands on its own base, or clings to a neighbouring stalk cell that has its
  // own footing. Leaves ride entirely on the second rule; cutting the stalk takes both
  // away at once, so a severed plant still collapses whole.
  private stemHasFooting(x: number, y: number, old: Uint8Array) {
    if (y + 1 >= this.h) return true;
    if (old[this.index(x, y + 1)] !== MATERIAL.Empty) return true;
    for (const dx of [-1, 1]) {
      const nx = x + dx;
      if (!this.inBounds(nx, y)) continue;
      const side = old[this.index(nx, y)];
      if (side !== MATERIAL.Stem && side !== MATERIAL.Flower) continue;
      if (old[this.index(nx, y + 1)] !== MATERIAL.Empty) return true;
      // A two-cell leaf's tip holds to the leaf cell beside the stalk. See lib.rs.
      const fx = nx + dx;
      if (side === MATERIAL.Stem && this.inBounds(fx, y)) {
        if (old[this.index(fx, y)] === MATERIAL.Stem && old[this.index(fx, y + 1)] !== MATERIAL.Empty) return true;
      }
    }
    return false;
  }

  // A flower cell stands on whatever is under it; a petal also hangs from its crown, at the
  // offset its bloom shape opened it at. The crown gets no sideways hold (see lib.rs).
  private flowerHasFooting(x: number, y: number, cell: Uint8Array, old: Uint8Array) {
    if (y + 1 >= this.h) return true;
    if (old[this.index(x, y + 1)] !== MATERIAL.Empty) return true;
    if (readU16(cell, 6) & CELL_FLAG.Rooted) return false;
    return BLOOM_SHAPES[cell[1] & 7].some(([dx, dy]) => {
      const cx = x - dx;
      const cy = y - dy;
      if (!this.inBounds(cx, cy)) return false;
      const crown = this.index(cx, cy);
      return old[crown] === MATERIAL.Flower && Boolean(readU16(old, crown + 6) & CELL_FLAG.Rooted) && old[crown + 1] === cell[1];
    });
  }

  // Leaves unfurl as the stalk climbs, so a grown plant reads as a plant instead of a bare
  // pole. Placement is a pure function of height — no RNG — so it cannot desynchronise the
  // two engines. Leaf energy stays under the growth threshold, so a leaf never climbs a
  // stalk of its own.
  private unfurlLeaf(x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    // A leaf at every third segment from the base, alternating sides, the lower ones two
    // cells long. See lib.rs.
    let segment = 0;
    while (segment < LEAF_SCAN && y + 1 + segment < this.h && old[this.index(x, y + 1 + segment)] === MATERIAL.Stem) segment++;
    if (segment % LEAF_EVERY !== 1) return;
    const side = (Math.floor(segment / LEAF_EVERY) + x) % 2 === 0 ? -1 : 1;
    const reaches = segment <= LEAF_LONG_UP_TO ? 2 : 1;
    for (let reach = 1; reach <= reaches; reach++) {
      const lx = x + side * reach;
      if (!this.inBounds(lx, y)) return;
      const leaf = this.index(lx, y);
      if (!isGrowable(old[leaf]) || !isGrowable(next[leaf])) return;
      writeCellBytes(next, leaf, MATERIAL.Stem, cell[1], 12, 0, readU16(cell, 6) & CELL_FLAG.Cosmic);
    }
  }

  // First empty cell around idx, scanning the canonical faces from `start`. Rotating the
  // start spreads pollen off a bloom's whole rim rather than always puffing from the same
  // corner. Returns -1 when the cell is walled in.
  private openFace(x: number, y: number, start: number, old: Uint8Array, next: Uint8Array) {
    for (let step = 0; step < FACE_OFFSETS.length; step++) {
      const [dx, dy] = FACE_OFFSETS[(start + step) % FACE_OFFSETS.length];
      const nx = x + dx;
      const ny = y + dy;
      if (!this.inBounds(nx, ny)) continue;
      const nidx = this.index(nx, ny);
      if (old[nidx] === MATERIAL.Empty && next[nidx] === MATERIAL.Empty) return nidx;
    }
    return -1;
  }

  // Next unfilled cell of this plant's bloom silhouette, in the shape's own order.
  private nextPetalSite(x: number, y: number, variant: number, old: Uint8Array, next: Uint8Array) {
    for (const [dx, dy] of BLOOM_SHAPES[variant & 7]) {
      const nx = x + dx;
      const ny = y + dy;
      if (!this.inBounds(nx, ny)) continue;
      const site = this.index(nx, ny);
      // A petal may open through the head's own drifting pollen: a mote that lands on top
      // of a bloom is wedged (the bloom is under it) and would otherwise hold the last
      // petal site until it aged out, leaving big heads one petal short at the crest.
      if (petalSiteFree(old[site]) && petalSiteFree(next[site])) return site;
    }
    return -1;
  }

  // Whether another plant already stands within PLANT_SPACING. Checks next as well as old
  // so seeds germinating in the same tick still space themselves out.
  private plantNearby(x: number, y: number, old: Uint8Array, next: Uint8Array) {
    for (let dy = -PLANT_SPACING; dy <= PLANT_SPACING; dy++) {
      for (let dx = -PLANT_SPACING; dx <= PLANT_SPACING; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (!this.inBounds(nx, ny)) continue;
        const site = this.index(nx, ny);
        for (const kind of [old[site], next[site]]) {
          if (kind === MATERIAL.Stem || kind === MATERIAL.Flower) return true;
        }
      }
    }
    return false;
  }

  private flower(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    if (next[idx] !== MATERIAL.Flower || readU16(next, idx + 6) & CELL_FLAG.Frozen) return;
    // A cut stalk's bloom falls with it; a crown that has lost its stalk is no longer rooted.
    // See update_flower in lib.rs.
    if (!this.flowerHasFooting(x, y, cell, old)) {
      writeU16(next, idx + 6, readU16(next, idx + 6) & ~CELL_FLAG.Rooted);
      this.powder(idx, x, y, cell, old, next);
      return;
    }
    const age = readU16(cell, 2);
    const energy = readU16(cell, 4);
    const flags = readU16(cell, 6);
    const cosmic = Boolean(flags & CELL_FLAG.Cosmic);

    // The crown is the one cell the stalk produced. It spends the top of its budget
    // unfurling petals into the open air around it, one per beat, so a bloom is watched
    // opening rather than appearing whole. Petals are never rooted, so only the crown
    // ever opens and a head cannot run away.
    // It waits while another head is open within reach, so neighbours take turns.
    if (flags & CELL_FLAG.Rooted && energy > CROWN_RESERVE && age > 12 && !this.headInReach(x, y, cell[1], old, next) && this.chance(cosmic ? PETAL_OPENS_COSMIC : PETAL_OPENS) && !this.shedSeedHead(x, y, cell[1], old, next)) {
      const petal = this.nextPetalSite(x, y, cell[1], old, next);
      if (petal >= 0) {
        // A head's arc starts when it opens, not when its bud formed. See lib.rs.
        if (!this.ownPetalBeside(x, y, cell[1], old)) writeU16(next, idx + 2, 0);
        writeCellBytes(next, petal, MATERIAL.Flower, cell[1], PETAL_ENERGY, 0, cosmic ? CELL_FLAG.Cosmic : 0);
        writeU16(next, idx + 4, Math.max(0, readU16(next, idx + 4) - PETAL_COST));
      }
    }

    // Pollen leaves from any open face. Straight up alone would silence a finished bloom
    // outright, because the crown is walled in by its own petals. A bud makes none: one
    // waiting its turn would spend the budget it opens with.
    if (energy > POLLEN_RESERVE && age > 24 && !(flags & FLOWER_HUSK) && (!(flags & CELL_FLAG.Rooted) || this.ownPetalBeside(x, y, cell[1], old)) && this.chance(cosmic ? POLLEN_LEAVES_COSMIC : POLLEN_LEAVES)) {
      const face = this.openFace(x, y, (cell[1] + age) % FACE_OFFSETS.length, old, next);
      if (face >= 0) {
        writeCellBytes(next, face, MATERIAL.Pollen, cell[1], 150, 0, cosmic ? CELL_FLAG.Cosmic : 0);
        writeU16(next, idx + 4, Math.max(0, readU16(next, idx + 4) - POLLEN_COST));
      }
    }

    // Wilt: a spent petal finally lets go and drifts off as a mote, so an old bloom visibly
    // thins, and what it sheds can still seed the soil under it. The petals nearest a spent
    // crown dry on the stalk instead, as its seed head. See update_flower in lib.rs.
    const husk = Boolean(flags & FLOWER_HUSK);
    if (!(flags & CELL_FLAG.Rooted) && (husk || (age > PETAL_SHED_AGE && energy < POLLEN_RESERVE))) {
      const crown = this.seedHeadCrown(x, y, old);
      if (crown >= 0 && (husk || isSpent(old, crown))) {
        writeU16(next, idx + 6, readU16(next, idx + 6) | FLOWER_HUSK);
      } else if (this.chance(SPENT_PETAL_FALLS)) {
        writeCellBytes(next, idx, MATERIAL.Pollen, cell[1], 150, 0, (flags & CELL_FLAG.Cosmic) | POLLEN_PETAL);
      }
    }
  }

  private moss(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    if (readU16(next, idx + 6) & CELL_FLAG.Frozen) return;
    // Growth reads the old cell state; only the frozen guard above reflects this tick.
    const oldEnergy = readU16(cell, 4);
    const oldFlags = readU16(cell, 6);
    if (oldFlags & CELL_FLAG.Wet && oldEnergy > 90 && this.inBounds(x, y + 1)) {
      const below = this.index(x, y + 1);
      if (old[below] === MATERIAL.Empty && next[below] === MATERIAL.Empty && this.chance(MOSS_DRIPS_DEW)) {
        writeCellBytes(next, below, MATERIAL.Water, cell[1], 26);
        writeU16(next, idx + 4, Math.max(0, readU16(next, idx + 4) - 24));
      }
    }
    const wet = Boolean(oldFlags & CELL_FLAG.Wet) || oldEnergy > 70;
    if (!(wet || this.chance(DRY_MOSS_ACTS))) return;
    let spreadsLeft = oldEnergy > 150 ? 2 : 1;
    for (const nidx of this.neighbors(x, y)) {
      const other = old[nidx];
      const dampSubstrate = Boolean(readU16(old, nidx + 6) & CELL_FLAG.Wet) || readU16(old, nidx + 4) > 40;
      // Ground under a living seed is off limits to moss spreading in as well as to soil
      // greening on its own. Guarding only the latter left the claim porous: a bed still
      // carpeted over, just from the side instead.
      const ncell = Math.floor(nidx / CELL_STRIDE);
      const softSubstrate =
        (other === MATERIAL.Soil && !this.soilIsClaimed(ncell % this.w, Math.floor(ncell / this.w), old)) ||
        other === MATERIAL.Wood;
      // Spreading moss inherits the substrate's variant, not the parent moss's.
      let spread = false;
      if (softSubstrate && (oldEnergy > 110 || dampSubstrate || this.chance(MOSS_SPREADS_SOFT))) {
        writeCellBytes(next, nidx, MATERIAL.Moss, old[nidx + 1], 70, 0, wet ? CELL_FLAG.Wet : 0);
        spread = true;
      } else if (other === MATERIAL.Stone && dampSubstrate && (oldEnergy > 120 || this.chance(MOSS_SPREADS_STONE))) {
        writeCellBytes(next, nidx, MATERIAL.Moss, old[nidx + 1], 58, 0, CELL_FLAG.Wet);
        spread = true;
      } else if (other === MATERIAL.Wall && dampSubstrate && oldEnergy > 150 && readU16(old, idx + 6) & CELL_FLAG.Cosmic) {
        // Only moonwater-charged moss takes a wall — see Universe::update_moss.
        writeCellBytes(next, nidx, MATERIAL.Moss, old[nidx + 1], 48, 0, CELL_FLAG.Wet);
        spread = true;
      }
      if (spread) {
        spreadsLeft -= 1;
        if (spreadsLeft === 0) return;
      }
    }
    // The burst: well-watered moss with nothing left to take beside it throws a patch across a
    // narrow gap, which damp moss can never cross. See update_moss in lib.rs.
    if (oldEnergy > 150 && this.chance(SPORE_ODDS)) {
      for (const [dx, dy] of SPORE_JUMPS) {
        const tx = x + dx;
        const ty = y + dy;
        if (!this.inBounds(tx, ty)) continue;
        if (!sporeGap(old[this.index(x + dx / 2, y + dy / 2)])) continue;
        const target = this.index(tx, ty);
        const other = old[target];
        const soft = (other === MATERIAL.Soil && !this.soilIsClaimed(tx, ty, old)) || other === MATERIAL.Wood;
        if (!soft || next[target] !== other) continue;
        writeCellBytes(next, target, MATERIAL.Moss, old[target + 1], 70, 0, wet ? CELL_FLAG.Wet : 0);
        return;
      }
    }
  }

  private fungus(x: number, y: number, old: Uint8Array, next: Uint8Array) {
    const idx = this.index(x, y);
    if (readU16(next, idx + 6) & CELL_FLAG.Frozen) return;
    if (readU16(old, idx + 6) & MUSHROOM_FRUIT) {
      this.mushroom(x, y, old, next);
      return;
    }
    if (!this.chance(FUNGUS_ACTS)) return;
    let hasFood = false;
    for (const nidx of this.neighbors(x, y)) {
      const other = old[nidx];
      const edible = other === MATERIAL.Seed || other === MATERIAL.Moss || other === MATERIAL.Wood || other === MATERIAL.Soil;
      if (edible && !(readU16(old, nidx + 6) & CELL_FLAG.Frozen)) hasFood = true;
      const otherWet = Boolean(readU16(old, nidx + 6) & CELL_FLAG.Wet) || readU16(old, nidx + 4) > 70;
      if (other === MATERIAL.Seed && !(readU16(old, nidx + 6) & CELL_FLAG.Frozen) && otherWet && this.chance(FUNGUS_TAKES_SEED)) {
        writeCellBytes(next, nidx, MATERIAL.Fungus, old[nidx + 1], 90, 0, CELL_FLAG.Wet);
        return;
      }
      // Moss counts as soaked past 90, not the seed's 70: update_fungus in lib.rs.
      const mossSoaked = Boolean(readU16(old, nidx + 6) & CELL_FLAG.Wet) || readU16(old, nidx + 4) > 90;
      if (other === MATERIAL.Moss && !(readU16(old, nidx + 6) & CELL_FLAG.Frozen) && (mossSoaked || readU16(old, nidx + 2) > 120) && this.chance(FUNGUS_TAKES_MOSS)) {
        writeCellBytes(next, nidx, MATERIAL.Fungus, old[nidx + 1], 80, 0, readU16(old, nidx + 6) & CELL_FLAG.Wet);
        return;
      }
      if ((other === MATERIAL.Wood || other === MATERIAL.Moss || other === MATERIAL.Soil) && !(readU16(old, nidx + 6) & CELL_FLAG.Frozen) && this.chance(FUNGUS_SPREADS)) {
        // Fairy ring: a cosmic-charged fungus occasionally sows a stardust grain
        // where it would digest, spending its charge on the gift instead of spreading.
        if (readU16(old, idx + 6) & CELL_FLAG.Cosmic && this.chance(FAIRY_RING_SOWS)) {
          writeCellBytes(next, nidx, MATERIAL.Stardust, old[nidx + 1], 180);
          writeU16(next, idx + 6, readU16(next, idx + 6) & ~CELL_FLAG.Cosmic);
        } else {
          writeCellBytes(next, nidx, MATERIAL.Fungus, old[nidx + 1], 80);
        }
        return;
      }
    }
    // Fruiting: a mat that is still feeding pushes up a mushroom. See update_fungus.
    if (hasFood && readU16(old, idx + 2) > FRUIT_AGE) {
      const own = this.fruitDesign(x, y, old, next);
      if (own >= 0 && this.chance(FRUIT_ODDS)) {
        // Looked up only on a winning roll, and rolls nothing itself.
        const cone = this.matIsChargedNear(x, y, old);
        const design = cone ? FRUIT_COSMIC_DESIGN : own;
        if (this.fruitFits(x, y - 1, design, old, next)) {
          writeCellBytes(next, this.index(x, y - 1), MATERIAL.Fungus, design, 0, 0, MUSHROOM_FRUIT | MUSHROOM_BASE | (cone ? CELL_FLAG.Cosmic : 0));
          return;
        }
      }
    }
    // Starvation collapse: an old fungus with nothing left to digest crumbles back
    // into fresh soil, closing the soil -> moss -> fungus -> soil loop.
    if (readU16(old, idx + 2) > 600 && !hasFood && this.chance(FUNGUS_STARVES)) {
      writeCellBytes(next, idx, MATERIAL.Soil, old[idx + 1], 0);
    }
  }

  // The design a mat cell would fruit if its column has room above it, else -1. See fruit_design.
  private fruitDesign(x: number, y: number, old: Uint8Array, next: Uint8Array) {
    const idx = this.index(x, y);
    const design = readU16(old, idx + 6) & CELL_FLAG.Cosmic ? FRUIT_COSMIC_DESIGN : FRUIT_DESIGNS[old[idx + 1] & 7];
    for (let dy = 1; dy <= MUSHROOM_HEADROOM[design] + 1; dy++) {
      if (y - dy < 0) return -1;
      const site = this.index(x, y - dy);
      if (!petalSiteFree(old[site]) || !petalSiteFree(next[site])) return -1;
    }
    return design;
  }

  // Whether a charged cell of the mat, itself included, lies within reach. See mat_is_charged_near.
  private matIsChargedNear(x: number, y: number, old: Uint8Array) {
    for (let cy = Math.max(0, y - FRUIT_CHARGE_Y); cy <= Math.min(this.h - 1, y + FRUIT_CHARGE_Y); cy++) {
      for (let cx = Math.max(0, x - FRUIT_CHARGE_X); cx <= Math.min(this.w - 1, x + FRUIT_CHARGE_X); cx++) {
        const at = this.index(cx, cy);
        if (old[at] === MATERIAL.Fungus && (readU16(old, at + 6) & (CELL_FLAG.Cosmic | MUSHROOM_FRUIT)) === CELL_FLAG.Cosmic) return true;
      }
    }
    return false;
  }

  // Whether every cell of the design has room and no other mushroom is within reach. See fruit_fits.
  private fruitFits(x: number, y: number, design: number, old: Uint8Array, next: Uint8Array) {
    for (const [dx, dy] of MUSHROOM_SHAPES[design]) {
      if (x + dx < 0 || y + dy < 0 || x + dx >= this.w || y + dy >= this.h) return false;
      const site = this.index(x + dx, y + dy);
      if (!petalSiteFree(old[site]) || !petalSiteFree(next[site])) return false;
    }
    for (let cy = Math.max(0, y - MUSHROOM_REACH_Y); cy <= Math.min(this.h - 1, y + MUSHROOM_REACH_Y); cy++) {
      for (let cx = Math.max(0, x - MUSHROOM_REACH_X); cx <= Math.min(this.w - 1, x + MUSHROOM_REACH_X); cx++) {
        const at = this.index(cx, cy);
        for (const cells of [old, next]) {
          if (cells[at] === MATERIAL.Fungus && readU16(cells, at + 6) & MUSHROOM_FRUIT) return false;
        }
      }
    }
    return true;
  }

  // A mushroom: its base opens the rest and rots after MUSHROOM_LIFE; the rest crumbles once
  // the base is gone. See update_mushroom.
  private mushroom(x: number, y: number, old: Uint8Array, next: Uint8Array) {
    const idx = this.index(x, y);
    if (next[idx] !== MATERIAL.Fungus) return;
    const variant = old[idx + 1];
    const flags = readU16(old, idx + 6);
    const shape = MUSHROOM_SHAPES[variant % MUSHROOM_SHAPES.length];
    if (flags & MUSHROOM_BASE) {
      const held = y + 1 < this.h && holdsMushroom(old[this.index(x, y + 1)]);
      if (!held || (readU16(old, idx + 2) > MUSHROOM_LIFE && this.chance(MUSHROOM_WILT))) {
        writeCellBytes(next, idx, MATERIAL.Soil, variant, 0);
        return;
      }
      if (this.chance(MUSHROOM_GROWS)) {
        for (const [dx, dy] of shape) {
          const nx = x + dx;
          const ny = y + dy;
          if (!this.inBounds(nx, ny)) continue;
          const site = this.index(nx, ny);
          if (petalSiteFree(old[site]) && petalSiteFree(next[site])) {
            writeCellBytes(next, site, MATERIAL.Fungus, variant, 0, 0, MUSHROOM_FRUIT | (flags & CELL_FLAG.Cosmic));
            break;
          }
        }
      }
      return;
    }
    if (!this.mushroomBaseAt(x, y, variant, old) && this.chance(MUSHROOM_CRUMBLES)) {
      writeCellBytes(next, idx, MATERIAL.Soil, variant, 0);
    }
  }

  private mushroomBaseAt(x: number, y: number, variant: number, old: Uint8Array) {
    return MUSHROOM_SHAPES[variant % MUSHROOM_SHAPES.length].some(([dx, dy]) => {
      const bx = x - dx;
      const by = y - dy;
      if (!this.inBounds(bx, by)) return false;
      const at = this.index(bx, by);
      return old[at] === MATERIAL.Fungus && (readU16(old, at + 6) & (MUSHROOM_FRUIT | MUSHROOM_BASE)) === (MUSHROOM_FRUIT | MUSHROOM_BASE) && old[at + 1] === variant;
    });
  }

  private move(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array, canSinkThroughGas = true) {
    if (!this.inBounds(x, y)) return false;
    const movingCell = next.slice(idx, idx + CELL_STRIDE);
    if (movingCell[0] !== cell[0]) return false;
    const target = this.index(x, y);
    // Water never deletes water — see Universe::try_move for why oil is not included.
    if (waterLike(movingCell[0]) && waterLike(next[target])) return false;
    // Nothing that moves deletes lava, nor oil oil — each has a sink of its own; see Universe::try_move.
    if (next[target] === MATERIAL.Lava) return false;
    // Nor a falling rock — see Universe::try_move.
    if (next[target] === MATERIAL.Meteor) return false;
    // Nor sand in flight — see Universe::try_move.
    if (next[target] === MATERIAL.Sand && readU16(next, target + 6) & SAND_THROWN) return false;
    // Nor a splinter of ice — see Universe::try_move.
    if (next[target] === MATERIAL.Ice && readU16(next, target + 6) & ICE_SPLINTER) return false;
    // Nor water a landing threw up.
    if (isAirborne(next, target)) return false;
    if (movingCell[0] === MATERIAL.Oil && next[target] === MATERIAL.Oil) return false;
    // A gas never deletes a gas — see Universe::try_move.
    if (isGas(movingCell[0]) && isGas(next[target])) return false;
    // Nor water — see Universe::try_move.
    if (isGas(movingCell[0]) && waterLike(next[target])) return false;
    // And water never deletes a gas that arrived this tick — see Universe::try_move.
    if (waterLike(movingCell[0]) && isGas(next[target]) && old[target] === MATERIAL.Empty) return false;
    // Nor does a mote delete water — see Universe::try_move.
    if (isMote(movingCell[0]) && waterLike(next[target])) return false;
    const canMove =
      old[target] === MATERIAL.Empty ||
      next[target] === MATERIAL.Empty ||
      (canSinkThroughGas && (old[target] === MATERIAL.Smoke || old[target] === MATERIAL.Steam));
    if (!canMove) return false;
    // Bubbles: sinking into gas hotter than mist that is still there trades places with it —
    // see Universe::try_move for why mist is excluded.
    const bubble = canSinkThroughGas && isGas(old[target]) && isGas(next[target]) && readU16(next, target + 4) > MIST_ENERGY;
    if (bubble) next.copyWithin(idx, target, target + CELL_STRIDE);
    else next.fill(0, idx, idx + CELL_STRIDE);
    next.set(movingCell, target);
    return true;
  }

  // Mirrors Universe::liquid_can_flow: the cells update_liquid tries, read from `old`.
  private liquidCanFlow(x: number, y: number, old: Uint8Array) {
    for (const [dx, dy] of [[0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0], [-2, 0], [2, 0]]) {
      if (this.inBounds(x + dx, y + dy) && old[this.index(x + dx, y + dy)] === MATERIAL.Empty) return true;
    }
    return false;
  }

  // Mirrors Universe::try_fall: how every grain moves. Into air it falls, into a liquid it
  // sinks, and it never overwrites a liquid — see the sim for the 213 cells that cost.
  private fall(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    if (!this.inBounds(x, y)) return false;
    if (freeLiquid(next[this.index(x, y)])) return this.sink(idx, x, y, cell, old, next);
    return this.move(idx, x, y, cell, old, next);
  }

  // Mirrors Universe::try_sink: a grain trades places with the liquid below it, which keeps
  // its own temperature and flags.
  private sink(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    if (this.ticks % SINK_EVERY !== 0 || !this.inBounds(x, y)) return false;
    if (next[idx] !== cell[0]) return false;
    const target = this.index(x, y);
    const liquid = next[target];
    if (!freeLiquid(liquid) || (old[target] !== liquid && old[target] !== MATERIAL.Empty)) return false;
    const grain = next.slice(idx, idx + CELL_STRIDE);
    const displaced = next.slice(target, target + CELL_STRIDE);
    next.set(grain, target);
    next.set(displaced, idx);
    return true;
  }

  private neighbors(x: number, y: number) {
    const out: number[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        if (this.inBounds(x + dx, y + dy)) out.push(this.index(x + dx, y + dy));
      }
    }
    return out;
  }

  private neighborHasKind(cells: Uint8Array, idx: number, kind: number) {
    const cellNumber = idx / CELL_STRIDE;
    const x = cellNumber % this.w;
    const y = Math.floor(cellNumber / this.w);
    return this.neighbors(x, y).some((nidx) => cells[nidx] === kind);
  }

}


// Eight compass directions; a spark's variant indexes its birth direction.
const SPARK_DIRS: ReadonlyArray<readonly [number, number]> = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1]
];

// Where a burning sheened slick throws its sparks (up and the upper diagonals), and how often a
// sheen spreads to a neighbouring oil cell. Mirrors lib.rs.
const SHEEN_SPARK_DIRS = [7, 0, 1] as const;
const SHEEN_SPREAD = 16;

// SPARK_DIRS index for straight down, used by trail sparks shed in flight.
const SPARK_DOWN = 4;

// Canonical face order around a cell, walked identically by petal opening and pollen
// release in both engines. Cardinals first, then diagonals: a head that fills its sides
// before its corners is rounder at every stage of opening, and the renderer can tell a
// crown from a bud as soon as the first petal lands. Opening diagonally first left a
// one-petal bloom rendering as two separate buds.
// The faces of a crown a petal of its own can sit on: never below, where its stalk stands.
const CROWN_FACES: ReadonlyArray<readonly [number, number]> = [[0, -1], [-1, 0], [1, 0]];
const FACE_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [0, -1],
  [-1, 0],
  [1, 0],
  [0, 1],
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1]
];

// Moisture lost per cell as water soaks down through a seed bed.
const SEED_SOAK_LOSS = 20;

// One open face in this many pours per tick, and how far a spring pushes through its
// own material to reach open space. Mirrors sim/src/lib.rs, which carries the
// measurement these come from.
const WELLSPRING_POUR = 7;
const WELLSPRING_REACH = 4;
// How long a re-taught spring keeps its latch once free of ice. Mirrors LESSON_HOLD in the sim.
const LESSON_HOLD = 600;

// Below this an ember has gone out: inert char that only relights from outside.
const COLD_CHAR_ENERGY = 30;
// Stored moisture that still counts as damp ground under a seed.
const SOIL_DAMP_ENERGY = 60;

// The slow world. Odds are per slow step — roughly "a few hours away" — and every
// scatter offset clears PLANT_SPACING so a sown seed lands where it can grow.
// See `Universe::slow_step` in sim/src/lib.rs for the reasoning behind the tuning.
const SLOW_CHAR_SETTLES = 6;
const SLOW_SEED_SCATTERS = 3;
const SLOW_SAND_COMPACTS = 8;
// Settling through a liquid runs on one tick in this many; a parity gate, never a roll.
const SINK_EVERY = 3;
const MIST_ODDS = 450;
// How far along its row water looks for somewhere to drop. See WATER_SEEKS in lib.rs.
const WATER_SEEKS = 32;
// Once the springs hold more water than this, what they poured mists at rest too: the scorched bit marks it. See
// SPRINGS_HOLD and FLAG_SPRING_WATER in lib.rs.
const SPRINGS_HOLD = 2150;
const FLAG_SPRING_WATER = CELL_FLAG.Scorched;
// Deep lava cools too. See LAVA_DEEP_COOLS in lib.rs.
const LAVA_DEEP_COOLS = 24;
// Surface lava creeps sideways one roll in this many. See LAVA_CREEPS in lib.rs.
const LAVA_CREEPS = 8;
// Oil a spring poured fades, and only it: the rooted bit marks it. See OIL_SPRING_FADES and
// FLAG_SPRING_OIL in lib.rs.
const OIL_SPRING_FADES = 250;
const FLAG_SPRING_OIL = CELL_FLAG.Rooted;

// Rule odds: each is one roll in N, the same names and values as lib.rs (checked by
// `npm run test:parity`).
// Fire, lava and embers.
const FIRE_SMOKES = 7;
const FIRE_BURNS_OUT = 18;
const FIRE_BOILS_MOONWATER = 2;
const FIRE_GLASSES_SAND = 7;
const LAVA_BOILS_MOONWATER = 3;
const LAVA_GLASSES_SAND = 4;
const LAVA_IGNITES = 3;
const LAVA_MELTS_STARDUST = 40;
const LAVA_EDGE_COOLS = 8;
const QUENCHED_LAVA_SETS = 3;
const COOLED_LAVA_SETS = 4;
const WALL_THAWS_BY_FLAME = 6;
const WALL_DRIES_BY_FLAME = 10;
const DOUSED_EMBER_STEAMS = 2;
const EMBER_SMOKES = 9;
// Water, ice and steam.
const HOT_WATER_STEAMS = 20;
const MOONWATER_STARS_OIL = 4;
const CHAR_WASHES = 12;
const SOOT_RINSES = 5;
const SOAKED_STONE_ERODES = 2000;
const ICE_FREEZES_WATER = 5;
const ICE_FREEZES_MOONWATER = 10;
const ICE_FROSTS_STEAM = 4;
const ICE_FROSTS_FREEZABLE = 4;
const STEAM_FREEZES_BY_ICE = 5;
const STEAM_CONDENSES_ON_STONE = 4;
const STEAM_CONDENSES_ON_GLASS = 4;
// Stardust, motes, meteors, rockets and sparks.
const STARDUST_CHARGES_LIFE = 12;
const STARDUST_CHARGES_SOIL = 14;
const STARDUST_SPARKLES_FIRE = 2;
const STARDUST_ETCHES_STONE = 12;
const STARDUST_SHEENS_OIL = 12;
const INK_SINKS = 2;
const INK_BENDS = 2;
const INK_DRIFTS_LEVEL = 4;
const INK_STOPS = 5;
const INK_SPREADS = 10;
const SETTLED_MOTE_STIRS = 3;
// A meteor's landing shakes the flowers near it. See lib.rs, which says why for each.
const GUST_REACH = 26;
const GUST_ABOVE = 34;
const GUST_BELOW = 8;
const GUST_SHELTER = 2;
const GUST_CLIMBS = 4;
const GUST_FACES: readonly (readonly [number, number])[] = [[0, 1], [1, 0], [-1, 0], [0, -1]];
const PETAL_SHAKES = 4;
const PETAL_SHAKES_FADE = 3;
const POLLEN_SHAKES = 2;
const POLLEN_SHAKES_FADE = 6;
const POLLEN_RISES = 18;
const POLLEN_HANGS = 24;
const POLLEN_BLOWS = 46;
const POLLEN_SETTLES = 95;
const PETAL_THROWN = 12;
const PETAL_SAILS = 34;
const PETAL_SETTLES = 80;
const SEED_STOPS = 5;
const SEED_STOPS_FADE = 8;
const SEED_STOPS_LEAST = 2;
const SEED_HUSKS = 2;
const SEED_FLUNG = 9;
const SEED_ARCS = 16;
const SEED_FALLS = 71;
const SAND_DUG: readonly number[] = [3, 3, 2, 1, 1];
const PEBBLE_AGE = 200;
const SAND_STARTS = 5;
const SAND_CLIMBS = 14;
const SAND_TOPS = 18;
const SAND_FALLS = 60;
const SAND_HOPS = 104;
const HOP_CLIMBS = 106;
const HOP_RUNS = 110;
const HOP_FALLS = 140;
const ICE_BROKEN: readonly number[] = [2, 2, 1, 1];
const SPLINTER_GOES = 40;
const SPLINTER_STARTS = 7;
const SPLINTER_CLIMBS = 48;
const SPLINTER_SLOWS = 50;
const SPLINTER_DRAGS = 64;
const SPLINTER_STOPS = 78;
const SPLINTER_GRATES = 6;
const CRACK_ARMS: readonly (readonly [number, number, number])[] = [[-100, 16, 34], [100, 16, 34], [-100, 60, 22], [100, 60, 22], [25, 100, 16]];
const CRACK_SHALLOW = 50;
const CRACK_STEPS_A_TICK = 3;
const CRACK_BENDS = 3;
const CRACK_SHOWS = 1000;
const CRACK_HEALS = 1150;
const CRACK_FRESH = 1024;
const CRACK_SHARED = 12;
const SPLASH_SHEETS: readonly (readonly [number, number, number, number, number])[] = [
  [4, 40, 268, 84, 4], [3, 38, 244, 74, 1], [5, 28, 206, 84, 2], [2, 24, 176, 40, 0], [0, 52, 350, 0, 4], [1, 40, 291, 3, 0], [2, 20, 192, 6, 0]
];
const SPLASH_JET = 4;
const SPLASH_JET_LATE = 19;
const SPLASH_FOOT = 40;
const SPLASH_FALL = 11;
const SPLASH_SHOWER = 8;
const SPLASH_SHARED = 9;
const SPLASH_SHARED_BIG = 13;
const SPLASH_FRESH = 44;
const RING_SHAPE: readonly number[] = [1, 2, 2, 1];
const RING_LATE = 5;
const RING_LASTS: readonly number[] = [48, 36, 28];
const SPLASH_BOWL: readonly number[] = [8, 7, 6, 5, 4, 3, 1];
const SPLASH_LASTS = 160;
const SPLASH_CALMS = 70;
const SPLASH_LEVELS = 100;
const SPRAY_TICKS = 64;
const SPRAY_ROWS = 72;
const SPRAY_RING = SPLASH_SHEETS.length;
const LAVA_CROWN = 4;
const LAVA_CROWN_FOOT: readonly number[] = [4, 6];
const LAVA_CROWN_TALL: readonly number[] = [27, 34];
const LAVA_CROWN_UP: readonly number[] = [100, 121];
const LAVA_CROWN_LEAN: readonly number[] = [41, 49];
const LAVA_BLOBS: readonly (readonly [number, number, number, number, number])[] = [
  [6, 208, 62, 10, 4], [-6, 222, 52, 10, 6], [8, 168, 98, 8, 7], [-8, 156, 106, 8, 5], [7, 240, 82, 20, 9], [-7, 214, 90, 20, 8]
];
const LAVA_BIG_BLOB = LAVA_CROWN + LAVA_BLOBS.length;
const LAVA_BIG_SIZE: readonly number[] = [20, 40];
const LAVA_BIG_UP: readonly number[] = [182, 207];
const LAVA_BIG_LATE: readonly number[] = [27, 30];
const LAVA_NECK: readonly number[] = [1, 9, 25];
const LAVA_NECK_TALL = 34;
const LAVA_FOOT = 30;
const LAVA_STRING_FOOT = 50;
const LAVA_KEEPS = 2;
const LAVA_LATER = 4;
const LAVA_HEAP = 4;
const LAVA_EDGE = 9;
const POOL_GAP = 3;
const POOL_OVER = 5;
const POOL_ROWS = 18;
const LAVA_FALL = 4;
const LAVA_BLOB_FALL = 6;
const LAVA_BOWL: readonly number[] = [11, 10, 9, 8, 7, 6, 4, 2];
const LAVA_BIG_BOWL: readonly number[] = [14, 13, 12, 11, 10, 9, 8, 6, 3];
const LAVA_ROCK = 5;
const LAVA_SHOWER = 6;
const LAVA_DUG = 9;
const LAVA_THIN: readonly (readonly [number, number, number, number, number])[] = [
  [78, 2, 0, 0, 0], [96, 2, 1, 6, 0], [88, 0, 2, 9, 9], [94, 0, 3, 12, 16]
];
const LAVA_FAR: readonly number[] = [2, 2, 0, 0, 2, 4];
const LAVA_THIN_BOWL: readonly number[] = [14];
const LAVA_THIN_STRING = 6;
const LUMP_HOLDS = 60;
const LUMP_VARIES = 8;
const SPRAY_BESIDE: readonly (readonly [number, number])[] = [[0, 0], [0, -1], [1, 0], [-1, 0], [0, 1]];
const HUSK_FACES: readonly (readonly [number, number])[] = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0]];
const METEOR_LEAVES_STARDUST = 2;
const METEOR_SPLASHES_FIRE = 3;
const METEOR_GLASSES_SAND = 2;
const PIT_STAYS_SAND = 4;
const THROWN_SAND_LANDS = 4;
const BURIED_SAND_LATE = 6;
const CRACK_LOOSENS = 4;
const BURIED_SPLINTER_STAYS = 60;
const SPLINTER_FALLS_OUT = 3;
const SPLINTER_MELTS = 60;
const METEOR_TRAIL_SPARKS = 3;
const ROCKET_SWAYS = 3;
const ROCKET_SHEDS_SPARK = 3;
const ROCKET_SHEDS_SMOKE = 2;
const BURST_IGNITES = 3;
const SPARK_LEAVES_STARDUST = 6;
// Soil, plants and fungus. A `_COSMIC` value is for a stardust-charged cell.
const SOIL_GREENS = 12;
const SOIL_GREENS_COSMIC = 7;
const SEED_SPROUTS = 8;
const SEED_SPROUTS_COSMIC = 4;
const SEED_ROTS_BY_FUNGUS = 10;
const MOSS_SMOTHERS_SEED = 12;
const STEM_GROWS = 4;
const PETAL_OPENS = 3;
const PETAL_OPENS_COSMIC = 2;
const POLLEN_LEAVES = 200;
const POLLEN_LEAVES_COSMIC = 90;
const SPENT_PETAL_FALLS = 400;
const MOSS_DRIPS_DEW = 60;
const DRY_MOSS_ACTS = 120;
const MOSS_SPREADS_SOFT = 8;
const MOSS_SPREADS_STONE = 10;
const FUNGUS_ACTS = 48;
const FUNGUS_TAKES_SEED = 4;
const FUNGUS_TAKES_MOSS = 7;
const FUNGUS_SPREADS = 5;
const FAIRY_RING_SOWS = 10;
const FUNGUS_STARVES = 20;

const MIST_ENERGY = 30;
// Hot steam billows into puffs once; see `billow` in lib.rs. A puff is marked with the rooted
// bit, a wisp that has billowed with the drift bit.
const FLAG_PUFF = CELL_FLAG.Rooted;
const FLAG_BILLOWED = CELL_FLAG.DriftEast;
const PUFF_ENERGY = 120;
const PUFF_SHAPE: readonly (readonly [number, number])[] = [
  [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1], [-2, 0], [2, 0], [0, -2], [0, 2]
];
const SCATTER_OFFSETS: readonly number[] = [6, -6, 9, -9, 12, -12, 15, -15];
const SCATTER_REACH = 14;

// A seed will not germinate this close to an existing plant. Without it every cell of a
// watered bed sprouts and the meadow becomes one solid wall of blooms with no silhouette.
// It keeps stalks seven apart; heads are wider (up to 13), so neighbours take turns. See lib.rs.
const PLANT_SPACING = 6;
// A bud waits while another head is open this close. See lib.rs.
const HEAD_REACH_X = 12;
const HEAD_REACH_Y = 10;

// How many of a flower's first petals dry on the stalk as its seed head. See SEED_HEADS in lib.rs.
export const SEED_HEADS: readonly number[] = [6, 6, 6, 11, 6, 12, 5, 6];

// Per-plant bloom silhouettes, chosen by `variant & 7`. Offsets are relative to the crown, at
// the bottom of the head, and open in listed order. Mirrors BLOOM_SHAPES in sim/src/lib.rs.
export const BLOOM_SHAPES: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  // 0 Cornflower
  [[0, -1], [-1, 0], [1, 0], [0, -2], [-1, -1], [1, -1], [0, -3], [-1, -2], [1, -2], [0, -4], [-1, -3], [1, -3], [-2, -2], [2, -2], [0, -5], [-1, -4], [1, -4], [-2, -3], [2, -3], [0, -6], [-1, -5], [1, -5], [-2, -4], [2, -4], [-3, -3], [3, -3], [0, -7], [-1, -6], [1, -6], [-2, -5], [2, -5], [-3, -4], [3, -4], [0, -8], [-1, -7], [1, -7], [-2, -6], [2, -6], [-3, -5], [3, -5], [-4, -4], [4, -4], [-1, -8], [1, -8], [-2, -7], [2, -7], [-3, -6], [3, -6], [-4, -5], [4, -5], [-1, -9], [-2, -8], [1, -9], [2, -8], [-3, -7], [3, -7], [-4, -6], [4, -6], [-5, -5], [5, -5], [-3, -8], [3, -8], [-4, -7], [4, -7], [-3, -9], [-4, -8], [3, -9], [4, -8], [-5, -7], [5, -7]],
  // 1 Poppy
  [[0, -1], [-1, 0], [1, 0], [0, -2], [-1, -1], [1, -1], [-2, 0], [2, 0], [0, -3], [-1, -2], [1, -2], [-2, -1], [2, -1], [-3, 0], [3, 0], [0, -4], [-1, -3], [1, -3], [-2, -2], [2, -2], [-3, -1], [3, -1], [0, -5], [-1, -4], [1, -4], [-2, -3], [2, -3], [-3, -2], [3, -2], [-4, -1], [4, -1], [-1, -5], [1, -5], [-2, -4], [2, -4], [-3, -3], [3, -3], [-4, -2], [4, -2], [-3, -4], [3, -4], [-4, -3], [4, -3], [-5, -2], [5, -2], [-4, -4], [4, -4], [-5, -3], [5, -3], [-4, -5], [-5, -4], [4, -5], [5, -4], [-6, -3], [6, -3], [-5, -5], [-6, -4], [5, -5], [6, -4], [-5, -6], [-6, -5], [5, -6], [6, -5], [-6, -6], [6, -6]],
  // 2 Daisy
  [[0, -1], [-1, 0], [1, 0], [0, -2], [-1, -1], [1, -1], [0, -3], [-1, -2], [1, -2], [0, -4], [-1, -3], [1, -3], [0, -5], [-1, -4], [1, -4], [-2, -3], [2, -3], [0, -6], [-1, -5], [1, -5], [-2, -4], [2, -4], [-3, -3], [3, -3], [0, -7], [-1, -6], [1, -6], [-2, -5], [2, -5], [-3, -4], [3, -4], [-4, -3], [-3, -2], [4, -3], [3, -2], [0, -8], [-1, -7], [1, -7], [-3, -5], [3, -5], [-4, -4], [4, -4], [-4, -2], [4, -2], [-1, -8], [1, -8], [-3, -6], [-4, -5], [3, -6], [4, -5], [-5, -4], [5, -4], [-5, -2], [-4, -1], [5, -2], [4, -1], [-4, -6], [4, -6], [-6, -4], [6, -4], [-4, -7], [-5, -6], [4, -7], [5, -6]],
  // 3 Sunflower
  [[0, -1], [-1, 0], [1, 0], [0, -2], [-1, -1], [1, -1], [0, -3], [-1, -2], [1, -2], [-2, -1], [2, -1], [0, -4], [-1, -3], [1, -3], [-2, -2], [2, -2], [-3, -1], [3, -1], [0, -5], [-1, -4], [1, -4], [-2, -3], [2, -3], [-3, -2], [3, -2], [-4, -1], [-3, 0], [4, -1], [3, 0], [0, -6], [-1, -5], [1, -5], [-2, -4], [2, -4], [-3, -3], [3, -3], [-4, -2], [4, -2], [0, -7], [-1, -6], [1, -6], [-2, -5], [2, -5], [-3, -4], [3, -4], [-4, -3], [4, -3], [-5, -2], [5, -2], [0, -8], [-1, -7], [1, -7], [-2, -6], [2, -6], [-3, -5], [3, -5], [-4, -4], [4, -4], [-5, -3], [5, -3], [0, -9], [-1, -8], [1, -8], [-2, -7], [2, -7], [-3, -6], [3, -6], [-4, -5], [4, -5], [-5, -4], [5, -4], [-6, -3], [6, -3], [-1, -9], [1, -9], [-2, -8], [2, -8], [-3, -7], [3, -7], [-4, -6], [4, -6], [-5, -5], [5, -5], [-1, -10], [-2, -9], [1, -10], [2, -9], [-3, -8], [3, -8], [-4, -7], [4, -7], [-5, -6], [5, -6], [-6, -5], [6, -5], [-3, -9], [3, -9], [-4, -8], [4, -8], [-5, -7], [5, -7], [-3, -10], [-4, -9], [3, -10], [4, -9], [-5, -8], [5, -8], [-6, -7], [6, -7]],
  // 4 Tulip
  [[0, -1], [-1, 0], [1, 0], [0, -2], [-1, -1], [1, -1], [0, -3], [-1, -2], [1, -2], [-2, -1], [2, -1], [0, -4], [-1, -3], [1, -3], [-2, -2], [2, -2], [0, -5], [-1, -4], [1, -4], [-2, -3], [2, -3], [-3, -2], [3, -2], [0, -6], [-1, -5], [1, -5], [-2, -4], [2, -4], [-3, -3], [3, -3], [0, -7], [-1, -6], [1, -6], [-2, -5], [2, -5], [-3, -4], [3, -4], [-4, -3], [4, -3], [0, -8], [-1, -7], [1, -7], [-2, -6], [2, -6], [-3, -5], [3, -5], [-4, -4], [4, -4], [-3, -6], [3, -6], [-4, -5], [4, -5], [-3, -7], [-4, -6], [3, -7], [4, -6], [-4, -7], [4, -7], [-4, -8], [4, -8]],
  // 5 Lavender
  [[0, -1], [-1, 0], [1, 0], [0, -2], [-1, -1], [1, -1], [0, -3], [-1, -2], [1, -2], [0, -4], [-1, -3], [1, -3], [-2, -2], [2, -2], [0, -5], [-1, -4], [1, -4], [0, -6], [-1, -5], [1, -5], [-2, -4], [2, -4], [0, -7], [-1, -6], [1, -6], [0, -8], [-1, -7], [1, -7], [-2, -6], [2, -6], [0, -9], [0, -10], [-1, -9], [1, -9]],
  // 6 Bluebell
  [[0, -1], [0, -2], [0, -3], [0, -4], [1, -3], [0, -5], [2, -3], [0, -6], [2, -2], [0, -7], [-1, -6], [3, -2], [2, -1], [0, -8], [-2, -6], [4, -2], [3, -1], [2, 0], [0, -9], [-2, -5], [4, -1], [1, -9], [-3, -5], [-2, -4], [4, 0], [1, -10], [-4, -5], [-3, -4], [-2, -3], [2, -10], [-4, -4], [3, -10], [-4, -3], [4, -10], [4, -9], [4, -8], [3, -8], [5, -8], [4, -7], [3, -7], [5, -7], [3, -6], [5, -6]],
  // 7 Cosmos
  [[0, -1], [-1, 0], [1, 0], [0, -2], [-1, -1], [1, -1], [-2, 0], [2, 0], [0, -3], [-1, -2], [1, -2], [-2, -1], [2, -1], [0, -4], [-1, -3], [1, -3], [0, -5], [-1, -4], [1, -4], [0, -6], [-1, -5], [1, -5], [-2, -4], [2, -4], [0, -7], [-1, -6], [1, -6], [-2, -5], [2, -5], [-3, -4], [3, -4], [0, -8], [-1, -7], [1, -7], [-2, -6], [2, -6], [-3, -5], [3, -5], [-4, -4], [4, -4], [0, -9], [-1, -8], [1, -8], [-3, -6], [3, -6], [-4, -5], [4, -5], [-5, -4], [-4, -3], [5, -4], [4, -3], [0, -10], [-1, -9], [1, -9], [-4, -6], [4, -6], [-5, -5], [5, -5], [-6, -4], [-5, -3], [6, -4], [5, -3], [-1, -10], [1, -10], [-2, -9], [2, -9], [-4, -7], [-5, -6], [4, -7], [5, -6], [-6, -3], [-5, -2], [6, -3], [5, -2], [-2, -10], [2, -10], [-5, -7], [-6, -6], [5, -7], [6, -6], [-5, -8], [-6, -7], [5, -8], [6, -7]],
];

// Growth may push up through standing water as well as through open air. A watered garden
// pools, and requiring bare air meant a bed only ever sprouted around the pond's dry
// margins while its whole middle stayed bare — which is what a player who waters
// generously actually sees.
function petalSiteFree(kind: number) {
  return kind === MATERIAL.Empty || kind === MATERIAL.Pollen;
}

// What a moss spore crosses: open air, gas or water, never a wall or rock. See SPORE_JUMPS.
function sporeGap(kind: number) {
  return kind === MATERIAL.Empty || isGas(kind) || waterLike(kind);
}

// What a gliding seed rolls along rather than landing on: the plant that set it.
function isPlant(kind: number) {
  return kind === MATERIAL.Flower || kind === MATERIAL.Stem;
}

function isGrowable(kind: number) {
  return kind === MATERIAL.Empty || kind === MATERIAL.Water || kind === MATERIAL.Moonwater;
}

// The bloom arc, mirroring sim/src/lib.rs. A flower loses energy once every
// BLOOM_CLOCK ticks rather than every tick, so the open → dust → wilt sequence lasts
// tens of seconds while its budget stays under the 255 the scene-import clamp assumes.
const BLOOM_CLOCK = 8;
const BLOOM_ENERGY = 250;
const BLOOM_ENERGY_COSMIC = 255;
const CROWN_RESERVE = 40;
const PETAL_ENERGY = 150;
const PETAL_COST = 1;
const POLLEN_RESERVE = 40;
const POLLEN_COST = 15;
// Mushrooms: offsets from the base in opening order, written by .tmp/mushrooms/gen.py.
// Mirrors MUSHROOM_SHAPES and its constants in sim/src/lib.rs.
export const MUSHROOM_SHAPES: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  // fly agaric, 66 cells
  [[0, -1], [-1, 0], [1, 0], [0, -2], [-1, -1], [1, -1], [-2, 0], [2, 0], [0, -3], [-1, -2], [1, -2], [0, -4], [-1, -3], [1, -3], [-2, -2], [2, -2], [0, -5], [-1, -4], [1, -4], [0, -6], [-1, -5], [1, -5], [-2, -4], [2, -4], [0, -7], [-1, -6], [1, -6], [-2, -5], [2, -5], [-3, -4], [3, -4], [0, -8], [-1, -7], [1, -7], [-2, -6], [2, -6], [-3, -5], [3, -5], [-4, -4], [4, -4], [0, -9], [-1, -8], [1, -8], [-2, -7], [2, -7], [-3, -6], [3, -6], [-4, -5], [4, -5], [-1, -9], [1, -9], [-2, -8], [2, -8], [-3, -7], [3, -7], [-4, -6], [4, -6], [-5, -5], [5, -5], [-3, -8], [3, -8], [-4, -7], [4, -7], [-5, -6], [5, -6]],
  // penny bun, 54 cells
  [[0, -1], [-1, 0], [1, 0], [0, -2], [-1, -1], [1, -1], [-2, 0], [2, 0], [0, -3], [-1, -2], [1, -2], [-2, -1], [2, -1], [-3, 0], [3, 0], [0, -4], [-1, -3], [1, -3], [-2, -2], [2, -2], [0, -5], [-1, -4], [1, -4], [-2, -3], [2, -3], [0, -6], [-1, -5], [1, -5], [-2, -4], [2, -4], [-3, -3], [3, -3], [0, -7], [-1, -6], [1, -6], [-2, -5], [2, -5], [-3, -4], [3, -4], [-1, -7], [1, -7], [-2, -6], [2, -6], [-3, -5], [3, -5], [-4, -4], [4, -4], [-2, -7], [2, -7], [-3, -6], [3, -6], [-4, -5], [4, -5]],
  // inky cap, 47 cells
  [[0, -1], [-1, 0], [1, 0], [0, -2], [-1, -1], [1, -1], [0, -3], [-1, -2], [1, -2], [0, -4], [-1, -3], [1, -3], [0, -5], [-1, -4], [1, -4], [-2, -3], [2, -3], [0, -6], [-1, -5], [1, -5], [-2, -4], [2, -4], [-3, -3], [3, -3], [0, -7], [-1, -6], [1, -6], [-2, -5], [2, -5], [-3, -4], [3, -4], [-3, -2], [3, -2], [0, -8], [-1, -7], [1, -7], [-2, -6], [2, -6], [-3, -5], [3, -5], [-3, -1], [3, -1], [-1, -8], [1, -8], [-2, -7], [2, -7]],
  // lilac parasol, 49 cells
  [[0, -1], [-1, 0], [1, 0], [0, -2], [1, -1], [2, 0], [0, -3], [0, -4], [0, -5], [-1, -4], [1, -4], [0, -6], [-1, -5], [1, -5], [-2, -4], [2, -4], [0, -7], [-1, -6], [1, -6], [-2, -5], [2, -5], [-3, -4], [3, -4], [0, -8], [-1, -7], [1, -7], [-2, -6], [2, -6], [-3, -5], [3, -5], [-4, -4], [4, -4], [-1, -8], [1, -8], [-2, -7], [2, -7], [-3, -6], [3, -6], [-4, -5], [4, -5], [-5, -4], [5, -4], [-3, -7], [3, -7], [-4, -6], [4, -6], [-5, -5], [5, -5]],
  // chanterelle, 37 cells
  [[0, -1], [-1, 0], [1, 0], [0, -2], [-1, -1], [1, -1], [0, -3], [-1, -2], [1, -2], [0, -4], [-1, -3], [1, -3], [0, -5], [-1, -4], [1, -4], [0, -6], [-1, -5], [1, -5], [-2, -4], [2, -4], [-1, -6], [1, -6], [-2, -5], [2, -5], [-2, -6], [2, -6], [-3, -5], [3, -5], [-3, -6], [3, -6], [-3, -7], [-4, -6], [3, -7], [4, -6], [-4, -7], [4, -7]],
  // blue cone, 35 cells
  [[0, -1], [0, -2], [0, -3], [0, -4], [-1, -3], [1, -3], [0, -5], [-1, -4], [1, -4], [-2, -3], [2, -3], [0, -6], [-1, -5], [1, -5], [-2, -4], [2, -4], [-3, -3], [3, -3], [0, -7], [-1, -6], [1, -6], [-2, -5], [2, -5], [-3, -4], [3, -4], [0, -8], [-1, -7], [1, -7], [-2, -6], [2, -6], [-3, -5], [3, -5], [-4, -4], [4, -4]],
];
const MUSHROOM_HEADROOM = [9, 7, 8, 8, 7, 8];
const FRUIT_DESIGNS = [0, 1, 2, 3, 4, 1, 3, 0];
const FRUIT_COSMIC_DESIGN = 5;
const FRUIT_AGE = 60;
const FRUIT_ODDS = 12;
const MUSHROOM_REACH_X = 11;
const MUSHROOM_REACH_Y = 12;
// A mushroom rising this close to a charged mat cell is the blue cone. See lib.rs.
const FRUIT_CHARGE_X = 4;
const FRUIT_CHARGE_Y = 3;
const MUSHROOM_GROWS = 2;
const MUSHROOM_LIFE = 1800;
const MUSHROOM_WILT = 200;
const MUSHROOM_CRUMBLES = 24;
const PETAL_SHED_AGE = 3600;
// A sprouting stalk's height budget, 55 a segment. See lib.rs.
const STEM_BUDGET = 365;
const STEM_BUDGET_MAX = STEM_BUDGET + 4 * 55;
// Leaves: every third segment from the base, two cells long up to segment 4 (lib.rs).
const LEAF_EVERY = 3;
const LEAF_LONG_UP_TO = 4;
const LEAF_SCAN = 16;
// Heat: water holds and shares it, and ice has a temperature. See lib.rs.
const HEAT_SHARE = 8;
// Ink: the violet stardust gives a pond, held in the energy of marked moonwater above MOONWATER_CHARGED. See lib.rs.
const MOONWATER_CHARGED = 130;
const INK_HOLDS = 125;
const INK_APART = 3;
const INK_WISP = 125;
const INK_VARIES = 6;
const INK_FILM = 2;
const INK_POOLS = 30;
const INK_TRAIL = 2;
const INK_CURL = 18;
const WATER_CHILL = 16;
const EMBER_CRACK_CLOCK = 32;
const EMBER_CRACK_FLOOR = 66;
// Whether a cell lies on one of a burnt log's cracks; mirrors `ember_crack` (wrapping u32 math).
function emberCrack(x: number, y: number) {
  return (y + ((Math.imul(x >> 2, 374761393) >>> 0) % 3)) % 3 === 0;
}
const ICE_TEMP = 40;
const MELT_SHARE = 8;
const ICE_MELT = 180;
const ICE_COLD = 110;
// How many ticks a shell's sparks fly outward, plain and star. See lib.rs.
const SHELL_FLIGHT = 6;
const STAR_SHELL_FLIGHT = 10;
// Moss's burst across a gap. See the constants of the same names in sim/src/lib.rs.
const SPORE_ODDS = 6;
const SPORE_JUMPS: ReadonlyArray<readonly [number, number]> = [[2, 0], [-2, 0], [2, 2], [-2, 2], [0, 2], [2, -2], [-2, -2], [0, -2]];
// Pollination. See the constants of the same names in sim/src/lib.rs.
const POLLINATE_AGE = 20;
const POLLINATE_ODDS = 30;
const SET_SEED_ENERGY = 40;

function range(start: number, endExclusive: number) {
  const out: number[] = [];
  const step = start < endExclusive ? 1 : -1;
  for (let x = start; step > 0 ? x < endExclusive : x > endExclusive; x += step) out.push(x);
  return out;
}

function readU16(bytes: Uint8Array, offset: number) {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function writeU16(bytes: Uint8Array, offset: number, value: number) {
  bytes[offset] = value & 255;
  bytes[offset + 1] = (value >> 8) & 255;
}

function writeIgnitedCell(next: Uint8Array, idx: number, fuelKind: number, variant: number, energy: number, fuelFlags: number) {
  if (fuelKind === MATERIAL.Wood) {
    writeCellBytes(next, idx, MATERIAL.Ember, variant, 230);
  } else if (fuelKind === MATERIAL.Rocket) {
    // Lighting rocket powder starts its fuse (energy > 0) rather than burning it in place.
    writeCellBytes(next, idx, MATERIAL.Rocket, variant, 220);
  } else {
    // A sheened slick's flame keeps its sheen whichever neighbour lights it; see ignited_cell.
    writeCellBytes(next, idx, MATERIAL.Fire, variant, energy, 0, fuelKind === MATERIAL.Oil ? fuelFlags & CELL_FLAG.Cosmic : 0);
  }
}

function inkIn(bytes: Uint8Array, idx: number) {
  return bytes[idx] === MATERIAL.Moonwater && readU16(bytes, idx + 6) & MOONWATER_INK ? Math.max(0, readU16(bytes, idx + 4) - MOONWATER_CHARGED) : 0;
}

function writeCellBytes(bytes: Uint8Array, idx: number, kind: number, variant = 0, energy = 0, age = 0, flags = 0) {
  bytes[idx] = kind;
  bytes[idx + 1] = variant;
  writeU16(bytes, idx + 2, age);
  writeU16(bytes, idx + 4, energy);
  writeU16(bytes, idx + 6, flags);
}

function startEnergy(kind: number) {
  if (kind === MATERIAL.Fire) return 240;
  if (kind === MATERIAL.Lava || kind === MATERIAL.Meteor) return 255;
  if (kind === MATERIAL.Smoke) return 90;
  if (kind === MATERIAL.Steam) return 160;
  if (kind === MATERIAL.Stardust) return 190;
  if (kind === MATERIAL.Pollen) return 150;
  if (kind === MATERIAL.Moonwater) return 120;
  if (kind === MATERIAL.Seed) return 50;
  if (kind === MATERIAL.Moss || kind === MATERIAL.Fungus) return 70;
  if (kind === MATERIAL.Flower) return BLOOM_ENERGY;
  return 0;
}

function flammable(kind: number) {
  return kind === MATERIAL.Wood || kind === MATERIAL.Moss || kind === MATERIAL.Seed || kind === MATERIAL.Stem || kind === MATERIAL.Fungus || kind === MATERIAL.Flower || kind === MATERIAL.Oil || kind === MATERIAL.Rocket;
}

function wellspringSource(kind: number) {
  return (
    kind === MATERIAL.Sand ||
    kind === MATERIAL.Water ||
    kind === MATERIAL.Soil ||
    kind === MATERIAL.Fire ||
    kind === MATERIAL.Lava ||
    kind === MATERIAL.Oil ||
    kind === MATERIAL.Seed ||
    kind === MATERIAL.Stardust ||
    kind === MATERIAL.Meteor ||
    kind === MATERIAL.Moonwater ||
    kind === MATERIAL.Rocket
  );
}

// What a mushroom's base stands on: anything solid. See holds_mushroom.
function holdsMushroom(kind: number) {
  return kind !== MATERIAL.Empty && !isGas(kind) && !freeLiquid(kind) && !isMote(kind);
}

function waterLike(kind: number) {
  return kind === MATERIAL.Water || kind === MATERIAL.Moonwater;
}

// Mirrors Splash and Spray in lib.rs.
type Splash = { x: number; y: number; beat: number; lava: boolean; size: number; reach: readonly number[]; big: boolean; dug: number; sprung: boolean; waiting: Spray[] };
type Spray = { root: number; mark: number; late: number; way: number; foot: number; rise: number; up: number; out: number; fall: number };

function sheetTall(sheet: number, big: boolean) {
  const tall = SPLASH_SHEETS[sheet][1];
  return big ? Math.floor((tall * 27) / 20) : tall;
}

function newSpray(sheet: number, row: number, big: boolean, way: number): Spray {
  const [foot, , speed, lean, loose] = SPLASH_SHEETS[sheet];
  const tall = sheetTall(sheet, big);
  const fast = big ? Math.floor((speed * 6) / 5) : speed;
  const leans = big ? Math.floor((lean * 13) / 10) : lean;
  const left = Math.max(0, tall - row);
  const ahead = Math.max(0, loose - row);
  return {
    root: 0,
    mark: (sheet * SPRAY_ROWS + row) * SPRAY_TICKS,
    late: sheet < SPLASH_JET ? 0 : SPLASH_JET_LATE,
    way,
    foot: way * (foot + (big && sheet < SPLASH_JET ? 3 : 0)),
    rise: 0,
    up: SPLASH_FOOT + Math.floor(((fast - SPLASH_FOOT) * left) / tall) + 14 * ahead,
    out: Math.floor((leans * left * left) / (tall * tall)) + Math.floor((leans * ahead) / 16),
    fall: SPLASH_FALL
  };
}

// Mirrors Spray::molten: the same for lava.
function moltenSpray(part: number, row: number, big: boolean, way: number): Spray {
  const size = big ? 1 : 0;
  const mark = (part * SPRAY_ROWS + row) * SPRAY_TICKS;
  if (part < LAVA_CROWN) {
    const tall = LAVA_CROWN_TALL[size];
    const lean = LAVA_CROWN_LEAN[size];
    const left = tall - row;
    const foot = way * (LAVA_CROWN_FOOT[size] + part);
    return {
      root: foot,
      mark,
      late: 0,
      way,
      foot,
      rise: 0,
      up: LAVA_FOOT + Math.trunc((LAVA_CROWN_UP[size] * left) / tall),
      out: 4 + Math.trunc((lean * (3 * left * left + left * tall)) / (4 * tall * tall)),
      fall: LAVA_FALL
    };
  }
  if (part < LAVA_BIG_BLOB) {
    const [foot, speed, leans, lump, late] = LAVA_BLOBS[part - LAVA_CROWN];
    const up = big ? Math.floor((speed * 59) / 50) : speed;
    const lean = big ? Math.floor((leans * 6) / 5) : leans;
    const blob = { root: foot, mark, late, way, foot, rise: 0, up, out: lean, fall: LAVA_BLOB_FALL };
    const at = lumpCell(lump, row);
    if (at) return { ...blob, foot: foot + way * at[0], rise: -at[1] };
    const string = Math.floor(up / 15);
    const left = string - 1 - (row - lumpCells(lump));
    return { ...blob, up: LAVA_STRING_FOOT + Math.trunc(((up - LAVA_STRING_FOOT) * left) / string), out: Math.trunc((lean * left) / string) };
  }
  const up = LAVA_BIG_UP[size];
  const middle = { root: 0, mark, late: LAVA_BIG_LATE[size], way, foot: 0, rise: 0, up, out: 0, fall: LAVA_FALL };
  if (part === LAVA_BIG_BLOB) {
    const [dx, dy] = lumpCell(LAVA_BIG_SIZE[size], row) ?? [0, 0];
    return { ...middle, foot: dx, rise: -dy };
  }
  return { ...middle, foot: way * (part - LAVA_BIG_BLOB - 1), up: up - Math.trunc((row * (up - LAVA_FOOT)) / LAVA_NECK_TALL) };
}

// Mirrors Splash::bowl: how far out each pass of the digging goes.
function bowlOf(splash: Splash) {
  if (!splash.lava) return SPLASH_BOWL;
  return splash.size < LAVA_ROCK ? LAVA_THIN_BOWL : splash.big ? LAVA_BIG_BOWL : LAVA_BOWL;
}

// Mirrors Splash::holds: whether a cell is in the pool, between its banks and no higher than it stood.
function holds(splash: Splash, x: number, y: number) {
  return y >= splash.y && x - splash.x >= -splash.reach[0] && x - splash.x <= splash.reach[1];
}

// Mirrors Splash::heap: how high the lava may heap up in a column, over where the pool stood.
function heap(splash: Splash, x: number) {
  const off = x - splash.x;
  return off - LAVA_EDGE < -splash.reach[0] || off + LAVA_EDGE > splash.reach[1] ? 0 : LAVA_HEAP;
}

// Mirrors Splash::fit: a cell of lava, going up only as high as its pool is deep, and out only as far as it goes.
function fit(splash: Splash, spray: Spray): Spray {
  if (!splash.lava) return spray;
  const tall = splash.size < LAVA_ROCK ? LAVA_THIN[splash.size - 1][0] : 100;
  const reach = splash.reach[spray.way > 0 ? 1 : 0] - LAVA_KEEPS;
  const moves = isBlob(spray) ? spray.way * Math.min(0, reach - Math.abs(spray.root)) : 0;
  // All of it leans in as much as the blob that goes furthest has to, or one flies through another.
  const far = moltenSpray(LAVA_CROWN + LAVA_FAR[splash.size - 1], 0, splash.big, spray.way);
  const lands = Math.trunc((far.out * (Math.trunc((far.up * tall) / (100 * far.fall)) + LAVA_LATER)) / 100);
  const room = Math.max(0, reach - Math.abs(far.root));
  return {
    ...spray,
    root: spray.root + moves,
    foot: spray.foot + moves,
    up: Math.trunc((spray.up * tall) / 100),
    out: lands > room ? Math.trunc((spray.out * room) / lands) : spray.out
  };
}

// Mirrors Spray::is_blob and Spray::is_lump: whether a cell is part of a blob the crown throws, and of the round of
// any blob, not its string or its neck.
function isBlob(spray: Spray) {
  const part = Math.floor(spray.mark / (SPRAY_ROWS * SPRAY_TICKS));
  return part >= LAVA_CROWN && part < LAVA_BIG_BLOB;
}

function isLump(spray: Spray) {
  const part = Math.floor(spray.mark / (SPRAY_ROWS * SPRAY_TICKS));
  const row = Math.floor(spray.mark / SPRAY_TICKS) % SPRAY_ROWS;
  return part === LAVA_BIG_BLOB || (isBlob(spray) && lumpCell(LAVA_BLOBS[part - LAVA_CROWN][3], row) !== null);
}

// Mirrors Spray::groups: all of a splash of a size, in the order it is dug. What goes whole or not at all is a group.
function moltenGroups(size: number) {
  const big = size === LAVA_SHOWER;
  const all: Spray[][] = [];
  const lump = (blob: number) => Array.from({ length: lumpCells(LAVA_BLOBS[blob][3]) }, (_, row) => moltenSpray(LAVA_CROWN + blob, row, big, Math.sign(LAVA_BLOBS[blob][0])));
  const string = (blob: number, long: number) => {
    const from = lumpCells(LAVA_BLOBS[blob][3]);
    for (let row = from; row < from + long; row += 1) all.push([moltenSpray(LAVA_CROWN + blob, row, big, Math.sign(LAVA_BLOBS[blob][0]))]);
  };
  const middle = Array.from({ length: lumpCells(LAVA_BIG_SIZE[big ? 1 : 0]) }, (_, row) => moltenSpray(LAVA_BIG_BLOB, row, big, 1));
  if (size < LAVA_ROCK) {
    const [, blob, columns, rows, neck] = LAVA_THIN[size - 1];
    all.push(lump(blob), lump(blob + 1));
    if (neck > 0) all.push(middle);
    for (let row = 0; row < rows; row += 1) for (let part = 0; part < columns; part += 1) for (const way of [1, -1]) all.push([moltenSpray(part, row, false, way)]);
    for (let row = 1; row < neck; row += 1) all.push([moltenSpray(LAVA_BIG_BLOB + 1, row, false, 1)]);
    for (const at of [blob, blob + 1]) string(at, LAVA_THIN_STRING);
    return all;
  }
  for (let blob = 0; blob < (big ? 6 : 4); blob += 1) {
    const speed = LAVA_BLOBS[blob][1];
    all.push(lump(blob));
    string(blob, Math.floor((big ? Math.floor((speed * 59) / 50) : speed) / 15) - 1);
  }
  const tall = LAVA_CROWN_TALL[big ? 1 : 0];
  for (let row = 0; row < tall; row += 1) {
    for (let part = 0; part < LAVA_CROWN; part += 1) {
      if (part < LAVA_CROWN - 1 || row * 4 <= tall * 3) for (const way of [1, -1]) all.push([moltenSpray(part, row, big, way)]);
    }
  }
  all.push(middle);
  for (let row = 1; row < LAVA_NECK_TALL; row += 1) {
    for (let column = 0; column < LAVA_NECK.length; column += 1) {
      for (const way of [1, -1]) if (row >= LAVA_NECK[column] && (column > 0 || way === 1)) all.push([moltenSpray(LAVA_BIG_BLOB + 1 + column, row, big, way)]);
    }
  }
  return all;
}

// Mirrors lump_cell: the cells of a round blob, a row at a time from the top left.
function lumpCell(size: number, nth: number): [number, number] | null {
  const odd = size % 4 === 2 ? 1 : 0;
  let left = nth;
  for (let dy = -3; dy <= 3; dy += 1) {
    for (let dx = -3; dx <= 3; dx += 1) {
      if ((2 * dx + odd) ** 2 + (2 * dy + odd) ** 2 > size) continue;
      if (left === 0) return [dx, dy];
      left -= 1;
    }
  }
  return null;
}

function lumpCells(size: number) {
  let count = 0;
  while (lumpCell(size, count)) count += 1;
  return count;
}

function sprayOf(cells: Uint8Array, at: number) {
  const place = Math.floor(readU16(cells, at + 2) / SPRAY_TICKS);
  const flags = readU16(cells, at + 6);
  const make = cells[at] === MATERIAL.Lava ? moltenSpray : newSpray;
  return make(Math.floor(place / SPRAY_ROWS), place % SPRAY_ROWS, (flags & BIG_SPLASH) !== 0, flags & CELL_FLAG.DriftEast ? 1 : -1);
}

function sprayOut(spray: Spray, t: number) {
  return spray.way * Math.trunc((spray.out * t + 50) / 100);
}

function sprayUp(spray: Spray, t: number) {
  return Math.floor((spray.up * t - spray.fall * t * t + 50) / 100) + spray.rise;
}

function isAirborne(cells: Uint8Array, at: number) {
  return (waterLike(cells[at]) || cells[at] === MATERIAL.Lava) && (readU16(cells, at + 6) & AIRBORNE) !== 0;
}

// Mirrors is_still in lib.rs.
function isStill(cells: Uint8Array, at: number, lava: boolean) {
  return (lava ? cells[at] === MATERIAL.Lava : waterLike(cells[at])) && !isAirborne(cells, at);
}

// Mirrors is_hot in lib.rs: lava in the air touches nothing.
function isHot(cells: Uint8Array, at: number) {
  return cells[at] === MATERIAL.Fire || (cells[at] === MATERIAL.Lava && !isAirborne(cells, at)) || cells[at] === MATERIAL.Meteor;
}

// Mirrors bowl_column in lib.rs.
function bowlColumn(bowl: readonly number[], dug: number) {
  let left = dug % bowl.reduce((sum, reach) => sum + 2 * reach + 1, 0);
  for (const reach of bowl) {
    if (left <= 2 * reach) return left % 2 === 1 ? (left + 1) / 2 : -left / 2;
    left -= 2 * reach + 1;
  }
  return 0;
}

// Mirrors is_spent and is_husk in lib.rs.
function isSpent(cells: Uint8Array, at: number) {
  return readU16(cells, at + 2) > PETAL_SHED_AGE && readU16(cells, at + 4) < POLLEN_RESERVE;
}

function isHusk(cells: Uint8Array, at: number, variant: number) {
  return cells[at] === MATERIAL.Flower && cells[at + 1] === variant && (readU16(cells, at + 6) & (CELL_FLAG.Rooted | FLOWER_HUSK)) === FLOWER_HUSK;
}

// Mirrors stops_gust in lib.rs.
function stopsGust(kind: number) {
  return kind === MATERIAL.Wall || kind === MATERIAL.Stone || kind === MATERIAL.Glass || kind === MATERIAL.Wood;
}

// Mirrors is_pebble and lies_loose in lib.rs.
function isPebble(cells: Uint8Array, idx: number) {
  return cells[idx] === MATERIAL.Stone && readU16(cells, idx + 2) < PEBBLE_AGE;
}

function liesLoose(cells: Uint8Array, idx: number) {
  const kind = cells[idx];
  return kind === MATERIAL.Empty || isGas(kind) || isMote(kind) || isPebble(cells, idx) || kind === MATERIAL.Fire || kind === MATERIAL.Spark;
}

// Mirrors gives_way in lib.rs.
function givesWay(cells: Uint8Array, idx: number, lava: boolean) {
  return liesLoose(cells, idx) || isStill(cells, idx, lava) || isAirborne(cells, idx) || cells[idx] === MATERIAL.Meteor;
}

// Mirrors splinter_flags in lib.rs.
function splinterFlags(flags: number, east: boolean) {
  return (flags & (CELL_FLAG.Cosmic | FLAG_SPRING_WATER)) | ICE_SPLINTER | (east ? CELL_FLAG.DriftEast : 0);
}

// Mirrors is_mote: pollen and stardust, which float on a pond instead of sinking.
function isMote(kind: number) {
  return kind === MATERIAL.Pollen || kind === MATERIAL.Stardust;
}

// Mirrors is_rocket_charge: what a climbing rocket grain shoves aside (see Universe::try_thrust).
function rocketCharge(kind: number) {
  return (
    kind === MATERIAL.Rocket ||
    kind === MATERIAL.Fire ||
    kind === MATERIAL.Stardust ||
    kind === MATERIAL.Spark ||
    kind === MATERIAL.Smoke
  );
}

function isGas(kind: number) {
  return kind === MATERIAL.Smoke || kind === MATERIAL.Steam;
}

// Mirrors is_free_liquid: water, moonwater and oil, the liquids a grain sinks through and
// never overwrites. Never lava, which reacts.
function freeLiquid(kind: number) {
  return waterLike(kind) || kind === MATERIAL.Oil;
}

function absorbent(kind: number) {
  return kind === MATERIAL.Wall || kind === MATERIAL.Sand || kind === MATERIAL.Wood || kind === MATERIAL.Stone || kind === MATERIAL.Glass;
}

function hydratable(kind: number) {
  return (
    kind === MATERIAL.Wall ||
    kind === MATERIAL.Sand ||
    kind === MATERIAL.Soil ||
    kind === MATERIAL.Wood ||
    kind === MATERIAL.Stone ||
    kind === MATERIAL.Moss ||
    kind === MATERIAL.Seed ||
    kind === MATERIAL.Fungus ||
    kind === MATERIAL.Flower
  );
}

function sootable(kind: number) {
  return kind === MATERIAL.Wall || kind === MATERIAL.Stone || kind === MATERIAL.Wood;
}

function freezable(kind: number) {
  return (
    kind === MATERIAL.Wall ||
    kind === MATERIAL.Sand ||
    kind === MATERIAL.Soil ||
    kind === MATERIAL.Stone ||
    kind === MATERIAL.Wood ||
    kind === MATERIAL.Seed ||
    kind === MATERIAL.Stem ||
    kind === MATERIAL.Moss ||
    kind === MATERIAL.Fungus ||
    kind === MATERIAL.Flower ||
    kind === MATERIAL.Oil
  );
}

function scorchable(kind: number) {
  return (
    kind === MATERIAL.Wall ||
    kind === MATERIAL.Sand ||
    kind === MATERIAL.Soil ||
    kind === MATERIAL.Stone ||
    kind === MATERIAL.Wood ||
    kind === MATERIAL.Seed ||
    kind === MATERIAL.Stem ||
    kind === MATERIAL.Moss ||
    kind === MATERIAL.Fungus ||
    kind === MATERIAL.Flower
  );
}

function burnChance(kind: number) {
  if (kind === MATERIAL.Oil) return 2;
  if (kind === MATERIAL.Rocket) return 3;
  if (kind === MATERIAL.Fungus || kind === MATERIAL.Flower) return 5;
  if (kind === MATERIAL.Moss) return 7;
  if (kind === MATERIAL.Seed) return 8;
  return 10;
}

function heatSoftens(next: Uint8Array, idx: number, old: Uint8Array, heat: number) {
  const kind = old[idx];
  if (kind === MATERIAL.Ice) {
    writeCellBytes(next, idx, MATERIAL.Water, old[idx + 1], Math.max(40, heat), 0, readU16(old, idx + 6) & FLAG_SPRING_WATER);
    return true;
  }
  const flags = readU16(old, idx + 6);
  if (!freezable(kind) && !scorchable(kind)) return false;
  if (flags & CELL_FLAG.Frozen) {
    // Two hot rounds should crack a frost-stressed wall: lava's heat 72 crumbles
    // it in two, and fire (heat 42) in three, once the melt heat has accumulated.
    if (kind === MATERIAL.Wall && readU16(next, idx + 4) + heat > 150) {
      writeCellBytes(next, idx, MATERIAL.Stone, old[idx + 1], 40);
      return true;
    }
    writeU16(next, idx + 4, Math.min(255, readU16(next, idx + 4) + heat));
    writeU16(next, idx + 6, thawedFlags(kind, readU16(next, idx + 6)));
    return true;
  }
  if (scorchable(kind) && flags & CELL_FLAG.Wet) {
    writeU16(next, idx + 4, Math.max(0, readU16(next, idx + 4) - heat));
    // Scorch off the accumulated next-state flags, not old, so flags set earlier this tick survive.
    writeU16(next, idx + 6, (readU16(next, idx + 6) & ~CELL_FLAG.Wet) | CELL_FLAG.Scorched);
    return true;
  }
  return false;
}

function thawedFlags(kind: number, flags: number) {
  return (flags & ~CELL_FLAG.Frozen) | (hydratable(kind) ? CELL_FLAG.Wet : 0);
}
