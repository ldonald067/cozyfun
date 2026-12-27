# Scratch: writes the lava samples into a copy of the app (.tmp/lavasplash/mock) behind RING.mode. python3 patch.py. Needs base/ as of f181fe9.
import os,shutil
R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),"../..")); D=f"{R}/.tmp/lavasplash/mock"
shutil.rmtree(D,ignore_errors=True); os.makedirs(D+"/app"); shutil.copytree(f"{R}/.tmp/lavasplash/base/app/src",D+"/app/src"); shutil.copy(f"{R}/.tmp/lavasplash/lavasplash.ts",D+"/app/src/lavasplash.ts")
def edit(f,subs,head=""):
    f=f"{D}/app/src/{f}"; s=open(f).read()
    for a,b in subs: assert s.count(a)==1,(s.count(a),a[:90]); s=s.replace(a,b)
    open(f,"w").write(head+s)
edit("engine.ts",[
("  private sand(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {\n","""  private hits: Hit[] = [];
  private flying: Flier[] = [];

  private cellAt(x: number, y: number) { return this.inBounds(x, y) ? this.index(x, y) : -1; }
  private openAt(at: number, next: Uint8Array) { return at >= 0 && (next[at] === MATERIAL.Empty || isGas(next[at])); }
  private givesTo(at: number, next: Uint8Array) { return this.openAt(at, next) || (at >= 0 && (next[at] === MATERIAL.Fire || next[at] === MATERIAL.Spark || isMote(next[at]))); }
  private setDown(cell: Uint8Array, to: number, from: number, next: Uint8Array) { if (isMote(next[to]) && this.openAt(from, next)) next.copyWithin(from, to, to + CELL_STRIDE); next.set(cell, to); }
  private poolLava(at: number, next: Uint8Array) { return at >= 0 && next[at] === MATERIAL.Lava && !(readU16(next, at + 6) & CELL_FLAG.Windborne); }

  private lavaTop(x: number, near: number, next: Uint8Array) {
    for (let y = near - 6; y <= near + 8; y += 1) if (this.poolLava(this.cellAt(x, y), next) && this.poolLava(this.cellAt(x, y + 1), next)) return y;
    return -1;
  }

  private strikeLava(x: number, y: number, next: Uint8Array) {
    const level = this.lavaTop(x, y, next);
    if (level < 0 || this.hits.some((h) => Math.abs(h.x - x) <= (h.big ? 13 : 9) && h.t < 50)) return;
    let rocks = 0;
    for (let cy = level - 34; cy <= level; cy += 1) for (let cx = x - 12; cx <= x + 12; cx += 1) { const at = this.cellAt(cx, cy); if (at >= 0 && next[at] === MATERIAL.Meteor) rocks += 1; }
    const big = rocks >= SHOWER;
    this.hits.push({ x, level, t: 0, big, dug: 0, waiting: SHOTS[`${RING.mode}${big ? 1 : 0}`].filter((s) => Math.abs(s.from) < 3 || this.lavaTop(x + Math.sign(s.from) * Math.min(6, Math.abs(s.from)), level, next) >= 0), plates: [] });
  }

  // One cell out of the bowl round a strike, as bytes; null when it is dug dry.
  private digLava(x: number, level: number, n: number, big: boolean, next: Uint8Array) {
    const dig = DIG[RING.mode === 3 ? 2 : big && RING.mode > 3 ? 3 : big || RING.mode > 1 ? 1 : 0];
    for (let tries = 0; tries < 24; tries += 1) {
      const cx = x + dig[(n + tries) % dig.length];
      for (let y = level - 3; y < level + 11; y += 1) {
        const at = this.cellAt(cx, y);
        if (at < 0) break;
        if (this.poolLava(at, next)) { if (!this.poolLava(this.cellAt(cx, y + 1), next)) break; const cell = next.slice(at, at + CELL_STRIDE); next.fill(0, at, at + CELL_STRIDE); return cell; }
        if (!liesLoose(next, at) && next[at] !== MATERIAL.Meteor && next[at] !== MATERIAL.Lava) break;
      }
    }
    return null;
  }

  private throwLava(next: Uint8Array) {
    // Everything in the air is lifted off the board, moved, and set down again, so a lump stays a lump.
    const up: { f: Flier; cell: Uint8Array }[] = [];
    for (const f of this.flying) { if (next[f.idx] !== MATERIAL.Lava || !(readU16(next, f.idx + 6) & CELL_FLAG.Windborne)) continue; up.push({ f, cell: next.slice(f.idx, f.idx + CELL_STRIDE) }); next.fill(0, f.idx, f.idx + CELL_STRIDE); }
    this.flying = [];
    up.sort((p, q) => q.f.idx - p.f.idx);
    for (const { f, cell } of up) {
      const x = (f.idx / CELL_STRIDE) % this.w, y = Math.floor(f.idx / CELL_STRIDE / this.w);
      f.t += 1;
      const nx = f.x + f.shot.from + outAt(f.shot, f.t), ny = f.level - upAt(f.shot, f.t), steps = Math.max(Math.abs(nx - x), Math.abs(ny - y));
      let to = f.idx, down = false;
      for (let i = 1; i <= steps; i += 1) {
        const at = this.cellAt(x + Math.round(((nx - x) * i) / steps), y + Math.round(((ny - y) * i) / steps));
        if (this.givesTo(at, next)) to = at;
        else if (at >= 0 && ((next[at] === MATERIAL.Lava && !this.poolLava(at, next)) || next[at] === MATERIAL.Meteor || (ny < y && isPebble(next, at)))) continue;
        else { down = true; break; }
      }
      while (to >= 0 && !this.givesTo(to, next)) to -= this.w * CELL_STRIDE;
      if (to < 0) { next.set(cell, f.idx); continue; }
      this.setDown(cell, to, f.idx, next);
      writeU16(next, to + 2, Math.round((1 - heatAt(f.shot, f.t)) * 1000));
      if (down || f.t > 90) this.landLava(to, f.shot, next); else this.flying.push({ ...f, idx: to });
    }
    // What a falling rock has knocked out of its lump is loose lava, and falls. Dust and pebbles float.
    const known = new Set([...this.flying.map((f) => f.idx), ...this.hits.flatMap((h) => h.plates.map((p) => p.idx))]);
    for (let i = this.w * CELL_STRIDE; i < next.length; i += CELL_STRIDE) {
      if (next[i] === MATERIAL.Lava && readU16(next, i + 6) & CELL_FLAG.Windborne && !known.has(i)) { writeU16(next, i + 6, 0); writeU16(next, i + 2, 0); }
      const above = i - this.w * CELL_STRIDE;
      if (this.hits.length && (next[i] === MATERIAL.Stardust || (isPebble(next, i) && readU16(next, i + 2) > 0)) && this.poolLava(above, next)) this.trade(i, above, next);
    }
    for (const hit of this.hits) {
      const { x, level, t, big } = hit, waiting: Shot[] = [];
      for (const s of hit.waiting) {
        const at = t - s.late;
        if (at < 1) { waiting.push(s); continue; }
        if (isLate(s, at)) continue;
        const h = upAt(s, at), to = this.cellAt(x + s.from + outAt(s, at), level - h);
        if (h < lowest(s) || !this.givesTo(to, next)) { waiting.push(s); continue; }
        const cell = this.digLava(x, level, hit.dug++, big, next);
        if (!cell) { waiting.push(s); continue; }
        this.setDown(cell, to, this.cellAt(x, level), next);
        writeU16(next, to + 2, Math.round((1 - heatAt(s, at)) * 1000)); writeU16(next, to + 6, CELL_FLAG.Windborne);
        this.flying.push({ shot: s, x, level, t: at, idx: to });
      }
      hit.waiting = waiting;
      if (RING.mode === 3) this.breakCrust(hit, next);
      hit.t += 1;
    }
    this.hits = this.hits.filter((h) => h.t < 160);
  }

  private landLava(idx: number, shot: Shot, next: Uint8Array) {
    if (shot.rock) return writeCellBytes(next, idx, MATERIAL.Stone, next[idx + 1], 0, 0, CELL_FLAG.Scorched);
    writeU16(next, idx + 6, 0); writeU16(next, idx + 2, 0);
    // It finds its level, as a pond does: lava creeps so slowly that it would stand as a heap for a minute.
    const x = (idx / CELL_STRIDE) % this.w; let y = Math.floor(idx / CELL_STRIDE / this.w);
    while (this.openAt(this.cellAt(x, y + 1), next)) { this.trade(this.index(x, y), this.index(x, y + 1), next); y += 1; }
  }

  private trade(a: number, b: number, next: Uint8Array) { const held = next.slice(a, a + CELL_STRIDE); next.copyWithin(a, b, b + CELL_STRIDE); next.set(held, b); }

  private breakCrust(hit: Hit, next: Uint8Array) {
    const { x, level, t, big } = hit, reach = big ? 36 : 27, now = Math.round(reach * (1 - Math.exp(-t / 7)));
    const lifted: { p: Plate; cell: Uint8Array }[] = [];
    for (const p of hit.plates) { if (next[p.idx] !== MATERIAL.Lava || !(readU16(next, p.idx + 6) & CELL_FLAG.Windborne)) continue; lifted.push({ p, cell: next.slice(p.idx, p.idx + CELL_STRIDE) }); next.fill(0, p.idx, p.idx + CELL_STRIDE); }
    hit.plates = [];
    // Slabs of the crust come away: the top three rows of their own columns.
    if (t === 1) for (const side of [1, -1]) for (const [far, long, push, steep, late] of big ? SLABS : SLABS.slice(0, 2)) for (let u = 0; u < long; u += 1) {
      const n = u * 3, cx = x + side * (far - u), top = this.lavaTop(cx, level, next); if (top < 1) continue;
      for (let row = 2; row >= 0; row -= 1) { const at = this.cellAt(cx, top + 2 - row); if (!this.poolLava(at, next)) continue; lifted.push({ p: { side, at: far, push, idx: at, row: n + row, steep, late, long }, cell: next.slice(at, at + CELL_STRIDE) }); next.fill(0, at, at + CELL_STRIDE); }
    }
    // The bare pool opens outward from the strike.
    if (t < 60) for (let d = 0; d <= now; d += 1) for (const side of d ? [1, -1] : [1]) {
      const cx = x + side * d, top = this.lavaTop(cx, level, next); if (top < 0) continue;
      for (let y = top; y < top + 5 - Math.floor((d / reach) * 3); y += 1) { const at = this.cellAt(cx, y); if (this.poolLava(at, next) && !(readU16(next, at + 6) & CELL_FLAG.Bedded)) { writeU16(next, at + 2, Math.min(60, d)); writeU16(next, at + 6, CELL_FLAG.Bedded); } }
    }
    lifted.sort((a, b) => a.p.row - b.p.row);
    for (const { p, cell } of lifted) {
      // Tipped up it stands on fewer columns, and is as many cells: so each column holds more of them.
      const tip = tipped(p.steep, t - p.late), columns = Math.max(3, Math.round(p.long * Math.cos(tip))), each = (p.long * 3) / columns, along = Math.floor(p.row / each), first = Math.ceil(along * each - 1e-6), last = Math.ceil((along + 1) * each - 1e-6) - 1;
      const row = p.row === first ? 0 : p.row === last ? 2 : 1;
      let cx = x + p.side * Math.round(p.at + slid(p.push, t - p.late, big) - along), cy = level + 2 - (p.row - first) - Math.round(along * Math.tan(tip) * 0.75);
      while (cx !== x && !this.openAt(this.cellAt(cx, level - 5), next)) cx -= p.side;
      while (cy > 0 && !this.givesTo(this.cellAt(cx, cy), next)) cy -= 1;
      const to = this.cellAt(cx, cy); this.setDown(cell, to, p.idx, next);
      if (t > 64 + p.late * 3) { writeU16(next, to + 6, 0); writeU16(next, to + 2, 0); } else { writeU16(next, to + 6, CELL_FLAG.Windborne | CELL_FLAG.Bedded); writeU16(next, to + 2, row); hit.plates.push({ ...p, idx: to }); }
    }
  }

  // Rock a splash dropped back on lava is taken in again once it has gone dark.
  private melt(idx: number, x: number, y: number, next: Uint8Array) {
    const age = readU16(next, idx + 2);
    if (!(readU16(next, idx + 6) & CELL_FLAG.Scorched) || age < 70 || age > 400 || !this.chance(12)) return;
    if (this.poolLava(this.cellAt(x, y + 1), next)) writeCellBytes(next, idx, MATERIAL.Lava, next[idx + 1], 150);
  }

  private sand(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
"""),
("    this.sinkInk(next);\n    this.shareHeat(next);\n","    if (RING.mode) { this.throwLava(next); if (RING.mode !== 2 && RING.mode !== 3) for (let i = 0; i < next.length; i += CELL_STRIDE) if (next[i] === MATERIAL.Stone) this.melt(i, (i / CELL_STRIDE) % this.w, Math.floor(i / CELL_STRIDE / this.w), next); }\n    this.sinkInk(next);\n    this.shareHeat(next);\n"),
("        if (kind === MATERIAL.Lava) this.lava(","        if (RING.mode && kind === MATERIAL.Lava && ((readU16(old, idx + 6) | readU16(next, idx + 6)) & CELL_FLAG.Windborne)) continue;\n        if (kind === MATERIAL.Lava) this.lava("),
("      if (waterLike(next[below])) this.strikePond(x, y + 1, next);\n","      if (waterLike(next[below])) this.strikePond(x, y + 1, next);\n      if (RING.mode && next[below] === MATERIAL.Lava) { if (readU16(next, below + 6) & CELL_FLAG.Windborne) { for (const f of this.flying) if (f.idx === below) f.idx = idx; return this.swapCells(idx, below, next); } this.strikeLava(x, y + 1, next); }\n"),
],'import { DIG, RING, SHOTS, SHOWER, SLABS, heatAt, isLate, lowest, outAt, slid, tipped, upAt } from "./lavasplash";\nimport type { Flier, Hit, Plate, Shot } from "./lavasplash";\n')
edit("rendering/shapeLanguage.ts",[
("function lavaColor({ energy, time, cells, width, height, x, y }: ShapeContext) {\n","""function lavaColor({ energy, age, flags, variant, time, cells, width, height, x, y }: ShapeContext): Rgb {
  if (flags & CELL_FLAG.Windborne && !(flags & CELL_FLAG.Bedded)) {
    // In the air: as hot as it has kept, with a skin on it that darkens first, below and at the back.
    const under = kindAt(cells, width, height, x, y + 1) !== MATERIAL.Lava, over = kindAt(cells, width, height, x, y - 1) === MATERIAL.Lava;
    return heatColor(1 - age / 1000 - (under && over ? 0.1 : 0) - ((variant & 3) === 0 ? 0.05 : 0));
  }
  if (flags & CELL_FLAG.Windborne) {
    // A slab of the old crust: its underside still hot, near black in the middle, its top edge lit.
    return age === 0 ? heatColor(0.62) : age === 1 ? [58, 24, 24] : [128, 56, 38];
  }
"""),
("  if (edge.bottom || edge.left || edge.right) out = mixRgb(out, [30, 12, 12], 0.3);\n  return out;\n}\n\n// The cosmic core","""  if (edge.bottom || edge.left || edge.right) out = mixRgb(out, [30, 12, 12], 0.3);
  if (flags & CELL_FLAG.Bedded) {
    // Laid bare: white-hot at the heart, then the crust grows back over it plate by plate.
    const life = 80 + (hashCell(Math.floor((x + (y >> 1)) / 5), 3) % 60), bare = Math.max(0, 1 - age / life);
    if (bare > 0) out = mixRgb(out, heatColor(0.6 + bare * 0.3 + churn * 0.06 + Math.max(0, 1 - age / 24) * 0.1 - inside * 0.02), Math.min(1, bare * 2.4));
  }
  return out;
}

// The cosmic core"""),
])
print("patched")
