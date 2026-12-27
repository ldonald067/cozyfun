# Scratch: writes the samples into a copy of the app (.tmp/pondcrown/mock) behind RING.mode. python3 patch.py. Needs base/ as of 0b1718d.
import os,shutil
R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),"../..")); D=f"{R}/.tmp/pondcrown/mock"
shutil.rmtree(D,ignore_errors=True); os.makedirs(D+"/app"); shutil.copytree(f"{R}/.tmp/pondcrown/base/app/src",D+"/app/src"); shutil.copy(f"{R}/.tmp/pondcrown/pondcrown.ts",D+"/app/src/pondcrown.ts")
def edit(f,subs,head=""):
    f=f"{D}/app/src/{f}"; s=open(f).read()
    for a,b in subs: assert s.count(a)==1,(s.count(a),a[:90]); s=s.replace(a,b)
    open(f,"w").write(head+s)
edit("engine.ts",[
("  private sand(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {\n","""  private strikes: [number, number][] = [];

  private thrown(at: number, cells: Uint8Array) {
    return cells[at] === MATERIAL.Water && Boolean(readU16(cells, at + 6) & CELL_FLAG.Windborne) && readU16(cells, at + 2) >= FLY;
  }

  private plainWater(at: number, next: Uint8Array) {
    return at >= 0 && next[at] === MATERIAL.Water && !this.thrown(at, next);
  }

  private at(x: number, y: number) { return this.inBounds(x, y) ? this.index(x, y) : -1; }

  // The row of the pond's surface in a column, near a row; -1 if there is no water there two deep.
  private surface(x: number, near: number, next: Uint8Array) {
    for (let y = near - 5; y <= near + 6; y += 1) {
      const at = this.at(x, y);
      if (at < 0) continue;
      if (this.plainWater(at, next)) return this.plainWater(this.at(x, y + 1), next) ? y : -1;
    }
    return -1;
  }

  // Splashes under way: where each was struck, how long ago, and whether by a whole shower.
  private hearts: { x: number; level: number; t: number; big: boolean }[] = [];

  private splashing(x: number, y: number) {
    return this.hearts.some((h) => Math.abs(h.x - x) <= 9 && Math.abs(h.level - y) <= 9 && h.t < (RING.mode > 3 ? 44 : 26));
  }

  private splash(x: number, y: number, next: Uint8Array) {
    const level = this.surface(x, y, next);
    // Rocks that land together make one splash.
    if (level < 0 || this.splashing(x, level)) return;
    let rocks = 0;
    for (let cy = level - 34; cy <= level; cy += 1) for (let cx = x - 12; cx <= x + 12; cx += 1) { const a = this.at(cx, cy); if (a >= 0 && next[a] === MATERIAL.Meteor) rocks += 1; }
    this.hearts.push({ x, level, t: -1, big: rocks >= SHOWER });
  }

  private scoop(x: number, level: number, n: number, next: Uint8Array) {
    for (let tries = 0; tries < 12; tries += 1) {
      const cx = x + DIG[(n + tries) % DIG.length];
      for (let y = level - 2; y < level + 8; y += 1) {
        const at = this.at(cx, y);
        if (at < 0 || this.airy(at, next)) continue;
        if (this.plainWater(at, next) && this.plainWater(this.at(cx, y + 1), next)) return at;
        if (![MATERIAL.Water, MATERIAL.Moonwater, MATERIAL.Meteor, MATERIAL.Stone, MATERIAL.Stardust, MATERIAL.Spark, MATERIAL.Fire].includes(next[at] as never)) break;
      }
    }
    return -1;
  }

  private send(from: number, to: number, age: number, east: boolean, next: Uint8Array) {
    tally.due += 1; if (from < 0) tally.dry += 1; else if (!this.airy(to, next)) tally.shut += 1;
    if (from < 0 || !this.airy(to, next)) return;
    this.swap(from, to, next);
    writeU16(next, to + 2, age);
    writeU16(next, to + 6, CELL_FLAG.Windborne | (east ? CELL_FLAG.DriftEast : 0));
  }

  private beat({ x, level, t, big }: { x: number; level: number; t: number; big: boolean }, next: Uint8Array) {
    let n = (t * 11) % DIG.length;
    const swell = SWELL[RING.mode];
    if (t >= swell.late && t < swell.late + 5) {
      const row = t - swell.late;
      swell.high.forEach((high, i) => { if (row < high + (big ? 1 : 0)) for (const side of [1, -1]) {
        const cx = x + side * ((big ? 8 : 5) + i), cy = this.top(cx, level, next), lasts = Math.floor(swell.lasts * (1 - (row / 5) * 0.9) / 4);
        this.send(this.scoop(x, level, n++, next), this.at(cx, cy), RIDE + (row * 25 + lasts) * RIDE_SPAN + row, side > 0, next);
      } });
    }
    for (const [s, i] of dueAt(RING.mode, big, t)) for (let ahead = 0; ahead < 4; ahead += 1) {
      // Something in its place: it goes to where it would be a moment on.
      const to = this.at(x + s.from + s.side * outAt(s, s.leaves + ahead), level - upAt(s, s.leaves + ahead));
      if (!this.airy(to, next) && ahead < 3) continue;
      this.send(this.scoop(x, level, n++, next), to, FLY + i * SPAN + s.leaves + ahead, s.side > 0, next);
      break;
    }
  }

  // The lowest open cell in a column, near a row.
  private top(x: number, y: number, next: Uint8Array) {
    let cy = y;
    while (cy > 0 && !this.airy(this.at(x, cy), next)) cy -= 1;
    while (this.airy(this.at(x, cy + 1), next) && cy < y + 6) cy += 1;
    return cy;
  }

  private throwWater(next: Uint8Array) {
    const all: number[] = [];
    for (let idx = 0; idx < next.length; idx += CELL_STRIDE) if (this.thrown(idx, next)) all.push(idx);
    const age = (idx: number) => readU16(next, idx + 2);
    const air = all.filter((idx) => age(idx) >= FLY && age(idx) < RIDE);
    const falls = (idx: number) => { const s = this.shot(age(idx)), t = age(idx) % SPAN; return upAt(s, t) < upAt(s, t - 1); };
    const rides = all.filter((idx) => age(idx) >= RIDE);
    for (const idx of [...air.filter(falls).reverse(), ...air.filter((i) => !falls(i))]) this.flyWater(idx, next);
    this.runSwell(rides, next);
    for (const heart of this.hearts) { heart.t += 1; this.beat(heart, next); }
    this.hearts = this.hearts.filter((h) => h.t < HEART_LASTS);
  }

  private shot(age: number) { return SHOTS[RING.mode][Math.floor((age - FLY) / SPAN)]; }

  private settle(idx: number, next: Uint8Array) {
    writeU16(next, idx + 2, 0);
    writeU16(next, idx + 6, readU16(next, idx + 6) & ~(CELL_FLAG.Windborne | CELL_FLAG.DriftEast));
    // A pond finds its level: what comes down on it goes to the nearest dip in it, or it lies as a bump and sloshes about for half a minute, giving itself to the mist.
    const x = (idx / CELL_STRIDE) % this.w, y = Math.floor(idx / CELL_STRIDE / this.w);
    if (!this.plainWater(this.at(x, y + 1), next)) return;
    const open = [true, true];
    for (let off = 1; off < 60; off += 1) for (const i of [0, 1]) {
      if (!open[i]) continue;
      const cx = i ? x - off : x + off, under = this.at(cx, y + 1);
      if (under < 0 || !(this.airy(under, next) || next[under] === MATERIAL.Water || next[under] === MATERIAL.Moonwater)) { open[i] = false; continue; }
      if (!this.airy(under, next)) continue;
      const to = this.at(cx, this.top(cx, y + 1, next));
      if (!this.plainWater(to + this.w * CELL_STRIDE, next)) continue;
      this.swap(idx, to, next);
      return;
    }
  }

  private swap(a: number, b: number, next: Uint8Array) {
    const held = next.slice(a, a + CELL_STRIDE);
    next.copyWithin(a, b, b + CELL_STRIDE);
    next.set(held, b);
  }

  private airy(at: number, next: Uint8Array) { return at >= 0 && (next[at] === MATERIAL.Empty || next[at] === MATERIAL.Steam || next[at] === MATERIAL.Smoke); }

  private flyWater(idx: number, next: Uint8Array) {
    const age = readU16(next, idx + 2), s = this.shot(age), t = age % SPAN;
    const x = (idx / CELL_STRIDE) % this.w, y = Math.floor(idx / CELL_STRIDE / this.w);
    const side = readU16(next, idx + 6) & CELL_FLAG.DriftEast ? 1 : -1;
    const dx = side * (outAt(s, t) - outAt(s, t - 1)), dy = upAt(s, t - 1) - upAt(s, t);
    const steps = Math.max(Math.abs(dx), Math.abs(dy));
    let to = idx, hit = false;
    for (let i = 1; i <= steps; i += 1) {
      const at = this.at(x + Math.round((dx * i) / steps), y + Math.round((dy * i) / steps));
      if (this.airy(at, next)) to = at;
      else if (at >= 0 && (next[at] === MATERIAL.Spark || next[at] === MATERIAL.Meteor || next[at] === MATERIAL.Fire || next[at] === MATERIAL.Stardust || (next[at] === MATERIAL.Stone && dy < 0) || this.thrown(at, next))) continue;
      else { hit = true; break; }
    }
    if (to !== idx) this.swap(idx, to, next);
    if (hit || t > 70) this.settle(to, next);
  }

  // The swell: every cell of it is lifted, moved on, and set down on the water ahead, the low ones first, so the hump keeps its shape over a rough surface.
  private runSwell(all: number[], next: Uint8Array) {
    const row = (age: number) => Math.floor((age - RIDE) / RIDE_SPAN / 25);
    const lifted = all.filter((idx) => this.thrown(idx, next)).sort((a, b) => row(readU16(next, a + 2)) - row(readU16(next, b + 2)) || a - b).map((idx) => { const cell = next.slice(idx, idx + CELL_STRIDE); next.fill(0, idx, idx + CELL_STRIDE); return { idx, cell }; });
    for (const { idx, cell } of lifted) {
      const age = readU16(cell, 2), t = age % RIDE_SPAN, x = (idx / CELL_STRIDE) % this.w, y = Math.floor(idx / CELL_STRIDE / this.w);
      const side = readU16(cell, 6) & CELL_FLAG.DriftEast ? 1 : -1, lasts = (Math.floor((age - RIDE) / RIDE_SPAN) % 25) * 4;
      const land = (cx: number, cy: number) => { let at = this.at(cx, cy); while (at >= 0 && (this.airy(at, next) || this.thrown(at, next))) at += this.w * CELL_STRIDE; return at < 0 || at >= next.length || (next[at] !== MATERIAL.Water && next[at] !== MATERIAL.Moonwater); };
      // On the bank it slows, turns and runs back, and once it is back it is the pond's again.
      const ashore = land(x, y + 1);
      let away = side;
      if (ashore && this.chance(5)) { away = -side; writeU16(cell, 6, readU16(cell, 6) ^ CELL_FLAG.DriftEast); }
      let nx = Math.max(0, Math.min(this.w - 1, x + away * (ashore || t % 3 === 0 ? 1 : 2)));
      let cy = this.top(nx, y, next), done = ashore ? !land(nx, cy + 1) || t > 96 : t > lasts;
      // A bank it can lap over it laps over; at one too high it stops.
      if (y - cy > 3) { nx = x; cy = this.top(x, y, next); done = true; }
      const to = this.at(nx, cy);
      if (next[to] && !next[idx]) next.copyWithin(idx, to, to + CELL_STRIDE);
      next.set(cell, to);
      if (done) this.settle(to, next);
    }
  }

  private sand(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
"""),
("    this.react(old, next);\n","    this.strikes = [];\n    this.react(old, next);\n    if (RING.mode) for (const [sx, sy] of this.strikes) this.splash(sx, sy, next);\n"),
("    if (this.neighbors(x, y).some((nidx) => waterLike(old[nidx]))) {\n","    if (this.neighbors(x, y).some((nidx) => waterLike(old[nidx]) && !(RING.mode && this.thrown(nidx, old)))) {\n"),
("    this.sinkInk(next);\n    this.shareHeat(next);\n","    if (RING.mode) this.throwWater(next);\n    this.sinkInk(next);\n    this.shareHeat(next);\n"),
("        if (kind === MATERIAL.Water || kind === MATERIAL.Moonwater) this.liquid(","        if (RING.mode && kind === MATERIAL.Water && (this.thrown(idx, old) || this.thrown(idx, next))) continue;\n        if (kind === MATERIAL.Water || kind === MATERIAL.Moonwater) this.liquid("),
("        if (kind === MATERIAL.Stardust && other === MATERIAL.Water) {\n","        if (kind === MATERIAL.Stardust && other === MATERIAL.Water && RING.mode && this.thrown(nidx, old)) continue; // It takes the violet once it is down.\n        if (kind === MATERIAL.Stardust && other === MATERIAL.Water) {\n"),
("          if (kind !== MATERIAL.Moonwater && other === MATERIAL.Meteor) {\n","""          if (RING.mode && kind === MATERIAL.Water && other === MATERIAL.Meteor) {
            if (readU16(old, idx + 6) & CELL_FLAG.Windborne) continue;
            const mc = nidx / CELL_STRIDE, my = Math.floor(mc / this.w);
            if (next[nidx] !== MATERIAL.Meteor) continue; // One wisp of steam to a rock.
            if (my < y) this.strikes.push([mc % this.w, y]);
            // Only the first of a shower hisses, or two dozen puffs hide the splash.
            if (this.splashing(mc % this.w, y)) { writeCellBytes(next, nidx, MATERIAL.Stone, old[nidx + 1], 0, 0, CELL_FLAG.Scorched); continue; }
          }
          if (kind !== MATERIAL.Moonwater && other === MATERIAL.Meteor) {
"""),
("      if (next[below] === MATERIAL.Spark || next[below] === MATERIAL.Meteor) return;\n","      if (next[below] === MATERIAL.Spark || next[below] === MATERIAL.Meteor) return;\n      // It falls through a splash, and the water it meets goes round it.\n      if (RING.mode && this.thrown(below, next) && readU16(next, below + 2) >= FLY) return this.swap(idx, below, next);\n"),
],'import { DIG, FLY, HEART_LASTS, RIDE, RIDE_SPAN, RING, SHOTS, SHOWER, SPAN, SWELL, dueAt, outAt, tally, upAt } from "./pondcrown";\n')
edit("rendering/shapeLanguage.ts",[
("function liquidColor({ kind, color, variant, energy, flags, time, cells, width, height, x, y }: ShapeContext) {\n","""function liquidColor({ kind, color, variant, energy, age, flags, time, cells, width, height, x, y }: ShapeContext): Rgb {
  if (kind === MATERIAL.Water && age >= FLY && flags & CELL_FLAG.Windborne) {
    // Thrown water is white at its torn edge and pale blue in the body of the sheet.
    if (age < RIDE) return mixRgb([116, 184, 238], [242, 251, 255], Math.min(1, SHOTS[RING.mode][Math.floor((age - FLY) / SPAN)].tip ** 3 + ((variant & 3) === 0 ? 0.35 : 0)));
    if (kindAt(cells, width, height, x, y - 1) === MATERIAL.Empty) return kindAt(cells, width, height, x + (flags & CELL_FLAG.DriftEast ? 1 : -1), y) === MATERIAL.Empty ? [240, 250, 255] : [168, 218, 250];
    return [104, 178, 236];
  }
"""),
],'import { FLY, RIDE, RING, SHOTS, SPAN } from "../pondcrown";\n')
print("patched")
