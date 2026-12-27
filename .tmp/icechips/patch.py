# Scratch: writes the three samples into a copy of the app (.tmp/icechips/mock) behind RING.mode. python3 patch.py. Needs base/ as of 0021b43.
import os,shutil
R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),"../..")); D=f"{R}/.tmp/icechips/mock"
shutil.rmtree(D,ignore_errors=True); os.makedirs(D+"/app"); shutil.copytree(f"{R}/.tmp/icechips/base/app/src",D+"/app/src"); shutil.copy(f"{R}/.tmp/icechips/icechips.ts",D+"/app/src/icechips.ts")
def edit(f,subs):
    f=f"{D}/app/src/{f}"; s=open(f).read()
    for a,b in subs: assert s.count(a)==1,(s.count(a),a[:90]); s=s.replace(a,b)
    open(f,"w").write(s)
edit("engine.ts",[
("  private sand(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {\n","""  // Ice the rock's own heat melted this very tick is still ice to the strike.
  private wasIce(at: number, old: Uint8Array, next: Uint8Array) {
    return next[at] === MATERIAL.Ice || (old[at] === MATERIAL.Ice && next[at] === MATERIAL.Water);
  }

  private iceUnder(x: number, y: number, old: Uint8Array, next: Uint8Array) {
    let ground = y + 1;
    while (ground <= y + 3 && this.inBounds(x, ground) && [MATERIAL.Stone, MATERIAL.Stardust, MATERIAL.Fire].includes(next[this.index(x, ground)] as never)) ground += 1;
    return this.inBounds(x, ground) && this.wasIce(this.index(x, ground), old, next) ? ground : -1;
  }

  private breakIce(x: number, ground: number, old: Uint8Array, next: Uint8Array) {
    const dig = DIG[RING.mode];
    const side = this.ticks % 2 === 0 ? 1 : -1;
    if (RING.mode === 2 || RING.mode > 3) this.crackIce(x, ground, next);
    for (let i = 0; i < dig.length * 2 - 1; i += 1) {
      const dx = (i % 2 ? side : -side) * Math.ceil(i / 2);
      const off = Math.abs(dx);
      if (off === dig.length - 1 && this.chance(2)) continue;
      let left = dig[off];
      for (let cy = ground - 3; cy <= ground + 5; cy += 1) {
        if (!this.inBounds(x + dx, cy)) continue;
        const at = this.index(x + dx, cy);
        if (!this.wasIce(at, old, next)) {
          if (left === dig[off] && [MATERIAL.Empty, MATERIAL.Fire, MATERIAL.Spark, MATERIAL.Stardust, MATERIAL.Stone, MATERIAL.Smoke, MATERIAL.Steam].includes(next[at] as never)) continue;
          break;
        }
        if (readU16(next, at + 6) & CELL_FLAG.Windborne) continue;
        if (left === 0) {
          if (next[at] !== MATERIAL.Ice) writeCellBytes(next, at, MATERIAL.Ice, old[at + 1]);
          break;
        }
        const away = dx === 0 ? (this.chance(2) ? 1 : -1) : Math.sign(dx);
        if (next[at] !== MATERIAL.Ice) writeCellBytes(next, at, MATERIAL.Ice, old[at + 1]);
        writeU16(next, at + 2, RING.mode === 5 ? LOOSE - 7 - off - (this.rand() % 4) : startAge(RING.mode, () => this.rand()));
        writeU16(next, at + 6, CELL_FLAG.Windborne | (away > 0 ? CELL_FLAG.DriftEast : 0));
        left -= 1;
      }
    }
  }

  private crackIce(x: number, ground: number, next: Uint8Array) {
    // One star for all the rocks that land together.
    for (let dx = -12; dx <= 12; dx += 1) for (let dy = -2; dy < 9; dy += 1) {
      if (!this.inBounds(x + dx, ground + dy)) continue;
      const at = this.index(x + dx, ground + dy);
      if (next[at] === MATERIAL.Ice && readU16(next, at + 6) & CELL_FLAG.Bedded && readU16(next, at + 2) < CRACKED + 24) return;
    }
    const arms: [number, number, number][] = [[-1, 0.16, 34], [1, 0.16, 34], [-1, 0.6, 22], [1, 0.6, 22], [0.25, 1, 16]];
    for (const [ax, ay, long] of arms) this.crackArm(x, ground, ax, ay, long - 6 + (this.rand() % 12), 0, true, next);
  }

  private crackArm(x: number, y: number, ax: number, ay: number, long: number, late: number, forks: boolean, next: Uint8Array) {
    let px = x, py = y, kx = ax, ky = ay;
    const fork = 5 + (this.rand() % 8);
    for (let step = 0; step < long; step += 1) {
      if (step % 4 === 0) { kx = ax + ((this.rand() % 7) - 3) * 0.13; ky = ay + ((this.rand() % 7) - 3) * 0.13; }
      px += kx; py += ky;
      const cx = Math.round(px), cy = Math.round(py);
      if (cy < y) { py = y; continue; }
      if (!this.inBounds(cx, cy)) return;
      const at = this.index(cx, cy);
      if (next[at] !== MATERIAL.Ice) { if (step < 5) continue; return; }
      if (readU16(next, at + 6) & CELL_FLAG.Windborne) continue;
      writeU16(next, at + 2, CRACKED - Math.floor((late + step) / 3));
      writeU16(next, at + 6, readU16(next, at + 6) | CELL_FLAG.Bedded);
      if (RING.mode === 5 && ay < 0.5 && forks && step > 4 && this.chance(4)) this.loosen(cx, y, Math.sign(ax), Math.floor((late + step) / 3), next);
      if (forks && step === fork) this.crackArm(cx, cy, ax * 0.7, ay > 0.5 ? ay * 0.4 : ay + 0.6, long * 0.45, late + step, false, next);
    }
  }

  // A bit of the surface over a crack comes away just after the crack has gone by.
  private loosen(x: number, ground: number, away: number, delay: number, next: Uint8Array) {
    for (let cy = ground - 2; cy <= ground + 2; cy += 1) {
      if (!this.inBounds(x, cy) || next[this.index(x, cy)] !== MATERIAL.Ice) continue;
      const at = this.index(x, cy);
      if (readU16(next, at + 6) & CELL_FLAG.Windborne) return;
      writeU16(next, at + 2, LOOSE - 3 - delay - (this.rand() % 3));
      writeU16(next, at + 6, CELL_FLAG.Windborne | (away > 0 ? CELL_FLAG.DriftEast : 0));
      return;
    }
  }

  private flyIce(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
    if (next[idx] !== MATERIAL.Ice) return;
    const age = readU16(cell, 2);
    const flags = readU16(cell, 6);
    const away = flags & CELL_FLAG.DriftEast ? 1 : -1;
    if (age >= WAITS) {
      if (age >= LOOSE) writeU16(next, idx + 2, SKATE + (this.rand() % 7));
      return;
    }
    const kindAt = (cx: number, cy: number) => (this.inBounds(cx, cy) ? next[this.index(cx, cy)] : MATERIAL.Wall);
    const rests = () => kindAt(x, y + 1) === MATERIAL.Ice && !(readU16(next, this.index(x, y + 1) + 6) & CELL_FLAG.Windborne);
    const open = (cx: number, cy: number) => kindAt(cx, cy) === MATERIAL.Empty;
    // Under another splinter, with no way out beside it, it waits.
    if (kindAt(x, y - 1) === MATERIAL.Ice && !open(x + away, y)) {
      writeU16(next, idx + 2, age - 1);
      if (rests() && this.chance(60)) writeU16(next, idx + 6, 0);
      return;
    }
    if (kindAt(x, y + 1) === MATERIAL.Water) {
      writeCellBytes(next, idx, MATERIAL.Water, cell[1], 40);
      return;
    }
    if (age < SKATE) {
      for (const [dx, dy] of flight(age, away, (n) => this.chance(n))) {
        if (open(x + dx, y + dy) && this.move(idx, x + dx, y + dy, cell, old, next)) return;
      }
      if (age >= FALLS) writeU16(next, idx + 2, SKATE + 6 + (this.rand() % 8));
      return;
    }
    const skated = age - SKATE;
    const pace = open(x, y + 1) ? 2 : speed(skated);
    if (pace < 0) {
      if (rests()) writeU16(next, idx + 6, 0);
      else if (kindAt(x, y + 1) !== MATERIAL.Ice && this.chance(60)) writeCellBytes(next, idx, MATERIAL.Water, cell[1], 40);
      return;
    }
    let cx = x, cy = y;
    for (let step = 0; step < pace; step += 1) {
      if (open(cx, cy + 1)) {
        if (open(cx + away, cy + 1) && (skated < 24 || this.chance(3))) cx += away;
        cy += 1;
      } else if (open(cx + away, cy)) cx += away;
      else if (open(cx + away, cy - 1) && open(cx, cy - 1)) { cx += away; cy -= 1; }
      else if (open(cx, cy - 1) && skated < 8) cy -= 1;
      else { writeU16(next, idx + 2, Math.max(age, SKATE + 30)); break; }
    }
    // Only ice is slick: on anything else it drags to a stop.
    if (kindAt(cx, cy + 1) !== MATERIAL.Ice && kindAt(cx, cy + 1) !== MATERIAL.Empty) writeU16(next, idx + 2, age + 6);
    if (cx !== x || cy !== y) this.move(idx, cx, cy, cell, old, next);
  }

  private sand(idx: number, x: number, y: number, cell: Uint8Array, old: Uint8Array, next: Uint8Array) {
"""),
("        if (kind === MATERIAL.Soil) this.soil(","        if (RING.mode && kind === MATERIAL.Ice && readU16(cell, 6) & CELL_FLAG.Windborne) this.flyIce(idx, x, y, cell, old, next);\n        if (kind === MATERIAL.Soil) this.soil("),
("      if (kind === MATERIAL.Ice) {\n        this.ice(","      if (kind === MATERIAL.Ice) {\n        if (readU16(old, idx + 6) & CELL_FLAG.Windborne) continue;\n        this.ice("),
("    if (neighbors.some((nidx) => HOT_MATERIALS.includes(old[nidx] as (typeof HOT_MATERIALS)[number]))) {\n      writeCellBytes(next, idx, MATERIAL.Water, old[idx + 1], 70);","    if (neighbors.some((nidx) => !(RING.mode && old[nidx] === MATERIAL.Meteor) && HOT_MATERIALS.includes(old[nidx] as (typeof HOT_MATERIALS)[number]))) {\n      writeCellBytes(next, idx, MATERIAL.Water, old[idx + 1], 70);"),
("    const struck = this.sandUnder(x, y, old, next);\n","    const struck = this.sandUnder(x, y, old, next);\n    const cracks = RING.mode ? this.iceUnder(x, y, old, next) : -1;\n"),
("      if (next[nidx] === MATERIAL.Meteor) continue; // The strike","      if (RING.mode && this.wasIce(nidx, old, next) && (cracks >= 0 || readU16(next, nidx + 6) & CELL_FLAG.Windborne)) continue;\n      if (RING.mode && cracks >= 0 && old[nidx] === MATERIAL.Empty) continue; // Ice gives no fire a hold.\n      if (next[nidx] === MATERIAL.Meteor) continue; // The strike"),
("    if (struck >= 0) this.throwSand(x, struck, old, next);\n","    if (struck >= 0) this.throwSand(x, struck, old, next);\n    if (cracks >= 0) this.breakIce(x, cracks, old, next);\n"),
("    if (next[target] === MATERIAL.Meteor) return false;\n","    if (next[target] === MATERIAL.Meteor) return false;\n    if (next[target] === MATERIAL.Ice && readU16(next, target + 6) & CELL_FLAG.Windborne) return false;\n"),
("  const kind = old[idx];\n  if (kind === MATERIAL.Ice) {\n","  const kind = old[idx];\n  if (kind === MATERIAL.Ice && next[idx] === MATERIAL.Ice && readU16(next, idx + 6) & CELL_FLAG.Windborne) return true;\n  if (kind === MATERIAL.Ice) {\n"),
])
f=f"{D}/app/src/engine.ts"; s=open(f).read(); open(f,"w").write('import { CRACKED, DIG, FALLS, LOOSE, RING, SKATE, WAITS, flight, speed, startAge } from "./icechips";\n'+s)
edit("rendering/landingDust.ts",[("MATERIAL.Seed, MATERIAL.Ice, MATERIAL.Glass","MATERIAL.Seed, MATERIAL.Glass")])
edit("rendering/shapeLanguage.ts",[
("function iceColor({ variant, cells, width, height, x, y }: ShapeContext) {\n","""function iceColor({ variant, age, flags, cells, width, height, x, y }: ShapeContext): Rgb {
  // A splinter on the move catches the light.
  if (flags & CELL_FLAG.Windborne && age < WAITS) return (hashCell(x, y, 3) & 3) === 0 ? [255, 255, 255] : [188, 232, 246];
"""),
("  if (heatContact) out = mixRgb(out, [183, 224, 236], 0.34);\n  return out;\n}\n\n// Char that","""  if (heatContact) out = mixRgb(out, [183, 224, 236], 0.34);
  if (flags & CELL_FLAG.Bedded && age >= CRACKED && age < CRACKED + HEALS) out = mixRgb(out, [255, 255, 255], 0.96 * Math.min(1, (CRACKED + HEALS - age) / 70));
  else if (crackAt(cells, width, x - 1, y - 1)) out = mixRgb(out, [46, 104, 150], 0.42);
  return out;
}
function crackAt(cells: Uint8Array, width: number, x: number, y: number) {
  if (x < 0 || y < 0) return false;
  const at = (y * width + x) * 8, age = cells[at + 2] | (cells[at + 3] << 8);
  return cells[at] === MATERIAL.Ice && Boolean(cells[at + 6] & CELL_FLAG.Bedded) && age >= CRACKED && age < CRACKED + HEALS - 40;
}

// Char that"""),
])
f=f"{D}/app/src/rendering/shapeLanguage.ts"; s=open(f).read(); open(f,"w").write('import { CRACKED, HEALS, WAITS } from "../icechips";\n'+s)
edit("renderer.ts",[("    if (leavesWake(kind, energy)) lights.push(i);\n","    if (leavesWake(kind, energy) || (kind === MATERIAL.Ice && flags & CELL_FLAG.Windborne)) lights.push(i);\n")])
edit("rendering/wakes.ts",[("  let length = 1;\n","""  let length = 1;
  if (kind === MATERIAL.Ice) {
    // A splinter draws out behind itself while it is quick.
    const skating = age >= SKATE;
    const long = skating ? [0, 1, 4][Math.max(0, age >= WAITS ? 0 : speed(age - SKATE))] : 1;
    const back = readU16(cells, at + 6) & CELL_FLAG.DriftEast ? -1 : 1;
    for (let step = 1; step <= long; step++) {
      const there = kindAt(cells, width, height, x + (skating ? back * step : 0), y + (skating ? 0 : age < FALLS ? step : -step));
      if (SEE_PAST.has(there)) continue;
      if (there !== MATERIAL.Empty) return;
      paint(x + (skating ? back * step : 0), y + (skating ? 0 : age < FALLS ? step : -step), [170, 222, 242], 0.75 * (1 - step / (long + 1)));
    }
    return;
  }
""")])
f=f"{D}/app/src/rendering/wakes.ts"; s=open(f).read(); open(f,"w").write('import { FALLS, SKATE, WAITS, speed } from "../icechips";\n'+s)
f=f"{D}/app/src/renderer.ts"; s=open(f).read(); open(f,"w").write('import { CELL_FLAG } from "./materials";\n'+s)
print("patched")
